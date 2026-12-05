import mimetypes
import secrets
import uuid
from pathlib import Path
from typing import Optional

from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .auth import (
    SessionData,
    clear_session_cookie,
    get_optional_session,
    issue_authorized_session,
    require_author_session,
    set_session_cookie,
    verify_access_code,
)
from .config import Settings, get_settings
from .genai_service import GenAIService
from .media_validation import sanitize_filename, validate_upload_bytes
from .sample_lesson import SAMPLE_LESSON_ID, get_sample_lesson
from .schemas import (
    AuthUnlockRequest,
    CreateLessonRequest,
    LearnerQuestionRequest,
    LearnerQuestionResponse,
    LessonRecord,
    MediaAsset,
    ShareUpdateRequest,
    StartVideoJobRequest,
    UpdateLessonReviewRequest,
    VideoJobRecord,
    VideoJobSummary,
)
from .storage import StorageBackend, get_storage, utc_now_iso
from .video_clip import cut_video_clip

app = FastAPI(title="Teach Me Your Way API", version="0.1.0")


def get_genai_service(settings: Settings = Depends(get_settings)) -> GenAIService:
    return GenAIService(settings)


def get_store(settings: Settings = Depends(get_settings)) -> StorageBackend:
    return get_storage(settings)


def _require_owned_lesson(
    lesson_id: str, session: SessionData, store: StorageBackend
) -> LessonRecord:
    lesson = store.get_lesson(lesson_id)
    if not lesson or lesson.status == "deleted":
        raise HTTPException(status_code=404, detail="Lesson not found.")
    if lesson.owner_session_id != session.sid:
        raise HTTPException(status_code=403, detail="You do not own this lesson.")
    return lesson


def _mark_derivatives_stale(lesson: LessonRecord) -> None:
    if lesson.illustration.status == "succeeded" or lesson.illustration.asset_id:
        if lesson.illustration.source_version != lesson.source_version:
            lesson.illustration.stale = True
            lesson.illustration.approved_by_teacher = False
    if lesson.video_job and lesson.video_job.source_version != lesson.source_version:
        lesson.video_job.stale = True


def _find_asset(lesson: LessonRecord, asset_id: str) -> Optional[MediaAsset]:
    for a in lesson.audio_assets + lesson.visual_assets:
        if a.id == asset_id:
            return a
    return None


@app.get("/api/health")
def health(
    settings: Settings = Depends(get_settings),
    store: StorageBackend = Depends(get_store),
) -> dict:
    return {
        "status": "ok",
        "project_configured": bool(settings.google_cloud_project),
        "app_region": settings.app_region,
        "models": {
            "audio": settings.audio_model,
            "vision": settings.vision_model,
            "lesson": settings.lesson_model,
            "image": settings.image_model,
            "video": settings.video_model,
        },
        "locations": {
            "text": settings.text_model_location,
            "image": settings.image_model_location,
            "video": settings.video_model_location,
        },
        "global_generations_used": store.get_global_generation_count(),
        "max_global_generation_requests": settings.max_global_generation_requests,
        "limits": {
            "max_audio_bytes": settings.max_audio_bytes,
            "max_audio_duration_sec": settings.max_audio_duration_sec,
            "max_image_bytes": settings.max_image_bytes,
            "max_images_per_lesson": settings.max_images_per_lesson,
            "max_video_bytes": settings.max_video_bytes,
            "max_video_duration_sec": settings.max_video_duration_sec,
            "max_video_generations_per_lesson": settings.max_video_generations_per_lesson,
            "max_image_generations_per_lesson": settings.max_image_generations_per_lesson,
            "max_analysis_retries_per_lesson": settings.max_analysis_retries_per_lesson,
        },
        "data_processing_notice": (
            f"App hosted in {settings.app_region}. Google model inference runs in model-supported "
            f"regions ({settings.text_model_location} for text/audio/vision/image, "
            f"{settings.video_model_location} for video generation)."
        ),
    }


@app.get("/api/auth/session")
def auth_session(
    response: Response,
    session: Optional[SessionData] = Depends(get_optional_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    if not session or not session.authorized:
        session = issue_authorized_session(existing_sid=session.sid if session else None)
        set_session_cookie(response, session, settings)
    return {
        "authorized": True,
        "sid": session.sid,
        "access_code_configured": False,
    }


@app.post("/api/auth/unlock")
def auth_unlock(
    response: Response,
    existing: Optional[SessionData] = Depends(get_optional_session),
    settings: Settings = Depends(get_settings),
) -> dict:
    session = issue_authorized_session(existing_sid=existing.sid if existing else None)
    set_session_cookie(response, session, settings)
    return {"authorized": True, "sid": session.sid}


@app.post("/api/auth/logout")
def auth_logout(response: Response, settings: Settings = Depends(get_settings)) -> dict:
    clear_session_cookie(response, settings)
    return {"authorized": False}


@app.get("/api/sample-lesson")
def sample_lesson() -> LessonRecord:
    return get_sample_lesson()


@app.post("/api/sample-lesson/ask", response_model=LearnerQuestionResponse)
def sample_lesson_ask(payload: LearnerQuestionRequest) -> LearnerQuestionResponse:
    """Grounded deterministic lookup for the public read-only sample lesson."""
    q = payload.question.lower()
    uncovered_terms = (
        "temperature",
        "celsius",
        "fahrenheit",
        "degrees",
        "steam",
        "interfacing",
        "fusible",
        "machine",
        "wash",
        "glue",
        "dye",
        "price",
        "cost",
        "millimetre",
        "mm stitch",
    )
    if any(u in q for u in uncovered_terms):
        return LearnerQuestionResponse(
            answer="That wasn't covered in this lesson.",
            covered=False,
            cited_step_ids=[],
            cited_source_ids=[],
            model_id="sample-grounded-index",
        )
    if any(k in q for k in ("tight", "tension", "pucker", "stitch", "seam")):
        return LearnerQuestionResponse(
            answer=(
                "Master Tailor Lim's sample guide explains: leave a 1 cm seam allowance and "
                "use a small overlapping backstitch—'not too tight' means the fabric between "
                "stitches stays flat with no rippling."
            ),
            covered=True,
            cited_step_ids=["sample-step-2"],
            cited_source_ids=["sample-seg-2", "sample-clar-1"],
            model_id="sample-grounded-index",
        )
    if any(k in q for k in ("corner", "trim", "clip", "turn", "chopstick", "scissors")):
        return LearnerQuestionResponse(
            answer=(
                "Trim each corner diagonally about 3 mm outside the stitch line without cutting "
                "the thread, then turn right-side out using a blunt wooden point or chopstick "
                "rather than scissors tips."
            ),
            covered=True,
            cited_step_ids=["sample-step-3"],
            cited_source_ids=["sample-seg-3"],
            model_id="sample-grounded-index",
        )
    if any(k in q for k in ("press", "iron", "chalk", "measure", "cut", "size", "cm")):
        return LearnerQuestionResponse(
            answer=(
                "Press both the outer cotton and lining flat before cutting two 14 cm × 18 cm "
                "rectangles, and chalk a 1 cm seam border on the wrong side while resting your "
                "palm on the ruler."
            ),
            covered=True,
            cited_step_ids=["sample-step-1"],
            cited_source_ids=["sample-seg-1"],
            model_id="sample-grounded-index",
        )
    if any(k in q for k in ("tool", "needle", "thread", "shears")):
        return LearnerQuestionResponse(
            answer=(
                "The sample lesson lists tailor's fabric shears (kept dedicated to fabric), "
                "doubled cotton thread with a hand-sewing needle, and tailor's chalk with a 15 cm ruler."
            ),
            covered=True,
            cited_step_ids=["sample-step-1"],
            cited_source_ids=["sample-tool-1", "sample-tool-2", "sample-tool-3"],
            model_id="sample-grounded-index",
        )
    return LearnerQuestionResponse(
        answer="That wasn't covered in this lesson.",
        covered=False,
        cited_step_ids=[],
        cited_source_ids=[],
        model_id="sample-grounded-index",
    )


@app.get("/api/lessons")
def list_lessons(
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> list[LessonRecord]:
    return store.list_lessons_for_owner(session.sid)


@app.post("/api/lessons", status_code=201)
def create_lesson(
    payload: CreateLessonRequest,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    now = utc_now_iso()
    lesson = LessonRecord(
        id=str(uuid.uuid4()),
        owner_session_id=session.sid,
        teacher_name=payload.teacher_name.strip(),
        learner_name=payload.learner_name.strip(),
        skill_title=payload.skill_title.strip(),
        personal_intro=payload.personal_intro.strip(),
        consent_given=payload.consent_given,
        consent_timestamp=now,
        status="draft",
        source_version=1,
        created_at=now,
        updated_at=now,
    )
    store.save_lesson(lesson)
    return lesson


@app.get("/api/lessons/{lesson_id}")
def get_lesson(
    lesson_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    return _require_owned_lesson(lesson_id, session, store)


@app.post("/api/lessons/{lesson_id}/media")
async def upload_media(
    lesson_id: str,
    kind: str = Form(...),
    duration_sec: Optional[float] = Form(default=None),
    caption: str = Form(default=""),
    file: UploadFile = File(...),
    session: SessionData = Depends(require_author_session),
    settings: Settings = Depends(get_settings),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    if kind not in ("audio", "image", "video"):
        raise HTTPException(status_code=400, detail="kind must be audio, image, or video.")

    data = await file.read()
    declared_mime = file.content_type or mimetypes.guess_type(file.filename or "")[0] or ""

    if kind == "audio":
        norm_mime = validate_upload_bytes(
            data,
            declared_mime,
            "audio",
            settings.max_audio_bytes,
            duration_sec=duration_sec,
            max_duration_sec=settings.max_audio_duration_sec,
        )
    elif kind == "image":
        if len([v for v in lesson.visual_assets if v.kind == "image"]) >= settings.max_images_per_lesson:
            raise HTTPException(
                status_code=400,
                detail=f"Maximum of {settings.max_images_per_lesson} photos per lesson reached.",
            )
        norm_mime = validate_upload_bytes(
            data, declared_mime, "image", settings.max_image_bytes
        )
    else:
        if len([v for v in lesson.visual_assets if v.kind == "video"]) >= 1:
            raise HTTPException(
                status_code=400,
                detail="Only one short demonstration video clip is allowed per lesson.",
            )
        norm_mime = validate_upload_bytes(
            data,
            declared_mime,
            "video",
            settings.max_video_bytes,
            duration_sec=duration_sec,
            max_duration_sec=settings.max_video_duration_sec,
        )

    asset_id = str(uuid.uuid4())
    safe_name = sanitize_filename(file.filename or f"{kind}_{asset_id}")
    storage_key = f"lessons/{lesson.id}/{kind}/{asset_id}_{safe_name}"
    gcs_uri = store.put_media_bytes(storage_key, data, norm_mime)

    asset = MediaAsset(
        id=asset_id,
        kind=kind,  # type: ignore[arg-type]
        filename=safe_name,
        mime_type=norm_mime,
        size_bytes=len(data),
        duration_sec=duration_sec,
        storage_key=storage_key,
        gcs_uri=gcs_uri,
        caption=caption.strip()[:240],
        created_at=utc_now_iso(),
    )

    if kind == "audio":
        lesson.audio_assets.append(asset)
    else:
        lesson.visual_assets.append(asset)

    if lesson.status in ("analyzed", "approved"):
        lesson.source_version += 1
        lesson.status = "draft"
        _mark_derivatives_stale(lesson)

    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.delete("/api/lessons/{lesson_id}/media/{asset_id}")
def delete_media_asset(
    lesson_id: str,
    asset_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    target = _find_asset(lesson, asset_id)
    if not target:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    store.delete_media_object(target.storage_key)
    lesson.audio_assets = [a for a in lesson.audio_assets if a.id != asset_id]
    lesson.visual_assets = [v for v in lesson.visual_assets if v.id != asset_id]
    if lesson.status in ("analyzed", "approved"):
        lesson.source_version += 1
        lesson.status = "draft"
        _mark_derivatives_stale(lesson)
    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.post("/api/lessons/{lesson_id}/analyze")
def analyze_lesson(
    lesson_id: str,
    session: SessionData = Depends(require_author_session),
    settings: Settings = Depends(get_settings),
    store: StorageBackend = Depends(get_store),
    ai: GenAIService = Depends(get_genai_service),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    if not lesson.audio_assets and not lesson.visual_assets:
        raise HTTPException(
            status_code=400,
            detail="Upload or record at least one audio explanation or visual asset first.",
        )
    if lesson.provenance.analysis_attempts >= settings.max_analysis_retries_per_lesson:
        raise HTTPException(
            status_code=429,
            detail=(
                f"Analysis limit ({settings.max_analysis_retries_per_lesson} per lesson) reached."
            ),
        )

    try:
        store.increment_global_generation_counter(settings.max_global_generation_requests)
    except RuntimeError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc

    media_blobs: list[tuple[str, str, bytes, str]] = []
    for asset in lesson.audio_assets + lesson.visual_assets:
        raw = store.get_media_bytes(asset.storage_key)
        if raw is not None:
            media_blobs.append((asset.id, asset.kind, raw, asset.mime_type))

    try:
        (
            transcript,
            tools,
            steps,
            clarifications,
            audio_model_used,
            vision_model_used,
        ) = ai.analyze_lesson_media(lesson, media_blobs)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Google model analysis failed: {exc}",
        ) from exc

    lesson.transcript = transcript
    lesson.tools = tools
    lesson.steps = steps
    lesson.clarifications = clarifications
    lesson.status = "analyzed"
    lesson.source_version += 1
    lesson.provenance.audio_model = audio_model_used
    lesson.provenance.vision_model = vision_model_used
    lesson.provenance.lesson_model = vision_model_used
    lesson.provenance.text_location = settings.text_model_location
    lesson.provenance.analysis_attempts += 1
    _mark_derivatives_stale(lesson)
    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.delete("/api/lessons/{lesson_id}/media/{asset_id}")
def delete_media_asset(
    lesson_id: str,
    asset_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    target = _find_asset(lesson, asset_id)
    if not target:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    store.delete_media_object(target.storage_key)
    lesson.audio_assets = [a for a in lesson.audio_assets if a.id != asset_id]
    lesson.visual_assets = [v for v in lesson.visual_assets if v.id != asset_id]
    if lesson.status in ("analyzed", "approved"):
        lesson.source_version += 1
        lesson.status = "draft"
        _mark_derivatives_stale(lesson)
    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.post("/api/lessons/{lesson_id}/clarifications/{clar_id}/answer")
async def answer_clarification(
    lesson_id: str,
    clar_id: str,
    answer_text: str = Form(default=""),
    duration_sec: Optional[float] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
    session: SessionData = Depends(require_author_session),
    settings: Settings = Depends(get_settings),
    store: StorageBackend = Depends(get_store),
    ai: GenAIService = Depends(get_genai_service),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    target = next((c for c in lesson.clarifications if c.id == clar_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Clarification item not found.")

    final_text = answer_text.strip()
    if file is not None:
        raw = await file.read()
        declared_mime = file.content_type or mimetypes.guess_type(file.filename or "")[0] or ""
        norm_mime = validate_upload_bytes(
            raw,
            declared_mime,
            "audio",
            settings.max_audio_bytes,
            duration_sec=duration_sec,
            max_duration_sec=settings.max_audio_duration_sec,
        )
        try:
            store.increment_global_generation_counter(settings.max_global_generation_requests)
            transcribed, _ = ai.transcribe_short_audio(raw, norm_mime)
        except RuntimeError as exc:
            raise HTTPException(status_code=429, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Audio transcription failed: {exc}") from exc

        asset_id = str(uuid.uuid4())
        safe_name = sanitize_filename(file.filename or f"clarification_{asset_id}")
        storage_key = f"lessons/{lesson.id}/audio/{asset_id}_{safe_name}"
        gcs_uri = store.put_media_bytes(storage_key, raw, norm_mime)
        lesson.audio_assets.append(
            MediaAsset(
                id=asset_id,
                kind="audio",
                filename=safe_name,
                mime_type=norm_mime,
                size_bytes=len(raw),
                duration_sec=duration_sec,
                storage_key=storage_key,
                gcs_uri=gcs_uri,
                caption=f"Clarification answer: {target.question[:60]}",
                created_at=utc_now_iso(),
            )
        )
        target.answer_audio_asset_id = asset_id
        if transcribed:
            final_text = f"{final_text}\n{transcribed}".strip() if final_text else transcribed

    if not final_text:
        raise HTTPException(
            status_code=400, detail="Provide a written or recorded clarification answer."
        )

    target.answer_text = final_text
    target.status = "answered"
    lesson.source_version += 1
    _mark_derivatives_stale(lesson)
    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.delete("/api/lessons/{lesson_id}/media/{asset_id}")
def delete_media_asset(
    lesson_id: str,
    asset_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    target = _find_asset(lesson, asset_id)
    if not target:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    store.delete_media_object(target.storage_key)
    lesson.audio_assets = [a for a in lesson.audio_assets if a.id != asset_id]
    lesson.visual_assets = [v for v in lesson.visual_assets if v.id != asset_id]
    if lesson.status in ("analyzed", "approved"):
        lesson.source_version += 1
        lesson.status = "draft"
        _mark_derivatives_stale(lesson)
    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.put("/api/lessons/{lesson_id}/review")
def review_lesson(
    lesson_id: str,
    payload: UpdateLessonReviewRequest,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    content_changed = False

    if payload.teacher_name is not None and payload.teacher_name != lesson.teacher_name:
        lesson.teacher_name = payload.teacher_name.strip()
        content_changed = True
    if payload.learner_name is not None and payload.learner_name != lesson.learner_name:
        lesson.learner_name = payload.learner_name.strip()
        content_changed = True
    if payload.skill_title is not None and payload.skill_title != lesson.skill_title:
        lesson.skill_title = payload.skill_title.strip()
        content_changed = True
    if payload.personal_intro is not None and payload.personal_intro != lesson.personal_intro:
        lesson.personal_intro = payload.personal_intro.strip()
        content_changed = True
    if payload.transcript is not None:
        lesson.transcript = payload.transcript
        content_changed = True
    if payload.tools is not None:
        lesson.tools = payload.tools
        content_changed = True
    if payload.steps is not None:
        # Validate step timestamps against known audio durations
        dur_map = {a.id: a.duration_sec for a in lesson.audio_assets}
        for st in payload.steps:
            dur = dur_map.get(st.audio_asset_id) if st.audio_asset_id else None
            if dur is not None and st.end_sec is not None and st.end_sec > dur + 1.0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Step '{st.title}' end_sec ({st.end_sec}s) exceeds audio duration ({dur}s).",
                )
        lesson.steps = sorted(payload.steps, key=lambda x: x.order)
        content_changed = True
    if payload.clarifications is not None:
        lesson.clarifications = payload.clarifications
        content_changed = True

    if content_changed:
        lesson.source_version += 1
        _mark_derivatives_stale(lesson)

    if payload.illustration_approved is not None:
        if payload.illustration_approved and lesson.illustration.status != "succeeded":
            raise HTTPException(
                status_code=400, detail="Cannot approve an illustration before generation succeeds."
            )
        lesson.illustration.approved_by_teacher = payload.illustration_approved

    if payload.mark_approved:
        if not lesson.steps:
            raise HTTPException(
                status_code=400, detail="At least one lesson step is required before approval."
            )
        lesson.status = "approved"
        lesson.approved_source_version = lesson.source_version
        lesson.approved_at = utc_now_iso()

    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.delete("/api/lessons/{lesson_id}/media/{asset_id}")
def delete_media_asset(
    lesson_id: str,
    asset_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    target = _find_asset(lesson, asset_id)
    if not target:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    store.delete_media_object(target.storage_key)
    lesson.audio_assets = [a for a in lesson.audio_assets if a.id != asset_id]
    lesson.visual_assets = [v for v in lesson.visual_assets if v.id != asset_id]
    if lesson.status in ("analyzed", "approved"):
        lesson.source_version += 1
        lesson.status = "draft"
        _mark_derivatives_stale(lesson)
    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.post("/api/lessons/{lesson_id}/illustration")
def generate_illustration(
    lesson_id: str,
    session: SessionData = Depends(require_author_session),
    settings: Settings = Depends(get_settings),
    store: StorageBackend = Depends(get_store),
    ai: GenAIService = Depends(get_genai_service),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    if not lesson.steps:
        raise HTTPException(
            status_code=400, detail="Analyze or add lesson steps before generating the story map."
        )

    # Cache successful output by approved/current source_version
    if (
        lesson.illustration.status == "succeeded"
        and not lesson.illustration.stale
        and lesson.illustration.source_version == lesson.source_version
        and lesson.illustration.asset_id
    ):
        return lesson

    if lesson.provenance.image_generations >= settings.max_image_generations_per_lesson:
        lesson.illustration.status = "blocked"
        lesson.illustration.error_message = (
            f"Per-lesson image generation limit ({settings.max_image_generations_per_lesson}) reached."
        )
        store.save_lesson(lesson)
        raise HTTPException(status_code=429, detail=lesson.illustration.error_message)

    try:
        store.increment_global_generation_counter(settings.max_global_generation_requests)
    except RuntimeError as exc:
        lesson.illustration.status = "blocked"
        lesson.illustration.error_message = str(exc)
        store.save_lesson(lesson)
        raise HTTPException(status_code=429, detail=str(exc)) from exc

    ref_images: list[tuple[bytes, str]] = []
    for v in lesson.visual_assets:
        if v.kind == "image":
            raw = store.get_media_bytes(v.storage_key)
            if raw is not None:
                ref_images.append((raw, v.mime_type))

    try:
        img_bytes, mime, prompt_summary, html_labels = ai.generate_lesson_illustration(
            lesson, ref_images
        )
    except Exception as exc:
        lesson.illustration.status = "failed"
        lesson.illustration.error_message = f"Image generation failed: {exc}"
        lesson.updated_at = utc_now_iso()
        store.save_lesson(lesson)
        raise HTTPException(status_code=502, detail=lesson.illustration.error_message) from exc

    asset_id = str(uuid.uuid4())
    ext = "png" if "png" in mime else "jpg"
    storage_key = f"lessons/{lesson.id}/generated_image/{asset_id}.{ext}"
    gcs_uri = store.put_media_bytes(storage_key, img_bytes, mime)

    # Store reference as generated_image in visual_assets so media proxy resolves uniformly
    lesson.visual_assets = [v for v in lesson.visual_assets if v.kind != "generated_image"]
    lesson.visual_assets.append(
        MediaAsset(
            id=asset_id,
            kind="generated_image",
            filename=f"story_map.{ext}",
            mime_type=mime,
            size_bytes=len(img_bytes),
            storage_key=storage_key,
            gcs_uri=gcs_uri,
            caption="AI-generated workshop illustration",
            created_at=utc_now_iso(),
        )
    )
    lesson.illustration.asset_id = asset_id
    lesson.illustration.model_id = settings.image_model
    lesson.illustration.location = settings.image_model_location
    lesson.illustration.prompt_summary = prompt_summary
    lesson.illustration.html_labels = html_labels
    lesson.illustration.source_version = lesson.source_version
    lesson.illustration.approved_by_teacher = False
    lesson.illustration.stale = False
    lesson.illustration.status = "succeeded"
    lesson.illustration.error_message = None
    lesson.illustration.created_at = utc_now_iso()

    lesson.provenance.image_model = settings.image_model
    lesson.provenance.image_location = settings.image_model_location
    lesson.provenance.image_generations += 1
    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.delete("/api/lessons/{lesson_id}/media/{asset_id}")
def delete_media_asset(
    lesson_id: str,
    asset_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    target = _find_asset(lesson, asset_id)
    if not target:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    store.delete_media_object(target.storage_key)
    lesson.audio_assets = [a for a in lesson.audio_assets if a.id != asset_id]
    lesson.visual_assets = [v for v in lesson.visual_assets if v.id != asset_id]
    if lesson.status in ("analyzed", "approved"):
        lesson.source_version += 1
        lesson.status = "draft"
        _mark_derivatives_stale(lesson)
    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.post("/api/lessons/{lesson_id}/video", status_code=202)
def start_video_job(
    lesson_id: str,
    payload: StartVideoJobRequest,
    session: SessionData = Depends(require_author_session),
    settings: Settings = Depends(get_settings),
    store: StorageBackend = Depends(get_store),
    ai: GenAIService = Depends(get_genai_service),
) -> VideoJobRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)

    # Check idempotency key first before enforcing per-lesson cap
    existing = store.find_video_job_by_idempotency(lesson.id, payload.idempotency_key)
    if existing is not None:
        return existing

    # Cache successful output by current source_version
    if (
        lesson.video_job
        and lesson.video_job.status == "succeeded"
        and not lesson.video_job.stale
        and lesson.video_job.source_version == lesson.source_version
        and lesson.video_job.asset_id
    ):
        existing_job = store.get_video_job(lesson.video_job.job_id)
        if existing_job:
            return existing_job

    if (
        lesson.illustration.status != "succeeded"
        or not lesson.illustration.approved_by_teacher
        or not lesson.illustration.asset_id
        or lesson.illustration.stale
    ):
        raise HTTPException(
            status_code=400,
            detail="Generate and approve the lesson illustration for the current version before generating the motion clip.",
        )

    if lesson.provenance.video_generations >= settings.max_video_generations_per_lesson:
        raise HTTPException(
            status_code=429,
            detail=(
                f"Per-lesson video generation limit ({settings.max_video_generations_per_lesson}) reached."
            ),
        )

    illus_asset = _find_asset(lesson, lesson.illustration.asset_id)
    illus_bytes = store.get_media_bytes(illus_asset.storage_key) if illus_asset else None
    if not illus_asset or illus_bytes is None:
        raise HTTPException(status_code=400, detail="Approved illustration bytes not found.")

    now = utc_now_iso()
    job_id = str(uuid.uuid4())
    output_prefix_key = f"lessons/{lesson.id}/generated_video/{job_id}"
    output_gcs_uri = store.get_gcs_uri_for_key(output_prefix_key)

    draft_job = VideoJobRecord(
        job_id=job_id,
        lesson_id=lesson.id,
        owner_session_id=session.sid,
        idempotency_key=payload.idempotency_key,
        source_version=lesson.source_version,
        status="queued",
        output_gcs_uri=output_gcs_uri,
        model_id=settings.video_model,
        location=settings.video_model_location,
        created_at=now,
        updated_at=now,
    )

    try:
        claimed_job, created_new = store.claim_video_job(
            draft_job, settings.max_global_generation_requests
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc

    if not created_new:
        return claimed_job

    try:
        op_name = ai.start_video_generation(
            lesson=lesson,
            illustration_bytes=illus_bytes,
            illustration_mime=illus_asset.mime_type,
            output_gcs_uri=output_gcs_uri,
            prompt_override=payload.prompt_override,
        )
        claimed_job.status = "running"
        claimed_job.operation_name = op_name
        claimed_job.updated_at = utc_now_iso()
        store.save_video_job(claimed_job)
    except Exception as exc:
        claimed_job.status = "failed"
        claimed_job.error_message = f"Motion clip generation could not start: {exc}"
        claimed_job.updated_at = utc_now_iso()
        store.save_video_job(claimed_job)

    lesson.provenance.video_model = settings.video_model
    lesson.provenance.video_location = settings.video_model_location
    lesson.provenance.video_generations += 1
    lesson.video_job = VideoJobSummary(
        job_id=claimed_job.job_id,
        status=claimed_job.status,
        operation_name=claimed_job.operation_name,
        model_id=claimed_job.model_id,
        location=claimed_job.location,
        asset_id=claimed_job.asset_id,
        source_version=claimed_job.source_version,
        stale=False,
        muted_by_default=True,
        error_message=claimed_job.error_message,
        updated_at=claimed_job.updated_at,
    )
    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return claimed_job


@app.get("/api/lessons/{lesson_id}/video/{job_id}")
def poll_video_job(
    lesson_id: str,
    job_id: str,
    session: SessionData = Depends(require_author_session),
    settings: Settings = Depends(get_settings),
    store: StorageBackend = Depends(get_store),
    ai: GenAIService = Depends(get_genai_service),
) -> VideoJobRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    job = store.get_video_job(job_id)
    if not job or job.lesson_id != lesson.id or job.owner_session_id != session.sid:
        raise HTTPException(status_code=404, detail="Video job not found.")

    if job.status in ("queued", "running") and job.operation_name:
        try:
            done, err, video_gcs_uri, inline_bytes = ai.poll_video_operation(job.operation_name)
        except Exception as exc:
            job.error_message = f"Polling error: {exc}"
            job.updated_at = utc_now_iso()
            store.save_video_job(job)
            return job

        if done:
            if err:
                job.status = "failed"
                job.error_message = err
            else:
                video_bytes = inline_bytes
                intermediate_key = None
                if video_bytes is None and video_gcs_uri and video_gcs_uri.startswith("gs://"):
                    # Fetch from our private bucket URI before marking complete
                    prefix = f"gs://{settings.gcs_bucket_name}/"
                    if video_gcs_uri.startswith(prefix):
                        intermediate_key = video_gcs_uri[len(prefix) :]
                        video_bytes = store.get_media_bytes(intermediate_key)

                if video_bytes is None:
                    job.status = "failed"
                    job.error_message = "Video completed but bytes could not be persisted to private storage."
                else:
                    asset_id = str(uuid.uuid4())
                    storage_key = f"lessons/{lesson.id}/generated_video/{asset_id}.mp4"
                    gcs_uri = store.put_media_bytes(storage_key, video_bytes, "video/mp4")
                    if intermediate_key and intermediate_key != storage_key:
                        store.delete_media_object(intermediate_key)
                    lesson.visual_assets = [
                        v for v in lesson.visual_assets if v.kind != "generated_video"
                    ]
                    lesson.visual_assets.append(
                        MediaAsset(
                            id=asset_id,
                            kind="generated_video",
                            filename="lesson_invitation.mp4",
                            mime_type="video/mp4",
                            size_bytes=len(video_bytes),
                            storage_key=storage_key,
                            gcs_uri=gcs_uri,
                            caption="AI-generated illustration in motion",
                            created_at=utc_now_iso(),
                        )
                    )
                    job.asset_id = asset_id
                    job.status = "succeeded"
                    job.error_message = None

            job.updated_at = utc_now_iso()
            store.save_video_job(job)

            lesson.video_job = VideoJobSummary(
                job_id=job.job_id,
                status=job.status,
                operation_name=job.operation_name,
                model_id=job.model_id,
                location=job.location,
                asset_id=job.asset_id,
                source_version=job.source_version,
                stale=(job.source_version != lesson.source_version),
                muted_by_default=True,
                error_message=job.error_message,
                cancel_disclosed_note=job.cancel_disclosed_note,
                updated_at=job.updated_at,
            )
            lesson.updated_at = utc_now_iso()
            store.save_lesson(lesson)

    return job


@app.post("/api/lessons/{lesson_id}/video/{job_id}/cancel")
def cancel_video_job(
    lesson_id: str,
    job_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
    ai: GenAIService = Depends(get_genai_service),
) -> VideoJobRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    job = store.get_video_job(job_id)
    if not job or job.lesson_id != lesson.id or job.owner_session_id != session.sid:
        raise HTTPException(status_code=404, detail="Video job not found.")

    if job.status in ("succeeded", "failed", "cancelled"):
        return job

    job.status = "cancelled"
    if job.operation_name:
        _, note = ai.cancel_video_operation(job.operation_name)
        job.cancel_disclosed_note = note
    else:
        job.cancel_disclosed_note = (
            "Job tracking marked cancelled locally before provider operation started."
        )
    job.updated_at = utc_now_iso()
    store.save_video_job(job)

    if lesson.video_job and lesson.video_job.job_id == job.job_id:
        lesson.video_job.status = "cancelled"
        lesson.video_job.cancel_disclosed_note = job.cancel_disclosed_note
        lesson.video_job.updated_at = job.updated_at
        lesson.updated_at = utc_now_iso()
        store.save_lesson(lesson)
    return job


@app.post("/api/lessons/{lesson_id}/ask", response_model=LearnerQuestionResponse)
def ask_lesson_question(
    lesson_id: str,
    payload: LearnerQuestionRequest,
    session: SessionData = Depends(require_author_session),
    settings: Settings = Depends(get_settings),
    store: StorageBackend = Depends(get_store),
    ai: GenAIService = Depends(get_genai_service),
) -> LearnerQuestionResponse:
    lesson = _require_owned_lesson(lesson_id, session, store)
    if not lesson.steps:
        raise HTTPException(
            status_code=400, detail="Lesson has no steps yet to answer questions from."
        )
    try:
        store.increment_global_generation_counter(settings.max_global_generation_requests)
    except RuntimeError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc

    try:
        return ai.answer_learner_question(lesson, payload.question)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Q&A failed: {exc}") from exc


@app.post("/api/lessons/{lesson_id}/share")
def update_share(
    lesson_id: str,
    payload: ShareUpdateRequest,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    if payload.enabled:
        if lesson.status != "approved":
            raise HTTPException(
                status_code=400, detail="Approve the lesson before creating a share link."
            )
        if not payload.publish_consent:
            raise HTTPException(
                status_code=400,
                detail="Explicit publish consent is required to enable a read-only share link.",
            )
        lesson.share.enabled = True
        lesson.share.publish_consent = True
        lesson.share.token = secrets.token_urlsafe(24)
        lesson.share.revoked_at = None
    else:
        lesson.share.enabled = False
        lesson.share.token = None
        lesson.share.revoked_at = utc_now_iso()

    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.delete("/api/lessons/{lesson_id}/media/{asset_id}")
def delete_media_asset(
    lesson_id: str,
    asset_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> LessonRecord:
    lesson = _require_owned_lesson(lesson_id, session, store)
    target = _find_asset(lesson, asset_id)
    if not target:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    store.delete_media_object(target.storage_key)
    lesson.audio_assets = [a for a in lesson.audio_assets if a.id != asset_id]
    lesson.visual_assets = [v for v in lesson.visual_assets if v.id != asset_id]
    if lesson.status in ("analyzed", "approved"):
        lesson.source_version += 1
        lesson.status = "draft"
        _mark_derivatives_stale(lesson)
    lesson.updated_at = utc_now_iso()
    store.save_lesson(lesson)
    return lesson


@app.get("/api/lessons/{lesson_id}/export")
def export_lesson(
    lesson_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> JSONResponse:
    lesson = _require_owned_lesson(lesson_id, session, store)
    if lesson.status != "approved":
        raise HTTPException(
            status_code=400, detail="Approve the lesson before exporting."
        )
    data = lesson.model_dump(exclude={"owner_session_id"})
    return JSONResponse(
        content=data,
        headers={
            "Content-Disposition": f'attachment; filename="lesson-{lesson.id[:8]}.json"',
            "X-Robots-Tag": "noindex, nofollow",
        },
    )


@app.get("/api/lessons/{lesson_id}/media/{asset_id}")
def get_private_media(
    lesson_id: str,
    asset_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> Response:
    lesson = _require_owned_lesson(lesson_id, session, store)
    asset = _find_asset(lesson, asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    data = store.get_media_bytes(asset.storage_key)
    if data is None:
        raise HTTPException(status_code=404, detail="Stored media bytes not found.")
    return Response(
        content=data,
        media_type=asset.mime_type,
        headers={
            "Cache-Control": "private, no-store",
            "X-Robots-Tag": "noindex, nofollow",
        },
    )


@app.get("/api/lessons/{lesson_id}/media/{asset_id}/clip")
def get_private_media_clip(
    lesson_id: str,
    asset_id: str,
    start: Optional[float] = None,
    end: Optional[float] = None,
    cx: Optional[float] = None,
    cy: Optional[float] = None,
    cw: Optional[float] = None,
    ch: Optional[float] = None,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> Response:
    lesson = _require_owned_lesson(lesson_id, session, store)
    asset = _find_asset(lesson, asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    data = store.get_media_bytes(asset.storage_key)
    if data is None:
        raise HTTPException(status_code=404, detail="Stored media bytes not found.")
    crop_tuple = (
        (cx or 0.0, cy or 0.0, cw or 1.0, ch or 1.0)
        if any(v is not None for v in (cx, cy, cw, ch))
        else None
    )
    try:
        clip_bytes, clip_mime, clip_mode = cut_video_clip(
            asset.id, data, asset.mime_type, start, end, crop=crop_tuple
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return Response(
        content=clip_bytes,
        media_type=clip_mime,
        headers={
            "Cache-Control": "private, no-store",
            "X-Robots-Tag": "noindex, nofollow",
            "X-Clip-Mode": clip_mode,
        },
    )


@app.delete("/api/lessons/{lesson_id}")
def delete_lesson(
    lesson_id: str,
    session: SessionData = Depends(require_author_session),
    store: StorageBackend = Depends(get_store),
) -> dict:
    lesson = _require_owned_lesson(lesson_id, session, store)
    running_provider_op = None
    if lesson.video_job and lesson.video_job.status in ("queued", "running"):
        running_provider_op = lesson.video_job.operation_name

    for asset in lesson.audio_assets + lesson.visual_assets:
        store.delete_media_object(asset.storage_key)

    lesson.share.enabled = False
    lesson.share.token = None
    lesson.share.revoked_at = utc_now_iso()
    lesson.status = "deleted"
    store.delete_lesson_record(lesson.id)

    return {
        "deleted": True,
        "lesson_id": lesson.id,
        "share_revoked": True,
        "running_provider_operation_disclosed": running_provider_op,
        "disclosure": (
            "Original uploads, generated derivatives, and share tokens were removed from app storage. "
            "No claim is made regarding remote provider-side retention beyond Google Cloud documentation."
            + (
                f" Note: Veo operation {running_provider_op} was still running at the provider."
                if running_provider_op
                else ""
            )
        ),
    }


@app.get("/api/shared/{share_token}")
def get_shared_lesson(
    share_token: str,
    response: Response,
    store: StorageBackend = Depends(get_store),
) -> dict:
    lesson = store.find_lesson_by_share_token(share_token)
    if not lesson:
        raise HTTPException(status_code=404, detail="Shared lesson not found or revoked.")
    response.headers["X-Robots-Tag"] = "noindex, nofollow"
    response.headers["Cache-Control"] = "private, no-store"
    data = lesson.model_dump(exclude={"owner_session_id", "share"})
    data["read_only_share"] = True
    return data


@app.get("/api/shared/{share_token}/media/{asset_id}")
def get_shared_media(
    share_token: str,
    asset_id: str,
    store: StorageBackend = Depends(get_store),
) -> Response:
    lesson = store.find_lesson_by_share_token(share_token)
    if not lesson:
        raise HTTPException(status_code=404, detail="Shared lesson not found or revoked.")
    asset = _find_asset(lesson, asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    data = store.get_media_bytes(asset.storage_key)
    if data is None:
        raise HTTPException(status_code=404, detail="Stored media bytes not found.")
    return Response(
        content=data,
        media_type=asset.mime_type,
        headers={
            "Cache-Control": "private, no-store",
            "X-Robots-Tag": "noindex, nofollow",
        },
    )


@app.get("/api/shared/{share_token}/media/{asset_id}/clip")
def get_shared_media_clip(
    share_token: str,
    asset_id: str,
    start: Optional[float] = None,
    end: Optional[float] = None,
    cx: Optional[float] = None,
    cy: Optional[float] = None,
    cw: Optional[float] = None,
    ch: Optional[float] = None,
    store: StorageBackend = Depends(get_store),
) -> Response:
    lesson = store.find_lesson_by_share_token(share_token)
    if not lesson:
        raise HTTPException(status_code=404, detail="Shared lesson not found or revoked.")
    asset = _find_asset(lesson, asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    data = store.get_media_bytes(asset.storage_key)
    if data is None:
        raise HTTPException(status_code=404, detail="Stored media bytes not found.")
    crop_tuple = (
        (cx or 0.0, cy or 0.0, cw or 1.0, ch or 1.0)
        if any(v is not None for v in (cx, cy, cw, ch))
        else None
    )
    try:
        clip_bytes, clip_mime, clip_mode = cut_video_clip(
            asset.id, data, asset.mime_type, start, end, crop=crop_tuple
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return Response(
        content=clip_bytes,
        media_type=clip_mime,
        headers={
            "Cache-Control": "private, no-store",
            "X-Robots-Tag": "noindex, nofollow",
            "X-Clip-Mode": clip_mode,
        },
    )


# Serve compiled React frontend if present (single Cloud Run container)
_STATIC_DIR = Path(__file__).resolve().parents[1] / "static"
if _STATIC_DIR.exists():
    assets_dir = _STATIC_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> Response:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found.")
        candidate = (_STATIC_DIR / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(_STATIC_DIR.resolve())):
            return FileResponse(str(candidate))
        return FileResponse(
            str(_STATIC_DIR / "index.html"),
            headers={
                "X-Robots-Tag": "noindex, nofollow",
                "Cache-Control": "no-store, no-cache, must-revalidate",
            },
        )
