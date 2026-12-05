import { LearnerQuestionResponse, LessonRecord } from "./types";

export const FALLBACK_SAMPLE_LESSON: LessonRecord = {
  id: "demo-cacio-e-pepe-youtube",
  teacher_name: "Chef Jack Ovens (YouTube Demo Reference)",
  learner_name: "Home Cook",
  skill_title: "Authentic Cacio e Pepe — One Focus at a Time",
  personal_intro:
    "Take it one calm action at a time. Each step below focuses on just ONE thing—from grating the Pecorino to tossing the final glossy emulsion—paired with its own short video clip.",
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
      "Finely grate the Pecorino Romano first. Crack fresh black pepper into a small bowl. Salt the boiling water generously and drop in the spaghetti. Dry-toast the black pepper in a wide pan until fragrant, then ladle in starchy pasta water to simmer gently. Turn off the heat completely before transferring the spaghetti with tongs. Add the grated Pecorino off-heat and toss vigorously with small splashes of pasta water until glossy and creamy. Plate immediately and finish with fresh pepper.",
    language_note: "English (8 single-focus micro-steps aligned to cut video clips)",
    translation_text: "",
    timestamp_disclaimer:
      "Each micro-step plays its own dedicated cut clip from the 4:03 demo video; replay any clip as many times as you need.",
    segments: [
      {
        id: "cacio-seg-1",
        start_sec: 0,
        end_sec: 30,
        text: "Start by finely grating 1½ cups of Pecorino Romano on a microplane or fine grater so it melts smoothly later.",
        unclear_phrases: [],
        origin: "author",
      },
      {
        id: "cacio-seg-2",
        start_sec: 30,
        end_sec: 55,
        text: "Freshly crack about 1 tablespoon (50–70 cracks) of whole black peppercorns and keep them in a small bowl beside the stove.",
        unclear_phrases: [],
        origin: "author",
      },
      {
        id: "cacio-seg-3",
        start_sec: 55,
        end_sec: 85,
        text: "Bring a large pot of water to a rolling boil, season generously with sea salt, and drop in 350–450 g of high-starch spaghetti.",
        unclear_phrases: [],
        origin: "author",
      },
      {
        id: "cacio-seg-4",
        start_sec: 85,
        end_sec: 115,
        text: "Place a wide skillet over medium heat and dry-toast the cracked black pepper for 45–60 seconds until aromatic.",
        unclear_phrases: [],
        origin: "author",
      },
      {
        id: "cacio-seg-5",
        start_sec: 115,
        end_sec: 145,
        text: "Ladle ½ to 1 cup of starchy boiling pasta water straight into the pan with the toasted pepper and let it gently simmer.",
        unclear_phrases: [],
        origin: "author",
      },
      {
        id: "cacio-seg-6",
        start_sec: 145,
        end_sec: 175,
        text: "Just before al dente, turn the heat completely OFF on both burners and transfer the spaghetti straight into the peppery pan with tongs.",
        unclear_phrases: ["off the heat"],
        origin: "author",
      },
      {
        id: "cacio-seg-7",
        start_sec: 175,
        end_sec: 215,
        text: "Off the heat, sprinkle in the finely grated Pecorino Romano and toss vigorously, adding tiny splashes of reserved pasta water until silky and glossy.",
        unclear_phrases: [],
        origin: "author",
      },
      {
        id: "cacio-seg-8",
        start_sec: 215,
        end_sec: 243,
        text: "Plate immediately while hot and finish with a light sprinkle of Pecorino Romano and one final crack of black pepper.",
        unclear_phrases: [],
        origin: "author",
      },
    ],
  },
  tools: [
    {
      id: "cacio-tool-1",
      name: "Fine microplane or box grater",
      note: "Used in Step 1 to grate Pecorino Romano into a light, snow-like powder.",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
    {
      id: "cacio-tool-2",
      name: "Pepper mill or mortar & pestle",
      note: "Used in Step 2 for ~1 tbsp (50–70 cracks) of fresh black pepper.",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
    {
      id: "cacio-tool-3",
      name: "Large pot & wide skillet/pan",
      note: "Used in Steps 3–7 for boiling spaghetti and tossing the emulsion.",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
    {
      id: "cacio-tool-4",
      name: "Kitchen tongs & ladle/mug",
      note: "Used in Steps 5–7 to ladle starchy pasta water and lift spaghetti without draining it away.",
      visual_asset_ids: [],
      confirmed: true,
      origin: "author",
    },
  ],
  steps: [
    {
      id: "cacio-step-1",
      order: 1,
      title: "Finely grate the Pecorino Romano",
      explanation:
        "Focus only on the cheese right now. Use a microplane or the finest side of a box grater to grate 1½ cups (120–160 g) of Pecorino Romano into a light, fluffy pile, then set the bowl aside.",
      practical_tip:
        "The finer the cheese, the faster it melts into a smooth cream. Thick shreds are the #1 cause of grainy lumps.",
      start_sec: 39,
      end_sec: 54,
      video_clip_url: "/demo-clips/cacio-micro-1.mp4",
      video_zoom: 1.25,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-1"],
    },
    {
      id: "cacio-step-2",
      order: 2,
      title: "Crack the black pepper fresh",
      explanation:
        "Focus only on grinding the pepper. Crack about 1 tablespoon (50–70 twists on a pepper mill, or crush whole peppercorns in a mortar) into a small dish so you can pour it in all at once later.",
      practical_tip:
        "Pre-grinding into a small bowl stops you from awkwardly twisting a pepper mill over a hot pan while trying not to burn it.",
      start_sec: 55,
      end_sec: 63,
      video_clip_url: "/demo-clips/cacio-micro-2.mp4",
      video_zoom: 1.25,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-2"],
    },
    {
      id: "cacio-step-3",
      order: 3,
      title: "Salt the boiling water & drop the spaghetti",
      explanation:
        "Bring your large pot of water to a rolling boil, add a generous pinch of sea salt, and drop in 350–450 g of spaghetti. Stir once after 30 seconds so the strands don't stick together.",
      practical_tip:
        "Use a little less water than usual if you like—concentrated starchy pasta water makes the cheese sauce naturally thicker and silkier.",
      start_sec: 69,
      end_sec: 84,
      video_clip_url: "/demo-clips/cacio-micro-3.mp4",
      video_zoom: 1.15,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-3"],
    },
    {
      id: "cacio-step-4",
      order: 4,
      title: "Dry-toast the cracked black pepper",
      explanation:
        "Place a dry, wide skillet over medium heat. Pour in your bowl of cracked black pepper and swirl gently for 45–60 seconds—just until you smell a warm, nutty pepper aroma.",
      practical_tip:
        "Keep the heat at medium, never high. The moment it smells fragrant, you are ready for the next step—don't let it smoke.",
      start_sec: 85,
      end_sec: 102,
      video_clip_url: "/demo-clips/cacio-micro-4.mp4",
      video_zoom: 1.25,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-4"],
    },
    {
      id: "cacio-step-5",
      order: 5,
      title: "Ladle starchy pasta water into the pepper pan",
      explanation:
        "Scoop ½ to 1 cup of hot, cloudy pasta water straight from the spaghetti pot and pour it into the skillet with the toasted pepper. Let it bubble gently into a fragrant pepper broth.",
      practical_tip:
        "Adding pasta water right away halts the toasting so the pepper never burns, while infusing the starchy water with pepper oils.",
      start_sec: 104,
      end_sec: 131,
      video_clip_url: "/demo-clips/cacio-micro-5.mp4",
      video_zoom: 1.2,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-5"],
    },
    {
      id: "cacio-step-6",
      order: 6,
      title: "Turn OFF the heat & transfer the spaghetti",
      explanation:
        "Just before the spaghetti is fully al dente, switch OFF the heat under both the pot and the skillet. Use tongs to lift the pasta straight into the pepper pan—do not drain the pot in the sink.",
      practical_tip:
        "Always turn the burner completely OFF before the cheese goes anywhere near the pan. Direct burner heat makes Pecorino seize into rubbery clumps.",
      start_sec: 134,
      end_sec: 148,
      video_clip_url: "/demo-clips/cacio-micro-6.mp4",
      video_zoom: 1.2,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-6"],
    },
    {
      id: "cacio-step-7",
      order: 7,
      title: "Add the Pecorino off-heat & toss into a glossy sauce",
      explanation:
        "With the heat still OFF, add your finely grated Pecorino Romano and toss vigorously with tongs. Add small splashes of reserved pasta water one at a time while tossing until a smooth, glossy cream coats every strand.",
      practical_tip:
        "Keep moving the pasta! If the sauce looks too thick, add a tablespoon of pasta water and keep tossing; residual heat does all the melting.",
      start_sec: 149,
      end_sec: 192,
      video_clip_url: "/demo-clips/cacio-micro-7.mp4",
      video_zoom: 1.25,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-7"],
    },
    {
      id: "cacio-step-8",
      order: 8,
      title: "Plate immediately & finish with fresh pepper",
      explanation:
        "Twirl the hot spaghetti onto warm plates right away so the emulsion stays silky. Top with a light dusting of extra Pecorino Romano and one final crack of black pepper.",
      practical_tip:
        "Cacio e Pepe thickens quickly as it cools—serve it the moment it leaves the pan.",
      start_sec: 194,
      end_sec: 216,
      video_clip_url: "/demo-clips/cacio-micro-8.mp4",
      video_zoom: 1.2,
      visual_asset_ids: [],
      link_confidence: "author_linked",
      origin: "author",
      source_ids: ["cacio-seg-8"],
    },
  ],
  clarifications: [
    {
      id: "cacio-clar-1",
      question: "Why must the heat be turned completely off before adding the Pecorino Romano?",
      evidence_quote: "Switch OFF the heat before transferring the pasta and adding the cheese",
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
      "8 single-focus micro-steps: Grate Cheese -> Crack Pepper -> Boil Pasta -> Toast Pepper -> Add Water -> Heat Off -> Emulsify -> Plate",
    html_labels: [
      "1. Grate Pecorino",
      "2. Crack Pepper",
      "3. Boil Spaghetti",
      "4. Toast Pepper",
      "5. Add Pasta Water",
      "6. Turn Heat Off",
      "7. Toss & Emulsify",
      "8. Plate Hot",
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
        "In Steps 6 & 7, turn the heat completely OFF before adding finely grated Pecorino Romano—direct burner heat causes cheese proteins to seize and clump. Toss vigorously off-heat with small splashes of starchy pasta water until glossy.",
      covered: true,
      cited_step_ids: ["cacio-step-6", "cacio-step-7"],
      cited_source_ids: ["cacio-seg-6", "cacio-seg-7"],
      model_id: "demo-grounded-index",
    };
  }
  if (q.includes("pepper") || q.includes("toast") || q.includes("burn") || q.includes("grind") || q.includes("crack")) {
    return {
      answer:
        "In Step 2, freshly crack 1 tbsp (50–70 twists) of black pepper into a small bowl first. Then in Step 4, dry-toast it over medium heat for 45–60 seconds until fragrant, and immediately ladle in starchy pasta water (Step 5) so it never burns.",
      covered: true,
      cited_step_ids: ["cacio-step-2", "cacio-step-4", "cacio-step-5"],
      cited_source_ids: ["cacio-seg-2", "cacio-seg-4", "cacio-seg-5"],
      model_id: "demo-grounded-index",
    };
  }
  if (q.includes("cheese") || q.includes("pecorino") || q.includes("grate")) {
    return {
      answer:
        "In Step 1, focus only on finely grating 1½ cups (120–160 g) of Pecorino Romano using a microplane or fine grater so it melts into a smooth cream without grainy lumps.",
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
