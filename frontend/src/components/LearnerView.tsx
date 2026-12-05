import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Subtitles,
  UserCheck,
  Video,
  Volume2,
  Wrench,
} from "lucide-react";
import { api } from "../api";
import { buildAlignedCues, buildWebVtt, findActiveCaption } from "../captions";
import { LessonRecord, MediaAsset } from "../types";
import { LessonRagChat } from "./LessonRagChat";
import { VideoClipPlayer } from "./VideoClipPlayer";

interface LearnerViewProps {
  lesson: LessonRecord;
  stepIdx: number;
  onSelectStep: (idx: number) => void;
  shareToken?: string | null;
  offlineFallback?: boolean;
  onAnnounce: (msg: string) => void;
}

function formatSec(sec?: number | null): string {
  if (sec === undefined || sec === null || Number.isNaN(sec)) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function LearnerView({
  lesson,
  stepIdx,
  onSelectStep,
  shareToken = null,
  offlineFallback = false,
  onAnnounce,
}: LearnerViewProps) {
  const [showTranscript, setShowTranscript] = useState(false);
  const [showStepCaptions, setShowStepCaptions] = useState(true);
  const [stepVideoTime, setStepVideoTime] = useState(0);
  const [stepVideoDuration, setStepVideoDuration] = useState<number | null>(null);
  const [ragMinimized, setRagMinimized] = useState(false);
  const [snippetNonce, setSnippetNonce] = useState(0);
  const [completedStepIds, setCompletedStepIds] = useState<string[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stepVideoRef = useRef<HTMLVideoElement | null>(null);
  const stepSectionRef = useRef<HTMLElement | null>(null);

  const steps = [...lesson.steps].sort((a, b) => a.order - b.order);
  const currentStep = steps[stepIdx] ?? null;

  useEffect(() => {
    setStepVideoTime(0);
    setStepVideoDuration(null);
  }, [currentStep?.id]);

  const stepCues = useMemo(
    () =>
      currentStep
        ? buildAlignedCues({
            captionText: currentStep.explanation,
            captionCues: lesson.transcript.segments,
            clipStartSec: currentStep.start_sec,
            clipEndSec: currentStep.end_sec,
            durationSec: stepVideoDuration,
            isRelativeStart: true,
          })
        : [],
    [
      currentStep?.id,
      currentStep?.explanation,
      currentStep?.start_sec,
      currentStep?.end_sec,
      lesson.transcript.segments,
      stepVideoDuration,
    ]
  );

  const hasStepCaptions = stepCues.length > 0;
  const activeStepCaption = useMemo(
    () => (hasStepCaptions ? findActiveCaption(stepCues, stepVideoTime) : ""),
    [stepCues, hasStepCaptions, stepVideoTime]
  );

  const [stepVttUrl, setStepVttUrl] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!hasStepCaptions) {
      setStepVttUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(new Blob([buildWebVtt(stepCues)], { type: "text/vtt" }));
    setStepVttUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [stepCues, hasStepCaptions]);

  useEffect(() => {
    const v = stepVideoRef.current;
    if (!v || !v.textTracks || v.textTracks.length === 0) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      v.textTracks[i].mode = showStepCaptions && hasStepCaptions ? "showing" : "hidden";
    }
  }, [showStepCaptions, hasStepCaptions, stepVttUrl, currentStep?.video_clip_url]);
  const nextStep = steps[stepIdx + 1] ?? null;
  const isCurrentDone = currentStep ? completedStepIds.includes(currentStep.id) : false;

  const markStepDoneAndAdvance = () => {
    if (!currentStep) return;
    setCompletedStepIds((prev) =>
      prev.includes(currentStep.id) ? prev : [...prev, currentStep.id]
    );
    if (nextStep) {
      const nextIdx = stepIdx + 1;
      onSelectStep(nextIdx);
      onAnnounce(`Step ${currentStep.order} complete. Now on Step ${nextStep.order}: ${nextStep.title}`);
      stepSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      onAnnounce(`All ${steps.length} steps completed!`);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight" && stepIdx < steps.length - 1) {
        e.preventDefault();
        const next = stepIdx + 1;
        onSelectStep(next);
        onAnnounce(`Step ${next + 1} of ${steps.length}: ${steps[next]?.title ?? ""}`);
      } else if (e.key === "ArrowLeft" && stepIdx > 0) {
        e.preventDefault();
        const prev = stepIdx - 1;
        onSelectStep(prev);
        onAnnounce(`Step ${prev + 1} of ${steps.length}: ${steps[prev]?.title ?? ""}`);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stepIdx, steps, onSelectStep, onAnnounce]);

  const assetById = (id?: string | null): MediaAsset | undefined => {
    if (!id) return undefined;
    return [...lesson.audio_assets, ...lesson.visual_assets].find((a) => a.id === id);
  };

  const playSegment = (audioAssetId?: string | null, startSec?: number | null) => {
    const el = audioRef.current;
    if (!el || !audioAssetId) return;
    if (startSec !== undefined && startSec !== null) {
      el.currentTime = startSec;
    }
    void el.play().catch(() => {
      onAnnounce("Press play on the audio control to hear the recording.");
    });
  };

  const replayStepVideo = () => {
    if (stepVideoRef.current) {
      stepVideoRef.current.currentTime = 0;
      void stepVideoRef.current.play().catch(() => null);
    } else {
      setSnippetNonce((n) => n + 1);
    }
    if (currentStep) {
      onAnnounce(`Replaying video snippet for step ${currentStep.order}.`);
    }
  };

  const handleJumpToStep = (targetIndex: number) => {
    onSelectStep(targetIndex);
    stepSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const stepAudio = currentStep
    ? assetById(currentStep.audio_asset_id) ?? lesson.audio_assets[0]
    : lesson.audio_assets[0];

  return (
    <div
      className={`learner-with-rag ${ragMinimized ? "learner-rag-minimized" : ""}`}
      aria-label="Learner lesson experience"
    >
      <div className="learner-main-col">
      {lesson.is_sample && (
        <div className="banner banner-warn" role="note">
          <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Illustrative demo lesson:</strong>{" "}
            {lesson.sample_disclosure ||
              "For evaluation only. No real person's private media is used here."}
          </div>
        </div>
      )}

      {lesson.read_only_share && (
        <div className="banner" role="note">
          <UserCheck size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Shared read-only lesson:</strong> Published by {lesson.teacher_name} for{" "}
            {lesson.learner_name}.
          </div>
        </div>
      )}

      {/* Editorial Lesson Header */}
      <header style={{ marginBottom: 16 }}>
        <h2 style={{ marginBottom: 8 }}>{lesson.skill_title}</h2>
        {lesson.personal_intro && (
          <p style={{ fontSize: "1.02rem", color: "var(--muted-ink)", margin: 0 }}>
            {lesson.personal_intro}
          </p>
        )}
      </header>

      {/* 2x2 Key-Value Overview Grid */}
      <section className="meta-grid" aria-label="Lesson summary metadata">
        <div className="meta-cell">
          <div className="meta-label">Teacher</div>
          <div className="meta-value">{lesson.teacher_name}</div>
        </div>
        <div className="meta-cell">
          <div className="meta-label">For Learner</div>
          <div className="meta-value">{lesson.learner_name}</div>
        </div>
        <div className="meta-cell">
          <div className="meta-label">Story Map Milestones</div>
          <div className="meta-value">
            {lesson.illustration.html_labels.length > 0
              ? lesson.illustration.html_labels.join(" · ")
              : `${steps.length} steps`}
          </div>
        </div>
        <div className="meta-cell">
          <div className="meta-label">Tools Needed</div>
          <div className="meta-value">
            {lesson.tools.length > 0
              ? lesson.tools.map((t) => t.name).join(", ")
              : "None listed"}
          </div>
        </div>
      </section>

      {/* Visual Story Map & Veo Invitation (when generated assets exist) */}
      {(lesson.illustration.status !== "none" || lesson.video_job) && (
        <section className="card" aria-labelledby="visual-invitation-heading">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 14,
            }}
          >
            <h3 id="visual-invitation-heading" style={{ margin: 0 }}>
              Visual Story Map &amp; Invitation
            </h3>
            <span className="badge badge-ai">
              <Sparkles size={14} aria-hidden="true" />
              AI-generated visual aid
            </span>
          </div>

          <div className="grid-2">
            <div>
              {lesson.illustration.status === "succeeded" && lesson.illustration.asset_id ? (
                <img
                  src={api.mediaUrl(lesson.id, lesson.illustration.asset_id, shareToken)}
                  alt={`Illustrated story map for ${lesson.skill_title}: ${lesson.illustration.html_labels.join(", ")}`}
                  className="media-thumb"
                />
              ) : lesson.illustration.status === "failed" ||
                lesson.illustration.status === "blocked" ? (
                <div className="banner banner-error" role="alert">
                  <AlertCircle size={18} aria-hidden="true" />
                  <div>
                    <strong>Illustration {lesson.illustration.status}:</strong>{" "}
                    {lesson.illustration.error_message ||
                      "The image model did not return an illustration."}
                  </div>
                </div>
              ) : null}
            </div>

            {lesson.video_job && (
              <div>
                <div style={{ marginBottom: 8 }}>
                  <span className="badge badge-ai">
                    <Sparkles size={14} aria-hidden="true" />
                    {lesson.video_job.label || "AI-generated illustration in motion"}
                  </span>
                </div>

                {lesson.video_job.status === "succeeded" && lesson.video_job.asset_id ? (
                  <div>
                    <video
                      controls
                      muted
                      playsInline
                      className="media-thumb"
                      aria-label="AI-generated illustration in motion (muted by default)"
                      src={api.mediaUrl(lesson.id, lesson.video_job.asset_id, shareToken)}
                    />
                    <p className="field-hint">
                      Muted by default so it never speaks over the teacher&apos;s real voice.
                    </p>
                  </div>
                ) : lesson.video_job.status === "failed" ||
                  lesson.video_job.status === "cancelled" ? (
                  <div className="banner banner-error" role="alert">
                    <AlertCircle size={18} aria-hidden="true" />
                    <div>
                      <strong>Video {lesson.video_job.status}:</strong>{" "}
                      {lesson.video_job.error_message ||
                        "The video generation did not complete."}
                    </div>
                  </div>
                ) : (
                  <div className="card-subtle" role="status" aria-live="polite">
                    Video status: <strong>{lesson.video_job.status}</strong>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Active Step Document Card */}
      <section ref={stepSectionRef} className="card" aria-labelledby="steps-heading">
        {currentStep ? (
          <article aria-labelledby={`step-title-${currentStep.id}`}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                marginBottom: 14,
              }}
            >
              <div className="btn-row">
                <span className="mono" style={{ color: "var(--muted-ink)" }}>
                  STEP 0{currentStep.order} / 0{steps.length}
                </span>
                <span
                  className={`badge ${
                    currentStep.origin === "author" ? "badge-author" : "badge-ai"
                  }`}
                >
                  {currentStep.origin === "author"
                    ? "Teacher's own wording"
                    : "AI-structured from recording"}
                </span>
              </div>
              {currentStep.start_sec !== null && currentStep.start_sec !== undefined && (
                <span className="badge mono">
                  {formatSec(currentStep.start_sec)}
                  {currentStep.end_sec !== null && currentStep.end_sec !== undefined
                    ? ` – ${formatSec(currentStep.end_sec)}`
                    : ""}
                </span>
              )}
            </div>

            <h3
              id={`step-title-${currentStep.id}`}
              style={{ fontSize: "1.4rem", marginBottom: 10 }}
            >
              {currentStep.title}
            </h3>

            <p style={{ fontSize: "1.02rem" }}>{currentStep.explanation}</p>

            {/* Cut MP4 Video Snippet (primary) or YouTube Embed Fallback */}
            {(currentStep.video_clip_url || lesson.youtube_video_id) && (
              <div className="card-subtle" style={{ marginTop: 18, marginBottom: 18 }}>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    marginBottom: 12,
                  }}
                >
                  <strong style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                    <Video size={18} aria-hidden="true" />
                    Cut video snippet — Step {currentStep.order}
                    {currentStep.start_sec !== null && currentStep.start_sec !== undefined && (
                      <span className="badge mono">
                        {formatSec(currentStep.start_sec)}
                        {currentStep.end_sec !== null && currentStep.end_sec !== undefined
                          ? ` – ${formatSec(currentStep.end_sec)}`
                          : ""}
                      </span>
                    )}
                  </strong>
                  <div className="btn-row no-print">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={replayStepVideo}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      Replay clip
                    </button>
                    {currentStep.video_clip_url && hasStepCaptions && (
                      <button
                        type="button"
                        className={`btn btn-secondary ${showStepCaptions ? "btn-cc-active" : ""}`}
                        aria-pressed={showStepCaptions}
                        onClick={() => setShowStepCaptions((prev) => !prev)}
                      >
                        <Subtitles size={15} aria-hidden="true" />
                        CC
                      </button>
                    )}
                    {lesson.youtube_source_url && (
                      <a
                        href={`${lesson.youtube_source_url}&t=${Math.floor(
                          currentStep.start_sec ?? 0
                        )}s`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary"
                      >
                        <ExternalLink size={15} aria-hidden="true" />
                        Source Video
                      </a>
                    )}
                  </div>
                </div>

                {currentStep.video_clip_url ? (
                  <div className="video-player-shell">
                    <video
                      ref={stepVideoRef}
                      key={currentStep.video_clip_url}
                      controls
                      playsInline
                      preload="metadata"
                      className="step-video-player"
                      src={currentStep.video_clip_url}
                      onLoadedMetadata={(e) => {
                        const dur = e.currentTarget.duration;
                        if (Number.isFinite(dur) && dur > 0) setStepVideoDuration(dur);
                        setStepVideoTime(e.currentTarget.currentTime || 0);
                        if (e.currentTarget.textTracks && e.currentTarget.textTracks.length > 0) {
                          e.currentTarget.textTracks[0].mode =
                            showStepCaptions && hasStepCaptions ? "showing" : "hidden";
                        }
                      }}
                      onTimeUpdate={(e) => setStepVideoTime(e.currentTarget.currentTime || 0)}
                      onSeeked={(e) => setStepVideoTime(e.currentTarget.currentTime || 0)}
                      aria-label={`Step ${currentStep.order} video snippet: ${currentStep.title}`}
                    >
                      {stepVttUrl && (
                        <track
                          kind="captions"
                          src={stepVttUrl}
                          srcLang="en"
                          label="Captions"
                          default={showStepCaptions}
                        />
                      )}
                    </video>
                    {showStepCaptions && activeStepCaption && (
                      <div className="video-caption-bar" role="region" aria-label="Video captions">
                        <Subtitles size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>{activeStepCaption}</span>
                      </div>
                    )}
                  </div>
                ) : lesson.youtube_video_id ? (
                  <div className="video-embed-wrap">
                    <iframe
                      key={`${lesson.youtube_video_id}-${currentStep.id}-${snippetNonce}`}
                      src={`https://www.youtube.com/embed/${encodeURIComponent(
                        lesson.youtube_video_id
                      )}?start=${Math.floor(currentStep.start_sec ?? 0)}${
                        currentStep.end_sec !== null && currentStep.end_sec !== undefined
                          ? `&end=${Math.floor(currentStep.end_sec)}`
                          : ""
                      }&rel=0&modestbranding=1`}
                      title={`Step ${currentStep.order} video snippet: ${currentStep.title}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      className="video-embed-iframe"
                    />
                  </div>
                ) : null}
              </div>
            )}

            {/* Practical Tip Hint Block */}
            {currentStep.practical_tip && (
              <div className="hint-box">
                <div className="hint-title">
                  <Lightbulb size={16} aria-hidden="true" />
                  Teacher&apos;s practical tip
                </div>
                <p style={{ margin: 0 }}>{currentStep.practical_tip}</p>
              </div>
            )}

            {/* Hear it in their words / Transcript */}
            <div className="card-subtle" style={{ marginTop: 16 }}>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <strong style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <Volume2 size={18} aria-hidden="true" />
                  Transcript &amp; original voice
                </strong>
                {stepAudio && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => playSegment(stepAudio.id, currentStep.start_sec)}
                  >
                    Play from {formatSec(currentStep.start_sec ?? 0) || "0:00"}
                  </button>
                )}
              </div>

              {stepAudio && (
                <audio
                  ref={audioRef}
                  controls
                  style={{ width: "100%", marginTop: 10 }}
                  src={api.mediaUrl(lesson.id, stepAudio.id, shareToken)}
                  aria-label="Teacher's original voice recording"
                />
              )}

              {lesson.transcript.segments.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-expanded={showTranscript}
                    onClick={() => setShowTranscript((v) => !v)}
                  >
                    {showTranscript ? "Hide" : "Show"} transcript &amp; captions
                  </button>
                  {showTranscript && (
                    <div style={{ marginTop: 12 }}>
                      <p className="field-hint">{lesson.transcript.timestamp_disclaimer}</p>
                      <ul style={{ paddingLeft: 18, margin: "8px 0 0" }}>
                        {lesson.transcript.segments.map((seg) => (
                          <li key={seg.id} style={{ marginBottom: 6 }}>
                            <strong className="mono">
                              [{formatSec(seg.start_sec)} – {formatSec(seg.end_sec)}]
                            </strong>{" "}
                            {seg.text}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Real visual evidence */}
            {currentStep.visual_asset_ids.length > 0 && (
              <div className="grid-2" style={{ marginTop: 16 }}>
                {currentStep.visual_asset_ids.map((vid) => {
                  const asset = assetById(vid);
                  if (!asset) return null;
                  const src = api.mediaUrl(lesson.id, asset.id, shareToken);
                  return asset.kind === "video" ? (
                    <figure key={vid} style={{ margin: 0 }}>
                      <VideoClipPlayer
                        src={src}
                        startSec={currentStep.start_sec}
                        endSec={currentStep.end_sec}
                        zoom={currentStep.video_zoom}
                        crop={currentStep.video_crop}
                        mutedByDefault={Boolean(currentStep.video_muted)}
                        label={asset.caption || asset.filename}
                        captionText={currentStep.explanation}
                        captionCues={lesson.transcript.segments}
                      />
                    </figure>
                  ) : (
                    <figure key={vid} style={{ margin: 0 }}>
                      <img
                        src={src}
                        alt={asset.caption || asset.filename}
                        className="media-thumb"
                      />
                      <figcaption className="field-hint">
                        {asset.caption || asset.filename}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            )}

            {/* Step Navigation with Handholding "Done -> Next" Flow */}
            <nav className="step-nav-bar no-print" aria-label="Step navigation">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={stepIdx === 0}
                onClick={() => {
                  const prev = Math.max(0, stepIdx - 1);
                  onSelectStep(prev);
                  onAnnounce(`Step ${prev + 1} of ${steps.length}: ${steps[prev]?.title ?? ""}`);
                }}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                Previous step
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={markStepDoneAndAdvance}
              >
                {nextStep
                  ? `Done with Step ${currentStep.order} → Next: ${nextStep.title}`
                  : isCurrentDone
                  ? `All ${steps.length} steps completed`
                  : `Finish Step ${currentStep.order}`}
                {nextStep && <ArrowRight size={16} aria-hidden="true" />}
              </button>
            </nav>

            {completedStepIds.length === steps.length && steps.length > 0 && (
              <div className="banner banner-success" role="status" style={{ marginTop: 16, marginBottom: 0 }}>
                <span>
                  <strong>All {steps.length} steps complete!</strong> You can replay any clip or
                  ask the Lesson RAG Assistant below if you want to double-check a detail.
                </span>
              </div>
            )}
          </article>
        ) : (
          <p id="steps-heading">No steps have been published for this lesson yet.</p>
        )}
      </section>

      {/* Tools & Materials Reference */}
      <section className="card" aria-labelledby="tools-heading">
        <h3 id="tools-heading" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Wrench size={17} aria-hidden="true" />
          Tools &amp; materials
        </h3>
        {lesson.tools.length === 0 ? (
          <p style={{ color: "var(--muted-ink)" }}>No tools listed.</p>
        ) : (
          <ul style={{ paddingLeft: 18, margin: 0 }}>
            {lesson.tools.map((t) => (
              <li key={t.id} style={{ marginBottom: 10 }}>
                <strong>{t.name}</strong>
                {t.note ? ` — ${t.note}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>

      {/* Pinned Right Sidebar: Lesson RAG AI Assistant */}
      <aside
        className={`rag-sidebar no-print ${ragMinimized ? "rag-sidebar-minimized" : ""}`}
        aria-label="Lesson AI Assistant sidebar"
      >
        <LessonRagChat
          lesson={lesson}
          offlineFallback={offlineFallback}
          minimized={ragMinimized}
          onToggleMinimize={() => setRagMinimized((prev) => !prev)}
          onJumpToStep={handleJumpToStep}
          onAnnounce={onAnnounce}
        />
      </aside>
    </div>
  );
}
