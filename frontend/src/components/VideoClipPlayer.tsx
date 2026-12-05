import React, { useEffect, useRef, useState } from "react";
import { Film, Play, RotateCcw } from "lucide-react";

interface VideoClipPlayerProps {
  src: string;
  startSec?: number | null;
  endSec?: number | null;
  label?: string;
  mutedByDefault?: boolean;
  zoom?: number | null;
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
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [clipActive, setClipActive] = useState(false);

  const hasStart = startSec !== null && startSec !== undefined;
  const hasEnd = endSec !== null && endSec !== undefined;
  const clipSrc =
    hasStart && hasEnd
      ? `${src}#t=${startSec},${endSec}`
      : hasStart
        ? `${src}#t=${startSec}`
        : src;

  useEffect(() => {
    setClipActive(false);
    const v = videoRef.current;
    if (v && hasStart && v.readyState >= 1) {
      try {
        v.currentTime = startSec!;
      } catch {
        // ignore seek error before metadata
      }
    }
  }, [src, startSec, endSec, hasStart]);

  const handlePlayClip = () => {
    const v = videoRef.current;
    if (!v) return;
    if (hasStart) {
      try {
        v.currentTime = startSec!;
      } catch {
        // ignore
      }
    }
    setClipActive(true);
    v.play().catch(() => {
      setClipActive(false);
    });
  };

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (v && hasStart) {
      try {
        v.currentTime = startSec!;
      } catch {
        // ignore
      }
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || !clipActive || !hasEnd) return;
    if (v.currentTime >= endSec!) {
      v.pause();
      setClipActive(false);
    }
  };

  const rangeLabel =
    hasStart && hasEnd
      ? `${formatTime(startSec)} – ${formatTime(endSec)}`
      : hasStart
        ? `from ${formatTime(startSec)}`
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
          <Film size={13} aria-hidden="true" />
          {label ? `${label} · ` : "Video clip · "}
          {rangeLabel}
        </span>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "6px 11px", fontSize: "0.84rem" }}
            onClick={handlePlayClip}
          >
            <Play size={14} aria-hidden="true" />
            {hasStart && hasEnd ? `Play clip (${rangeLabel})` : `Play (${rangeLabel})`}
          </button>
          {hasStart && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "6px 9px", fontSize: "0.84rem" }}
              title="Reset to clip start"
              aria-label="Reset to clip start"
              onClick={() => {
                const v = videoRef.current;
                if (v && hasStart) {
                  v.pause();
                  setClipActive(false);
                  v.currentTime = startSec!;
                }
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div style={{ overflow: "hidden", borderRadius: "var(--radius-sm)", background: "#111" }}>
        <video
          ref={videoRef}
          controls
          muted={mutedByDefault}
          playsInline
          preload="metadata"
          src={clipSrc}
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleTimeUpdate}
          aria-label={label || "Screen recorded demonstration clip"}
          className="media-thumb"
          style={{
            maxHeight: 280,
            background: "#111",
            border: 0,
            borderRadius: 0,
            transform: zoom && zoom > 1 ? `scale(${zoom})` : undefined,
            transformOrigin: "center center",
          }}
        />
      </div>
    </div>
  );
};
