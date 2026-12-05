from typing import Literal, Optional
from pydantic import BaseModel, Field, model_validator


OriginType = Literal["model", "author"]
LinkConfidence = Literal["confirmed", "needs_confirmation", "author_linked"]
JobStatus = Literal["queued", "running", "succeeded", "failed", "cancelled"]
LessonStatus = Literal["draft", "analyzed", "approved", "deleted"]


class MediaAsset(BaseModel):
    id: str
    kind: Literal["audio", "image", "video", "generated_image", "generated_video"]
    filename: str
    mime_type: str
    size_bytes: int
    duration_sec: Optional[float] = None
    storage_key: str
    gcs_uri: Optional[str] = None
    caption: str = ""
    created_at: str


class VideoCrop(BaseModel):
    x: float = Field(default=0.0, ge=0.0, le=0.95)
    y: float = Field(default=0.0, ge=0.0, le=0.95)
    w: float = Field(default=1.0, gt=0.049, le=1.0)
    h: float = Field(default=1.0, gt=0.049, le=1.0)

    @model_validator(mode="after")
    def clamp_bounds(self) -> "VideoCrop":
        if self.x + self.w > 1.0:
            self.w = max(0.05, round(1.0 - self.x, 4))
        if self.y + self.h > 1.0:
            self.h = max(0.05, round(1.0 - self.y, 4))
        return self


class TranscriptSegment(BaseModel):
    id: str
    audio_asset_id: Optional[str] = None
    visual_asset_ids: list[str] = Field(default_factory=list)
    start_sec: Optional[float] = Field(default=None, ge=0.0)
    end_sec: Optional[float] = Field(default=None, ge=0.0)
    text: str
    unclear_phrases: list[str] = Field(default_factory=list)
    origin: OriginType = "model"
    video_crop: Optional[VideoCrop] = None

    @model_validator(mode="after")
    def validate_timestamps(self) -> "TranscriptSegment":
        if self.start_sec is not None and self.end_sec is not None:
            if self.end_sec < self.start_sec:
                raise ValueError("end_sec cannot be earlier than start_sec")
        return self


class TranscriptData(BaseModel):
    original_text: str = ""
    language_note: str = ""
    translation_text: str = ""
    timestamp_disclaimer: str = (
        "Timestamps are model-proposed approximations and may be imperfect; edit as needed."
    )
    segments: list[TranscriptSegment] = Field(default_factory=list)


class ToolItem(BaseModel):
    id: str
    name: str
    note: str = ""
    visual_asset_ids: list[str] = Field(default_factory=list)
    confirmed: bool = False
    origin: OriginType = "model"


class LessonStep(BaseModel):
    id: str
    order: int = Field(ge=1)
    title: str
    explanation: str
    practical_tip: str = ""
    audio_asset_id: Optional[str] = None
    start_sec: Optional[float] = Field(default=None, ge=0.0)
    end_sec: Optional[float] = Field(default=None, ge=0.0)
    visual_asset_ids: list[str] = Field(default_factory=list)
    link_confidence: LinkConfidence = "needs_confirmation"
    origin: OriginType = "model"
    source_ids: list[str] = Field(default_factory=list)
    video_zoom: Optional[float] = Field(default=None, ge=1.0, le=2.5)
    video_muted: Optional[bool] = None
    video_crop: Optional[VideoCrop] = None

    @model_validator(mode="after")
    def validate_step_timestamps(self) -> "LessonStep":
        if self.start_sec is not None and self.end_sec is not None:
            if self.end_sec < self.start_sec:
                raise ValueError("Step end_sec cannot be earlier than start_sec")
        return self


class ClarificationItem(BaseModel):
    id: str
    question: str
    evidence_quote: str = ""
    audio_asset_id: Optional[str] = None
    start_sec: Optional[float] = Field(default=None, ge=0.0)
    end_sec: Optional[float] = Field(default=None, ge=0.0)
    visual_asset_ids: list[str] = Field(default_factory=list)
    answer_text: str = ""
    answer_audio_asset_id: Optional[str] = None
    status: Literal["open", "answered", "dismissed"] = "open"

    @model_validator(mode="after")
    def validate_clarification_timestamps(self) -> "ClarificationItem":
        if self.start_sec is not None and self.end_sec is not None:
            if self.end_sec < self.start_sec:
                raise ValueError("Clarification end_sec cannot be earlier than start_sec")
        return self


class GeneratedIllustration(BaseModel):
    asset_id: Optional[str] = None
    model_id: str = ""
    location: str = ""
    prompt_summary: str = ""
    html_labels: list[str] = Field(default_factory=list)
    source_version: int = 0
    approved_by_teacher: bool = False
    stale: bool = False
    status: Literal["none", "succeeded", "failed", "blocked"] = "none"
    error_message: Optional[str] = None
    created_at: Optional[str] = None


class VideoJobSummary(BaseModel):
    job_id: str
    status: JobStatus
    operation_name: Optional[str] = None
    model_id: str
    location: str
    asset_id: Optional[str] = None
    source_version: int
    stale: bool = False
    muted_by_default: bool = True
    label: str = "AI-generated illustration in motion"
    error_message: Optional[str] = None
    cancel_disclosed_note: Optional[str] = None
    updated_at: str


class VideoJobRecord(BaseModel):
    job_id: str
    lesson_id: str
    owner_session_id: str
    idempotency_key: str
    source_version: int
    status: JobStatus
    operation_name: Optional[str] = None
    output_gcs_uri: Optional[str] = None
    asset_id: Optional[str] = None
    model_id: str
    location: str
    error_message: Optional[str] = None
    cancel_disclosed_note: Optional[str] = None
    created_at: str
    updated_at: str


class ShareSettings(BaseModel):
    enabled: bool = False
    publish_consent: bool = False
    token: Optional[str] = None
    revoked_at: Optional[str] = None


class ProvenanceInfo(BaseModel):
    audio_model: Optional[str] = None
    vision_model: Optional[str] = None
    lesson_model: Optional[str] = None
    image_model: Optional[str] = None
    video_model: Optional[str] = None
    text_location: Optional[str] = None
    image_location: Optional[str] = None
    video_location: Optional[str] = None
    analysis_attempts: int = 0
    image_generations: int = 0
    video_generations: int = 0


class LessonRecord(BaseModel):
    id: str
    owner_session_id: str
    teacher_name: str
    learner_name: str
    skill_title: str
    personal_intro: str = ""
    consent_given: bool
    consent_timestamp: str
    is_sample: bool = False
    sample_disclosure: str = ""
    status: LessonStatus = "draft"
    source_version: int = 1
    approved_source_version: Optional[int] = None
    audio_assets: list[MediaAsset] = Field(default_factory=list)
    visual_assets: list[MediaAsset] = Field(default_factory=list)
    transcript: TranscriptData = Field(default_factory=TranscriptData)
    tools: list[ToolItem] = Field(default_factory=list)
    steps: list[LessonStep] = Field(default_factory=list)
    clarifications: list[ClarificationItem] = Field(default_factory=list)
    illustration: GeneratedIllustration = Field(default_factory=GeneratedIllustration)
    video_job: Optional[VideoJobSummary] = None
    share: ShareSettings = Field(default_factory=ShareSettings)
    provenance: ProvenanceInfo = Field(default_factory=ProvenanceInfo)
    created_at: str
    updated_at: str
    approved_at: Optional[str] = None


# Request / Response DTOs
class AuthUnlockRequest(BaseModel):
    access_code: str = Field(min_length=1, max_length=128)


class CreateLessonRequest(BaseModel):
    teacher_name: str = Field(min_length=1, max_length=80)
    learner_name: str = Field(min_length=1, max_length=80)
    skill_title: str = Field(min_length=2, max_length=140)
    personal_intro: str = Field(default="", max_length=600)
    consent_given: bool

    @model_validator(mode="after")
    def require_consent(self) -> "CreateLessonRequest":
        if not self.consent_given:
            raise ValueError("Explicit consent to send media to Google models is required.")
        return self


class UpdateLessonReviewRequest(BaseModel):
    teacher_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    learner_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    skill_title: Optional[str] = Field(default=None, min_length=2, max_length=140)
    personal_intro: Optional[str] = Field(default=None, max_length=600)
    transcript: Optional[TranscriptData] = None
    tools: Optional[list[ToolItem]] = None
    steps: Optional[list[LessonStep]] = None
    clarifications: Optional[list[ClarificationItem]] = None
    illustration_approved: Optional[bool] = None
    mark_approved: Optional[bool] = None


class AnswerClarificationRequest(BaseModel):
    answer_text: str = Field(default="", max_length=1200)
    answer_audio_asset_id: Optional[str] = None


class StartVideoJobRequest(BaseModel):
    idempotency_key: str = Field(min_length=8, max_length=128)
    prompt_override: Optional[str] = Field(default=None, max_length=500)


class ShareUpdateRequest(BaseModel):
    enabled: bool
    publish_consent: bool = False


class LearnerQuestionRequest(BaseModel):
    question: str = Field(min_length=2, max_length=400)


class LearnerQuestionResponse(BaseModel):
    answer: str
    covered: bool
    cited_step_ids: list[str] = Field(default_factory=list)
    cited_source_ids: list[str] = Field(default_factory=list)
    model_id: Optional[str] = None
