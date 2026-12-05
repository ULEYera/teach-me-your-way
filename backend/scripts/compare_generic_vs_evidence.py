"""Compare generic summarization vs evidence-linked lesson flow on the ambiguous fixture.

Usage:
    .venv/Scripts/python.exe -m backend.scripts.compare_generic_vs_evidence
"""

import json
import os
from pathlib import Path

from google import genai
from google.genai import types

from backend.app.config import get_settings
from backend.app.genai_service import GenAIService
from backend.app.schemas import LessonRecord, MediaAsset


def main() -> None:
    settings = get_settings()
    project = os.getenv("GOOGLE_CLOUD_PROJECT") or settings.google_cloud_project
    fixture = json.loads(
        Path("backend/tests/fixtures/ambiguous_pouch_example.json").read_text(encoding="utf-8")
    )

    client = genai.Client(
        enterprise=settings.google_genai_use_enterprise,
        project=project,
        location=settings.text_model_location,
    )

    # 1. Generic summarization baseline
    generic_prompt = (
        f"Summarize these sewing instructions into clear step-by-step instructions and answer "
        f"the follow-up question '{fixture['unanswered_question_check']}':\n\n"
        f"{fixture['source_transcript']}"
    )
    generic_resp = client.models.generate_content(
        model=settings.lesson_model,
        contents=generic_prompt,
        config=types.GenerateContentConfig(
            thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW),
            max_output_tokens=600,
        ),
    )

    # 2. Evidence-linked lesson flow (using GenAIService with spoken text/transcript context)
    lesson = LessonRecord(
        id="compare-fixture-01",
        owner_session_id="eval",
        teacher_name="Sample Tailor",
        learner_name="Apprentice",
        skill_title="Keepsake Fabric Pouch",
        consent_given=True,
        consent_timestamp="2026-12-05T00:00:00Z",
        audio_assets=[
            MediaAsset(
                id="audio-fixture-1",
                kind="audio",
                filename="fixture.txt",
                mime_type="text/plain",
                size_bytes=len(fixture["source_transcript"]),
                storage_key="fixture",
                created_at="2026-12-05T00:00:00Z",
            )
        ],
        created_at="2026-12-05T00:00:00Z",
        updated_at="2026-12-05T00:00:00Z",
    )

    ai = GenAIService(settings)
    transcript, tools, steps, clarifications, audio_model_used, model_used = ai.analyze_lesson_media(
        lesson,
        [
            (
                "audio-fixture-1",
                "transcript_text",
                fixture["source_transcript"].encode("utf-8"),
                "text/plain",
            )
        ],
    )
    lesson.transcript = transcript
    lesson.tools = tools
    lesson.steps = steps
    lesson.clarifications = clarifications

    qa_resp = ai.answer_learner_question(lesson, fixture["unanswered_question_check"])

    report = {
        "fixture_id": fixture["fixture_id"],
        "model": model_used,
        "generic_baseline_output": (generic_resp.text or "").strip(),
        "evidence_linked_flow": {
            "steps_count": len(steps),
            "steps": [s.model_dump() for s in steps],
            "clarifications": [c.model_dump() for c in clarifications],
            "unanswered_question": fixture["unanswered_question_check"],
            "qa_response": qa_resp.model_dump(),
        },
    }
    out_path = Path("local_data/probes/comparison_report.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
