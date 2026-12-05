import { LessonRecord } from "./types";

export interface RagChunk {
  id: string;
  kind: "step" | "tool" | "transcript" | "clarification" | "intro";
  label: string;
  text: string;
  stepIndex?: number;
  startSec?: number | null;
  endSec?: number | null;
}

export interface RagCitation {
  chunkId: string;
  kind: RagChunk["kind"];
  label: string;
  stepIndex?: number;
  excerpt: string;
}

export interface RagAnswer {
  text: string;
  covered: boolean;
  citations: RagCitation[];
}

const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "is",
  "are",
  "was",
  "were",
  "be",
  "to",
  "of",
  "in",
  "on",
  "at",
  "for",
  "with",
  "and",
  "or",
  "it",
  "this",
  "that",
  "i",
  "you",
  "we",
  "do",
  "does",
  "did",
  "can",
  "should",
  "would",
  "could",
  "how",
  "what",
  "why",
  "when",
  "where",
  "my",
  "your",
  "me",
  "so",
  "if",
  "from",
  "into",
  "about",
  "just",
  "make",
  "use",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function stemLite(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

export function buildLessonIndex(lesson: LessonRecord): RagChunk[] {
  const chunks: RagChunk[] = [];
  const sortedSteps = [...lesson.steps].sort((a, b) => a.order - b.order);

  if (lesson.personal_intro) {
    chunks.push({
      id: "intro",
      kind: "intro",
      label: "Lesson Overview",
      text: `${lesson.skill_title}. ${lesson.personal_intro}`,
    });
  }

  sortedSteps.forEach((step, idx) => {
    chunks.push({
      id: `step-${step.id}`,
      kind: "step",
      label: `Step ${step.order}: ${step.title}`,
      text: `${step.title}. ${step.explanation} ${step.practical_tip || ""}`.trim(),
      stepIndex: idx,
      startSec: step.start_sec,
      endSec: step.end_sec,
    });
  });

  lesson.tools.forEach((tool) => {
    chunks.push({
      id: `tool-${tool.id}`,
      kind: "tool",
      label: `Tool: ${tool.name}`,
      text: `${tool.name}. ${tool.note || ""}`.trim(),
    });
  });

  lesson.clarifications
    .filter((c) => c.answer_text.trim().length > 0)
    .forEach((clar, idx) => {
      chunks.push({
        id: `clar-${clar.id}`,
        kind: "clarification",
        label: `Teacher Clarification #${idx + 1}`,
        text: `${clar.question} ${clar.evidence_quote} ${clar.answer_text}`.trim(),
      });
    });

  lesson.transcript.segments.forEach((seg, idx) => {
    const matchingStepIdx = sortedSteps.findIndex((s) => s.source_ids.includes(seg.id));
    chunks.push({
      id: `seg-${seg.id}`,
      kind: "transcript",
      label: `Transcript Segment ${idx + 1}`,
      text: seg.text,
      stepIndex: matchingStepIdx >= 0 ? matchingStepIdx : undefined,
      startSec: seg.start_sec,
      endSec: seg.end_sec,
    });
  });

  return chunks;
}

export function queryLessonRag(lesson: LessonRecord, question: string): RagAnswer {
  const qRaw = question.trim().toLowerCase();
  const qTokens = tokenize(question).map(stemLite);
  if (qTokens.length === 0) {
    return {
      text: "Ask a specific question about the steps, tools, or tips in this lesson.",
      covered: false,
      citations: [],
    };
  }

  const chunks = buildLessonIndex(lesson);
  const docTokens = chunks.map((c) => tokenize(c.text).map(stemLite));

  // Compute IDF across chunks
  const df = new Map<string, number>();
  for (const tokens of docTokens) {
    for (const uniq of new Set(tokens)) {
      df.set(uniq, (df.get(uniq) ?? 0) + 1);
    }
  }

  const scored = chunks
    .map((chunk, i) => {
      const tokens = docTokens[i];
      if (tokens.length === 0) return { chunk, score: 0, matchedTerms: 0 };

      let score = 0;
      let matchedTerms = 0;
      const chunkSet = new Set(tokens);
      const lowerText = chunk.text.toLowerCase();

      for (const qt of new Set(qTokens)) {
        const hit =
          chunkSet.has(qt) ||
          Array.from(chunkSet).some(
            (ct) => ct.length >= 4 && qt.length >= 4 && (ct.startsWith(qt) || qt.startsWith(ct))
          );
        if (hit) {
          matchedTerms += 1;
          const idf = Math.log(1 + chunks.length / (1 + (df.get(qt) ?? 1)));
          score += 1 + idf;
        }
      }

      // Bonus for exact phrase substring match
      if (qRaw.length >= 5 && lowerText.includes(qRaw)) {
        score += 2.5;
      }
      // Slight preference for primary step & clarification chunks over raw transcript duplicates
      if (chunk.kind === "step" || chunk.kind === "clarification") {
        score *= 1.15;
      }

      return { chunk, score, matchedTerms };
    })
    .filter((item) => item.matchedTerms > 0)
    .sort((a, b) => b.score - a.score);

  // Strict grounding check: require meaningful lexical overlap with lesson content
  const top = scored[0];
  if (!top || top.score < 1.8) {
    return {
      text: "That wasn't covered in this lesson.",
      covered: false,
      citations: [],
    };
  }

  // Deduplicate by stepIndex/label and pick top 2-3 supporting chunks
  const picked: typeof scored = [];
  const seenLabels = new Set<string>();
  for (const item of scored) {
    if (picked.length >= 3) break;
    if (item.score < top.score * 0.45) break;
    if (seenLabels.has(item.chunk.label)) continue;
    seenLabels.add(item.chunk.label);
    picked.push(item);
  }

  const primary = picked[0].chunk;
  const secondary = picked[1]?.chunk;

  let answerText = `${primary.label}: ${primary.text}`;
  if (secondary && secondary.kind !== primary.kind) {
    answerText += `\n\nAlso noted in ${secondary.label}: ${secondary.text}`;
  }

  const citations: RagCitation[] = picked.map(({ chunk }) => ({
    chunkId: chunk.id,
    kind: chunk.kind,
    label: chunk.label,
    stepIndex: chunk.stepIndex,
    excerpt: chunk.text.length > 120 ? `${chunk.text.slice(0, 117)}...` : chunk.text,
  }));

  return {
    text: answerText,
    covered: true,
    citations,
  };
}
