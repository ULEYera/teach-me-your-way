import React, { useEffect, useMemo, useRef, useState } from "react";
import { Film, Loader2, Play, RotateCcw, Subtitles } from "lucide-react";
import {
  buildAlignedCues,
  buildWebVtt,
  CaptionCueInput,
  findActiveCaption,
} from "../captions";

interface VideoClipPlayerProps {
  src: string;
  startSec?: number | null;
  endSec?: number | null;
  label?: string;
  mutedByDefault?: boolean;
  zoom?: number | null;
  captionText?: string | null;
  captionCues?: CaptionCueInput[];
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
  captionText,
  captionCues,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const hasStart = startSec !== null && startSec !== undefined && !Number.isNaN(startSec);
  const hasEnd = endSec !== null && endSec !== undefined && !Number.isNaN(endSec);
  const validRange = !hasStart || !hasEnd || endSec! > startSec!;
  const hasClipBounds = (hasStart || hasEnd) && validRange;

  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(
    hasClipBounds ? undefined : src
  );
  const [isServerCut, setIsServerCut] = useState(false);
  const [cutting, setCutting] = useState(hasClipBounds);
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

  useEffect(() => {
    if (!hasClipBounds) {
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
  }, [src, startSec, endSec, hasStart, hasEnd, hasClipBounds]);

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
          {cutting ? "Cutting clip..." : rangeLabel}
        </span>
        <div style={{ display: "flex", gap: 6 }}>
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
            <span>Cutting clip ({rangeLabel})…</span>
          </div>
          <div className="loading-progress-bar" aria-hidden="true">
            <div className="loading-progress-fill" />
          </div>
        </div>
      ) : (
        <div className="video-player-shell">
          <div style={{ overflow: "hidden" }}>
            <video
              key={resolvedSrc}
              ref={videoRef}
              controls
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
                transform: zoom && zoom > 1 ? `scale(${zoom})` : undefined,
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
          </div>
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
