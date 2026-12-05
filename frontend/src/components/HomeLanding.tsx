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

export function HomeLanding({
  comfort,
  onChangeComfort,
  onOpenSample,
  onOpenStudio,
}: HomeLandingProps) {
  return (
    <div className="landing-page">
      {/* Clean Sticky Landing Navbar */}
      <header className="landing-nav">
        <div className="landing-container landing-nav-inner">
          <div className="sidebar-brand" style={{ padding: 0 }}>
            <span className="brand-mark" aria-hidden="true">
              <Compass size={19} />
            </span>
            <div>
              <span className="brand-title" style={{ display: "block" }}>
                Teach Me Your Way
              </span>
              <span className="brand-tagline" style={{ display: "block" }}>
                Not just the steps. The way you do it.
              </span>
            </div>
          </div>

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
        {/* Hero Section */}
        <section className="landing-hero">
          <div className="landing-container landing-hero-grid">
            <div className="landing-hero-copy">
              <div className="landing-pill anim-fade-up anim-delay-1">
                <span className="pulse-dot" aria-hidden="true" />
                Accessible skill-sharing workshop
              </div>

              <h1 className="landing-h1 anim-fade-up anim-delay-2">
                Pass down a craft with their voice, advice, and reasons still beside you.
              </h1>

              <p className="landing-lead anim-fade-up anim-delay-3">
                Turn a teacher&apos;s spoken explanation, workspace photos, and practical tips
                into a calm, step-by-step interactive guide—reviewed and approved by the person
                who knows it best.
              </p>

              <div className="btn-row anim-fade-up anim-delay-4" style={{ marginTop: 26 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={onOpenSample}
                >
                  Explore Sample Lesson
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  onClick={onOpenStudio}
                >
                  Open Teacher Studio
                </button>
              </div>

              {/* Compact Reading Comfort Strip right in Hero */}
              <div
                className="landing-comfort-row anim-fade-up anim-delay-4"
                role="region"
                aria-label="Reading comfort controls"
              >
                <span className="mono" style={{ color: "var(--muted-ink)" }}>
                  COMFORT:
                </span>
                <button
                  type="button"
                  className="chip-btn"
                  aria-pressed={comfort.largeText}
                  onClick={() =>
                    onChangeComfort({ ...comfort, largeText: !comfort.largeText })
                  }
                >
                  <Type size={14} aria-hidden="true" style={{ marginRight: 6 }} />
                  Large text {comfort.largeText ? "On" : "Off"}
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
                  High contrast {comfort.highContrast ? "On" : "Off"}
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
                  Reduce motion {comfort.reducedMotion ? "On" : "Off"}
                </button>
              </div>
            </div>

            {/* Interactive Animated Modality Preview Card */}
            <div
              className="hero-preview-card anim-fade-up anim-delay-3"
              aria-label="Preview of the four-modality lesson flow"
            >
              <div className="hero-preview-header">
                <span className="mono" style={{ color: "var(--muted-ink)" }}>
                  ILLUSTRATIVE STORY · FABRIC POUCH
                </span>
                <span className="badge badge-author">Teacher Approved</span>
              </div>

              <h2 className="hero-preview-title">Hand-Stitched Keepsake Fabric Pouch</h2>
              <p className="field-hint" style={{ marginTop: 0, marginBottom: 16 }}>
                Four connected Google AI modalities working in one coherent author-to-learner
                flow:
              </p>

              <div className="modality-stack">
                <div className="modality-row">
                  <span className="modality-icon" aria-hidden="true">
                    <AudioLines size={18} />
                  </span>
                  <div>
                    <strong>1. Speech to Editable Transcript</strong>
                    <span className="field-hint" style={{ margin: 0 }}>
                      Preserves the teacher&apos;s phrasing with editable timestamps.
                    </span>
                  </div>
                </div>

                <div className="modality-row">
                  <span className="modality-icon" aria-hidden="true">
                    <Eye size={18} />
                  </span>
                  <div>
                    <strong>2. Vision &amp; Clarification</strong>
                    <span className="field-hint" style={{ margin: 0 }}>
                      Links photos of tools and steps, flagging uncertain details.
                    </span>
                  </div>
                </div>

                <div className="modality-row">
                  <span className="modality-icon" aria-hidden="true">
                    <ImageIcon size={18} />
                  </span>
                  <div>
                    <strong>3. Illustrated Story Map</strong>
                    <span className="field-hint" style={{ margin: 0 }}>
                      Lesson-specific illustration paired with accessible HTML labels.
                    </span>
                  </div>
                </div>

                <div className="modality-row">
                  <span className="modality-icon" aria-hidden="true">
                    <Film size={18} />
                  </span>
                  <div>
                    <strong>4. Invitation in Motion</strong>
                    <span className="field-hint" style={{ margin: 0 }}>
                      Muted-by-default AI clip that never speaks over the teacher.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works — Clean 3-Card Row */}
        <section className="landing-section" aria-labelledby="how-heading">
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
                  Record voice directly in the browser or upload audio, workspace photos, and a
                  short clip—with explicit consent and clear file limits.
                </p>
              </article>

              <article className="feature-card">
                <span className="feature-icon" aria-hidden="true">
                  <CheckCircle2 size={20} />
                </span>
                <h3>Clarify &amp; approve</h3>
                <p>
                  Answer a few high-value clarification prompts, confirm visual links, reorder
                  steps with accessible controls, and approve before publishing.
                </p>
              </article>

              <article className="feature-card">
                <span className="feature-icon" aria-hidden="true">
                  <Sparkles size={20} />
                </span>
                <h3>Learn at your own pace</h3>
                <p>
                  Step through the guide with original audio excerpts, practical tips, and
                  grounded Q&amp;A that never invents advice not in the lesson.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Accessibility & Trust Strip */}
        <section className="landing-section" aria-labelledby="a11y-heading">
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
