import React, { useEffect, useRef, useState } from "react";
import { Film, Loader2, Play, RotateCcw } from "lucide-react";

interface VideoClipPlayerProps {
  src: string;
  startSec?: number | null;
  endSec?: number | null;
  label?: string;
  mutedByDefault?: boolean;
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
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [resolvedSrc, setResolvedSrc] = useState<string>(src);
  const [isServerCut, setIsServerCut] = useState(false);
  const [cutting, setCutting] = useState(false);

  const hasStart = startSec !== null && startSec !== undefined && !Number.isNaN(startSec);
  const hasEnd = endSec !== null && endSec !== undefined && !Number.isNaN(endSec);
  const validRange = !hasStart || !hasEnd || endSec! > startSec!;
  const hasClipBounds = (hasStart || hasEnd) && validRange;

  useEffect(() => {
    if (!hasClipBounds) {
      setResolvedSrc(src);
      setIsServerCut(false);
      setCutting(false);
      return;
    }

    const controller = new AbortController();
    let objectUrl: string | null = null;

    const timer = window.setTimeout(async () => {
      setCutting(true);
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
    }, 450);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, startSec, endSec, hasStart, hasEnd, hasClipBounds]);

  const clampToBounds = (v: HTMLVideoElement) => {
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
            disabled={cutting}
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
              onClick={handleReset}
            >
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <video
        ref={videoRef}
        controls
        muted={mutedByDefault}
        playsInline
        preload="metadata"
        src={resolvedSrc}
        onLoadedMetadata={(e) => {
          if (!isServerCut && hasStart) {
            try {
              e.currentTarget.currentTime = Math.max(0, startSec!);
            } catch {
              // ignore
            }
          }
        }}
        onPlay={(e) => clampToBounds(e.currentTarget)}
        onSeeking={(e) => clampToBounds(e.currentTarget)}
        onTimeUpdate={(e) => clampToBounds(e.currentTarget)}
        aria-label={label || "Cut demonstration video clip"}
        className="media-thumb"
        style={{ maxHeight: 280, background: "#111" }}
      />
    </div>
  );
};
