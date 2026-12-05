export type OriginType = "model" | "author";
export type LinkConfidence = "confirmed" | "needs_confirmation" | "author_linked";
export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";
export type LessonStatus = "draft" | "analyzed" | "approved" | "deleted";

export interface MediaAsset {
  id: string;
  kind: "audio" | "image" | "video" | "generated_image" | "generated_video";
  filename: string;
  mime_type: string;
  size_bytes: number;
  duration_sec?: number | null;
  storage_key: string;
  gcs_uri?: string | null;
  caption: string;
  created_at: string;
}

export interface VideoCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TranscriptSegment {
  id: string;
  audio_asset_id?: string | null;
  visual_asset_ids?: string[];
  start_sec?: number | null;
  end_sec?: number | null;
  text: string;
  unclear_phrases: string[];
  origin: OriginType;
  video_crop?: VideoCrop | null;
}

export interface TranscriptData {
  original_text: string;
  language_note: string;
  translation_text: string;
  timestamp_disclaimer: string;
  segments: TranscriptSegment[];
}

export interface ToolItem {
  id: string;
  name: string;
  note: string;
  visual_asset_ids: string[];
  confirmed: boolean;
  origin: OriginType;
}

export interface LessonStep {
  id: string;
  order: number;
  title: string;
  explanation: string;
  practical_tip: string;
  audio_asset_id?: string | null;
  start_sec?: number | null;
  end_sec?: number | null;
  visual_asset_ids: string[];
  link_confidence: LinkConfidence;
  origin: OriginType;
  source_ids: string[];
  video_clip_url?: string | null;
  video_zoom?: number | null;
  video_muted?: boolean | null;
  video_crop?: VideoCrop | null;
}

export interface ClarificationItem {
  id: string;
  question: string;
  evidence_quote: string;
  audio_asset_id?: string | null;
  start_sec?: number | null;
  end_sec?: number | null;
  visual_asset_ids: string[];
  answer_text: string;
  answer_audio_asset_id?: string | null;
  status: "open" | "answered" | "dismissed";
}

export interface GeneratedIllustration {
  asset_id?: string | null;
  model_id: string;
  location: string;
  prompt_summary: string;
  html_labels: string[];
  source_version: number;
  approved_by_teacher: boolean;
  stale: boolean;
  status: "none" | "succeeded" | "failed" | "blocked";
  error_message?: string | null;
  created_at?: string | null;
}

export interface VideoJobSummary {
  job_id: string;
  status: JobStatus;
  operation_name?: string | null;
  model_id: string;
  location: string;
  asset_id?: string | null;
  source_version: number;
  stale: boolean;
  muted_by_default: boolean;
  label: string;
  error_message?: string | null;
  cancel_disclosed_note?: string | null;
  updated_at: string;
}

export interface VideoJobRecord {
  job_id: string;
  lesson_id: string;
  idempotency_key: string;
  source_version: number;
  status: JobStatus;
  operation_name?: string | null;
  asset_id?: string | null;
  model_id: string;
  location: string;
  error_message?: string | null;
  cancel_disclosed_note?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShareSettings {
  enabled: boolean;
  publish_consent: boolean;
  token?: string | null;
  revoked_at?: string | null;
}

export interface ProvenanceInfo {
  audio_model?: string | null;
  vision_model?: string | null;
  lesson_model?: string | null;
  image_model?: string | null;
  video_model?: string | null;
  text_location?: string | null;
  image_location?: string | null;
  video_location?: string | null;
  analysis_attempts: number;
  image_generations: number;
  video_generations: number;
}

export interface LessonRecord {
  id: string;
  teacher_name: string;
  learner_name: string;
  skill_title: string;
  personal_intro: string;
  consent_given: boolean;
  consent_timestamp: string;
  is_sample: boolean;
  sample_disclosure: string;
  status: LessonStatus;
  source_version: number;
  approved_source_version?: number | null;
  audio_assets: MediaAsset[];
  visual_assets: MediaAsset[];
  transcript: TranscriptData;
  tools: ToolItem[];
  steps: LessonStep[];
  clarifications: ClarificationItem[];
  illustration: GeneratedIllustration;
  video_job?: VideoJobSummary | null;
  share?: ShareSettings;
  provenance: ProvenanceInfo;
  created_at: string;
  updated_at: string;
  approved_at?: string | null;
  read_only_share?: boolean;
  youtube_video_id?: string | null;
  youtube_source_url?: string | null;
}

export interface LearnerQuestionResponse {
  answer: string;
  covered: boolean;
  cited_step_ids: string[];
  cited_source_ids: string[];
  model_id?: string | null;
}

export interface HealthInfo {
  status: string;
  project_configured: boolean;
  app_region: string;
  models: Record<string, string>;
  locations: Record<string, string>;
  global_generations_used: number;
  max_global_generation_requests: number;
  data_processing_notice: string;
  limits: {
    max_audio_bytes: number;
    max_audio_duration_sec: number;
    max_image_bytes: number;
    max_images_per_lesson: number;
    max_video_bytes: number;
    max_video_duration_sec: number;
    max_video_generations_per_lesson: number;
    max_image_generations_per_lesson: number;
    max_analysis_retries_per_lesson: number;
  };
}
