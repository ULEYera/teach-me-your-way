import { LearnerQuestionResponse, LessonRecord } from "./types";

export const FALLBACK_SAMPLE_LESSON: LessonRecord = {
  id: "demo-cacio-e-pepe-youtube",
  teacher_name: "Chef Jack Ovens (YouTube Demo Reference)",
  learner_name: "Home Cook",
  skill_title: "Authentic Cacio e Pepe — Foolproof Emulsion",
  personal_intro:
    "Four core ingredients—spaghetti, freshly cracked black pepper, finely grated Pecorino Romano, and starchy pasta water. Watch each step's focused video snippet below so the cheese melts into a glossy sauce instead of clumping.",
  consent_given: true,
  consent_timestamp: "2026-12-05T00:00:00Z",
  is_sample: true,
  sample_disclosure:
    "Illustrative demo lesson referencing Chef Jack Ovens' public YouTube video (youtube.com/watch?v=fCu4ERVNGbk). Chef Jack Ovens did not participate in or endorse this prototype.",
  status: "approved",
  source_version: 1,
  approved_source_version: 1,
  youtube_video_id: "fCu4ERVNGbk",
  youtube_source_url: "https://www.youtube.com/watch?v=fCu4ERVNGbk",
  audio_assets: [],
  visual_assets: [],
  transcript: {
    original_text:
      "Bring salted water to a rolling boil and cook high-starch spaghetti while finely grating Pecorino Romano and cracking fresh black pepper. Toast the pepper dry in a large skillet until fragrant, then simmer a splash of starchy pasta water in the pan. Turn off the heat before transferring the pasta over, then toss vigorously with the Pecorino and incremental splashes of pasta water until glossy and creamy.",
    language_note: "English (demo summary aligned to YouTube video snippets)",
    translation_text: "",
    timestamp_disclaimer:
      "Snippet timestamps mark approximate sections of the 4:03 YouTube video; you can scrub or replay any snippet freely.",
    segments: [
      {
        id: "cacio-seg-1",
        start_sec: 0,
        end_sec: 65,
        text: "Prep the four ingredients—spaghetti, freshly cracked black pepper, finely grated Pecorino Romano—and boil the pasta in generously salted water.",
        unclear_phrases: [],
        origin: "author",
      },
      {
        id: "cacio-seg-2",
        start_sec: 65,
        end_sec: 120,
        text: "Dry-toast freshly cracked black pepper in a wide pan over medium heat for about 45–60 seconds until fragrant, then add starchy pasta water to simmer.",
        unclear_phrases: [],
        origin: "author",
      },
      {
        id: "cacio-seg-3",
        start_sec: 120,
        end_sec: 165,
        text: "Turn the heat completely off before transferring the spaghetti straight from the pot into the peppery pan water so the pan isn't scorching hot.",
        unclear_phrases: ["off the heat"],
        origin: "author",
      },
      {
        id: "cacio-seg-4",
        start_sec: 165,
        end_sec: 243,
        text: "Add finely grated Pecorino Romano off the heat and toss continuously with small splashes of reserved pasta water until a smooth, glossy emulsion coats every strand.",
        unclear_phrases: [],
        origin: "author",
      },
    ],
  },
  tools: [
    {
      id: "cacio-tool-1",
      name: "Large pot & wide skillet/pan",
      note: "Wide pan gives room to toss and emulsify the pasta evenly.",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
    {
      id: "cacio-tool-2",
      name: "Fine microplane or box grater",
      note: "Finely grated Pecorino Romano melts smoothly without clumping.",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
    {
      id: "cacio-tool-3",
      name: "Kitchen tongs & ladle/mug",
      note: "Transfer spaghetti directly from the pot and reserve starchy pasta water.",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
    {
      id: "cacio-tool-4",
      name: "Pepper mill or mortar & pestle",
      note: "Use freshly cracked black pepper (~1 tbsp / 50–70 cracks).",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
  ],
  steps: [
    {
      id: "cacio-step-1",
      order: 1,
      title: "Prep ingredients & boil starchy spaghetti",
      explanation:
        "Bring a large pot of water to a rolling boil and season generously with sea salt. Cook 350–450 g of high-starch spaghetti while you finely grate 1½ cups of Pecorino Romano and crack fresh black pepper.",
      practical_tip:
        "Grate the Pecorino as finely as possible before the pasta finishes—coarse shreds are much harder to melt smoothly and tend to clump.",
      start_sec: 0,
      end_sec: 65,
      video_clip_url: "/demo-clips/cacio-step-1.mp4",
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-1"],
    },
    {
      id: "cacio-step-2",
      order: 2,
      title: "Toast cracked black pepper & simmer with pasta water",
      explanation:
        "Place a wide pan over medium heat and dry-toast about 1 tablespoon of freshly cracked black pepper for 45–60 seconds until aromatic. Ladle in ½ to 1 cup of starchy boiling pasta water and let it gently simmer.",
      practical_tip:
        "Toasting the pepper dry wakes up its oils, and adding starchy pasta water immediately stops it from burning while building the base of your emulsion.",
      start_sec: 65,
      end_sec: 120,
      video_clip_url: "/demo-clips/cacio-step-2.mp4",
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-2"],
    },
    {
      id: "cacio-step-3",
      order: 3,
      title: "Turn off the heat & transfer spaghetti to the pan",
      explanation:
        "Just before the spaghetti reaches al dente, turn off the heat under both the pot and the skillet. Use tongs to move the spaghetti straight from the pot into the peppery pan water, letting extra starchy water cling to the strands.",
      practical_tip:
        "Turning the burner completely off is the #1 secret to avoiding clumped cheese—high direct heat causes Pecorino proteins to seize into stringy lumps.",
      start_sec: 120,
      end_sec: 165,
      video_clip_url: "/demo-clips/cacio-step-3.mp4",
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-3"],
    },
    {
      id: "cacio-step-4",
      order: 4,
      title: "Emulsify Pecorino Romano off-heat & plate immediately",
      explanation:
        "Add the finely grated Pecorino Romano off the heat and toss vigorously. Pour in small, incremental splashes of reserved pasta water while tossing continuously until the cheese melts into a glossy, creamy sauce that clings to every strand.",
      practical_tip:
        "Keep tossing—don't panic if it looks loose at first. Add pasta water a splash at a time until silky, then serve immediately while hot with an extra crack of pepper.",
      start_sec: 165,
      end_sec: 243,
      video_clip_url: "/demo-clips/cacio-step-4.mp4",
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-4"],
    },
  ],
  clarifications: [
    {
      id: "cacio-clar-1",
      question: "Why must the heat be turned completely off before adding the Pecorino Romano?",
      evidence_quote: "Turn off the heat before transferring the pasta and emulsifying the cheese",
      visual_asset_ids: [],
      answer_text:
        "Direct burner heat overheats the cheese proteins and makes the sauce clump and turn stringy. Residual heat from the pasta and starchy water melts it into a smooth emulsion.",
      status: "answered",
    },
  ],
  illustration: {
    asset_id: null,
    model_id: "illustrative-demo",
    location: "local",
    prompt_summary:
      "Cacio e Pepe flow: Boil & Grate -> Toast Pepper + Pasta Water -> Heat Off & Toss -> Glossy Emulsion",
    html_labels: [
      "1. Boil & Finely Grate",
      "2. Toast Pepper + Starchy Water",
      "3. Heat Off & Combine",
      "4. Toss into Glossy Emulsion",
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
  if (
    q.includes("clump") ||
    q.includes("heat") ||
    q.includes("off") ||
    q.includes("melt") ||
    q.includes("emuls")
  ) {
    return {
      answer:
        "In Steps 3 & 4, turn the heat completely off before adding finely grated Pecorino Romano—direct burner heat causes the cheese proteins to seize and clump. Toss vigorously off-heat with small splashes of starchy pasta water until glossy.",
      covered: true,
      cited_step_ids: ["cacio-step-3", "cacio-step-4"],
      cited_source_ids: ["cacio-seg-3", "cacio-seg-4"],
      model_id: "demo-grounded-index",
    };
  }
  if (q.includes("pepper") || q.includes("toast") || q.includes("burn")) {
    return {
      answer:
        "In Step 2, dry-toast about 1 tablespoon of freshly cracked black pepper over medium heat for 45–60 seconds until fragrant, then add ½ to 1 cup of starchy boiling pasta water immediately so it simmers instead of burning.",
      covered: true,
      cited_step_ids: ["cacio-step-2"],
      cited_source_ids: ["cacio-seg-2"],
      model_id: "demo-grounded-index",
    };
  }
  if (q.includes("cheese") || q.includes("pecorino") || q.includes("grate") || q.includes("pasta")) {
    return {
      answer:
        "In Step 1, cook 350–450 g of high-starch spaghetti in generously salted boiling water and grate 1½ cups of Pecorino Romano as finely as possible so it melts smoothly.",
      covered: true,
      cited_step_ids: ["cacio-step-1"],
      cited_source_ids: ["cacio-seg-1"],
      model_id: "demo-grounded-index",
    };
  }
  return {
    answer: "That wasn't covered in this lesson.",
    covered: false,
    cited_step_ids: [],
    cited_source_ids: [],
    model_id: "demo-grounded-index",
  };
}
