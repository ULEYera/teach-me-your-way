export interface CaptionCueInput {
  start_sec?: number | null;
  end_sec?: number | null;
  text: string;
}

export interface TimedCue {
  start: number;
  end: number;
  text: string;
}

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, "0");
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, "0");
}

export function formatVttTimestamp(sec: number): string {
  const safe = Math.max(0, sec);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
  return `${pad2(hours)}:${pad2(mins)}:${pad2(secs)}.${pad3(ms)}`;
}

/**
 * Resolve WebVTT/subtitle cues aligned to the played video's timeline.
 * When `isRelativeStart` is true (e.g., server-cut clip whose t=0 corresponds to `clipStartSec`),
 * cue times are shifted by `-clipStartSec`.
 */
export function buildAlignedCues(opts: {
  captionText?: string | null;
  captionCues?: CaptionCueInput[];
  clipStartSec?: number | null;
  clipEndSec?: number | null;
  durationSec?: number | null;
  isRelativeStart: boolean;
}): TimedCue[] {
  const { captionText, captionCues, clipStartSec, clipEndSec, durationSec, isRelativeStart } = opts;
  const hasStart = clipStartSec !== null && clipStartSec !== undefined && !Number.isNaN(clipStartSec);
  const hasEnd = clipEndSec !== null && clipEndSec !== undefined && !Number.isNaN(clipEndSec);
  const boundStart = hasStart ? Math.max(0, clipStartSec!) : 0;
  const boundEnd = hasEnd ? Math.max(boundStart + 0.5, clipEndSec!) : null;
  const offset = isRelativeStart ? boundStart : 0;

  const usable = (captionCues ?? []).filter((c) => c.text && c.text.trim().length > 0);
  const mapped: TimedCue[] = [];

  for (const cue of usable) {
    const cStart = cue.start_sec !== null && cue.start_sec !== undefined && !Number.isNaN(cue.start_sec)
      ? Math.max(0, cue.start_sec)
      : boundStart;
    const cEnd = cue.end_sec !== null && cue.end_sec !== undefined && !Number.isNaN(cue.end_sec)
      ? Math.max(cStart + 0.5, cue.end_sec)
      : boundEnd ?? cStart + 6;

    // Include cues that overlap [boundStart, boundEnd] when clip bounds are defined
    if (hasStart || hasEnd) {
      if (boundEnd !== null && cStart >= boundEnd) continue;
      if (cEnd <= boundStart) continue;
    }

    const clampedStart = Math.max(boundStart, cStart);
    const clampedEnd = boundEnd !== null ? Math.min(boundEnd, cEnd) : cEnd;
    const relStart = Math.max(0, clampedStart - offset);
    const relEnd = Math.max(relStart + 0.5, clampedEnd - offset);
    mapped.push({ start: relStart, end: relEnd, text: cue.text.trim() });
  }

  if (mapped.length > 0) {
    return mapped.sort((a, b) => a.start - b.start);
  }

  const trimmed = captionText?.trim();
  if (!trimmed) return [];

  const relStart = isRelativeStart ? 0 : boundStart;
  const fallbackSpan =
    durationSec && Number.isFinite(durationSec) && durationSec > 0
      ? isRelativeStart
        ? durationSec
        : Math.max(relStart + 1, durationSec)
      : boundEnd !== null
        ? Math.max(relStart + 1, boundEnd - offset)
        : relStart + 600;

  return [{ start: relStart, end: Math.max(relStart + 1, fallbackSpan), text: trimmed }];
}

export function buildWebVtt(cues: TimedCue[]): string {
  const lines = ["WEBVTT", ""];
  cues.forEach((cue, idx) => {
    lines.push(String(idx + 1));
    lines.push(`${formatVttTimestamp(cue.start)} --> ${formatVttTimestamp(cue.end)}`);
    lines.push(cue.text);
    lines.push("");
  });
  return lines.join("\n");
}

export function findActiveCaption(cues: TimedCue[], currentTime: number): string {
  if (cues.length === 0) return "";
  const active = cues.find((c) => currentTime >= c.start - 0.15 && currentTime <= c.end + 0.15);
  if (active) return active.text;
  return cues[0].text;
}
