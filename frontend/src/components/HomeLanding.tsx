import { useState } from "react";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  CheckCircle2,
  Compass,
  Contrast,
  Eye,
  Film,
  Image as ImageIcon,
  Keyboard,
  Mic,
  PenTool,
  Play,
  ShieldCheck,
  Sparkles,
  Type,
} from "lucide-react";
import { ComfortSettings } from "./AccessibilityBar";

interface HomeLandingProps {
  comfort: ComfortSettings;
  onChangeComfort: (next: ComfortSettings) => void;
  onOpenSample: () => void;
  onOpenStudio: () => void;
}

const STAGE_TABS = [
  {
    id: "voice",
    num: "01",
    label: "Voice & Transcript",
    icon: AudioLines,
    badge: "Speech to Text · gemini-3.5-transcribe",
    title: "Preserves their exact phrasing, not generic AI prose",
    quote:
      "“Turn the burner completely off before adding finely grated Pecorino Romano—high direct heat causes the cheese to seize and clump.”",
    detail:
      "Produces an editable transcript with approximate timestamps and flags unclear phrases like “not too tight” for the teacher to clarify.",
  },
  {
    id: "vision",
    num: "02",
    label: "Vision & Clarify",
    icon: Eye,
    badge: "Computer Vision · gemini-4-hydrogen",
    title: "Links real workspace photos to tools and steps",
    quote:
      "Clarification prompt: “You said ‘off the heat.’ How hot should the pan be when the cheese goes in?”",
    detail:
      "Extracts tools (shears, chalk, ruler) from uploaded photos or screen/video recordings, and asks the teacher to confirm uncertain links before approving.",
  },
  {
    id: "storymap",
    num: "03",
    label: "Story Map",
    icon: ImageIcon,
    badge: "Image Generation · gemini-nano-banana-2.1",
    title: "Generates a lesson-specific visual story map",
    quote: "1. Boil & Finely Grate  →  2. Toast Pepper  →  3. Heat Off & Toss  →  4. Glossy Emulsion",
    detail:
      "Creates a calm workshop illustration reviewed by the teacher—and renders all key labels as accessible HTML outside the image for screen readers.",
  },
  {
    id: "motion",
    num: "04",
    label: "Motion Invitation",
    icon: Film,
    badge: "Video Generation · Illustration in Motion",
    title: "A gentle AI-generated illustration in motion",
    quote: "Labelled “AI-generated illustration in motion” · Muted by default",
    detail:
      "Durable asynchronous video job persisted across restarts. Muted by default so it never impersonates or speaks over the teacher's real voice.",
  },
] as const;

export function HomeLanding({
  comfort,
  onChangeComfort,
  onOpenSample,
  onOpenStudio,
}: HomeLandingProps) {
  const [activeTabId, setActiveTabId] = useState<(typeof STAGE_TABS)[number]["id"]>("voice");
  const activeTab = STAGE_TABS.find((t) => t.id === activeTabId) ?? STAGE_TABS[0];

  return (
    <div className="landing-page">
      {/* Minimalist Frosted Top Navbar (Lazyweb Arcade pattern) */}
      <header className="landing-nav">
        <div className="landing-container landing-nav-inner">
          <div className="sidebar-brand" style={{ padding: 0 }}>
            <span className="brand-mark" aria-hidden="true">
              <Compass size={19} />
            </span>
            <span className="brand-title">Teach Me Your Way</span>
          </div>

          <nav className="landing-nav-links no-print" aria-label="Page sections">
            <a href="#interactive-stage" className="landing-link">
              Interactive Preview
            </a>
            <a href="#how-it-works" className="landing-link">
              How it works
            </a>
            <a href="#accessibility" className="landing-link">
              Accessibility
            </a>
          </nav>

          <div className="btn-row no-print">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onOpenSample}
            >
              <BookOpen size={16} aria-hidden="true" />
              Sample Lesson
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onOpenStudio}
            >
              <PenTool size={16} aria-hidden="true" />
              Teacher Studio
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {/* Centered Editorial Hero with Soft Botanical Emerald Glow */}
        <section className="landing-hero-centered">
          <div className="landing-container">
            <div className="hero-center-stack">
              <div className="landing-pill anim-fade-up anim-delay-1">
                <span className="pulse-dot" aria-hidden="true" />
                Accessible skill-sharing workshop
              </div>

              <h1 className="landing-h1-centered anim-fade-up anim-delay-2">
                Not just the steps.
                <br />
                The way you do it.
              </h1>

              <p className="landing-lead-centered anim-fade-up anim-delay-3">
                Help an experienced person pass down a practical skill—keeping their voice,
                practical tips, and reasons beside the learner at every step.
              </p>

              <div
                className="btn-row anim-fade-up anim-delay-4"
                style={{ justifyContent: "center", marginTop: 26 }}
              >
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={onOpenSample}
                >
                  <Play size={16} aria-hidden="true" />
                  Explore Sample Lesson
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  onClick={onOpenStudio}
                >
                  Open Teacher Studio
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              </div>

              {/* Compact Reading Comfort Strip */}
              <div
                className="hero-comfort-bar anim-fade-up anim-delay-4"
                role="region"
                aria-label="Reading comfort controls"
              >
                <button
                  type="button"
                  className="chip-btn"
                  aria-pressed={comfort.largeText}
                  onClick={() =>
                    onChangeComfort({ ...comfort, largeText: !comfort.largeText })
                  }
                >
                  <Type size={14} aria-hidden="true" style={{ marginRight: 6 }} />
                  Large text: {comfort.largeText ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  aria-pressed={comfort.highContrast}
                  onClick={() =>
                    onChangeComfort({ ...comfort, highContrast: !comfort.highContrast })
                  }
                >
                  <Contrast size={14} aria-hidden="true" style={{ marginRight: 6 }} />
                  High contrast: {comfort.highContrast ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  aria-pressed={comfort.reducedMotion}
                  onClick={() =>
                    onChangeComfort({ ...comfort, reducedMotion: !comfort.reducedMotion })
                  }
                >
                  <Eye size={14} aria-hidden="true" style={{ marginRight: 6 }} />
                  Reduce motion: {comfort.reducedMotion ? "On" : "Off"}
                </button>
              </div>
            </div>

            {/* Central Browser-Framed Interactive Demo Stage (Arcade pattern) */}
            <div
              id="interactive-stage"
              className="stage-frame anim-fade-up anim-delay-4"
              aria-label="Interactive four-modality lesson preview"
            >
              <div className="stage-chrome">
                <div className="stage-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <span className="mono" style={{ color: "var(--muted-ink)" }}>
                  DEMO COURSE · AUTHENTIC CACIO E PEPE (VIDEO SNIPPETS PER STEP)
                </span>
                <span className="badge badge-author">Teacher Approved</span>
              </div>

              {/* Interactive Modality Switcher Tabs */}
              <div className="stage-tabs" role="tablist" aria-label="Explore four modalities">
                {STAGE_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const selected = tab.id === activeTabId;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className={`stage-tab ${selected ? "active" : ""}`}
                      onClick={() => setActiveTabId(tab.id)}
                    >
                      <Icon size={16} aria-hidden="true" />
                      <span>
                        <span className="mono" style={{ marginRight: 5, opacity: 0.7 }}>
                          {tab.num}
                        </span>
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Live Animated Stage Panel */}
              <div key={activeTab.id} className="stage-panel anim-panel" role="tabpanel">
                <div className="stage-panel-copy">
                  <span className="badge badge-ai" style={{ marginBottom: 12 }}>
                    {activeTab.badge}
                  </span>
                  <h2 style={{ fontSize: "1.45rem", marginBottom: 10 }}>{activeTab.title}</h2>
                  <div className="hint-box" style={{ margin: "14px 0" }}>
                    <p style={{ margin: 0, fontWeight: 500 }}>{activeTab.quote}</p>
                  </div>
                  <p style={{ color: "var(--muted-ink)", margin: 0 }}>{activeTab.detail}</p>
                </div>

                <div className="stage-panel-cta">
                  <div className="card-subtle" style={{ height: "100%" }}>
                    <span className="mono" style={{ color: "var(--primary)" }}>
                      TRY IT LIVE
                    </span>
                    <h3 style={{ marginTop: 6, marginBottom: 8 }}>
                      Walk through the 4-step Cacio e Pepe video course
                    </h3>
                    <p className="field-hint" style={{ marginTop: 0, marginBottom: 18 }}>
                      Each step plays its own timestamped YouTube video snippet, paired with
                      keyboard navigation, practical tips, and grounded Q&amp;A.
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ width: "100%" }}
                      onClick={onOpenSample}
                    >
                      Launch Interactive Sample
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works — Clean 3-Card Row */}
        <section id="how-it-works" className="landing-section" aria-labelledby="how-heading">
          <div className="landing-container">
            <div style={{ marginBottom: 24 }}>
              <span className="mono" style={{ color: "var(--accent)" }}>
                THE AUTHOR-TO-LEARNER FLOW
              </span>
              <h2 id="how-heading" style={{ marginTop: 6, marginBottom: 8 }}>
                Simple for the teacher. Clear for the learner.
              </h2>
            </div>

            <div className="landing-grid-3">
              <article className="feature-card">
                <span className="feature-icon" aria-hidden="true">
                  <Mic size={20} />
                </span>
                <h3>Capture in their words</h3>
                <p>
                  Record voice or screen + audio in the browser, or upload files and workspace
                  photos—with explicit consent and server-enforced limits.
                </p>
              </article>

              <article className="feature-card">
                <span className="feature-icon" aria-hidden="true">
                  <CheckCircle2 size={20} />
                </span>
                <h3>Clarify &amp; approve</h3>
                <p>
                  Answer high-value clarification prompts, confirm visual links, reorder steps
                  with accessible Up/Down buttons, and approve before publishing.
                </p>
              </article>

              <article className="feature-card">
                <span className="feature-icon" aria-hidden="true">
                  <Sparkles size={20} />
                </span>
                <h3>Learn at your own pace</h3>
                <p>
                  Step through the guide with original voice excerpts, practical tips, and
                  grounded Q&amp;A that never invents advice absent from the lesson.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Accessibility & Trust Strip */}
        <section id="accessibility" className="landing-section" aria-labelledby="a11y-heading">
          <div className="landing-container">
            <div className="a11y-banner-card">
              <div>
                <span className="mono" style={{ color: "var(--accent)" }}>
                  DESIGNED FOR EVERYONE
                </span>
                <h2 id="a11y-heading" style={{ marginTop: 6, marginBottom: 8 }}>
                  Built for older teachers, mobile learners, and screen readers
                </h2>
                <p style={{ color: "var(--muted-ink)", margin: 0 }}>
                  Every control meets 44×44px touch targets and WCAG AA/AAA contrast, with
                  keyboard navigation, transcripts, accessible HTML labels outside generated
                  images, and a one-click Reading Comfort bar.
                </p>
              </div>
              <div className="a11y-badges">
                <span className="badge badge-author">
                  <Keyboard size={14} aria-hidden="true" />
                  Full keyboard nav
                </span>
                <span className="badge badge-author">
                  <ShieldCheck size={14} aria-hidden="true" />
                  Consent &amp; grounded Q&amp;A
                </span>
                <span className="badge badge-author">
                  <Contrast size={14} aria-hidden="true" />
                  High contrast &amp; large text
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container">
          <p style={{ margin: 0, color: "var(--muted-ink)", fontSize: "0.86rem" }}>
            Teach Me Your Way — Illustrative prototype for passing practical skills across
            generations.
          </p>
        </div>
      </footer>
    </div>
  );
}
