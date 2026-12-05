import React, { useEffect, useRef, useState } from "react";
import { Monitor, Square, Upload } from "lucide-react";

interface VideoCaptureControlProps {
  maxDurationSec: number;
  maxBytes: number;
  disabled?: boolean;
  onCaptured: (blob: Blob, filename: string, durationSec?: number) => Promise<void> | void;
}

function pickVideoMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return "";
}

function extFromVideoMime(mime: string): string {
  const base = mime.split(";")[0].trim().toLowerCase();
  if (base === "video/mp4") return "mp4";
  return "webm";
}

function readVideoDuration(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(file);
    const vid = document.createElement("video");
    vid.preload = "metadata";
    const done = (val: number | undefined) => {
      vid.onloadedmetadata = null;
      vid.onerror = null;
      URL.revokeObjectURL(objUrl);
      resolve(val);
    };
    const timer = window.setTimeout(() => done(undefined), 2500);
    vid.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const d = vid.duration;
      done(Number.isFinite(d) && d > 0 ? d : undefined);
    };
    vid.onerror = () => {
      window.clearTimeout(timer);
      done(undefined);
    };
    vid.src = objUrl;
  });
}

function formatDurationCap(sec: number): string {
  const s = Math.round(sec);
  if (s >= 60 && s % 60 === 0) return `${s / 60} min (${s}s)`;
  return `${s}s`;
}

export const VideoCaptureControl: React.FC<VideoCaptureControlProps> = ({
  maxDurationSec,
  maxBytes,
  disabled,
  onCaptured,
}) => {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  const cleanupStreams = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamsRef.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streamsRef.current = [];
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => null);
      audioCtxRef.current = null;
    }
  };

  useEffect(() => cleanupStreams, []);

  const stopScreenRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const startScreenRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getDisplayMedia || typeof MediaRecorder === "undefined") {
      setError("Screen recording is unavailable in this browser. Upload a video file instead.");
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      streamsRef.current.push(displayStream);

      let micStream: MediaStream | null = null;
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamsRef.current.push(micStream);
      } catch {
        // Microphone optional if user denied mic or only shares tab audio
      }

      const combined = new MediaStream();
      displayStream.getVideoTracks().forEach((t) => combined.addTrack(t));

      const displayAudio = displayStream.getAudioTracks();
      const micAudio = micStream ? micStream.getAudioTracks() : [];

      if (displayAudio.length > 0 && micAudio.length > 0 && typeof AudioContext !== "undefined") {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const dest = ctx.createMediaStreamDestination();
        ctx.createMediaStreamSource(new MediaStream(displayAudio)).connect(dest);
        ctx.createMediaStreamSource(new MediaStream(micAudio)).connect(dest);
        dest.stream.getAudioTracks().forEach((t) => combined.addTrack(t));
      } else if (micAudio.length > 0) {
        micAudio.forEach((t) => combined.addTrack(t));
      } else if (displayAudio.length > 0) {
        displayAudio.forEach((t) => combined.addTrack(t));
      }

      // Stop automatically if user ends browser screen share toolbar
      const vTrack = displayStream.getVideoTracks()[0];
      if (vTrack) {
        vTrack.onended = () => stopScreenRecording();
      }

      const preferredMime = pickVideoMime();
      const recorderOptions: MediaRecorderOptions = { videoBitsPerSecond: 1_200_000 };
      if (preferredMime) recorderOptions.mimeType = preferredMime;
      const recorder = new MediaRecorder(combined, recorderOptions);

      chunksRef.current = [];
      startTimeRef.current = Date.now();
      setElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        cleanupStreams();
        const duration = Math.max(0.5, (Date.now() - startTimeRef.current) / 1000);
        const realMime = recorder.mimeType || preferredMime || "video/webm";
        const blob = new Blob(chunksRef.current, { type: realMime });
        if (blob.size > maxBytes) {
          setError(`Screen recording exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)} MB limit.`);
          return;
        }
        const ext = extFromVideoMime(realMime);
        const filename = `screen_recording_${Date.now()}.${ext}`;
        setBusy(true);
        try {
          await onCaptured(blob, filename, Number(duration.toFixed(1)));
        } catch (err) {
          setError(err instanceof Error ? err.message : "Screen recording upload failed.");
        } finally {
          setBusy(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start(500);
      setRecording(true);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsedSec(secs);
        if (secs >= maxDurationSec) {
          stopScreenRecording();
        }
      }, 300);
    } catch (err) {
      cleanupStreams();
      setError(
        err instanceof Error
          ? `Screen capture cancelled or failed: ${err.message}`
          : "Could not start screen recording."
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > maxBytes) {
      setError(`Video exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)} MB server limit.`);
      return;
    }
    const detectedDuration = await readVideoDuration(file);
    if (detectedDuration !== undefined && detectedDuration > maxDurationSec + 0.5) {
      setError(
        `Video duration (${detectedDuration.toFixed(1)}s) exceeds the ${formatDurationCap(
          maxDurationSec
        )} limit.`
      );
      return;
    }
    setBusy(true);
    try {
      await onCaptured(
        file,
        file.name,
        detectedDuration !== undefined ? Number(detectedDuration.toFixed(1)) : undefined
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video upload failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card-subtle">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
        {!recording ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={disabled || busy}
            onClick={startScreenRecording}
          >
            <Monitor size={17} />
            {busy ? "Uploading..." : "Record screen + audio"}
          </button>
        ) : (
          <button type="button" className="btn btn-danger" onClick={stopScreenRecording}>
            <Square size={17} />
            Stop ({elapsedSec}s / {maxDurationSec}s)
          </button>
        )}

        <label
          className="btn btn-secondary"
          style={{ cursor: disabled || busy || recording ? "not-allowed" : "pointer" }}
        >
          <Upload size={17} />
          Upload video clip
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
            style={{ display: "none" }}
            disabled={disabled || busy || recording}
            onChange={handleFileChange}
          />
        </label>
      </div>
      <span className="field-hint">
        Max {formatDurationCap(maxDurationSec)} / {Math.round(maxBytes / (1024 * 1024))} MB
        (MP4/WebM/MOV). Captures screen/window plus microphone/tab audio.
      </span>
      {error && (
        <div className="banner banner-error" style={{ marginTop: 10, marginBottom: 0 }}>
          {error}
        </div>
      )}
    </div>
  );
};
