import { FormEvent, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Image as ImageIcon,
  Link2,
  Loader2,
  Mic,
  Plus,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { api } from "../api";
import { VideoCaptureControl } from "./VideoCaptureControl";
import { VideoClipPlayer } from "./VideoClipPlayer";
import {
  ClarificationItem,
  HealthInfo,
  LessonRecord,
  LessonStep,
  VideoJobRecord,
} from "../types";

interface TeacherStudioProps {
  health: HealthInfo | null;
  onOpenLearnerPreview: (lesson: LessonRecord) => void;
  onAnnounce: (msg: string) => void;
}

type StudioStage = "capture" | "clarify" | "review" | "publish";

function mimeToExt(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes("mp4") || m.includes("m4a")) return "m4a";
  if (m.includes("ogg")) return "ogg";
  if (m.includes("wav")) return "wav";
  if (m.includes("mpeg") || m.includes("mp3")) return "mp3";
  return "webm";
}

function pickRecorderMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return "";
}

export function TeacherStudio({
  health,
  onOpenLearnerPreview,
  onAnnounce,
}: TeacherStudioProps) {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [lessons, setLessons] = useState<LessonRecord[]>([]);
  const [activeLesson, setActiveLesson] = useState<LessonRecord | null>(null);
  const [stage, setStage] = useState<StudioStage>("capture");
  const [busy, setBusy] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [generatingIllustration, setGeneratingIllustration] = useState(false);
  const [startingVideo, setStartingVideo] = useState(false);

  // New lesson form
  const [teacherName, setTeacherName] = useState("");
  const [learnerName, setLearnerName] = useState("");
  const [skillTitle, setSkillTitle] = useState("");
  const [personalIntro, setPersonalIntro] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);

  // Audio recorder state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  // Clarifications draft answers
  const [clarAnswers, setClarAnswers] = useState<Record<string, string>>({});

  // Share consent
  const [publishConsent, setPublishConsent] = useState(false);

  // Veo polling
  const [videoJob, setVideoJob] = useState<VideoJobRecord | null>(null);

  const loadLessons = async () => {
    try {
      const list = await api.listLessons();
      setLessons(list);
      if (activeLesson) {
        const refreshed = list.find((l) => l.id === activeLesson.id);
        if (refreshed) setActiveLesson(refreshed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load lessons.");
    }
  };

  useEffect(() => {
    void loadLessons();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync clarification drafts & share consent when active lesson changes
  useEffect(() => {
    if (!activeLesson) return;
    const nextAnswers: Record<string, string> = {};
    for (const c of activeLesson.clarifications) {
      nextAnswers[c.id] = c.answer_text || "";
    }
    setClarAnswers(nextAnswers);
    setPublishConsent(Boolean(activeLesson.share?.publish_consent));
  }, [activeLesson]);

  // Poll running Veo job durably
  useEffect(() => {
    if (!activeLesson?.video_job) return;
    const vj = activeLesson.video_job;
    if (vj.status !== "queued" && vj.status !== "running") return;

    const id = window.setInterval(async () => {
      try {
        const updated = await api.pollVideoJob(activeLesson.id, vj.job_id);
        setVideoJob(updated);
        if (
          updated.status === "succeeded" ||
          updated.status === "failed" ||
          updated.status === "cancelled"
        ) {
          const refreshed = await api.getLesson(activeLesson.id);
          setActiveLesson(refreshed);
          onAnnounce(`Video generation ${updated.status}.`);
        }
      } catch {
        // Keep polling quietly on transient network hiccups
      }
    }, 5000);

    return () => window.clearInterval(id);
  }, [activeLesson, onAnnounce]);

  const handleCreateLesson = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = await api.createLesson({
        teacher_name: teacherName.trim(),
        learner_name: learnerName.trim(),
        skill_title: skillTitle.trim(),
        personal_intro: personalIntro.trim(),
        consent_given: consentGiven,
      });
      setActiveLesson(created);
      setLessons((prev) => [created, ...prev]);
      setTeacherName("");
      setLearnerName("");
      setSkillTitle("");
      setPersonalIntro("");
      setConsentGiven(false);
      onAnnounce(`Created lesson ${created.skill_title}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create lesson.");
    } finally {
      setBusy(false);
    }
  };

  const startRecording = async () => {
    if (!activeLesson) return;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) window.clearInterval(timerRef.current);
        const realMime = recorder.mimeType || mimeType || "audio/webm";
        const ext = mimeToExt(realMime);
        const duration = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const blob = new Blob(chunksRef.current, { type: realMime });
        setBusy(true);
        try {
          const updated = await api.uploadMedia(
            activeLesson.id,
            "audio",
            blob,
            `recording-${Date.now()}.${ext}`,
            duration
          );
          setActiveLesson(updated);
          setNotice(`Recorded audio saved (${realMime}, ~${duration}s).`);
          onAnnounce("Audio recording uploaded.");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Audio upload failed.");
        } finally {
          setBusy(false);
        }
      };

      recordStartRef.current = Date.now();
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.round((Date.now() - recordStartRef.current) / 1000));
      }, 500);
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
      onAnnounce("Recording started.");
    } catch {
      setError(
        "Microphone access was denied or unavailable. Please use the audio file upload fallback below."
      );
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleFileUpload = async (
    kind: "audio" | "image" | "video",
    files: FileList | null
  ) => {
    if (!activeLesson || !files || files.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      let latest = activeLesson;
      for (const file of Array.from(files)) {
        latest = await api.uploadMedia(activeLesson.id, kind, file, file.name);
      }
      setActiveLesson(latest);
      setNotice(`Uploaded ${files.length} ${kind} file(s).`);
      onAnnounce(`Uploaded ${kind} file.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to upload ${kind}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleCapturedVideo = async (
    blob: Blob,
    filename: string,
    durationSec?: number
  ) => {
    if (!activeLesson) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.uploadMedia(
        activeLesson.id,
        "video",
        blob,
        filename,
        durationSec
      );
      setActiveLesson(updated);
      setNotice(`Recorded demo video saved (${filename}).`);
      onAnnounce("Screen and audio video uploaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload video recording.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    if (!activeLesson) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.deleteMedia(activeLesson.id, assetId);
      setActiveLesson(updated);
      setNotice("Media file removed.");
      onAnnounce("Media file removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove media file.");
    } finally {
      setBusy(false);
    }
  };

  const handleAnalyze = async () => {
    if (!activeLesson) return;
    setBusy(true);
    setAnalyzing(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.analyzeLesson(activeLesson.id);
      setActiveLesson(updated);
      setStage("clarify");
      setNotice("Analysis complete. Review transcript and clarification questions below.");
      onAnnounce("Lesson analysis complete.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setAnalyzing(false);
      setBusy(false);
    }
  };

  const handleAnswerClarification = async (clar: ClarificationItem) => {
    if (!activeLesson) return;
    const text = (clarAnswers[clar.id] ?? "").trim();
    if (!text) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.answerClarification(activeLesson.id, clar.id, text);
      setActiveLesson(updated);
      onAnnounce("Clarification saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save clarification.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveReview = async (markApproved: boolean) => {
    if (!activeLesson) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.reviewLesson(activeLesson.id, {
        transcript: activeLesson.transcript,
        tools: activeLesson.tools,
        steps: activeLesson.steps,
        mark_approved: markApproved,
      });
      setActiveLesson(updated);
      setNotice(markApproved ? "Lesson approved! Ready for visual story map & sharing." : "Draft edits saved.");
      if (markApproved) setStage("publish");
      onAnnounce(markApproved ? "Lesson approved." : "Edits saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save review.");
    } finally {
      setBusy(false);
    }
  };

  const moveStep = (idx: number, delta: -1 | 1) => {
    if (!activeLesson) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= activeLesson.steps.length) return;
    const copy = [...activeLesson.steps];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    const reordered: LessonStep[] = copy.map((s, i) => ({ ...s, order: i + 1 }));
    setActiveLesson({ ...activeLesson, steps: reordered });
    onAnnounce(`Moved step to position ${nextIdx + 1}.`);
  };

  const handleGenerateIllustration = async () => {
    if (!activeLesson) return;
    setBusy(true);
    setGeneratingIllustration(true);
    setError(null);
    try {
      const updated = await api.generateIllustration(activeLesson.id);
      setActiveLesson(updated);
      onAnnounce("Story map illustration generated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Illustration generation failed.");
    } finally {
      setGeneratingIllustration(false);
      setBusy(false);
    }
  };

  const handleApproveIllustration = async () => {
    if (!activeLesson) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.reviewLesson(activeLesson.id, {
        illustration_approved: true,
      });
      setActiveLesson(updated);
      onAnnounce("Illustration approved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve illustration.");
    } finally {
      setBusy(false);
    }
  };

  const handleStartVideo = async () => {
    if (!activeLesson) return;
    setBusy(true);
    setStartingVideo(true);
    setError(null);
    try {
      const key =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `key-${Date.now()}`;
      const job = await api.startVideoJob(activeLesson.id, key);
      setVideoJob(job);
      const refreshed = await api.getLesson(activeLesson.id);
      setActiveLesson(refreshed);
      onAnnounce("Video generation job started.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start video job.");
    } finally {
      setStartingVideo(false);
      setBusy(false);
    }
  };

  const handleCancelVideo = async () => {
    if (!activeLesson?.video_job) return;
    setBusy(true);
    try {
      const job = await api.cancelVideoJob(activeLesson.id, activeLesson.video_job.job_id);
      setVideoJob(job);
      const refreshed = await api.getLesson(activeLesson.id);
      setActiveLesson(refreshed);
      onAnnounce("Video job cancellation requested.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancel failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateShare = async (enabled: boolean) => {
    if (!activeLesson) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.updateShare(activeLesson.id, enabled, publishConsent);
      setActiveLesson(updated);
      onAnnounce(enabled ? "Read-only share link enabled." : "Share link revoked.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update share settings.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLesson = async () => {
    if (!activeLesson) return;
    if (!window.confirm(`Delete "${activeLesson.skill_title}" and its media?`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.deleteLesson(activeLesson.id);
      setLessons((prev) => prev.filter((l) => l.id !== activeLesson.id));
      setActiveLesson(null);
      setNotice(res.disclosure || "Lesson and media deleted.");
      onAnnounce("Lesson deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  };

  const stages: { id: StudioStage; label: string }[] = [
    { id: "capture", label: "1. Capture" },
    { id: "clarify", label: "2. Listen, Look & Clarify" },
    { id: "review", label: "3. Review & Approve" },
    { id: "publish", label: "4. Visuals & Share" },
  ];

  const shareUrl =
    activeLesson?.share?.enabled && activeLesson.share.token
      ? `${window.location.origin}/?share=${encodeURIComponent(activeLesson.share.token)}`
      : null;

  return (
    <div aria-label="Teacher authoring studio">
      {error && (
        <div className="banner banner-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="banner banner-success" role="status" aria-live="polite">
          <CheckCircle2 size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{notice}</span>
        </div>
      )}

      {/* Lesson selector or Create New */}
      <section className="card" aria-labelledby="studio-lessons-heading">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <h2 id="studio-lessons-heading" style={{ margin: 0 }}>
            Your Lessons
          </h2>
          {activeLesson && (
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onOpenLearnerPreview(activeLesson)}
              >
                Preview Learner View
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setActiveLesson(null)}
              >
                <Plus size={16} aria-hidden="true" />
                New Lesson
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={handleDeleteLesson}
                aria-label={`Delete lesson ${activeLesson.skill_title}`}
              >
                <Trash2 size={16} aria-hidden="true" />
                Delete Lesson
              </button>
            </div>
          )}
        </div>

        {lessons.length > 0 && (
          <div className="btn-row" style={{ marginTop: 14 }}>
            {lessons.map((l) => (
              <button
                key={l.id}
                type="button"
                className={`pill-btn ${activeLesson?.id === l.id ? "active" : ""}`}
                onClick={() => {
                  setActiveLesson(l);
                  setStage("capture");
                }}
              >
                {l.skill_title} ({l.status})
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Create Lesson Form when none selected */}
      {!activeLesson ? (
        <section className="card" aria-labelledby="new-lesson-heading">
          <h2 id="new-lesson-heading">Start a New Lesson</h2>
          <p className="field-hint" style={{ marginTop: 0, marginBottom: 18 }}>
            Please use only consenting adult participants. Do not upload confidential workplace
            material or other people&apos;s identifiable media without permission.
          </p>

          <form onSubmit={handleCreateLesson}>
            <div className="grid-2">
              <div className="field-group">
                <label htmlFor="teacher-name" className="field-label">
                  Teacher display name
                </label>
                <input
                  id="teacher-name"
                  className="input"
                  required
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  placeholder="e.g. Uncle Tan"
                />
              </div>

              <div className="field-group">
                <label htmlFor="learner-name" className="field-label">
                  Learner display name
                </label>
                <input
                  id="learner-name"
                  className="input"
                  required
                  value={learnerName}
                  onChange={(e) => setLearnerName(e.target.value)}
                  placeholder="e.g. Mei Ling"
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="skill-title" className="field-label">
                Skill title
              </label>
              <input
                id="skill-title"
                className="input"
                required
                minLength={2}
                value={skillTitle}
                onChange={(e) => setSkillTitle(e.target.value)}
                placeholder="e.g. Hand-stitched keepsake fabric pouch"
              />
            </div>

            <div className="field-group">
              <label htmlFor="personal-intro" className="field-label">
                Personal note to the learner (optional)
              </label>
              <textarea
                id="personal-intro"
                className="textarea"
                value={personalIntro}
                onChange={(e) => setPersonalIntro(e.target.value)}
                placeholder="Why this craft matters or what to keep in mind before starting..."
              />
            </div>

            <div className="field-group">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  required
                />
                <span>
                  <strong>Explicit consent:</strong> I consent to sending my uploaded audio,
                  photos, or short video to Google&apos;s models for transcription, analysis, and
                  lesson illustration.{" "}
                  {health?.data_processing_notice ||
                    "Media may be processed in supported Google model regions."}
                </span>
              </label>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || !consentGiven || !teacherName.trim() || !learnerName.trim() || !skillTitle.trim()}
            >
              {busy ? "Creating..." : "Create Lesson & Continue to Capture"}
            </button>
          </form>
        </section>
      ) : (
        <div>
          {/* 4-stage accessible stepper */}
          <nav aria-label="Lesson authoring stages">
            <ul className="stepper-list">
              {stages.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    className={`pill-btn ${stage === s.id ? "active" : ""}`}
                    aria-current={stage === s.id ? "step" : undefined}
                    onClick={() => setStage(s.id)}
                  >
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {/* STAGE 1: CAPTURE */}
          {stage === "capture" && (
            <section className="card" aria-labelledby="stage-capture-heading">
              <h2 id="stage-capture-heading">1. Capture Your Explanation &amp; Tools</h2>
              <p className="field-hint" style={{ marginTop: 0, marginBottom: 16 }}>
                Record your voice explaining how you do it, or upload an audio file. Add photos
                (and optionally one short clip) of your tools and hands at work.
              </p>

              <div className="grid-2">
                <div className="card-subtle">
                  <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Mic size={18} aria-hidden="true" />
                    Voice Recording
                  </h3>
                  <div className="btn-row">
                    {!recording ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy}
                        onClick={startRecording}
                      >
                        <Mic size={16} aria-hidden="true" />
                        Start Recording
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={stopRecording}
                      >
                        <Square size={16} aria-hidden="true" />
                        Stop ({recordSeconds}s)
                      </button>
                    )}
                  </div>

                  <div className="field-group" style={{ marginTop: 14, marginBottom: 0 }}>
                    <label htmlFor="audio-upload" className="field-label">
                      Or upload an audio file
                    </label>
                    <input
                      id="audio-upload"
                      type="file"
                      accept="audio/*"
                      disabled={busy}
                      onChange={(e) => void handleFileUpload("audio", e.target.files)}
                    />
                  </div>
                  <p className="field-hint">
                    Attached audio files: {activeLesson.audio_assets.length}
                  </p>
                  {activeLesson.audio_assets.length > 0 && (
                    <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0" }}>
                      {activeLesson.audio_assets.map((a) => (
                        <li
                          key={a.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                            marginBottom: 6,
                          }}
                        >
                          <span style={{ fontSize: "0.85rem", wordBreak: "break-all" }}>
                            {a.filename}
                          </span>
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={busy}
                            aria-label={`Remove ${a.filename}`}
                            onClick={() => void handleDeleteAsset(a.id)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="card-subtle">
                  <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Upload size={18} aria-hidden="true" />
                    Photos &amp; Screen/Video Capture
                  </h3>
                  <div className="field-group">
                    <label htmlFor="photo-upload" className="field-label">
                      Upload photos (tools, materials, steps)
                    </label>
                    <input
                      id="photo-upload"
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={busy}
                      onChange={(e) => void handleFileUpload("image", e.target.files)}
                    />
                  </div>

                  <VideoCaptureControl
                    maxDurationSec={health?.limits.max_video_duration_sec ?? 120}
                    maxBytes={health?.limits.max_video_bytes ?? 52428800}
                    disabled={busy}
                    onCaptured={handleCapturedVideo}
                  />

                  <p className="field-hint">
                    Attached visual files: {activeLesson.visual_assets.length}
                  </p>
                  {activeLesson.visual_assets.length > 0 && (
                    <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0" }}>
                      {activeLesson.visual_assets.map((v) => (
                        <li
                          key={v.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                            marginBottom: 6,
                          }}
                        >
                          <span style={{ fontSize: "0.85rem", wordBreak: "break-all" }}>
                            {v.filename} ({v.kind})
                          </span>
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={busy}
                            aria-label={`Remove ${v.filename}`}
                            onClick={() => void handleDeleteAsset(v.id)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {analyzing && (
                <div className="loading-panel" role="status" aria-live="polite">
                  <div className="loading-panel-row">
                    <Loader2 size={18} className="spin" aria-hidden="true" />
                    <span>Listening to your recording, inspecting visuals, and structuring steps…</span>
                  </div>
                  <div className="loading-progress-bar" aria-hidden="true">
                    <div className="loading-progress-fill" />
                  </div>
                </div>
              )}

              <div className="step-nav-bar">
                <span className="field-hint" style={{ margin: 0 }}>
                  Analysis attempts used: {activeLesson.provenance.analysis_attempts}
                </span>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={
                    busy ||
                    (activeLesson.audio_assets.length === 0 &&
                      activeLesson.visual_assets.length === 0)
                  }
                  onClick={handleAnalyze}
                >
                  {analyzing ? (
                    <>
                      <Loader2 size={16} className="spin" aria-hidden="true" />
                      Analyzing with Gemini...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} aria-hidden="true" />
                      Listen &amp; Look with Gemini
                    </>
                  )}
                </button>
              </div>
            </section>
          )}

          {/* STAGE 2: LISTEN, LOOK & CLARIFY */}
          {stage === "clarify" && (
            <section className="card" aria-labelledby="stage-clarify-heading">
              <h2 id="stage-clarify-heading">2. Listen, Look &amp; Clarify</h2>
              <p className="field-hint" style={{ marginTop: 0 }}>
                {activeLesson.transcript.timestamp_disclaimer}
              </p>

              <div className="field-group">
                <label htmlFor="transcript-original" className="field-label">
                  Transcript (preserving your phrasing)
                </label>
                <textarea
                  id="transcript-original"
                  className="textarea"
                  value={activeLesson.transcript.original_text}
                  onChange={(e) =>
                    setActiveLesson({
                      ...activeLesson,
                      transcript: {
                        ...activeLesson.transcript,
                        original_text: e.target.value,
                      },
                    })
                  }
                />
              </div>

              <div className="field-group">
                <label htmlFor="transcript-translation" className="field-label">
                  Optional editable translation
                </label>
                <textarea
                  id="transcript-translation"
                  className="textarea"
                  value={activeLesson.transcript.translation_text}
                  onChange={(e) =>
                    setActiveLesson({
                      ...activeLesson,
                      transcript: {
                        ...activeLesson.transcript,
                        translation_text: e.target.value,
                      },
                    })
                  }
                />
              </div>

              {activeLesson.transcript.segments.some((s) => s.unclear_phrases.length > 0) && (
                <div className="banner banner-warn" role="note">
                  <div>
                    <strong>Unclear phrases flagged for review:</strong>{" "}
                    {activeLesson.transcript.segments.flatMap((s) =>
                      s.unclear_phrases.map((p, i) => (
                        <span key={`${s.id}-${i}`} className="unclear-chip" style={{ marginRight: 6 }}>
                          {p}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Transcript segments paired with clipped video segments */}
              {(() => {
                const lessonVideos = activeLesson.visual_assets.filter((v) => v.kind === "video");
                if (activeLesson.transcript.segments.length === 0 && lessonVideos.length === 0) {
                  return null;
                }
                return (
                  <div style={{ marginTop: 18, marginBottom: 20 }}>
                    <h3>Transcript Segments &amp; Video Clips</h3>
                    {activeLesson.transcript.segments.length === 0 ? (
                      lessonVideos.map((vid) => (
                        <div key={vid.id} style={{ marginBottom: 12 }}>
                          <VideoClipPlayer
                            src={api.mediaUrl(activeLesson.id, vid.id)}
                            label={vid.filename}
                          />
                        </div>
                      ))
                    ) : (
                      activeLesson.transcript.segments.map((seg, sIdx) => {
                        const segVideos =
                          seg.visual_asset_ids && seg.visual_asset_ids.length > 0
                            ? lessonVideos.filter((v) => seg.visual_asset_ids!.includes(v.id))
                            : lessonVideos;
                        return (
                          <div key={seg.id} className="card-subtle" style={{ marginBottom: 14 }}>
                            <div className="grid-2" style={{ alignItems: "start" }}>
                              <div>
                                <div className="btn-row" style={{ marginBottom: 8 }}>
                                  <span className="badge mono">Segment {sIdx + 1}</span>
                                  <span
                                    className={`badge ${
                                      seg.origin === "author" ? "badge-author" : "badge-ai"
                                    }`}
                                  >
                                    {seg.origin === "author" ? "Author edited" : "Model proposed"}
                                  </span>
                                </div>
                                <div className="field-group" style={{ marginBottom: 10 }}>
                                  <label htmlFor={`seg-text-${seg.id}`} className="field-label">
                                    Segment text
                                  </label>
                                  <textarea
                                    id={`seg-text-${seg.id}`}
                                    className="textarea"
                                    style={{ minHeight: 72 }}
                                    value={seg.text}
                                    onChange={(e) => {
                                      const next = [...activeLesson.transcript.segments];
                                      next[sIdx] = { ...seg, text: e.target.value, origin: "author" };
                                      setActiveLesson({
                                        ...activeLesson,
                                        transcript: { ...activeLesson.transcript, segments: next },
                                      });
                                    }}
                                  />
                                </div>
                                <div className="grid-2">
                                  <div className="field-group" style={{ marginBottom: 0 }}>
                                    <label htmlFor={`seg-start-${seg.id}`} className="field-label">
                                      Clip start (sec)
                                    </label>
                                    <input
                                      id={`seg-start-${seg.id}`}
                                      type="number"
                                      step="0.5"
                                      min={0}
                                      className="input"
                                      value={seg.start_sec ?? ""}
                                      onChange={(e) => {
                                        const next = [...activeLesson.transcript.segments];
                                        next[sIdx] = {
                                          ...seg,
                                          start_sec:
                                            e.target.value === "" ? null : Number(e.target.value),
                                          origin: "author",
                                        };
                                        setActiveLesson({
                                          ...activeLesson,
                                          transcript: { ...activeLesson.transcript, segments: next },
                                        });
                                      }}
                                    />
                                  </div>
                                  <div className="field-group" style={{ marginBottom: 0 }}>
                                    <label htmlFor={`seg-end-${seg.id}`} className="field-label">
                                      Clip end (sec)
                                    </label>
                                    <input
                                      id={`seg-end-${seg.id}`}
                                      type="number"
                                      step="0.5"
                                      min={0}
                                      className="input"
                                      value={seg.end_sec ?? ""}
                                      onChange={(e) => {
                                        const next = [...activeLesson.transcript.segments];
                                        next[sIdx] = {
                                          ...seg,
                                          end_sec:
                                            e.target.value === "" ? null : Number(e.target.value),
                                          origin: "author",
                                        };
                                        setActiveLesson({
                                          ...activeLesson,
                                          transcript: { ...activeLesson.transcript, segments: next },
                                        });
                                      }}
                                    />
                                  </div>
                                </div>
                              </div>

                              {segVideos.length > 0 && (
                                <div>
                                  {segVideos.map((vid) => (
                                    <VideoClipPlayer
                                      key={vid.id}
                                      src={api.mediaUrl(activeLesson.id, vid.id)}
                                      startSec={seg.start_sec}
                                      endSec={seg.end_sec}
                                      label={vid.filename}
                                      crop={seg.video_crop}
                                      onCropChange={(nextCrop) => {
                                        const nextSegments = [...activeLesson.transcript.segments];
                                        nextSegments[sIdx] = {
                                          ...seg,
                                          video_crop: nextCrop,
                                          origin: "author",
                                        };
                                        const nextSteps = activeLesson.steps.map((st) =>
                                          st.source_ids.includes(seg.id)
                                            ? { ...st, video_crop: nextCrop }
                                            : st
                                        );
                                        setActiveLesson({
                                          ...activeLesson,
                                          transcript: {
                                            ...activeLesson.transcript,
                                            segments: nextSegments,
                                          },
                                          steps: nextSteps,
                                        });
                                      }}
                                      captionText={seg.text}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })()}

              <h3>High-value clarification questions</h3>
              {activeLesson.clarifications.length === 0 ? (
                <p style={{ color: "var(--muted-ink)" }}>
                  No open clarification questions. Proceed to Review &amp; Approve.
                </p>
              ) : (
                activeLesson.clarifications.map((c) => {
                  const lessonVideos = activeLesson.visual_assets.filter((v) => v.kind === "video");
                  const clarVideos =
                    c.visual_asset_ids.length > 0
                      ? lessonVideos.filter((v) => c.visual_asset_ids.includes(v.id))
                      : lessonVideos;
                  return (
                    <div key={c.id} className="card-subtle" style={{ marginBottom: 14 }}>
                      <div className="btn-row" style={{ marginBottom: 6 }}>
                        <span
                          className={`badge ${
                            c.status === "answered" ? "badge-author" : "badge-warn"
                          }`}
                        >
                          {c.status}
                        </span>
                        {c.evidence_quote && (
                          <span className="field-hint" style={{ margin: 0 }}>
                            Quote: &ldquo;{c.evidence_quote}&rdquo;
                          </span>
                        )}
                      </div>
                      <p style={{ fontWeight: 600, marginTop: 4 }}>{c.question}</p>

                      {clarVideos.length > 0 && (
                        <div style={{ marginBottom: 12 }}>
                          {clarVideos.map((vid) => (
                            <VideoClipPlayer
                              key={vid.id}
                              src={api.mediaUrl(activeLesson.id, vid.id)}
                              startSec={c.start_sec}
                              endSec={c.end_sec}
                              label={`Clip for quote (${vid.filename})`}
                              captionText={c.evidence_quote || c.question}
                            />
                          ))}
                        </div>
                      )}

                      <div className="field-group">
                        <label htmlFor={`clar-${c.id}`} className="field-label">
                          Your clarification
                        </label>
                        <textarea
                          id={`clar-${c.id}`}
                          className="textarea"
                          value={clarAnswers[c.id] ?? ""}
                          onChange={(e) =>
                            setClarAnswers((prev) => ({ ...prev, [c.id]: e.target.value }))
                          }
                        />
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy || !(clarAnswers[c.id] ?? "").trim()}
                        onClick={() => handleAnswerClarification(c)}
                      >
                        Save Clarification
                      </button>
                    </div>
                  );
                })
              )}

              <div className="step-nav-bar">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => handleSaveReview(false)}
                >
                  Save Transcript Edits
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setStage("review")}
                >
                  Continue to Review &amp; Approve
                </button>
              </div>
            </section>
          )}

          {/* STAGE 3: REVIEW & APPROVE */}
          {stage === "review" && (
            <section className="card" aria-labelledby="stage-review-heading">
              <h2 id="stage-review-heading">3. Review &amp; Approve Lesson</h2>
              <p className="field-hint" style={{ marginTop: 0 }}>
                Nothing becomes a published lesson until you approve it. Confirm uncertain visual
                links and reorder steps using the accessible Move Up / Move Down buttons.
              </p>

              {activeLesson.steps.map((step, idx) => (
                <div key={step.id} className="card-subtle" style={{ marginBottom: 14 }}>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      marginBottom: 10,
                    }}
                  >
                    <div className="btn-row">
                      <span
                        className={`badge ${
                          step.origin === "author" ? "badge-author" : "badge-ai"
                        }`}
                      >
                        {step.origin === "author"
                          ? "Author wording"
                          : "AI-suggested wording"}
                      </span>
                      {step.link_confidence === "needs_confirmation" && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => {
                            const updated = activeLesson.steps.map((s) =>
                              s.id === step.id
                                ? { ...s, link_confidence: "confirmed" as const }
                                : s
                            );
                            setActiveLesson({ ...activeLesson, steps: updated });
                          }}
                        >
                          Confirm visual link
                        </button>
                      )}
                    </div>

                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={idx === 0}
                        aria-label={`Move step ${idx + 1} up`}
                        onClick={() => moveStep(idx, -1)}
                      >
                        <ArrowUp size={16} aria-hidden="true" />
                        Up
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={idx === activeLesson.steps.length - 1}
                        aria-label={`Move step ${idx + 1} down`}
                        onClick={() => moveStep(idx, 1)}
                      >
                        <ArrowDown size={16} aria-hidden="true" />
                        Down
                      </button>
                    </div>
                  </div>

                  <div className="field-group">
                    <label htmlFor={`step-title-${step.id}`} className="field-label">
                      Step {step.order} title
                    </label>
                    <input
                      id={`step-title-${step.id}`}
                      className="input"
                      value={step.title}
                      onChange={(e) => {
                        const updated = activeLesson.steps.map((s) =>
                          s.id === step.id
                            ? { ...s, title: e.target.value, origin: "author" as const }
                            : s
                        );
                        setActiveLesson({ ...activeLesson, steps: updated });
                      }}
                    />
                  </div>

                  <div className="field-group">
                    <label htmlFor={`step-exp-${step.id}`} className="field-label">
                      Explanation
                    </label>
                    <textarea
                      id={`step-exp-${step.id}`}
                      className="textarea"
                      value={step.explanation}
                      onChange={(e) => {
                        const updated = activeLesson.steps.map((s) =>
                          s.id === step.id
                            ? { ...s, explanation: e.target.value, origin: "author" as const }
                            : s
                        );
                        setActiveLesson({ ...activeLesson, steps: updated });
                      }}
                    />
                  </div>

                  <div className="field-group">
                    <label htmlFor={`step-tip-${step.id}`} className="field-label">
                      Practical tip
                    </label>
                    <input
                      id={`step-tip-${step.id}`}
                      className="input"
                      value={step.practical_tip}
                      onChange={(e) => {
                        const updated = activeLesson.steps.map((s) =>
                          s.id === step.id
                            ? { ...s, practical_tip: e.target.value, origin: "author" as const }
                            : s
                        );
                        setActiveLesson({ ...activeLesson, steps: updated });
                      }}
                    />
                  </div>

                  {(() => {
                    const sourceVisuals = activeLesson.visual_assets.filter(
                      (v) => v.kind === "image" || v.kind === "video"
                    );
                    const lessonVideos = activeLesson.visual_assets.filter((v) => v.kind === "video");
                    const stepVideos =
                      step.visual_asset_ids.length > 0
                        ? lessonVideos.filter((v) => step.visual_asset_ids.includes(v.id))
                        : lessonVideos;
                    const stepPhotos = activeLesson.visual_assets.filter(
                      (v) => v.kind === "image" && step.visual_asset_ids.includes(v.id)
                    );

                    return (
                      <div style={{ marginTop: 14 }}>
                        <div className="grid-2" style={{ marginBottom: 12 }}>
                          <div className="field-group" style={{ marginBottom: 0 }}>
                            <label htmlFor={`step-start-${step.id}`} className="field-label">
                              Clip start (sec)
                            </label>
                            <input
                              id={`step-start-${step.id}`}
                              type="number"
                              step="0.5"
                              min={0}
                              className="input"
                              value={step.start_sec ?? ""}
                              onChange={(e) => {
                                const val =
                                  e.target.value === "" ? null : Number(e.target.value);
                                const updated = activeLesson.steps.map((s) =>
                                  s.id === step.id ? { ...s, start_sec: val } : s
                                );
                                setActiveLesson({ ...activeLesson, steps: updated });
                              }}
                            />
                          </div>
                          <div className="field-group" style={{ marginBottom: 0 }}>
                            <label htmlFor={`step-end-${step.id}`} className="field-label">
                              Clip end (sec)
                            </label>
                            <input
                              id={`step-end-${step.id}`}
                              type="number"
                              step="0.5"
                              min={0}
                              className="input"
                              value={step.end_sec ?? ""}
                              onChange={(e) => {
                                const val =
                                  e.target.value === "" ? null : Number(e.target.value);
                                const updated = activeLesson.steps.map((s) =>
                                  s.id === step.id ? { ...s, end_sec: val } : s
                                );
                                setActiveLesson({ ...activeLesson, steps: updated });
                              }}
                            />
                          </div>
                          <div className="field-group" style={{ marginBottom: 0 }}>
                            <label htmlFor={`step-zoom-${step.id}`} className="field-label">
                              Focus zoom
                            </label>
                            <select
                              id={`step-zoom-${step.id}`}
                              className="select"
                              value={String(step.video_zoom ?? 1)}
                              onChange={(e) => {
                                const z = Number(e.target.value);
                                const updated = activeLesson.steps.map((s) =>
                                  s.id === step.id ? { ...s, video_zoom: z } : s
                                );
                                setActiveLesson({ ...activeLesson, steps: updated });
                              }}
                            >
                              <option value="1">1.0× Full frame</option>
                              <option value="1.25">1.25× Close-up</option>
                              <option value="1.5">1.5× Tight focus</option>
                            </select>
                          </div>
                          <div className="field-group" style={{ marginBottom: 0, display: "flex", alignItems: "flex-end" }}>
                            <label className="checkbox-row" style={{ width: "100%", padding: "9px 10px" }}>
                              <input
                                type="checkbox"
                                checked={Boolean(step.video_muted)}
                                onChange={(e) => {
                                  const updated = activeLesson.steps.map((s) =>
                                    s.id === step.id ? { ...s, video_muted: e.target.checked } : s
                                  );
                                  setActiveLesson({ ...activeLesson, steps: updated });
                                }}
                              />
                              <span style={{ fontSize: "0.84rem" }}>Mute clip</span>
                            </label>
                          </div>
                        </div>

                        {stepVideos.length > 0 && (
                          <div style={{ marginBottom: 12 }}>
                            {stepVideos.map((vid) => (
                              <VideoClipPlayer
                                key={vid.id}
                                src={api.mediaUrl(activeLesson.id, vid.id)}
                                startSec={step.start_sec}
                                endSec={step.end_sec}
                                zoom={step.video_zoom}
                                crop={step.video_crop}
                                onCropChange={(nextCrop) => {
                                  const updated = activeLesson.steps.map((s) =>
                                    s.id === step.id ? { ...s, video_crop: nextCrop } : s
                                  );
                                  setActiveLesson({ ...activeLesson, steps: updated });
                                }}
                                mutedByDefault={Boolean(step.video_muted)}
                                label={`Step ${step.order} clip (${vid.filename})`}
                                captionText={step.explanation}
                                captionCues={activeLesson.transcript.segments}
                              />
                            ))}
                          </div>
                        )}

                        {stepPhotos.length > 0 && (
                          <div className="grid-2" style={{ marginBottom: 12 }}>
                            {stepPhotos.map((img) => (
                              <figure key={img.id} style={{ margin: 0 }}>
                                <img
                                  src={api.mediaUrl(activeLesson.id, img.id)}
                                  alt={img.caption || img.filename}
                                  className="media-thumb"
                                  style={{ maxHeight: 180 }}
                                />
                                <figcaption className="field-hint">{img.filename}</figcaption>
                              </figure>
                            ))}
                          </div>
                        )}

                        {sourceVisuals.length > 0 && (
                          <div>
                            <span className="field-label">Linked source photos / video</span>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                              {sourceVisuals.map((v) => {
                                const checked = step.visual_asset_ids.includes(v.id);
                                return (
                                  <label
                                    key={v.id}
                                    style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        const vids = e.target.checked
                                          ? [...step.visual_asset_ids, v.id]
                                          : step.visual_asset_ids.filter((id) => id !== v.id);
                                        const updated = activeLesson.steps.map((s) =>
                                          s.id === step.id
                                            ? {
                                                ...s,
                                                visual_asset_ids: vids,
                                                link_confidence: "author_linked" as const,
                                              }
                                            : s
                                        );
                                        setActiveLesson({ ...activeLesson, steps: updated });
                                      }}
                                    />
                                    <span style={{ fontSize: "0.88rem" }}>
                                      {v.filename} ({v.kind})
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ))}

              <div className="step-nav-bar">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => handleSaveReview(false)}
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || activeLesson.steps.length === 0}
                  onClick={() => handleSaveReview(true)}
                >
                  <CheckCircle2 size={16} aria-hidden="true" />
                  Approve Lesson
                </button>
              </div>
            </section>
          )}

          {/* STAGE 4: VISUALS & SHARE */}
          {stage === "publish" && (
            <section className="card" aria-labelledby="stage-publish-heading">
              <h2 id="stage-publish-heading">4. Story Map, Motion &amp; Sharing</h2>

              {(activeLesson.illustration.stale || activeLesson.video_job?.stale) && (
                <div className="banner banner-warn" role="alert">
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>
                    Source material was edited after generation. Regenerate derived visuals so
                    they match your latest approved lesson.
                  </span>
                </div>
              )}

              <div className="grid-2">
                <div className="card-subtle">
                  <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <ImageIcon size={18} aria-hidden="true" />
                    Illustrated Story Map
                  </h3>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || activeLesson.status !== "approved"}
                    onClick={handleGenerateIllustration}
                  >
                    {generatingIllustration ? (
                      <>
                        <Loader2 size={16} className="spin" aria-hidden="true" />
                        Generating Story Map...
                      </>
                    ) : (
                      "Generate Story Map Illustration"
                    )}
                  </button>
                  {generatingIllustration && (
                    <div className="loading-panel" role="status" aria-live="polite">
                      <div className="loading-panel-row">
                        <Loader2 size={18} className="spin" aria-hidden="true" />
                        <span>Drawing workshop story map illustration…</span>
                      </div>
                      <div className="loading-progress-bar" aria-hidden="true">
                        <div className="loading-progress-fill" />
                      </div>
                    </div>
                  )}
                  {activeLesson.status !== "approved" && (
                    <p className="field-hint">Approve the lesson in Stage 3 first.</p>
                  )}

                  {activeLesson.illustration.status === "succeeded" &&
                    activeLesson.illustration.asset_id && (
                      <div style={{ marginTop: 14 }}>
                        <img
                          src={api.mediaUrl(
                            activeLesson.id,
                            activeLesson.illustration.asset_id
                          )}
                          alt={`Generated story map for ${activeLesson.skill_title}`}
                          className="media-thumb"
                        />
                        <ul className="label-chips">
                          {activeLesson.illustration.html_labels.map((lbl, i) => (
                            <li key={i} className="badge">
                              {lbl}
                            </li>
                          ))}
                        </ul>
                        {!activeLesson.illustration.approved_by_teacher && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ marginTop: 10 }}
                            onClick={handleApproveIllustration}
                          >
                            Approve Illustration
                          </button>
                        )}
                      </div>
                    )}

                  {(activeLesson.illustration.status === "failed" ||
                    activeLesson.illustration.status === "blocked") && (
                    <div className="banner banner-error" role="alert" style={{ marginTop: 12 }}>
                      {activeLesson.illustration.error_message ||
                        "Illustration generation failed."}
                    </div>
                  )}
                </div>

                <div className="card-subtle">
                  <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Video size={18} aria-hidden="true" />
                    AI-Generated Illustration in Motion
                  </h3>
                  {(() => {
                    const currentJob = videoJob || activeLesson.video_job;
                    const videoRunning =
                      startingVideo ||
                      currentJob?.status === "queued" ||
                      currentJob?.status === "running";
                    const illustrationReady =
                      activeLesson.illustration.status === "succeeded" &&
                      !activeLesson.illustration.stale &&
                      activeLesson.illustration.approved_by_teacher;
                    const videoDisabled =
                      busy ||
                      videoRunning ||
                      activeLesson.status !== "approved" ||
                      !illustrationReady;
                    return (
                      <>
                        <div className="btn-row">
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={videoDisabled}
                            onClick={handleStartVideo}
                          >
                            {videoRunning ? (
                              <>
                                <Loader2 size={16} className="spin" aria-hidden="true" />
                                {startingVideo
                                  ? "Starting Motion Clip..."
                                  : "Generating Motion Clip..."}
                              </>
                            ) : (
                              "Generate Short Invitation Clip"
                            )}
                          </button>
                          {activeLesson.video_job &&
                            (activeLesson.video_job.status === "queued" ||
                              activeLesson.video_job.status === "running") && (
                              <button
                                type="button"
                                className="btn btn-danger"
                                onClick={handleCancelVideo}
                              >
                                Cancel Job
                              </button>
                            )}
                        </div>

                        {activeLesson.status !== "approved" ? (
                          <p className="field-hint">Approve the lesson in Stage 3 first.</p>
                        ) : activeLesson.illustration.status !== "succeeded" ||
                          activeLesson.illustration.stale ? (
                          <p className="field-hint">
                            Generate and approve the Story Map Illustration first.
                          </p>
                        ) : !activeLesson.illustration.approved_by_teacher ? (
                          <p className="field-hint">
                            Click &ldquo;Approve Illustration&rdquo; before generating the motion
                            clip.
                          </p>
                        ) : null}

                        {videoRunning && (
                          <div className="loading-panel" role="status" aria-live="polite">
                            <div className="loading-panel-row">
                              <Loader2 size={18} className="spin" aria-hidden="true" />
                              <span>
                                Generating AI illustration in motion… This usually takes 20–40
                                seconds.
                              </span>
                            </div>
                            <div className="loading-progress-bar" aria-hidden="true">
                              <div className="loading-progress-fill" />
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {(videoJob || activeLesson.video_job) && (
                    <div style={{ marginTop: 14 }} role="status" aria-live="polite">
                      <p>
                        Status:{" "}
                        <strong>
                          {(videoJob || activeLesson.video_job)?.status}
                        </strong>
                      </p>
                      {(videoJob || activeLesson.video_job)?.cancel_disclosed_note && (
                        <p className="field-hint">
                          {(videoJob || activeLesson.video_job)?.cancel_disclosed_note}
                        </p>
                      )}
                      {activeLesson.video_job?.status === "succeeded" &&
                        activeLesson.video_job.asset_id && (
                          <video
                            controls
                            muted
                            playsInline
                            className="media-thumb"
                            src={api.mediaUrl(
                              activeLesson.id,
                              activeLesson.video_job.asset_id
                            )}
                          />
                        )}
                      {activeLesson.video_job?.status === "failed" && (
                        <div className="banner banner-error" role="alert">
                          {activeLesson.video_job.error_message}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Share & Delete */}
              <div className="card-subtle" style={{ marginTop: 18 }}>
                <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Share2 size={18} aria-hidden="true" />
                  Read-Only Sharing &amp; Deletion
                </h3>
                <label className="checkbox-row" style={{ marginBottom: 12 }}>
                  <input
                    type="checkbox"
                    checked={publishConsent}
                    onChange={(e) => setPublishConsent(e.target.checked)}
                  />
                  <span>
                    I explicitly consent to publishing a revocable, read-only link for my
                    learner.
                  </span>
                </label>

                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || !publishConsent}
                    onClick={() => handleUpdateShare(true)}
                  >
                    <Link2 size={16} aria-hidden="true" />
                    Enable Share Link
                  </button>
                  {activeLesson.share?.enabled && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busy}
                      onClick={() => handleUpdateShare(false)}
                    >
                      Revoke Share Link
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={busy}
                    onClick={handleDeleteLesson}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    Delete Lesson &amp; Media
                  </button>
                </div>

                {shareUrl && (
                  <p style={{ marginTop: 12, wordBreak: "break-all" }}>
                    <strong>Share URL:</strong>{" "}
                    <a href={shareUrl}>{shareUrl}</a>
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
