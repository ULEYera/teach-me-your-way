import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Upload } from "lucide-react";

interface AudioRecorderProps {
  maxDurationSec: number;
  maxBytes: number;
  disabled?: boolean;
  label?: string;
  onCaptured: (blob: Blob, filename: string, durationSec: number) => Promise<void> | void;
}

function pickSupportedMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return "";
}

function extFromMime(mime: string): string {
  const base = mime.split(";")[0].trim().toLowerCase();
  if (base === "audio/webm" || base === "video/webm") return "webm";
  if (base === "audio/ogg" || base === "application/ogg") return "ogg";
  if (base === "audio/mp4" || base === "audio/m4a") return "m4a";
  if (base === "audio/wav" || base === "audio/wave" || base === "audio/x-wav") return "wav";
  if (base === "audio/mpeg" || base === "audio/mp3") return "mp3";
  return "webm";
}

export const AudioRecorder: React.FC<AudioRecorderProps> = ({
  maxDurationSec,
  maxBytes,
  disabled,
  label = "Record spoken explanation",
  onCaptured,
}) => {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Browser recording is unavailable here. Use the audio file upload option below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const preferredMime = pickSupportedMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      startTimeRef.current = Date.now();
      setElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const duration = Math.max(0.5, (Date.now() - startTimeRef.current) / 1000);
        const realMime = recorder.mimeType || preferredMime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: realMime });
        if (blob.size > maxBytes) {
          setError(`Recording exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)} MB limit.`);
          return;
        }
        const ext = extFromMime(realMime);
        const filename = `recording_${Date.now()}.${ext}`;
        setBusy(true);
        try {
          await onCaptured(blob, filename, Number(duration.toFixed(1)));
        } catch (err) {
          setError(err instanceof Error ? err.message : "Upload failed.");
        } finally {
          setBusy(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsedSec(secs);
        if (secs >= maxDurationSec) {
          stopRecording();
        }
      }, 300);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Microphone error: ${err.message}. You can upload an audio file instead.`
          : "Could not access microphone."
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > maxBytes) {
      setError(`Audio file exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)} MB server limit.`);
      return;
    }
    setBusy(true);
    try {
      await onCaptured(file, file.name, undefined as unknown as number);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audio upload failed.");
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
            onClick={startRecording}
          >
            <Mic size={17} />
            {busy ? "Uploading..." : label}
          </button>
        ) : (
          <button type="button" className="btn btn-danger" onClick={stopRecording}>
            <Square size={17} />
            Stop ({elapsedSec}s / {maxDurationSec}s)
          </button>
        )}

        <label className="btn btn-secondary" style={{ cursor: disabled || busy ? "not-allowed" : "pointer" }}>
          <Upload size={17} />
          Upload audio file
          <input
            type="file"
            accept="audio/wav,audio/mpeg,audio/mp3,audio/webm,audio/ogg,audio/mp4,.wav,.mp3,.webm,.ogg,.m4a"
            style={{ display: "none" }}
            disabled={disabled || busy || recording}
            onChange={handleFileChange}
          />
        </label>
      </div>
      <span className="field-hint">
        Max {Math.round(maxDurationSec)}s / {Math.round(maxBytes / (1024 * 1024))} MB. Recorded
        browser audio keeps its real MIME format (never relabelled as WAV).
      </span>
      {error && (
        <div className="banner banner-error" style={{ marginTop: 10, marginBottom: 0 }}>
          {error}
        </div>
      )}
    </div>
  );
};
