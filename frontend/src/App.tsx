import React, { useEffect, useState } from "react";
import { BookOpen, Lock, LogOut, Scissors } from "lucide-react";
import { api } from "./api";
import { AuthorStudio } from "./components/AuthorStudio";
import { LearnerView } from "./components/LearnerView";
import { HealthInfo, LessonRecord } from "./types";

type AppView = "sample" | "studio" | "shared";

export function App() {
  const [view, setView] = useState<AppView>("sample");
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [accessCode, setAccessCode] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [sampleLesson, setSampleLesson] = useState<LessonRecord | null>(null);
  const [sharedLesson, setSharedLesson] = useState<LessonRecord | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("share");

    api.health().then(setHealth).catch(() => null);
    api
      .getSession()
      .then((s) => setAuthorized(s.authorized))
      .catch(() => setAuthorized(false));

    if (token) {
      setShareToken(token);
      setView("shared");
      api
        .getSharedLesson(token)
        .then(setSharedLesson)
        .catch((err) =>
          setShareError(err instanceof Error ? err.message : "Shared lesson unavailable.")
        );
    } else {
      api.getSampleLesson().then(setSampleLesson).catch(() => null);
    }
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      await api.unlock(accessCode);
      setAuthorized(true);
      setAccessCode("");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Unlock failed.");
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setAuthorized(false);
    setView("sample");
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1 className="brand-title">
            <Scissors size={22} style={{ verticalAlign: "-3px", marginRight: 8, color: "var(--terracotta)" }} />
            Teach Me Your Way
          </h1>
          <p className="brand-tagline">Not just the steps. The way you do it.</p>
        </div>

        <nav className="nav-pills" aria-label="Primary navigation">
          <button
            type="button"
            className={`pill-btn ${view === "sample" ? "active" : ""}`}
            onClick={() => {
              setView("sample");
              if (!sampleLesson) api.getSampleLesson().then(setSampleLesson).catch(() => null);
            }}
          >
            <BookOpen size={15} style={{ marginRight: 5, verticalAlign: "-2px" }} />
            Sample Lesson
          </button>
          <button
            type="button"
            className={`pill-btn ${view === "studio" ? "active" : ""}`}
            onClick={() => setView("studio")}
          >
            <Lock size={15} style={{ marginRight: 5, verticalAlign: "-2px" }} />
            Author Studio
          </button>
          {authorized && (
            <button type="button" className="pill-btn" onClick={handleLogout}>
              <LogOut size={15} style={{ marginRight: 5, verticalAlign: "-2px" }} />
              Lock Studio
            </button>
          )}
        </nav>
      </header>

      <main>
        {view === "shared" && (
          <div>
            {shareError ? (
              <div className="banner banner-error">{shareError}</div>
            ) : sharedLesson ? (
              <LearnerView lesson={sharedLesson} shareToken={shareToken} />
            ) : (
              <div className="card">Loading shared lesson...</div>
            )}
          </div>
        )}

        {view === "sample" && (
          <div>
            {sampleLesson ? (
              <LearnerView lesson={sampleLesson} />
            ) : (
              <div className="card">Loading illustrative sample lesson...</div>
            )}
          </div>
        )}

        {view === "studio" && (
          <div>
            {!authorized ? (
              <form className="card" style={{ maxWidth: 480 }} onSubmit={handleUnlock}>
                <h3>Unlock Author Studio</h3>
                <p style={{ color: "var(--muted-ink)", fontSize: "0.94rem" }}>
                  To protect Google Cloud model quotas on a public demo URL, creating lessons and
                  running AI analysis/media generation requires an authorised demo access code.
                </p>
                <div className="field-group">
                  <label className="field-label" htmlFor="demo-access-code">
                    Demo access code
                  </label>
                  <input
                    id="demo-access-code"
                    type="password"
                    className="input"
                    required
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="Enter authoring access code"
                  />
                </div>
                {authError && <div className="banner banner-error">{authError}</div>}
                <button type="submit" className="btn btn-primary">
                  Unlock Authoring
                </button>
              </form>
            ) : (
              <AuthorStudio health={health} />
            )}
          </div>
        )}
      </main>

      <footer className="footer-note">
        <p style={{ margin: "0 0 6px" }}>
          {health?.data_processing_notice ||
            "Hosted on Cloud Run. Media sent to Google models may be processed in model-supported regions."}
        </p>
        <p style={{ margin: 0 }}>
          Server-enforced generation limits and project request caps help bound usage, though they
          are not an exact dollar-level billing guarantee.
        </p>
      </footer>
    </div>
  );
}

export default App;
