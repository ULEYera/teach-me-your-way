import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Compass,
  Contrast,
  Download,
  Eye,
  Home,
  PenTool,
  Printer,
  Type,
} from "lucide-react";
import { api } from "./api";
import { ComfortSettings } from "./components/AccessibilityBar";
import { HomeLanding } from "./components/HomeLanding";
import { LearnerView } from "./components/LearnerView";
import { TeacherStudio } from "./components/TeacherStudio";
import { FALLBACK_SAMPLE_LESSON } from "./demoFallback";
import { HealthInfo, LessonRecord } from "./types";

type AppMode = "home" | "learner" | "teacher";

export function App() {
  const [mode, setMode] = useState<AppMode>("home");
  const [stepIdx, setStepIdx] = useState(0);
  const [comfort, setComfort] = useState<ComfortSettings>({
    largeText: false,
    highContrast: false,
    reducedMotion: false,
  });

  const [announcement, setAnnouncement] = useState("");
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [authorized, setAuthorized] = useState(false);

  const [activeLesson, setActiveLesson] = useState<LessonRecord>(FALLBACK_SAMPLE_LESSON);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const announce = useCallback((msg: string) => {
    setAnnouncement("");
    window.setTimeout(() => setAnnouncement(msg), 30);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-text-size", comfort.largeText ? "large" : "default");
    root.setAttribute("data-contrast", comfort.highContrast ? "high" : "standard");
    root.setAttribute("data-motion", comfort.reducedMotion ? "reduced" : "standard");
  }, [comfort]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("share");

    const init = async () => {
      try {
        const [h, s] = await Promise.all([api.health(), api.getSession()]);
        setHealth(h);
        setAuthorized(s.authorized);
        setOfflineFallback(false);
      } catch {
        setOfflineFallback(true);
      }

      if (token) {
        setShareToken(token);
        setMode("learner");
        try {
          const shared = await api.getSharedLesson(token);
          setActiveLesson(shared);
          setStepIdx(0);
          setShareError(null);
        } catch (err) {
          setShareError(
            err instanceof Error
              ? err.message
              : "This shared lesson link is invalid or has been revoked."
          );
        }
        return;
      }

      try {
        const sample = await api.getSampleLesson();
        setActiveLesson(sample);
        setStepIdx(0);
      } catch {
        setActiveLesson(FALLBACK_SAMPLE_LESSON);
      }
    };

    void init();
  }, []);

  const openSample = async () => {
    setShareToken(null);
    setShareError(null);
    setMode("learner");
    setStepIdx(0);
    try {
      const sample = await api.getSampleLesson();
      setActiveLesson(sample);
      setOfflineFallback(false);
    } catch {
      setActiveLesson(FALLBACK_SAMPLE_LESSON);
      setOfflineFallback(true);
    }
    announce("Opened illustrative sample lesson.");
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(activeLesson, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeLesson.skill_title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    announce("Lesson exported as JSON.");
  };

  const sortedSteps = [...activeLesson.steps].sort((a, b) => a.order - b.order);

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {mode === "home" ? (
        <HomeLanding
          comfort={comfort}
          onChangeComfort={setComfort}
          onOpenSample={() => void openSample()}
          onOpenStudio={() => {
            setMode("teacher");
            announce("Opened Teacher Studio.");
          }}
        />
      ) : (
        <div className="app-frame">
          <aside className="app-sidebar no-print" aria-label="Workspace and lesson navigation">
            <div className="sidebar-brand">
              <span className="brand-mark" aria-hidden="true">
                <Compass size={19} />
              </span>
              <div>
                <h1 className="brand-title">Teach Me Your Way</h1>
                <p className="brand-tagline">Not just the steps.</p>
              </div>
            </div>

            <nav aria-label="Primary workspace navigation">
              <div className="sidebar-group-label">Workspace</div>
              <div className="sidebar-nav">
                <button
                  type="button"
                  className="sidebar-item"
                  onClick={() => {
                    setMode("home");
                    announce("Returned to Home.");
                  }}
                >
                  <Home size={17} aria-hidden="true" />
                  Home
                </button>
                <button
                  type="button"
                  className={`sidebar-item ${mode === "learner" ? "active" : ""}`}
                  aria-current={mode === "learner" ? "page" : undefined}
                  onClick={() => void openSample()}
                >
                  <BookOpen size={17} aria-hidden="true" />
                  Learner View
                </button>
                <button
                  type="button"
                  className={`sidebar-item ${mode === "teacher" ? "active" : ""}`}
                  aria-current={mode === "teacher" ? "page" : undefined}
                  onClick={() => {
                    setMode("teacher");
                    announce("Switched to Teacher Studio.");
                  }}
                >
                  <PenTool size={17} aria-hidden="true" />
                  Teacher Studio
                </button>
              </div>
            </nav>

            {mode === "learner" && sortedSteps.length > 0 && (
              <nav aria-label="Lesson steps outline">
                <div className="sidebar-group-label">
                  Lesson Steps ({stepIdx + 1}/{sortedSteps.length})
                </div>
                <div
                  className="seg-progress"
                  role="progressbar"
                  aria-valuenow={stepIdx + 1}
                  aria-valuemin={1}
                  aria-valuemax={sortedSteps.length}
                  aria-label={`Lesson progress: step ${stepIdx + 1} of ${sortedSteps.length}`}
                >
                  {sortedSteps.map((s, idx) => (
                    <span
                      key={s.id}
                      className={`seg-bar ${idx <= stepIdx ? "done" : ""}`}
                    />
                  ))}
                </div>
                <div className="sidebar-nav">
                  {sortedSteps.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`sidebar-item ${idx === stepIdx ? "active" : ""}`}
                      aria-current={idx === stepIdx ? "step" : undefined}
                      onClick={() => {
                        setStepIdx(idx);
                        announce(`Step ${idx + 1} of ${sortedSteps.length}: ${s.title}`);
                      }}
                    >
                      <span className="mono" style={{ opacity: 0.7 }}>
                        0{idx + 1}
                      </span>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                        {s.title}
                      </span>
                    </button>
                  ))}
                </div>
              </nav>
            )}

            <div className="sidebar-footer" role="region" aria-label="Reading comfort controls">
              <div className="sidebar-group-label" style={{ paddingLeft: 2 }}>
                Reading Comfort
              </div>
              <button
                type="button"
                className="comfort-toggle"
                aria-pressed={comfort.largeText}
                onClick={() => setComfort((c) => ({ ...c, largeText: !c.largeText }))}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <Type size={15} aria-hidden="true" />
                  Large text
                </span>
                <span className="mono">{comfort.largeText ? "ON" : "OFF"}</span>
              </button>
              <button
                type="button"
                className="comfort-toggle"
                aria-pressed={comfort.highContrast}
                onClick={() => setComfort((c) => ({ ...c, highContrast: !c.highContrast }))}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <Contrast size={15} aria-hidden="true" />
                  High contrast
                </span>
                <span className="mono">{comfort.highContrast ? "ON" : "OFF"}</span>
              </button>
              <button
                type="button"
                className="comfort-toggle"
                aria-pressed={comfort.reducedMotion}
                onClick={() => setComfort((c) => ({ ...c, reducedMotion: !c.reducedMotion }))}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <Eye size={15} aria-hidden="true" />
                  Reduce motion
                </span>
                <span className="mono">{comfort.reducedMotion ? "ON" : "OFF"}</span>
              </button>
            </div>
          </aside>

          <div className="app-sheet">
            <header className="sheet-topbar no-print">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="mono" style={{ color: "var(--muted-ink)" }}>
                  {mode === "learner" ? "LEARNER / LESSON" : "TEACHER / STUDIO"}
                </span>
                {mode === "learner" && (
                  <span className="badge badge-author">{activeLesson.status}</span>
                )}
              </div>

              {mode === "learner" && (
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => window.print()}
                  >
                    <Printer size={16} aria-hidden="true" />
                    Print
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleExportJson}
                  >
                    <Download size={16} aria-hidden="true" />
                    Export JSON
                  </button>
                </div>
              )}
            </header>

            <main id="main-content" tabIndex={-1} className="sheet-content">
              {shareError ? (
                <div className="banner banner-error" role="alert">
                  <span>{shareError}</span>
                </div>
              ) : mode === "learner" ? (
                <LearnerView
                  lesson={activeLesson}
                  stepIdx={stepIdx}
                  onSelectStep={setStepIdx}
                  shareToken={shareToken}
                  offlineFallback={offlineFallback}
                  onAnnounce={announce}
                />
              ) : (
                <TeacherStudio
                  authorized={authorized}
                  health={health}
                  onUnlocked={() => setAuthorized(true)}
                  onOpenLearnerPreview={(lesson) => {
                    setShareToken(null);
                    setActiveLesson(lesson);
                    setStepIdx(0);
                    setMode("learner");
                    announce(`Previewing ${lesson.skill_title} in Learner View.`);
                  }}
                  onAnnounce={announce}
                />
              )}

              <footer className="footer-note">
                <p style={{ margin: 0 }}>
                  Teach Me Your Way — Keyboard: Tab to navigate, Left/Right arrows between lesson
                  steps.{" "}
                  {health?.data_processing_notice ||
                    "Uploaded media may be processed in supported Google Cloud model regions."}
                </p>
              </footer>
            </main>
          </div>
        </div>
      )}
    </>
  );
}

export default App;
