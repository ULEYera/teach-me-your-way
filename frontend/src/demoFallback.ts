import { LearnerQuestionResponse, LessonRecord } from "./types";

export const FALLBACK_SAMPLE_LESSON: LessonRecord = {
  id: "sample-keepsake-fabric-pouch",
  teacher_name: "Master Tailor Lim (Illustrative Sample)",
  learner_name: "Junior Apprentice",
  skill_title: "Hand-Stitched Keepsake Fabric Pouch",
  personal_intro:
    "Illustrative example: A calm three-step guide to cutting, pressing, and backstitching a small lined keepsake pouch so the corners stay crisp and the seam holds for years.",
  consent_given: true,
  consent_timestamp: "2026-12-05T00:00:00Z",
  is_sample: true,
  sample_disclosure:
    "Illustrative sample lesson for evaluation only. It demonstrates the learner experience without using any real person's private media or fabricated history.",
  status: "approved",
  source_version: 1,
  approved_source_version: 1,
  audio_assets: [],
  visual_assets: [],
  transcript: {
    original_text:
      "Start by pressing your outer cotton and lining flat before you ever pick up the shears. Leave a full centimetre seam allowance—not too tight to the edge, or the weave will fray when you turn it right-side out. When you reach the corners, trim diagonally just outside the stitch line so they lie flat.",
    language_note: "English (illustrative sample script)",
    translation_text: "",
    timestamp_disclaimer:
      "Illustrative sample segments. Real uploaded recordings display editable, model-proposed timestamps.",
    segments: [
      {
        id: "sample-seg-1",
        start_sec: 0,
        end_sec: 14,
        text: "Start by pressing your outer cotton and lining flat before you ever pick up the shears.",
        unclear_phrases: [],
        origin: "author",
      },
      {
        id: "sample-seg-2",
        start_sec: 14,
        end_sec: 29,
        text: "Leave a full centimetre seam allowance—not too tight to the edge, or the weave will fray when you turn it right-side out.",
        unclear_phrases: ["not too tight"],
        origin: "author",
      },
      {
        id: "sample-seg-3",
        start_sec: 29,
        end_sec: 44,
        text: "When you reach the corners, trim diagonally just outside the stitch line so they lie flat.",
        unclear_phrases: [],
        origin: "author",
      },
    ],
  },
  tools: [
    {
      id: "sample-tool-1",
      name: "Tailor's fabric shears",
      note: "Keep dedicated to fabric only so blades stay sharp.",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
    {
      id: "sample-tool-2",
      name: "Cotton thread & hand-sewing needle",
      note: "Use doubled cotton thread waxed lightly to prevent tangling.",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
    {
      id: "sample-tool-3",
      name: "Tailor's chalk & 15 cm ruler",
      note: "Mark the 1 cm seam line lightly on the wrong side.",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
  ],
  steps: [
    {
      id: "sample-step-1",
      order: 1,
      title: "Press and mark the 1 cm seam line",
      explanation:
        "Press both the outer fabric and soft lining completely flat before cutting. Measure two matching 14 cm × 18 cm rectangles and chalk a 1 cm seam border on the wrong side.",
      practical_tip:
        "If the fabric shifts under your ruler, rest the heel of your palm on the ruler rather than pinching the cloth.",
      start_sec: 0,
      end_sec: 14,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["sample-seg-1"],
    },
    {
      id: "sample-step-2",
      order: 2,
      title: "Backstitch with steady, even tension",
      explanation:
        "Pin right sides together, leaving a 5 cm turning gap along the bottom edge. Use a small overlapping backstitch along the chalked 1 cm line—firm enough to hold, without puckering the cotton.",
      practical_tip:
        "Not too tight means the fabric stays flat between stitches; if it ripples, gently smooth the cloth along the thread before your next stitch.",
      start_sec: 14,
      end_sec: 29,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["sample-seg-2"],
    },
    {
      id: "sample-step-3",
      order: 3,
      title: "Clip corners, turn, and close the gap",
      explanation:
        "Trim each corner diagonally about 3 mm outside the stitch line (never cut through the thread). Turn right-side out, coax corners gently with a blunt wooden point, press, and ladder-stitch the turning gap closed.",
      practical_tip:
        "Never poke corners with scissors tips—use a rounded chopstick or bone folder so you don't pierce the corner.",
      start_sec: 29,
      end_sec: 44,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["sample-seg-3"],
    },
  ],
  clarifications: [
    {
      id: "sample-clar-1",
      question:
        "You mentioned keeping the seam 'not too tight.' What should the learner look for?",
      evidence_quote: "Leave a full centimetre seam allowance—not too tight to the edge",
      visual_asset_ids: [],
      answer_text:
        "Watch the fabric between stitches: it should lie completely flat with no rippling, and stay at least 1 cm inside the raw edge.",
      status: "answered",
    },
  ],
  illustration: {
    asset_id: null,
    model_id: "illustrative-sample",
    location: "local",
    prompt_summary:
      "Illustrative sample layout: Press & Mark -> Backstitch 1 cm -> Clip & Turn",
    html_labels: [
      "1. Press & Chalk 1 cm",
      "2. Even Backstitch",
      "3. Clip Corners & Turn",
    ],
    source_version: 1,
    approved_by_teacher: true,
    stale: false,
    status: "none",
  },
  video_job: null,
  share: { enabled: false, publish_consent: false },
  provenance: {
    analysis_attempts: 0,
    image_generations: 0,
    video_generations: 0,
  },
  created_at: "2026-12-05T00:00:00Z",
  updated_at: "2026-12-05T00:00:00Z",
  approved_at: "2026-12-05T00:00:00Z",
};

export function answerSampleLocally(question: string): LearnerQuestionResponse {
  const q = question.toLowerCase();
  if (q.includes("tight") || q.includes("stitch") || q.includes("pucker") || q.includes("seam")) {
    return {
      answer:
        "In Step 2, Master Tailor Lim notes to leave a 1 cm seam allowance and keep backstitches firm without puckering—'not too tight' means the fabric lies flat between stitches.",
      covered: true,
      cited_step_ids: ["sample-step-2"],
      cited_source_ids: ["sample-seg-2"],
      model_id: "local-sample-fallback",
    };
  }
  if (q.includes("corner") || q.includes("trim") || q.includes("turn") || q.includes("chopstick")) {
    return {
      answer:
        "In Step 3, trim each corner diagonally about 3 mm outside the stitch line, then coax corners gently with a blunt wooden point like a rounded chopstick—never scissors tips.",
      covered: true,
      cited_step_ids: ["sample-step-3"],
      cited_source_ids: ["sample-seg-3"],
      model_id: "local-sample-fallback",
    };
  }
  if (q.includes("press") || q.includes("cut") || q.includes("size") || q.includes("ruler")) {
    return {
      answer:
        "In Step 1, press both outer fabric and lining flat first, cut two 14 cm × 18 cm rectangles, and rest the heel of your palm on the ruler so the cloth doesn't shift.",
      covered: true,
      cited_step_ids: ["sample-step-1"],
      cited_source_ids: ["sample-seg-1"],
      model_id: "local-sample-fallback",
    };
  }
  return {
    answer: "That wasn't covered in this lesson.",
    covered: false,
    cited_step_ids: [],
    cited_source_ids: [],
    model_id: "local-sample-fallback",
  };
}
