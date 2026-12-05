import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Crop, Film, Loader2, Play, RotateCcw, Subtitles, X } from "lucide-react";
import {
  buildAlignedCues,
  buildWebVtt,
  CaptionCueInput,
  findActiveCaption,
} from "../captions";
import { VideoCrop } from "../types";

interface VideoClipPlayerProps {
  src: string;
  startSec?: number | null;
  endSec?: number | null;
  label?: string;
  mutedByDefault?: boolean;
  zoom?: number | null;
  crop?: VideoCrop | null;
  onCropChange?: (crop: VideoCrop | null) => void;
  captionText?: string | null;
  captionCues?: CaptionCueInput[];
}

function isNonTrivialCrop(crop?: VideoCrop | null): boolean {
  if (!crop) return false;
  return crop.x > 0.005 || crop.y > 0.005 || crop.w < 0.995 || crop.h < 0.995;
}

function clampCropRect(c: VideoCrop): VideoCrop {
  const x = Math.max(0, Math.min(0.9, Number(c.x.toFixed(3))));
  const y = Math.max(0, Math.min(0.9, Number(c.y.toFixed(3))));
  const w = Math.max(0.08, Math.min(1 - x, Number(c.w.toFixed(3))));
  const h = Math.max(0.08, Math.min(1 - y, Number(c.h.toFixed(3))));
  return { x, y, w, h };
}

function formatTime(sec?: number | null): string {
  if (sec === null || sec === undefined || Number.isNaN(sec)) return "";
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export const VideoClipPlayer: React.FC<VideoClipPlayerProps> = ({
  src,
  startSec,
  endSec,
  label,
  mutedByDefault = false,
  zoom = 1,
  crop = null,
  onCropChange,
  captionText,
  captionCues,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  const hasStart = startSec !== null && startSec !== undefined && !Number.isNaN(startSec);
  const hasEnd = endSec !== null && endSec !== undefined && !Number.isNaN(endSec);
  const validRange = !hasStart || !hasEnd || endSec! > startSec!;
  const hasClipBounds = (hasStart || hasEnd) && validRange;
  const activeCrop = isNonTrivialCrop(crop) ? crop! : null;

  const [editingCrop, setEditingCrop] = useState(false);
  const [draftCrop, setDraftCrop] = useState<VideoCrop>(
    activeCrop ?? { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }
  );

  useEffect(() => {
    if (!editingCrop) {
      setDraftCrop(activeCrop ?? { x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
    }
  }, [crop, editingCrop]);

  const applyServerCrop = !editingCrop && Boolean(activeCrop);
  const shouldFetchClip = hasClipBounds || applyServerCrop;

  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(
    shouldFetchClip ? undefined : src
  );
  const [isServerCut, setIsServerCut] = useState(false);
  const [cutting, setCutting] = useState(shouldFetchClip);
  const [showCaptions, setShowCaptions] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);

  const alignedCues = useMemo(
    () =>
      buildAlignedCues({
        captionText,
        captionCues,
        clipStartSec: startSec,
        clipEndSec: endSec,
        durationSec: videoDuration,
        isRelativeStart: isServerCut,
      }),
    [captionText, captionCues, startSec, endSec, videoDuration, isServerCut]
  );

  const hasCaptions = alignedCues.length > 0;
  const activeCaption = useMemo(
    () => (hasCaptions ? findActiveCaption(alignedCues, currentTime) : ""),
    [alignedCues, hasCaptions, currentTime]
  );

  const [vttUrl, setVttUrl] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!hasCaptions) {
      setVttUrl(undefined);
      return;
    }
    const vtt = buildWebVtt(alignedCues);
    const url = URL.createObjectURL(new Blob([vtt], { type: "text/vtt" }));
    setVttUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [alignedCues, hasCaptions]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !v.textTracks || v.textTracks.length === 0) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      v.textTracks[i].mode = showCaptions && hasCaptions ? "showing" : "hidden";
    }
  }, [showCaptions, hasCaptions, vttUrl, resolvedSrc]);

  const cropKey = applyServerCrop && activeCrop
    ? `${activeCrop.x}:${activeCrop.y}:${activeCrop.w}:${activeCrop.h}`
    : "";

  useEffect(() => {
    if (!shouldFetchClip) {
      setResolvedSrc(src);
      setIsServerCut(false);
      setCutting(false);
      return;
    }

    const controller = new AbortController();
    let objectUrl: string | null = null;
    setCutting(true);
    setResolvedSrc(undefined);

    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (hasStart) params.set("start", String(Math.max(0, startSec!)));
        if (hasEnd) params.set("end", String(endSec!));
        if (applyServerCrop && activeCrop) {
          params.set("cx", String(activeCrop.x));
          params.set("cy", String(activeCrop.y));
          params.set("cw", String(activeCrop.w));
          params.set("ch", String(activeCrop.h));
        }
        const clipUrl = `${src}/clip?${params.toString()}`;
        const res = await fetch(clipUrl, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Clip request failed (${res.status})`);
        const mode = res.headers.get("X-Clip-Mode");
        const blob = await res.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setIsServerCut(mode === "server-cut");
        setResolvedSrc(objectUrl);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setIsServerCut(false);
        setResolvedSrc(src);
      } finally {
        if (!controller.signal.aborted) setCutting(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, startSec, endSec, hasStart, hasEnd, shouldFetchClip, cropKey]);

  const clampToBounds = (v: HTMLVideoElement) => {
    setCurrentTime(v.currentTime || 0);
    if (isServerCut || !hasClipBounds) return;
    const minT = hasStart ? Math.max(0, startSec!) : 0;
    if (v.currentTime < minT - 0.1) {
      v.currentTime = minT;
    }
    if (hasEnd && v.currentTime >= endSec!) {
      v.pause();
      v.currentTime = minT;
    }
  };

  const handlePlayClip = () => {
    const v = videoRef.current;
    if (!v) return;
    if (isServerCut) {
      v.currentTime = 0;
    } else if (hasStart) {
      v.currentTime = Math.max(0, startSec!);
    }
    v.play().catch(() => null);
  };

  const handleReset = () => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = isServerCut ? 0 : hasStart ? Math.max(0, startSec!) : 0;
  };

  const handlePointerCropStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropStageRef.current) return;
    const rect = cropStageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    dragOriginRef.current = { x: nx, y: ny };
  };

  const handlePointerCropMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current || !cropStageRef.current) return;
    const rect = cropStageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const x0 = Math.min(dragOriginRef.current.x, nx);
    const y0 = Math.min(dragOriginRef.current.y, ny);
    const w0 = Math.abs(nx - dragOriginRef.current.x);
    const h0 = Math.abs(ny - dragOriginRef.current.y);
    if (w0 >= 0.04 || h0 >= 0.04) {
      setDraftCrop(clampCropRect({ x: x0, y: y0, w: Math.max(0.08, w0), h: Math.max(0.08, h0) }));
    }
  };

  const handlePointerCropEnd = () => {
    dragOriginRef.current = null;
  };

  const rangeLabel =
    hasStart && hasEnd
      ? `${formatTime(startSec)} – ${formatTime(endSec)}`
      : hasStart
        ? `from ${formatTime(startSec)}`
        : hasEnd
          ? `0:00 – ${formatTime(endSec)}`
          : "Full recording";

  return (
    <div className="card-subtle" style={{ padding: 12 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 8,
        }}
      >
        <span className="badge mono" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          {cutting ? (
            <Loader2 size={13} className="spin" aria-hidden="true" />
          ) : (
            <Film size={13} aria-hidden="true" />
          )}
          {label ? `${label} · ` : "Video clip · "}
          {cutting ? "Processing clip..." : rangeLabel}
          {!cutting && activeCrop ? " · Cropped" : ""}
        </span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "6px 11px", fontSize: "0.84rem" }}
            disabled={cutting || !resolvedSrc}
            onClick={handlePlayClip}
          >
            <Play size={14} aria-hidden="true" />
            {hasStart || hasEnd ? `Play clip (${rangeLabel})` : "Play"}
          </button>
          {(hasStart || isServerCut) && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "6px 9px", fontSize: "0.84rem" }}
              title="Reset to clip start"
              aria-label="Reset to clip start"
              disabled={cutting || !resolvedSrc}
              onClick={handleReset}
            >
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          )}
          {onCropChange && (
            <button
              type="button"
              className={`btn btn-secondary ${editingCrop || activeCrop ? "btn-cc-active" : ""}`}
              style={{ padding: "6px 10px", fontSize: "0.84rem" }}
              disabled={cutting}
              onClick={() => {
                if (!editingCrop && videoRef.current) videoRef.current.pause();
                setEditingCrop((prev) => !prev);
              }}
              aria-pressed={editingCrop}
            >
              <Crop size={14} aria-hidden="true" />
              {editingCrop ? "Cancel crop" : activeCrop ? "Adjust crop" : "Crop frame"}
            </button>
          )}
          {hasCaptions && (
            <button
              type="button"
              className={`btn btn-secondary ${showCaptions ? "btn-cc-active" : ""}`}
              style={{ padding: "6px 10px", fontSize: "0.84rem" }}
              aria-pressed={showCaptions}
              title={showCaptions ? "Hide captions" : "Show captions"}
              onClick={() => setShowCaptions((prev) => !prev)}
            >
              <Subtitles size={14} aria-hidden="true" />
              CC
            </button>
          )}
        </div>
      </div>

      {cutting || !resolvedSrc ? (
        <div className="loading-panel" role="status" aria-live="polite" style={{ marginTop: 0 }}>
          <div className="loading-panel-row">
            <Loader2 size={16} className="spin" aria-hidden="true" />
            <span>{activeCrop ? `Cropping & cutting clip (${rangeLabel})…` : `Cutting clip (${rangeLabel})…`}</span>
          </div>
          <div className="loading-progress-bar" aria-hidden="true">
            <div className="loading-progress-fill" />
          </div>
        </div>
      ) : (
        <div className="video-player-shell">
          <div ref={cropStageRef} className="crop-stage" style={{ position: "relative", overflow: "hidden" }}>
            <video
              key={resolvedSrc}
              ref={videoRef}
              controls={!editingCrop}
              muted={mutedByDefault}
              playsInline
              preload="metadata"
              src={resolvedSrc}
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) setVideoDuration(dur);
                if (!isServerCut && hasStart) {
                  try {
                    e.currentTarget.currentTime = Math.max(0, startSec!);
                    setCurrentTime(Math.max(0, startSec!));
                  } catch {
                    // ignore
                  }
                } else {
                  setCurrentTime(0);
                }
                if (e.currentTarget.textTracks && e.currentTarget.textTracks.length > 0) {
                  e.currentTarget.textTracks[0].mode =
                    showCaptions && hasCaptions ? "showing" : "hidden";
                }
              }}
              onPlay={(e) => clampToBounds(e.currentTarget)}
              onSeeking={(e) => clampToBounds(e.currentTarget)}
              onSeeked={(e) => clampToBounds(e.currentTarget)}
              onTimeUpdate={(e) => clampToBounds(e.currentTarget)}
              aria-label={label || "Cut demonstration video clip"}
              className="media-thumb"
              style={{
                maxHeight: 280,
                background: "#111",
                border: 0,
                borderRadius: 0,
                transform: !editingCrop && zoom && zoom > 1 ? `scale(${zoom})` : undefined,
                transformOrigin: "center center",
              }}
            >
              {vttUrl && (
                <track
                  kind="captions"
                  src={vttUrl}
                  srcLang="en"
                  label="Captions"
                  default={showCaptions}
                />
              )}
            </video>

            {editingCrop && (
              <div
                className="crop-stage-overlay"
                onPointerDown={handlePointerCropStart}
                onPointerMove={handlePointerCropMove}
                onPointerUp={handlePointerCropEnd}
                role="application"
                aria-label="Drag across the video frame to select crop area"
              >
                <div
                  className="crop-selection-box"
                  style={{
                    left: `${draftCrop.x * 100}%`,
                    top: `${draftCrop.y * 100}%`,
                    width: `${draftCrop.w * 100}%`,
                    height: `${draftCrop.h * 100}%`,
                  }}
                >
                  <span className="crop-size-tag">
                    {Math.round(draftCrop.w * 100)}% × {Math.round(draftCrop.h * 100)}%
                  </span>
                </div>
              </div>
            )}
          </div>

          {editingCrop && onCropChange && (
            <div className="crop-controls-bar">
              <div className="crop-sliders-grid">
                <label className="crop-slider-label">
                  Left {Math.round(draftCrop.x * 100)}%
                  <input
                    type="range"
                    min={0}
                    max={85}
                    value={Math.round(draftCrop.x * 100)}
                    onChange={(e) =>
                      setDraftCrop((prev) =>
                        clampCropRect({ ...prev, x: Number(e.target.value) / 100 })
                      )
                    }
                  />
                </label>
                <label className="crop-slider-label">
                  Top {Math.round(draftCrop.y * 100)}%
                  <input
                    type="range"
                    min={0}
                    max={85}
                    value={Math.round(draftCrop.y * 100)}
                    onChange={(e) =>
                      setDraftCrop((prev) =>
                        clampCropRect({ ...prev, y: Number(e.target.value) / 100 })
                      )
                    }
                  />
                </label>
                <label className="crop-slider-label">
                  Width {Math.round(draftCrop.w * 100)}%
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(draftCrop.w * 100)}
                    onChange={(e) =>
                      setDraftCrop((prev) =>
                        clampCropRect({ ...prev, w: Number(e.target.value) / 100 })
                      )
                    }
                  />
                </label>
                <label className="crop-slider-label">
                  Height {Math.round(draftCrop.h * 100)}%
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(draftCrop.h * 100)}
                    onChange={(e) =>
                      setDraftCrop((prev) =>
                        clampCropRect({ ...prev, h: Number(e.target.value) / 100 })
                      )
                    }
                  />
                </label>
              </div>
              <div className="btn-row" style={{ marginTop: 8, justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: "5px 10px", fontSize: "0.82rem", minHeight: 34 }}
                  onClick={() => {
                    onCropChange(null);
                    setEditingCrop(false);
                  }}
                >
                  <X size={14} aria-hidden="true" />
                  Reset full frame
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: "5px 12px", fontSize: "0.82rem", minHeight: 34 }}
                  onClick={() => {
                    onCropChange(clampCropRect(draftCrop));
                    setEditingCrop(false);
                  }}
                >
                  <Check size={14} aria-hidden="true" />
                  Apply crop
                </button>
              </div>
            </div>
          )}

          {showCaptions && activeCaption && (
            <div className="video-caption-bar" role="region" aria-label="Video captions">
              <Subtitles size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{activeCaption}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
