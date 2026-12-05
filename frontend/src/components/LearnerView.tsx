import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  HelpCircle,
  Volume2,
  Wrench,
} from "lucide-react";
import { api } from "../api";
import { LearnerQuestionResponse, LessonRecord } from "../types";

interface LearnerViewProps {
  lesson: LessonRecord;
  shareToken?: string | null;
  onExport?: () => void;
}

export const LearnerView: React.FC<LearnerViewProps> = ({
  lesson,
  shareToken,
  onExport,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [qaResult, setQaResult] = useState<LearnerQuestionResponse | null>(null);
  const [qaError, setQaError] = useState<string | null>(null);
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const [audioClipNote, setAudioClipNote] = useState<string>("");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const steps = lesson.steps || [];
  const currentStep = steps[activeIndex] || null;

  useEffect(() => {
    setActiveIndex(0);
    setCompletedSteps({});
    setQaResult(null);
    setQaError(null);
    setActiveAudioUrl(null);
  }, [lesson.id]);

  // Keyboard navigation (ArrowLeft / ArrowRight)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight" && activeIndex < steps.length - 1) {
        setActiveIndex((i) => i + 1);
      } else if (e.key === "ArrowLeft" && activeIndex > 0) {
        setActiveIndex((i) => i - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, steps.length]);

  const completedCount = steps.filter((s) => completedSteps[s.id]).length;
  const progressPct = steps.length ? Math.round((completedCount / steps.length) * 100) : 0;

  const playTeacherAudio = (audioAssetId?: string | null, startSec?: number | null, endSec?: number | null) => {
    if (!audioAssetId) return;
    const url = api.mediaUrl(lesson.id, audioAssetId, shareToken);
    setActiveAudioUrl(url);
    const rangeText =
      startSec !== null && startSec !== undefined
        ? `Seeking near ${startSec.toFixed(1)}s${endSec ? `–${endSec.toFixed(1)}s` : ""} (approximate timestamp)`
        : "Playing teacher's original recording";
    setAudioClipNote(rangeText);

    window.setTimeout(() => {
      const el = audioRef.current;
      if (!el) return;
      if (startSec !== null && startSec !== undefined) {
        try {
          el.currentTime = startSec;
        } catch {
          // ignore if metadata not yet loaded
        }
      }
      el.play().catch(() => {
        // user can press play manually
      });
    }, 80);
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    setQaError(null);
    try {
      const res = lesson.is_sample
        ? await api.askSampleLesson(question.trim())
        : await api.askLesson(lesson.id, question.trim());
      setQaResult(res);
    } catch (err) {
      setQaError(err instanceof Error ? err.message : "Could not answer question.");
    } finally {
      setAsking(false);
    }
  };

  const visualMap = new Map(lesson.visual_assets.map((v) => [v.id, v]));
  const illusAsset = lesson.illustration?.asset_id
    ? visualMap.get(lesson.illustration.asset_id)
    : undefined;
  const videoAsset = lesson.video_job?.asset_id
    ? visualMap.get(lesson.video_job.asset_id)
    : undefined;

  return (
    <div>
      {lesson.is_sample && (
        <div className="banner banner-warn" role="note">
          <strong>Illustrative Sample Lesson:</strong> {lesson.sample_disclosure}
        </div>
      )}

      {lesson.read_only_share && (
        <div className="banner" role="note">
          <strong>Read-Only Shared Lesson:</strong> Published with teacher consent. Indexed search
          visibility is disabled (`noindex`).
        </div>
      )}

      <section className="learner-hero">
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}>
          <div>
            <p style={{ margin: "0 0 6px", color: "var(--muted-ink)", fontSize: "0.92rem" }}>
              Passed on by <strong>{lesson.teacher_name}</strong> for{" "}
              <strong>{lesson.learner_name}</strong>
            </p>
            <h2 style={{ fontSize: "1.85rem", marginBottom: 10 }}>{lesson.skill_title}</h2>
          </div>
          {onExport && lesson.status === "approved" && !lesson.is_sample && (
            <button type="button" className="btn btn-secondary" onClick={onExport}>
              <Download size={16} />
              Export Lesson JSON
            </button>
          )}
        </div>
        {lesson.personal_intro && (
          <p style={{ fontSize: "1.05rem", marginBottom: 0, maxWidth: "68ch" }}>
            {lesson.personal_intro}
          </p>
        )}
      </section>

      {/* Generated Visual Invitation */}
      {(lesson.illustration.status !== "none" || lesson.video_job) && (
        <section className="card" aria-label="Lesson Visual Invitation">
          <h3 style={{ marginBottom: 8 }}>Workshop Visual Invitation</h3>
          <p style={{ color: "var(--muted-ink)", marginTop: 0, fontSize: "0.92rem" }}>
            Generated visual aids support the lesson layout; they are not photographs of the
            teacher or proof of an action.
          </p>

          <div className="grid-2">
            <div>
              {lesson.illustration.status === "succeeded" && illusAsset ? (
                <div>
                  <span className="badge badge-ai" style={{ marginBottom: 8 }}>
                    AI-generated story map ({lesson.illustration.model_id})
                  </span>
                  {lesson.illustration.stale && (
                    <span className="badge badge-warn" style={{ marginLeft: 8 }}>
                      Needs regeneration after edits
                    </span>
                  )}
                  <img
                    src={api.mediaUrl(lesson.id, illusAsset.id, shareToken)}
                    alt={`Workshop illustration for ${lesson.skill_title}`}
                    className="media-thumb"
                    style={{ maxHeight: 340, objectFit: "contain" }}
                  />
                  {lesson.illustration.html_labels.length > 0 && (
                    <div className="label-chips" aria-label="Accessible stage labels">
                      {lesson.illustration.html_labels.map((lbl, i) => (
                        <span key={i} className="badge">
                          {lbl}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : lesson.illustration.status === "failed" ||
                lesson.illustration.status === "blocked" ? (
                <div className="banner banner-error">
                  <strong>Illustration {lesson.illustration.status}:</strong>{" "}
                  {lesson.illustration.error_message || "Unavailable"}
                </div>
              ) : (
                <div className="card-subtle">
                  <p style={{ margin: 0, color: "var(--muted-ink)" }}>
                    {lesson.is_sample
                      ? "Sample outline stages:"
                      : "No generated illustration yet."}
                  </p>
                  {lesson.illustration.html_labels.length > 0 && (
                    <div className="label-chips">
                      {lesson.illustration.html_labels.map((lbl, i) => (
                        <span key={i} className="badge">
                          {lbl}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {lesson.video_job && (
              <div>
                <span className="badge badge-ai" style={{ marginBottom: 8 }}>
                  AI-generated illustration in motion ({lesson.video_job.model_id})
                </span>
                {lesson.video_job.status === "succeeded" && videoAsset ? (
                  <div>
                    <video
                      src={api.mediaUrl(lesson.id, videoAsset.id, shareToken)}
                      controls
                      muted
                      playsInline
                      style={{
                        width: "100%",
                        borderRadius: 10,
                        border: "1px solid var(--border)",
                        background: "#111",
                      }}
                    />
                    <span className="field-hint">
                      Muted by default so it never speaks over or impersonates{" "}
                      {lesson.teacher_name}.
                    </span>
                  </div>
                ) : lesson.video_job.status === "failed" ||
                  lesson.video_job.status === "cancelled" ? (
                  <div className="banner banner-error">
                    <strong>Video {lesson.video_job.status}:</strong>{" "}
                    {lesson.video_job.error_message ||
                      lesson.video_job.cancel_disclosed_note ||
                      "Unavailable"}
                  </div>
                ) : (
                  <div className="banner banner-warn">
                    Video invitation status: <strong>{lesson.video_job.status}</strong>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Tools Checklist */}
      {lesson.tools.length > 0 && (
        <section className="card">
          <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Wrench size={18} /> What You&apos;ll Need
          </h3>
          <div className="grid-2">
            {lesson.tools.map((tool) => (
              <div key={tool.id} className="card-subtle">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong>{tool.name}</strong>
                  <span className={`badge ${tool.origin === "author" ? "badge-author" : "badge-ai"}`}>
                    {tool.origin === "author" ? "Author" : "AI-noted"}
                  </span>
                </div>
                {tool.note && (
                  <p style={{ margin: "6px 0 0", color: "var(--muted-ink)", fontSize: "0.92rem" }}>
                    {tool.note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Progress & Sequential Step Card */}
      {steps.length > 0 && currentStep && (
        <section className="card step-card" aria-label="Lesson Steps">
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
            <div>
              <span style={{ fontSize: "0.88rem", color: "var(--muted-ink)" }}>
                Step {activeIndex + 1} of {steps.length} · Use Left/Right arrow keys to navigate
              </span>
              <h3 style={{ fontSize: "1.45rem", margin: "4px 0 0" }}>
                {currentStep.order}. {currentStep.title}
              </h3>
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={!!completedSteps[currentStep.id]}
                onChange={(e) =>
                  setCompletedSteps((prev) => ({
                    ...prev,
                    [currentStep.id]: e.target.checked,
                  }))
                }
              />
              <span>Mark step practiced ({progressPct}% complete)</span>
            </label>
          </div>

          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
            <span className={`badge ${currentStep.origin === "author" ? "badge-author" : "badge-ai"}`}>
              {currentStep.origin === "author" ? "Author-written" : "AI-structured from recording"}
            </span>
            <span
              className={`badge ${
                currentStep.link_confidence === "needs_confirmation" ? "badge-warn" : ""
              }`}
            >
              Visual link: {currentStep.link_confidence.replace("_", " ")}
            </span>
          </div>

          <p style={{ fontSize: "1.04rem", marginBottom: 14 }}>{currentStep.explanation}</p>

          {currentStep.practical_tip && (
            <div className="banner" style={{ background: "var(--terracotta-soft)", borderColor: "#e6c2b6" }}>
              <strong>{lesson.teacher_name}&apos;s practical tip:</strong> {currentStep.practical_tip}
            </div>
          )}

          {/* Hear it in their words */}
          <div style={{ marginTop: 14, marginBottom: 14 }}>
            {currentStep.audio_asset_id ? (
              <div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() =>
                    playTeacherAudio(
                      currentStep.audio_asset_id,
                      currentStep.start_sec,
                      currentStep.end_sec
                    )
                  }
                >
                  <Volume2 size={17} />
                  Hear it in their words
                </button>
                {activeAudioUrl && (
                  <div style={{ marginTop: 10 }}>
                    <audio ref={audioRef} src={activeAudioUrl} controls style={{ width: "100%" }} />
                    <span className="field-hint">{audioClipNote}</span>
                  </div>
                )}
              </div>
            ) : (
              lesson.transcript.segments[activeIndex] && (
                <div className="card-subtle">
                  <strong style={{ fontSize: "0.88rem" }}>In their words (transcript excerpt):</strong>
                  <p style={{ margin: "4px 0 0", fontStyle: "italic" }}>
                    &ldquo;{lesson.transcript.segments[activeIndex].text}&rdquo;
                  </p>
                </div>
              )
            )}
          </div>

          {/* Linked Real Photos / Demo Clip */}
          {currentStep.visual_asset_ids.length > 0 && (
            <div className="grid-2" style={{ marginTop: 12 }}>
              {currentStep.visual_asset_ids.map((vid) => {
                const asset = visualMap.get(vid);
                if (!asset) return null;
                if (asset.kind === "video") {
                  return (
                    <div key={vid}>
                      <video
                        src={api.mediaUrl(lesson.id, asset.id, shareToken)}
                        controls
                        playsInline
                        className="media-thumb"
                      />
                      {asset.caption && <span className="field-hint">{asset.caption}</span>}
                    </div>
                  );
                }
                return (
                  <div key={vid}>
                    <img
                      src={api.mediaUrl(lesson.id, asset.id, shareToken)}
                      alt={asset.caption || `Reference photo for ${currentStep.title}`}
                      className="media-thumb"
                    />
                    {asset.caption && <span className="field-hint">{asset.caption}</span>}
                  </div>
                );
              })}
            </div>
          )}

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: 20,
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
            >
              <ArrowLeft size={16} /> Previous step
            </button>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {steps.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  className={`pill-btn ${idx === activeIndex ? "active" : ""}`}
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Go to step ${idx + 1}: ${s.title}`}
                >
                  {completedSteps[s.id] && <CheckCircle2 size={14} style={{ marginRight: 4 }} />}
                  {idx + 1}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={activeIndex >= steps.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(steps.length - 1, i + 1))}
            >
              Next step <ArrowRight size={16} />
            </button>
          </div>
        </section>
      )}

      {/* Full Editable Transcript Reference */}
      {lesson.transcript.original_text && (
        <section className="card">
          <h3>Full Transcript &amp; Notes</h3>
          <p style={{ whiteSpace: "pre-wrap", marginBottom: 8 }}>{lesson.transcript.original_text}</p>
          {lesson.transcript.translation_text && (
            <div className="card-subtle" style={{ marginTop: 10 }}>
              <strong>Translation ({lesson.transcript.language_note || "optional"}):</strong>
              <p style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>
                {lesson.transcript.translation_text}
              </p>
            </div>
          )}
          <span className="field-hint">{lesson.transcript.timestamp_disclaimer}</span>
        </section>
      )}

      {/* Grounded Learner Q&A */}
      <section className="card">
        <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <HelpCircle size={18} /> Ask About This Lesson
        </h3>
        <p style={{ color: "var(--muted-ink)", marginTop: 0, fontSize: "0.92rem" }}>
          Answers come strictly from {lesson.teacher_name}&apos;s approved lesson material. If
          something wasn&apos;t taught here, it will say &ldquo;That wasn&apos;t covered in this
          lesson.&rdquo;
        </p>
        <form onSubmit={handleAsk} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            className="input"
            style={{ flex: "1 1 280px" }}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., What does 'not too tight' mean for the seam?"
            aria-label="Ask a question about this lesson"
          />
          <button type="submit" className="btn btn-primary" disabled={asking || !question.trim()}>
            {asking ? "Checking lesson..." : "Ask"}
          </button>
        </form>
        {qaError && (
          <div className="banner banner-error" style={{ marginTop: 12, marginBottom: 0 }}>
            {qaError}
          </div>
        )}
        {qaResult && (
          <div
            className={`banner ${qaResult.covered ? "banner-success" : "banner-warn"}`}
            style={{ marginTop: 12, marginBottom: 0 }}
          >
            <p style={{ margin: 0 }}>{qaResult.answer}</p>
            {qaResult.cited_step_ids.length > 0 && (
              <p style={{ margin: "6px 0 0", fontSize: "0.85rem" }}>
                Sources: {qaResult.cited_step_ids.join(", ")}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
