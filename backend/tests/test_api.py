import io
import struct
import wave
import zlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import main as main_module
from backend.app.config import Settings
from backend.app.schemas import (
    ClarificationItem,
    LearnerQuestionResponse,
    LessonStep,
    ToolItem,
    TranscriptData,
    TranscriptSegment,
)
from backend.app.storage import LocalStorageBackend


def make_wav_bytes(duration_sec: float = 1.0) -> bytes:
    buf = io.BytesIO()
    sr = 8000
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(b"\x00\x00" * int(sr * duration_sec))
    return buf.getvalue()


def make_png_bytes() -> bytes:
    raw = (b"\x00" + (b"\xb4\x5f\x42" * 8)) * 8
    compressed = zlib.compress(raw)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", 8, 8, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", compressed) + chunk(b"IEND", b"")


class MockGenAIService:
    def __init__(self) -> None:
        self.video_starts = 0
        self.image_calls = 0

    def analyze_lesson_media(self, lesson, media_blobs):
        aid = lesson.audio_assets[0].id if lesson.audio_assets else None
        vid = lesson.visual_assets[0].id if lesson.visual_assets else None
        transcript = TranscriptData(
            original_text="Keep the seam allowance steady, not too tight.",
            segments=[
                TranscriptSegment(
                    id="seg-1",
                    audio_asset_id=aid,
                    start_sec=0.0,
                    end_sec=1.0,
                    text="Keep the seam allowance steady, not too tight.",
                    unclear_phrases=[],
                    origin="model",
                )
            ],
        )
        tools = [
            ToolItem(
                id="tool-1",
                name="Fabric shears",
                visual_asset_ids=[vid] if vid else [],
                confirmed=False,
                origin="model",
            )
        ]
        steps = [
            LessonStep(
                id="step-1",
                order=1,
                title="Stitch 1 cm seam",
                explanation="Keep the seam steady without puckering.",
                practical_tip="Check that the cotton stays flat.",
                audio_asset_id=aid,
                start_sec=0.0,
                end_sec=1.0,
                visual_asset_ids=[vid] if vid else [],
                link_confidence="needs_confirmation",
                origin="model",
                source_ids=["seg-1"] + ([vid] if vid else []),
            )
        ]
        clarifications = [
            ClarificationItem(
                id="clar-1",
                question="You said 'not too tight.' What should the learner look for?",
                evidence_quote="not too tight",
                audio_asset_id=aid,
                start_sec=0.0,
                end_sec=1.0,
                status="open",
            )
        ]
        return (
            transcript,
            tools,
            steps,
            clarifications,
            "gemini-3.5-transcribe-mock",
            "gemini-4-hydrogen-mock",
        )

    def cancel_video_operation(self, operation_name: str):
        return (
            False,
            "Job tracking marked cancelled locally; remote provider execution/billing is not guaranteed to stop.",
        )

    def transcribe_short_audio(self, audio_bytes: bytes, mime_type: str):
        return "Look for flat fabric between stitches.", "gemini-4-hydrogen-mock"

    def generate_lesson_illustration(self, lesson, reference_images):
        self.image_calls += 1
        return make_png_bytes(), "image/png", "Workshop layout", ["1. Stitch 1 cm seam"]

    def start_video_generation(
        self, lesson, illustration_bytes, illustration_mime, output_gcs_uri, prompt_override=None
    ):
        self.video_starts += 1
        return f"projects/test/locations/us-central1/operations/op-{self.video_starts}"

    def poll_video_operation(self, operation_name: str):
        return True, None, None, b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"

    def answer_learner_question(self, lesson, question: str):
        if "temperature" in question.lower():
            return LearnerQuestionResponse(
                answer="That wasn't covered in this lesson.",
                covered=False,
                model_id="gemini-4-hydrogen-mock",
            )
        return LearnerQuestionResponse(
            answer="Keep the seam flat without puckering.",
            covered=True,
            cited_step_ids=["step-1"],
            cited_source_ids=["seg-1"],
            model_id="gemini-4-hydrogen-mock",
        )


@pytest.fixture()
def test_env(tmp_path: Path):
    settings = Settings(
        google_cloud_project="test-project",
        demo_access_code="test-secret-code",
        session_secret="test-signing-key-32-bytes-minimum",
        cookie_secure=False,
        local_data_dir=str(tmp_path),
        max_global_generation_requests=50,
    )
    store = LocalStorageBackend(str(tmp_path))
    mock_ai = MockGenAIService()

    main_module.app.dependency_overrides[main_module.get_settings] = lambda: settings
    main_module.app.dependency_overrides[main_module.get_store] = lambda: store
    main_module.app.dependency_overrides[main_module.get_genai_service] = lambda: mock_ai

    yield settings, store, mock_ai
    main_module.app.dependency_overrides.clear()


def test_sample_lesson_and_auth_guards(test_env):
    client = TestClient(main_module.app)

    # Public sample lesson works
    res = client.get("/api/sample-lesson")
    assert res.status_code == 200
    data = res.json()
    assert data["is_sample"] is True
    assert "Illustrative" in data["sample_disclosure"]

    # Out-of-scope question returns explicit refusal
    q_res = client.post(
        "/api/sample-lesson/ask", json={"question": "What oven temperature should I bake clay at?"}
    )
    assert q_res.status_code == 200
    assert q_res.json()["covered"] is False
    assert q_res.json()["answer"] == "That wasn't covered in this lesson."

    # Auto-issued HttpOnly session starts isolated with empty lesson list
    res_lessons = client.get("/api/lessons")
    assert res_lessons.status_code == 200
    assert res_lessons.json() == []


def test_full_author_flow_idempotency_ownership_share_delete(test_env):
    _, store, mock_ai = test_env
    owner = TestClient(main_module.app)
    other = TestClient(main_module.app)

    assert owner.post("/api/auth/unlock", json={"access_code": "test-secret-code"}).status_code == 200
    assert other.post("/api/auth/unlock", json={"access_code": "test-secret-code"}).status_code == 200

    # Consent required
    assert (
        owner.post(
            "/api/lessons",
            json={
                "teacher_name": "Tailor",
                "learner_name": "Niece",
                "skill_title": "Pouch",
                "consent_given": False,
            },
        ).status_code
        == 422
    )

    created = owner.post(
        "/api/lessons",
        json={
            "teacher_name": "Tailor",
            "learner_name": "Niece",
            "skill_title": "Fabric Pouch",
            "consent_given": True,
        },
    ).json()
    lid = created["id"]

    # Ownership check blocks other authenticated user
    assert other.get(f"/api/lessons/{lid}").status_code == 403
    assert other.delete(f"/api/lessons/{lid}").status_code == 403

    # Reject WebM signature labelled as WAV
    bad_wav = owner.post(
        f"/api/lessons/{lid}/media",
        data={"kind": "audio", "duration_sec": "1.0"},
        files={"file": ("clip.wav", b"\x1a\x45\xdf\xa3" + b"\x00" * 20, "audio/wav")},
    )
    assert bad_wav.status_code == 400

    # Valid WAV + PNG upload
    assert (
        owner.post(
            f"/api/lessons/{lid}/media",
            data={"kind": "audio", "duration_sec": "1.0"},
            files={"file": ("voice.wav", make_wav_bytes(1.0), "audio/wav")},
        ).status_code
        == 200
    )
    up_img = owner.post(
        f"/api/lessons/{lid}/media",
        data={"kind": "image", "caption": "Shears on table"},
        files={"file": ("shears.png", make_png_bytes(), "image/png")},
    )
    assert up_img.status_code == 200
    img_id = up_img.json()["visual_assets"][0]["id"]

    # Other user cannot read private media
    assert other.get(f"/api/lessons/{lid}/media/{img_id}").status_code == 403
    assert owner.get(f"/api/lessons/{lid}/media/{img_id}").status_code == 200

    # Analyze
    analyzed = owner.post(f"/api/lessons/{lid}/analyze")
    assert analyzed.status_code == 200
    lesson_data = analyzed.json()
    assert lesson_data["status"] == "analyzed"
    assert len(lesson_data["steps"]) == 1

    # Reject impossible timestamp range
    bad_step = dict(lesson_data["steps"][0])
    bad_step["start_sec"] = 5.0
    bad_step["end_sec"] = 2.0
    assert owner.put(f"/api/lessons/{lid}/review", json={"steps": [bad_step]}).status_code == 422

    # Generate illustration & approve
    illus_res = owner.post(f"/api/lessons/{lid}/illustration")
    assert illus_res.status_code == 200
    assert illus_res.json()["illustration"]["status"] == "succeeded"

    # Second illustration call at same source_version uses cache (no extra generation)
    owner.post(f"/api/lessons/{lid}/illustration")
    assert mock_ai.image_calls == 1

    # Approve illustration & lesson
    approved = owner.put(
        f"/api/lessons/{lid}/review",
        json={"illustration_approved": True, "mark_approved": True},
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved"

    # Start video with idempotency key twice -> only 1 provider call
    v1 = owner.post(f"/api/lessons/{lid}/video", json={"idempotency_key": "idem-key-0001"})
    v2 = owner.post(f"/api/lessons/{lid}/video", json={"idempotency_key": "idem-key-0001"})
    assert v1.status_code == 202
    assert v2.json()["job_id"] == v1.json()["job_id"]
    assert mock_ai.video_starts == 1

    # Poll video (simulate durable store lookup)
    job_id = v1.json()["job_id"]
    polled = owner.get(f"/api/lessons/{lid}/video/{job_id}")
    assert polled.status_code == 200
    assert polled.json()["status"] == "succeeded"
    video_asset_id = polled.json()["asset_id"]
    assert owner.get(f"/api/lessons/{lid}/media/{video_asset_id}").status_code == 200

    # Editing lesson marks illustration and video stale
    edited = owner.put(
        f"/api/lessons/{lid}/review",
        json={"personal_intro": "Updated personal intro"},
    )
    assert edited.status_code == 200
    assert edited.json()["illustration"]["stale"] is True
    assert edited.json()["illustration"]["approved_by_teacher"] is False
    assert edited.json()["video_job"]["stale"] is True

    # Share requires explicit publish_consent
    assert (
        owner.post(f"/api/lessons/{lid}/share", json={"enabled": True, "publish_consent": False}).status_code
        == 400
    )
    shared = owner.post(
        f"/api/lessons/{lid}/share", json={"enabled": True, "publish_consent": True}
    )
    assert shared.status_code == 200
    token = shared.json()["share"]["token"]

    pub = TestClient(main_module.app).get(f"/api/shared/{token}")
    assert pub.status_code == 200
    assert pub.headers.get("X-Robots-Tag") == "noindex, nofollow"
    assert TestClient(main_module.app).get(f"/api/shared/{token}/media/{img_id}").status_code == 200

    # Revoke stops share immediately
    owner.post(f"/api/lessons/{lid}/share", json={"enabled": False, "publish_consent": False})
    assert TestClient(main_module.app).get(f"/api/shared/{token}").status_code == 404
    assert TestClient(main_module.app).get(f"/api/shared/{token}/media/{img_id}").status_code == 404

    # Delete removes media & lesson
    deleted = owner.delete(f"/api/lessons/{lid}")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
    assert owner.get(f"/api/lessons/{lid}").status_code == 404


def test_cancel_video_job_discloses_provider_limitation(test_env):
    owner = TestClient(main_module.app)
    owner.post("/api/auth/unlock", json={"access_code": "test-secret-code"})
    created = owner.post(
        "/api/lessons",
        json={
            "teacher_name": "Tailor",
            "learner_name": "Learner",
            "skill_title": "Hemming",
            "consent_given": True,
        },
    ).json()
    lid = created["id"]
    owner.post(
        f"/api/lessons/{lid}/media",
        data={"kind": "audio", "duration_sec": "1.0"},
        files={"file": ("voice.wav", make_wav_bytes(1.0), "audio/wav")},
    )
    owner.post(f"/api/lessons/{lid}/analyze")
    owner.post(f"/api/lessons/{lid}/illustration")
    owner.put(
        f"/api/lessons/{lid}/review",
        json={"illustration_approved": True, "mark_approved": True},
    )
    job = owner.post(f"/api/lessons/{lid}/video", json={"idempotency_key": "cancel-key-001"}).json()
    cancelled = owner.post(f"/api/lessons/{lid}/video/{job['job_id']}/cancel")
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert "not guaranteed to stop" in cancelled.json()["cancel_disclosed_note"]


def test_ambiguous_fixture_qa_refuses_absent_detail(test_env):
    import json

    fixture = json.loads(
        (Path(__file__).parent / "fixtures" / "ambiguous_pouch_example.json").read_text(
            encoding="utf-8"
        )
    )
    client = TestClient(main_module.app)
    res = client.post(
        "/api/sample-lesson/ask", json={"question": fixture["unanswered_question_check"]}
    )
    assert res.status_code == 200
    assert res.json()["covered"] is False
    assert res.json()["answer"] == fixture["expected_qa_behavior"]


def test_parse_offset_sec_static_helper():
    from backend.app.genai_service import GenAIService
    from backend.app.config import Settings

    svc = GenAIService(Settings())
    assert svc._parse_offset_sec("12.400s") == 12.4
    assert svc._parse_offset_sec(None) is None


def test_video_clip_endpoint_ownership_and_validation(test_env):
    owner = TestClient(main_module.app)
    other = TestClient(main_module.app)

    created = owner.post(
        "/api/lessons",
        json={
            "teacher_name": "Tailor",
            "learner_name": "Apprentice",
            "skill_title": "Screen Demo",
            "consent_given": True,
        },
    ).json()
    lid = created["id"]

    mp4_bytes = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"
    up_vid = owner.post(
        f"/api/lessons/{lid}/media",
        data={"kind": "video", "duration_sec": "10.0"},
        files={"file": ("demo.mp4", mp4_bytes, "video/mp4")},
    )
    assert up_vid.status_code == 200
    vid_id = up_vid.json()["visual_assets"][0]["id"]

    # Health advertises 2-minute video cap
    health_res = owner.get("/api/health")
    assert health_res.status_code == 200
    assert health_res.json()["limits"]["max_video_duration_sec"] == 120.0

    # Cross-owner blocked
    assert other.get(f"/api/lessons/{lid}/media/{vid_id}/clip?start=1&end=4").status_code == 403

    # Invalid range or invalid crop rejected
    assert owner.get(f"/api/lessons/{lid}/media/{vid_id}/clip?start=5&end=2").status_code == 400
    assert owner.get(f"/api/lessons/{lid}/media/{vid_id}/clip?cx=0.8&cw=0.5").status_code == 400

    # Valid range & crop returns clip bytes + X-Clip-Mode header
    res = owner.get(f"/api/lessons/{lid}/media/{vid_id}/clip?start=1&end=4&cx=0.1&cy=0.1&cw=0.6&ch=0.7")
    assert res.status_code == 200
    assert res.headers.get("X-Clip-Mode") in ("server-cut", "full-fallback")

    # 90-second video allowed (<= 120s), 125-second video rejected
    lid2 = owner.post(
        "/api/lessons",
        json={
            "teacher_name": "Tailor",
            "learner_name": "Apprentice",
            "skill_title": "Two Min Demo",
            "consent_given": True,
        },
    ).json()["id"]
    up_long = owner.post(
        f"/api/lessons/{lid2}/media",
        data={"kind": "video", "duration_sec": "90.0"},
        files={"file": ("two_min.mp4", mp4_bytes, "video/mp4")},
    )
    assert up_long.status_code == 200
    up_too_long = owner.post(
        f"/api/lessons/{lid2}/media",
        data={"kind": "video", "duration_sec": "125.0"},
        files={"file": ("too_long.mp4", mp4_bytes, "video/mp4")},
    )
    assert up_too_long.status_code == 400
