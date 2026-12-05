import { Contrast, Eye, Type } from "lucide-react";

export interface ComfortSettings {
  largeText: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
}

interface AccessibilityBarProps {
  settings: ComfortSettings;
  onChange: (next: ComfortSettings) => void;
}

export function AccessibilityBar({ settings, onChange }: AccessibilityBarProps) {
  return (
    <aside
      className="comfort-bar no-print"
      aria-label="Reading comfort and accessibility controls"
    >
      <div className="comfort-group">
        <span style={{ fontWeight: 600 }}>Reading comfort:</span>
        <button
          type="button"
          className="comfort-btn"
          aria-pressed={settings.largeText}
          onClick={() => onChange({ ...settings, largeText: !settings.largeText })}
        >
          <Type size={16} aria-hidden="true" />
          Large text: {settings.largeText ? "On" : "Off"}
        </button>

        <button
          type="button"
          className="comfort-btn"
          aria-pressed={settings.highContrast}
          onClick={() => onChange({ ...settings, highContrast: !settings.highContrast })}
        >
          <Contrast size={16} aria-hidden="true" />
          High contrast: {settings.highContrast ? "On" : "Off"}
        </button>

        <button
          type="button"
          className="comfort-btn"
          aria-pressed={settings.reducedMotion}
          onClick={() => onChange({ ...settings, reducedMotion: !settings.reducedMotion })}
        >
          <Eye size={16} aria-hidden="true" />
          Reduce motion: {settings.reducedMotion ? "On" : "Off"}
        </button>
      </div>

      <span style={{ color: "var(--muted-ink)" }}>
        Keyboard: Tab to navigate, Left/Right arrows between lesson steps
      </span>
    </aside>
  );
}
