import React, { useEffect, useState } from "react";
import {
  Check,
  Eye,
  Film,
  Image as ImageIcon,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { api } from "../api";
import { HealthInfo, LessonRecord, VideoJobRecord } from "../types";
import { AudioRecorder } from "./AudioRecorder";
import { LearnerView } from "./LearnerView";
import { VideoCaptureControl } from "./VideoCaptureControl";

interface AuthorStudioProps {
  health: HealthInfo | null;
}

type StudioTab = "capture" | "clarify" | "review" | "learner";

function getOrCreateIdempotencyKey(lessonId: string, sourceVersion: number): string {
  const storageKey = `tmyw_veo_idem_${lessonId}_v${sourceVersion}`;
  let existing = window.localStorage.getItem(storageKey);
  if (!existing) {
    existing = `veo-${lessonId.slice(0, 8)}-v${sourceVersion}-${Date.now()}`;
    window.localStorage.setItem(storageKey, existing);
  }
  return existing;
}

export const AuthorStudio: React.FC<AuthorStudioProps> = ({ health }) => {
  const [lessons, setLessons] = useState<LessonRecord[]>([]);
  const [activeLesson, setActiveLesson] = useState<LessonRecord | null>(null);
  const [tab, setTab] = useState<StudioTab>("capture");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "info" | "error" | "success"; text: string } | null>(
    null
  );

  // Create form
  const [teacherName, setTeacherName] = useState("");
  const [learnerName, setLearnerName] = useState("");
  const [skillTitle, setSkillTitle] = useState("");
  const [personalIntro, setPersonalIntro] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);

  // Clarification answers state
  const [clarAnswers, setClarAnswers] = useState<Record<string, string>>({});

  // Share consent
  const [publishConsent, setPublishConsent] = useState(false);

  const limits = health?.limits;
  const maxAudioBytes = limits?.max_audio_bytes ?? 15 * 1024 * 1024;
  const maxAudioSec = limits?.max_audio_duration_sec ?? 180;
  const maxImageBytes = limits?.max_image_bytes ?? 8 * 1024 * 1024;
  const maxImages = limits?.max_images_per_lesson ?? 6;
  const maxVideoBytes = limits?.max_video_bytes ?? 25 * 1024 * 1024;
  const maxVideoSec = limits?.max_video_duration_sec ?? 45;

  const loadLessons = async () => {
    try {
      const list = await api.listLessons();
      setLessons(list);
      if (!activeLesson && list.length > 0) {
        setActiveLesson(list[0]);
      }
    } catch (err) {
      setMessage({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to load lessons.",
      });
    }
  };

  useEffect(() => {
    loadLessons();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll running/queued Veo job automatically (survives page refresh)
  useEffect(() => {
    const job = activeLesson?.video_job;
    if (!activeLesson || !job) return;
    if (job.status !== "queued" && job.status !== "running") return;

    const timer = window.setInterval(async () => {
      try {
        const updatedJob: VideoJobRecord = await api.pollVideoJob(activeLesson.id, job.job_id);
        if (
          updatedJob.status !== job.status ||
          updatedJob.asset_id !== job.asset_id ||
          updatedJob.error_message !== job.error_message
        ) {
          const fresh = await api.getLesson(activeLesson.id);
          setActiveLesson(fresh);
        }
      } catch {
        // transient poll error; keep polling
      }
    }, 6000);
    return () => window.clearInterval(timer);
  }, [activeLesson]);

  const refreshLesson = (updated: LessonRecord) => {
    setActiveLesson(updated);
    setLessons((prev) => {
      const idx = prev.findIndex((l) => l.id === updated.id);
      if (idx === -1) return [updated, ...prev];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  };

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setBusy("Creating lesson...");
    try {
      const created = await api.createLesson({
        teacher_name: teacherName,
        learner_name: learnerName,
        skill_title: skillTitle,
        personal_intro: personalIntro,
        consent_given: consentGiven,
      });
      refreshLesson(created);
      setTeacherName("");
      setLearnerName("");
      setSkillTitle("");
      setPersonalIntro("");
      setConsentGiven(false);
      setTab("capture");
      setMessage({ kind: "success", text: "Lesson draft created. Record audio and add photos next." });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Create failed." });
    } finally {
      setBusy(null);
    }
  };

  const handleUploadVisual = async (
    kind: "image" | "video",
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!activeLesson) return;
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setMessage(null);
    setBusy(`Uploading ${kind}...`);
    try {
      let current = activeLesson;
      for (const file of files) {
        if (kind === "image" && file.size > maxImageBytes) {
          throw new Error(`${file.name} exceeds ${(maxImageBytes / (1024 * 1024)).toFixed(0)} MB.`);
        }
        if (kind === "video" && file.size > maxVideoBytes) {
          throw new Error(`${file.name} exceeds ${(maxVideoBytes / (1024 * 1024)).toFixed(0)} MB.`);
        }
        current = await api.uploadMedia(current.id, kind, file, file.name, undefined, file.name);
      }
      refreshLesson(current);
      setMessage({ kind: "success", text: `Uploaded ${files.length} ${kind} file(s).` });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Upload failed." });
    } finally {
      setBusy(null);
    }
  };

  const handleAnalyze = async () => {
    if (!activeLesson) return;
    setMessage(null);
    setBusy("Listening and looking with Gemini 4 Hydrogen...");
    try {
      const updated = await api.analyzeLesson(activeLesson.id);
      refreshLesson(updated);
      setTab("clarify");
      setMessage({
        kind: "success",
        text: "Transcript, tools, steps, and clarification questions proposed.",
      });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Analysis failed." });
    } finally {
      setBusy(null);
    }
  };

  const handleSaveReview = async (markApproved = false, illustrationApproved?: boolean) => {
    if (!activeLesson) return;
    setMessage(null);
    setBusy(markApproved ? "Approving lesson..." : "Saving edits...");
    try {
      const updated = await api.reviewLesson(activeLesson.id, {
        teacher_name: activeLesson.teacher_name,
        learner_name: activeLesson.learner_name,
        skill_title: activeLesson.skill_title,
        personal_intro: activeLesson.personal_intro,
        transcript: activeLesson.transcript,
        tools: activeLesson.tools,
        steps: activeLesson.steps,
        clarifications: activeLesson.clarifications,
        ...(illustrationApproved !== undefined ? { illustration_approved: illustrationApproved } : {}),
        ...(markApproved ? { mark_approved: true } : {}),
      });
      refreshLesson(updated);
      setMessage({
        kind: "success",
        text: markApproved ? "Lesson approved!" : "Review edits saved.",
      });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Save failed." });
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateIllustration = async () => {
    if (!activeLesson) return;
    setMessage(null);
    setBusy("Generating workshop illustration with Nano Banana 2.1...");
    try {
      const updated = await api.generateIllustration(activeLesson.id);
      refreshLesson(updated);
      setMessage({
        kind: "success",
        text: "Illustration generated. Review and approve it before generating video.",
      });
    } catch (err) {
      const fresh = await api.getLesson(activeLesson.id).catch(() => null);
      if (fresh) refreshLesson(fresh);
      setMessage({
        kind: "error",
        text: err instanceof Error ? err.message : "Illustration generation failed.",
      });
    } finally {
      setBusy(null);
    }
  };

  const handleStartVideo = async () => {
    if (!activeLesson) return;
    setMessage(null);
    setBusy("Starting Veo 3.1 Fast video job...");
    try {
      const idemKey = getOrCreateIdempotencyKey(activeLesson.id, activeLesson.source_version);
      await api.startVideoJob(activeLesson.id, idemKey);
      const fresh = await api.getLesson(activeLesson.id);
      refreshLesson(fresh);
      setMessage({
        kind: "info",
        text: "Veo video generation started. It continues safely across refreshes.",
      });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Could not start Veo." });
    } finally {
      setBusy(null);
    }
  };

  const handleCancelVideo = async () => {
    if (!activeLesson?.video_job) return;
    setBusy("Cancelling job tracking...");
    try {
      await api.cancelVideoJob(activeLesson.id, activeLesson.video_job.job_id);
      const fresh = await api.getLesson(activeLesson.id);
      refreshLesson(fresh);
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Cancel failed." });
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteLesson = async () => {
    if (!activeLesson) return;
    if (!window.confirm(`Delete '${activeLesson.skill_title}' and all uploaded/generated media?`)) {
      return;
    }
    setBusy("Deleting lesson and media...");
    try {
      const res = await api.deleteLesson(activeLesson.id);
      setLessons((prev) => prev.filter((l) => l.id !== activeLesson.id));
      setActiveLesson(null);
      setMessage({ kind: "info", text: res.disclosure });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Delete failed." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      {message && (
        <div
          className={`banner ${
            message.kind === "error"
              ? "banner-error"
              : message.kind === "success"
                ? "banner-success"
                : ""
          }`}
          role="status"
        >
          {message.text}
        </div>
      )}

      {/* Lesson selector or New Lesson */}
      <div className="card">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div>
            <h2 style={{ marginBottom: 4 }}>Author Workshop</h2>
            <p style={{ margin: 0, color: "var(--muted-ink)", fontSize: "0.92rem" }}>
              Select an existing draft/approved lesson or start a new skill guide.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setActiveLesson(null);
              setTab("capture");
            }}
          >
            <Plus size={16} /> New Lesson
          </button>
        </div>

        {lessons.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
            {lessons.map((l) => (
              <button
                key={l.id}
                type="button"
                className={`pill-btn ${activeLesson?.id === l.id ? "active" : ""}`}
                onClick={() => {
                  setActiveLesson(l);
                  setTab(l.steps.length ? "review" : "capture");
                }}
              >
                {l.skill_title} ({l.status})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Create New Lesson Form */}
      {!activeLesson && (
        <form className="card" onSubmit={handleCreateLesson}>
          <h3>A. Start a New Lesson</h3>
          <div className="banner banner-warn">
            <strong>Consent &amp; Privacy Notice:</strong> Only upload recordings of consenting
            adults. Do not upload confidential workplace material or other people&apos;s identifiable
            media without permission.{" "}
            {health?.data_processing_notice ||
              "Media sent to Google models may be processed in model-supported regions."}
          </div>

          <div className="grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="teacher-name">
                Teacher display name
              </label>
              <input
                id="teacher-name"
                className="input"
                required
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="e.g., Uncle Lim"
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="learner-name">
                Learner display name
              </label>
              <input
                id="learner-name"
                className="input"
                required
                value={learnerName}
                onChange={(e) => setLearnerName(e.target.value)}
                placeholder="e.g., Mei"
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="skill-title">
              Skill title
            </label>
            <input
              id="skill-title"
              className="input"
              required
              value={skillTitle}
              onChange={(e) => setSkillTitle(e.target.value)}
              placeholder="e.g., Hand-stitched keepsake fabric pouch"
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="personal-intro">
              Personal note to the learner (optional)
            </label>
            <textarea
              id="personal-intro"
              className="textarea"
              value={personalIntro}
              onChange={(e) => setPersonalIntro(e.target.value)}
              placeholder="Why this craft matters and what to keep in mind before starting..."
            />
          </div>

          <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 18 }}>
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              required
            />
            <span style={{ fontSize: "0.92rem" }}>
              I give explicit consent to send my uploaded audio, photos, and short video clip to
              Google Cloud models for transcription, analysis, and lesson visual creation.
            </span>
          </label>

          <button type="submit" className="btn btn-primary" disabled={!!busy || !consentGiven}>
            {busy || "Create Lesson & Continue to Capture"}
          </button>
        </form>
      )}

      {/* Active Lesson Tabs */}
      {activeLesson && (
        <div>
          <div className="step-tabs" role="tablist" aria-label="Authoring workflow steps">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "capture"}
              className={`pill-btn ${tab === "capture" ? "active" : ""}`}
              onClick={() => setTab("capture")}
            >
              1. Capture Media
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "clarify"}
              className={`pill-btn ${tab === "clarify" ? "active" : ""}`}
              onClick={() => setTab("clarify")}
            >
              2. Transcript &amp; Clarify
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "review"}
              className={`pill-btn ${tab === "review" ? "active" : ""}`}
              onClick={() => setTab("review")}
            >
              3. Review &amp; Visuals
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "learner"}
              className={`pill-btn ${tab === "learner" ? "active" : ""}`}
              onClick={() => setTab("learner")}
            >
              <Eye size={15} style={{ marginRight: 5 }} />
              4. Learner &amp; Share
            </button>
          </div>

          {busy && (
            <div className="banner" role="status">
              <strong>Working:</strong> {busy}
            </div>
          )}

          {/* TAB 1: CAPTURE */}
          {tab === "capture" && (
            <div className="card">
              <h3>A. Capture {activeLesson.teacher_name}&apos;s Explanation &amp; Workbench</h3>
              <p style={{ color: "var(--muted-ink)" }}>
                Record or upload spoken guidance, add up to {maxImages} photos of tools/steps, and
                optionally upload 1 short demonstration clip.
              </p>

              <div className="field-group">
                <label className="field-label">1. Spoken audio ({activeLesson.audio_assets.length})</label>
                <AudioRecorder
                  maxDurationSec={maxAudioSec}
                  maxBytes={maxAudioBytes}
                  disabled={!!busy}
                  onCaptured={async (blob, filename, dur) => {
                    const updated = await api.uploadMedia(
                      activeLesson.id,
                      "audio",
                      blob,
                      filename,
                      dur
                    );
                    refreshLesson(updated);
                    setMessage({ kind: "success", text: `Uploaded audio: ${filename}` });
                  }}
                />
                {activeLesson.audio_assets.map((a) => (
                  <div key={a.id} className="card-subtle" style={{ marginTop: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                      <span>
                        <strong>{a.filename}</strong> ({a.mime_type}, {(a.size_bytes / 1024).toFixed(1)} KB)
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: "5px 10px", fontSize: "0.82rem" }}
                        disabled={!!busy}
                        onClick={async () => {
                          setBusy("Removing audio...");
                          try {
                            const updated = await api.deleteMedia(activeLesson.id, a.id);
                            refreshLesson(updated);
                          } finally {
                            setBusy(null);
                          }
                        }}
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                    <audio
                      src={api.mediaUrl(activeLesson.id, a.id)}
                      controls
                      style={{ width: "100%", marginTop: 6 }}
                    />
                  </div>
                ))}
              </div>

              <div className="grid-2">
                <div className="field-group">
                  <label className="field-label">
                    2. Photos (
                    {activeLesson.visual_assets.filter((v) => v.kind === "image").length}/{maxImages})
                  </label>
                  <label className="btn btn-secondary" style={{ cursor: "pointer" }}>
                    <Upload size={16} /> Add photos (PNG/JPG/WebP)
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      style={{ display: "none" }}
                      disabled={!!busy}
                      onChange={(e) => handleUploadVisual("image", e)}
                    />
                  </label>
                  <span className="field-hint">Max {(maxImageBytes / (1024 * 1024)).toFixed(0)} MB per photo.</span>
                </div>

                <div className="field-group">
                  <label className="field-label">
                    3. Optional demonstration video or screen + audio (
                    {activeLesson.visual_assets.filter((v) => v.kind === "video").length}/1)
                  </label>
                  <VideoCaptureControl
                    maxDurationSec={maxVideoSec}
                    maxBytes={maxVideoBytes}
                    disabled={
                      !!busy ||
                      activeLesson.visual_assets.filter((v) => v.kind === "video").length >= 1
                    }
                    onCaptured={async (blob, filename, dur) => {
                      const updated = await api.uploadMedia(
                        activeLesson.id,
                        "video",
                        blob,
                        filename,
                        dur,
                        filename
                      );
                      refreshLesson(updated);
                      setMessage({ kind: "success", text: `Uploaded video: ${filename}` });
                    }}
                  />
                </div>
              </div>

              {activeLesson.visual_assets.filter((v) => v.kind === "image" || v.kind === "video")
                .length > 0 && (
                <div className="grid-2" style={{ marginTop: 12 }}>
                  {activeLesson.visual_assets
                    .filter((v) => v.kind === "image" || v.kind === "video")
                    .map((v) => (
                      <div key={v.id} className="card-subtle">
                        {v.kind === "video" ? (
                          <video
                            src={api.mediaUrl(activeLesson.id, v.id)}
                            controls
                            playsInline
                            className="media-thumb"
                          />
                        ) : (
                          <img
                            src={api.mediaUrl(activeLesson.id, v.id)}
                            alt={v.caption || v.filename}
                            className="media-thumb"
                          />
                        )}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 6 }}>
                          <span className="field-hint" style={{ marginTop: 0 }}>
                            {v.filename} ({v.id.slice(0, 8)})
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ padding: "4px 9px", fontSize: "0.8rem" }}
                            disabled={!!busy}
                            onClick={async () => {
                              setBusy("Removing media...");
                              try {
                                const updated = await api.deleteMedia(activeLesson.id, v.id);
                                refreshLesson(updated);
                              } finally {
                                setBusy(null);
                              }
                            }}
                          >
                            <Trash2 size={13} /> Remove
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              <div style={{ marginTop: 20 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={
                    !!busy ||
                    (activeLesson.audio_assets.length === 0 &&
                      activeLesson.visual_assets.length === 0)
                  }
                  onClick={handleAnalyze}
                >
                  <Sparkles size={17} />
                  Listen, Look &amp; Propose Lesson (
                  {health?.models.audio || "gemini-3.5-transcribe"} +{" "}
                  {health?.models.vision || "gemini-4-hydrogen"})
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: TRANSCRIPT & CLARIFY */}
          {tab === "clarify" && (
            <div>
              <div className="card">
                <h3>B. Transcript &amp; Language Notes</h3>
                <div className="banner banner-warn">
                  {activeLesson.transcript.timestamp_disclaimer}
                </div>
                <div className="field-group">
                  <label className="field-label">Original transcript (editable)</label>
                  <textarea
                    className="textarea"
                    value={activeLesson.transcript.original_text}
                    onChange={(e) =>
                      setActiveLesson({
                        ...activeLesson,
                        transcript: { ...activeLesson.transcript, original_text: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">
                    Optional translation ({activeLesson.transcript.language_note || "if non-English/dialect"})
                  </label>
                  <textarea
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
                  <div className="card-subtle" style={{ marginBottom: 14 }}>
                    <strong>Unclear words highlighted (not silently rewritten):</strong>
                    <div className="label-chips">
                      {activeLesson.transcript.segments.flatMap((s) =>
                        s.unclear_phrases.map((u, idx) => (
                          <span key={`${s.id}-${idx}`} className="unclear-chip">
                            {u}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!!busy}
                  onClick={() => handleSaveReview(false)}
                >
                  Save Transcript Edits
                </button>
              </div>

              <div className="card">
                <h3>High-Value Clarifications ({activeLesson.clarifications.length})</h3>
                {activeLesson.clarifications.length === 0 ? (
                  <p style={{ color: "var(--muted-ink)" }}>No clarification questions pending.</p>
                ) : (
                  activeLesson.clarifications.map((c) => (
                    <div key={c.id} className="card-subtle" style={{ marginBottom: 14 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <strong>{c.question}</strong>
                        <span className={`badge ${c.status === "answered" ? "badge-author" : "badge-warn"}`}>
                          {c.status}
                        </span>
                      </div>
                      {c.evidence_quote && (
                        <p style={{ margin: "6px 0", fontStyle: "italic", color: "var(--muted-ink)" }}>
                          Evidence: &ldquo;{c.evidence_quote}&rdquo;
                          {c.start_sec !== null && c.start_sec !== undefined
                            ? ` (~${c.start_sec.toFixed(1)}s)`
                            : ""}
                        </p>
                      )}
                      <textarea
                        className="textarea"
                        style={{ minHeight: 68, marginTop: 8 }}
                        value={clarAnswers[c.id] ?? c.answer_text}
                        onChange={(e) =>
                          setClarAnswers((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        placeholder="Type your clarification..."
                      />
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={!!busy}
                          onClick={async () => {
                            const txt = (clarAnswers[c.id] ?? c.answer_text).trim();
                            if (!txt) return;
                            setBusy("Saving clarification...");
                            try {
                              const updated = await api.answerClarification(
                                activeLesson.id,
                                c.id,
                                txt
                              );
                              refreshLesson(updated);
                            } catch (err) {
                              setMessage({
                                kind: "error",
                                text: err instanceof Error ? err.message : "Failed to save.",
                              });
                            } finally {
                              setBusy(null);
                            }
                          }}
                        >
                          Save Text Answer
                        </button>
                      </div>
                      <div style={{ marginTop: 10 }}>
                        <AudioRecorder
                          label="Or record spoken clarification"
                          maxDurationSec={60}
                          maxBytes={maxAudioBytes}
                          disabled={!!busy}
                          onCaptured={async (blob, filename, dur) => {
                            const updated = await api.answerClarification(
                              activeLesson.id,
                              c.id,
                              clarAnswers[c.id] ?? c.answer_text,
                              blob,
                              filename,
                              dur
                            );
                            refreshLesson(updated);
                            setMessage({
                              kind: "success",
                              text: "Spoken clarification transcribed and saved.",
                            });
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: REVIEW & VISUALS */}
          {tab === "review" && (
            <div>
              {(activeLesson.illustration.stale || activeLesson.video_job?.stale) && (
                <div className="banner banner-warn">
                  <strong>Derived assets are stale:</strong> Source material or steps were edited
                  after generating visuals. Regenerate below before approving/sharing.
                </div>
              )}

              <div className="card">
                <h3>C. Review Steps, Timestamps &amp; Visual Links</h3>
                {activeLesson.steps.map((step, idx) => (
                  <div key={step.id} className="card-subtle" style={{ marginBottom: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong>Step {step.order}</strong>
                      <div style={{ display: "flex", gap: 6 }}>
                        <span
                          className={`badge ${
                            step.origin === "author" ? "badge-author" : "badge-ai"
                          }`}
                        >
                          {step.origin === "author" ? "Author" : "AI-suggested"}
                        </span>
                        <span
                          className={`badge ${
                            step.link_confidence === "needs_confirmation" ? "badge-warn" : ""
                          }`}
                        >
                          {step.link_confidence}
                        </span>
                      </div>
                    </div>

                    <div className="grid-2" style={{ marginTop: 10 }}>
                      <div className="field-group">
                        <label className="field-label">Step title</label>
                        <input
                          className="input"
                          value={step.title}
                          onChange={(e) => {
                            const next = [...activeLesson.steps];
                            next[idx] = { ...step, title: e.target.value, origin: "author" };
                            setActiveLesson({ ...activeLesson, steps: next });
                          }}
                        />
                      </div>
                      <div className="field-group">
                        <label className="field-label">Order &amp; Approx. Start/End (sec)</label>
                        <div style={{ display: "flex", gap: 8 }}>
                          <input
                            type="number"
                            min={1}
                            className="input"
                            value={step.order}
                            onChange={(e) => {
                              const next = [...activeLesson.steps];
                              next[idx] = { ...step, order: Number(e.target.value) || 1 };
                              setActiveLesson({ ...activeLesson, steps: next });
                            }}
                          />
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            placeholder="Start s"
                            className="input"
                            value={step.start_sec ?? ""}
                            onChange={(e) => {
                              const next = [...activeLesson.steps];
                              next[idx] = {
                                ...step,
                                start_sec: e.target.value === "" ? null : Number(e.target.value),
                              };
                              setActiveLesson({ ...activeLesson, steps: next });
                            }}
                          />
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            placeholder="End s"
                            className="input"
                            value={step.end_sec ?? ""}
                            onChange={(e) => {
                              const next = [...activeLesson.steps];
                              next[idx] = {
                                ...step,
                                end_sec: e.target.value === "" ? null : Number(e.target.value),
                              };
                              setActiveLesson({ ...activeLesson, steps: next });
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="field-group">
                      <label className="field-label">Explanation</label>
                      <textarea
                        className="textarea"
                        value={step.explanation}
                        onChange={(e) => {
                          const next = [...activeLesson.steps];
                          next[idx] = { ...step, explanation: e.target.value, origin: "author" };
                          setActiveLesson({ ...activeLesson, steps: next });
                        }}
                      />
                    </div>

                    <div className="field-group">
                      <label className="field-label">Practical tip</label>
                      <input
                        className="input"
                        value={step.practical_tip}
                        onChange={(e) => {
                          const next = [...activeLesson.steps];
                          next[idx] = {
                            ...step,
                            practical_tip: e.target.value,
                            origin: "author",
                          };
                          setActiveLesson({ ...activeLesson, steps: next });
                        }}
                      />
                    </div>

                    {activeLesson.visual_assets.filter(
                      (v) => v.kind === "image" || v.kind === "video"
                    ).length > 0 && (
                      <div>
                        <span className="field-label">Linked real photos/clip (confirm association):</span>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                          {activeLesson.visual_assets
                            .filter((v) => v.kind === "image" || v.kind === "video")
                            .map((v) => {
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
                                      const next = [...activeLesson.steps];
                                      next[idx] = {
                                        ...step,
                                        visual_asset_ids: vids,
                                        link_confidence: "author_linked",
                                      };
                                      setActiveLesson({ ...activeLesson, steps: next });
                                    }}
                                  />
                                  <span>{v.filename}</span>
                                </label>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={!!busy}
                    onClick={() => handleSaveReview(false)}
                  >
                    Save Draft Edits
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!!busy || activeLesson.steps.length === 0}
                    onClick={() => handleSaveReview(true)}
                  >
                    <Check size={17} />
                    Approve Lesson ({activeLesson.status})
                  </button>
                </div>
              </div>

              {/* D. Visual Experience: Nano Banana 2.1 + Veo 3.1 Fast */}
              <div className="card">
                <h3>D. Create the Visual Experience</h3>
                <div className="grid-2">
                  <div className="card-subtle">
                    <h4 style={{ marginTop: 0 }}>
                      1. Story Map Illustration ({health?.models.image || "gemini-nano-banana-2.1"})
                    </h4>
                    <p style={{ fontSize: "0.9rem", color: "var(--muted-ink)" }}>
                      Generates a calm tabletop workshop story map without faces or baked-in text.
                      Important stage labels render in HTML below.
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!!busy || activeLesson.steps.length === 0}
                      onClick={handleGenerateIllustration}
                    >
                      <ImageIcon size={16} />
                      {activeLesson.illustration.status === "succeeded" &&
                      !activeLesson.illustration.stale
                        ? "Illustration Ready (Cached)"
                        : "Generate Illustration"}
                    </button>

                    {activeLesson.illustration.status === "succeeded" &&
                      activeLesson.illustration.asset_id && (
                        <div style={{ marginTop: 12 }}>
                          <img
                            src={api.mediaUrl(activeLesson.id, activeLesson.illustration.asset_id)}
                            alt="Generated workshop story map"
                            className="media-thumb"
                          />
                          <div className="label-chips">
                            {activeLesson.illustration.html_labels.map((l, i) => (
                              <span key={i} className="badge">
                                {l}
                              </span>
                            ))}
                          </div>
                          <div style={{ marginTop: 10 }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={!!busy || activeLesson.illustration.approved_by_teacher}
                              onClick={() => handleSaveReview(false, true)}
                            >
                              <Check size={16} />
                              {activeLesson.illustration.approved_by_teacher
                                ? "Illustration Approved"
                                : "Approve Illustration"}
                            </button>
                          </div>
                        </div>
                      )}

                    {(activeLesson.illustration.status === "failed" ||
                      activeLesson.illustration.status === "blocked") && (
                      <div className="banner banner-error" style={{ marginTop: 10 }}>
                        {activeLesson.illustration.error_message}
                      </div>
                    )}
                  </div>

                  <div className="card-subtle">
                    <h4 style={{ marginTop: 0 }}>
                      2. Illustrated Invitation in Motion (
                      {health?.models.video || "gemini-omni-1.2-flash"})
                    </h4>
                    <p style={{ fontSize: "0.9rem", color: "var(--muted-ink)" }}>
                      Creates a short 720p gentle reveal from your approved illustration (muted by
                      default, labelled &ldquo;AI-generated illustration in motion&rdquo;). Limit:{" "}
                      {limits?.max_video_generations_per_lesson ?? 1} per lesson.
                    </p>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={
                          !!busy ||
                          !activeLesson.illustration.approved_by_teacher ||
                          activeLesson.illustration.stale
                        }
                        onClick={handleStartVideo}
                      >
                        <Film size={16} />
                        Generate Video Invitation
                      </button>

                      {activeLesson.video_job &&
                        (activeLesson.video_job.status === "running" ||
                          activeLesson.video_job.status === "queued") && (
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={!!busy}
                            onClick={handleCancelVideo}
                          >
                            Cancel Tracking
                          </button>
                        )}
                    </div>

                    {activeLesson.video_job && (
                      <div style={{ marginTop: 12 }}>
                        <span className="badge badge-ai">
                          Status: {activeLesson.video_job.status} ({activeLesson.video_job.label})
                        </span>
                        {activeLesson.video_job.status === "succeeded" &&
                          activeLesson.video_job.asset_id && (
                            <video
                              src={api.mediaUrl(activeLesson.id, activeLesson.video_job.asset_id)}
                              controls
                              muted
                              playsInline
                              style={{
                                width: "100%",
                                marginTop: 10,
                                borderRadius: 10,
                                border: "1px solid var(--border)",
                              }}
                            />
                          )}
                        {(activeLesson.video_job.error_message ||
                          activeLesson.video_job.cancel_disclosed_note) && (
                          <div className="banner banner-warn" style={{ marginTop: 10 }}>
                            {activeLesson.video_job.error_message ||
                              activeLesson.video_job.cancel_disclosed_note}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: LEARNER PREVIEW, SHARE, EXPORT, DELETE */}
          {tab === "learner" && (
            <div>
              <div className="card">
                <h3>Share, Export &amp; Delete Controls</h3>
                <div className="grid-2">
                  <div className="card-subtle">
                    <h4 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 6 }}>
                      <Share2 size={16} /> Read-Only Share Link
                    </h4>
                    <label style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 10 }}>
                      <input
                        type="checkbox"
                        checked={publishConsent}
                        onChange={(e) => setPublishConsent(e.target.checked)}
                      />
                      <span style={{ fontSize: "0.88rem" }}>
                        I explicitly consent to share this approved lesson via a revocable
                        read-only link (`noindex`).
                      </span>
                    </label>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={
                          !!busy || activeLesson.status !== "approved" || !publishConsent
                        }
                        onClick={async () => {
                          setBusy("Creating share link...");
                          try {
                            const updated = await api.updateShare(activeLesson.id, true, true);
                            refreshLesson(updated);
                          } catch (err) {
                            setMessage({
                              kind: "error",
                              text: err instanceof Error ? err.message : "Share failed.",
                            });
                          } finally {
                            setBusy(null);
                          }
                        }}
                      >
                        Enable Share Link
                      </button>
                      {activeLesson.share?.enabled && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={!!busy}
                          onClick={async () => {
                            setBusy("Revoking share...");
                            try {
                              const updated = await api.updateShare(activeLesson.id, false, false);
                              refreshLesson(updated);
                            } finally {
                              setBusy(null);
                            }
                          }}
                        >
                          Revoke Link
                        </button>
                      )}
                    </div>
                    {activeLesson.share?.enabled && activeLesson.share.token && (
                      <div className="banner banner-success" style={{ marginTop: 10, wordBreak: "break-all" }}>
                        <strong>Share URL:</strong>{" "}
                        <a href={`/?share=${encodeURIComponent(activeLesson.share.token)}`}>
                          {`${window.location.origin}/?share=${activeLesson.share.token}`}
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="card-subtle">
                    <h4 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 6 }}>
                      <Trash2 size={16} /> Delete Originals &amp; Derivatives
                    </h4>
                    <p style={{ fontSize: "0.88rem", color: "var(--muted-ink)" }}>
                      Removes uploaded audio, photos, generated images/videos, and immediately
                      invalidates any active share token.
                    </p>
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={!!busy}
                      onClick={handleDeleteLesson}
                    >
                      <Trash2 size={16} /> Delete Lesson &amp; All Media
                    </button>
                  </div>
                </div>
              </div>

              <LearnerView
                lesson={activeLesson}
                onExport={() => {
                  window.location.href = `/api/lessons/${encodeURIComponent(activeLesson.id)}/export`;
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
