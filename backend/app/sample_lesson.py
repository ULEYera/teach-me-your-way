from .schemas import (
    ClarificationItem,
    GeneratedIllustration,
    LessonRecord,
    LessonStep,
    MediaAsset,
    ProvenanceInfo,
    ShareSettings,
    ToolItem,
    TranscriptData,
    TranscriptSegment,
)

SAMPLE_LESSON_ID = "sample-keepsake-fabric-pouch"


def get_sample_lesson() -> LessonRecord:
    """Return an explicitly illustrative public read-only sample lesson."""
    return LessonRecord(
        id=SAMPLE_LESSON_ID,
        owner_session_id="public-sample",
        teacher_name="Master Tailor Lim (Illustrative Sample)",
        learner_name="Junior Apprentice",
        skill_title="Hand-Stitched Keepsake Fabric Pouch",
        personal_intro=(
            "Illustrative example: A calm three-step guide to cutting, pressing, and "
            "backstitching a small lined keepsake pouch so the corners stay crisp and "
            "the seam holds for years."
        ),
        consent_given=True,
        consent_timestamp="2026-12-05T00:00:00Z",
        is_sample=True,
        sample_disclosure=(
            "Illustrative sample lesson for evaluation only. It demonstrates the learner "
            "experience without using any real person's private media or fabricated history."
        ),
        status="approved",
        source_version=1,
        approved_source_version=1,
        audio_assets=[],
        visual_assets=[],
        transcript=TranscriptData(
            original_text=(
                "Start by pressing your outer cotton and lining flat before you ever pick up "
                "the shears. Leave a full centimetre seam allowance—not too tight to the edge, "
                "or the weave will fray when you turn it right-side out. When you reach the "
                "corners, trim diagonally just outside the stitch line so they lie flat."
            ),
            language_note="English (illustrative sample script)",
            translation_text="",
            timestamp_disclaimer=(
                "Illustrative sample segments. Real uploaded recordings display editable, "
                "model-proposed timestamps."
            ),
            segments=[
                TranscriptSegment(
                    id="sample-seg-1",
                    start_sec=0.0,
                    end_sec=14.0,
                    text=(
                        "Start by pressing your outer cotton and lining flat before you ever "
                        "pick up the shears."
                    ),
                    origin="author",
                ),
                TranscriptSegment(
                    id="sample-seg-2",
                    start_sec=14.0,
                    end_sec=29.0,
                    text=(
                        "Leave a full centimetre seam allowance—not too tight to the edge, "
                        "or the weave will fray when you turn it right-side out."
                    ),
                    origin="author",
                ),
                TranscriptSegment(
                    id="sample-seg-3",
                    start_sec=29.0,
                    end_sec=44.0,
                    text=(
                        "When you reach the corners, trim diagonally just outside the stitch "
                        "line so they lie flat."
                    ),
                    origin="author",
                ),
            ],
        ),
        tools=[
            ToolItem(
                id="sample-tool-1",
                name="Tailor's fabric shears",
                note="Keep dedicated to fabric only so blades stay sharp.",
                confirmed=True,
                origin="author",
            ),
            ToolItem(
                id="sample-tool-2",
                name="Cotton thread & hand-sewing needle",
                note="Use doubled cotton thread waxed lightly to prevent tangling.",
                confirmed=True,
                origin="author",
            ),
            ToolItem(
                id="sample-tool-3",
                name="Tailor's chalk & 15 cm ruler",
                note="Mark the 1 cm seam line lightly on the wrong side.",
                confirmed=True,
                origin="author",
            ),
        ],
        steps=[
            LessonStep(
                id="sample-step-1",
                order=1,
                title="Press and mark the 1 cm seam line",
                explanation=(
                    "Press both the outer fabric and soft lining completely flat before cutting. "
                    "Measure two matching 14 cm × 18 cm rectangles and chalk a 1 cm seam border "
                    "on the wrong side."
                ),
                practical_tip=(
                    "If the fabric shifts under your ruler, rest the heel of your palm on the "
                    "ruler rather than pinching the cloth."
                ),
                start_sec=0.0,
                end_sec=14.0,
                link_confidence="author_linked",
                origin="author",
                source_ids=["sample-seg-1"],
            ),
            LessonStep(
                id="sample-step-2",
                order=2,
                title="Backstitch with steady, even tension",
                explanation=(
                    "Pin right sides together, leaving a 5 cm turning gap along the bottom edge. "
                    "Use a small overlapping backstitch along the chalked 1 cm line—firm enough "
                    "to hold, without puckering the cotton."
                ),
                practical_tip=(
                    "Not too tight means the fabric stays flat between stitches; if it ripples, "
                    "gently smooth the cloth along the thread before your next stitch."
                ),
                start_sec=14.0,
                end_sec=29.0,
                link_confidence="author_linked",
                origin="author",
                source_ids=["sample-seg-2"],
            ),
            LessonStep(
                id="sample-step-3",
                order=3,
                title="Clip corners, turn, and close the gap",
                explanation=(
                    "Trim each corner diagonally about 3 mm outside the stitch line (never cut "
                    "through the thread). Turn right-side out, coax corners gently with a blunt "
                    "wooden point, press, and ladder-stitch the turning gap closed."
                ),
                practical_tip=(
                    "Never poke corners with scissors tips—use a rounded chopstick or bone folder "
                    "so you don't pierce the corner."
                ),
                start_sec=29.0,
                end_sec=44.0,
                link_confidence="author_linked",
                origin="author",
                source_ids=["sample-seg-3"],
            ),
        ],
        clarifications=[
            ClarificationItem(
                id="sample-clar-1",
                question="You mentioned keeping the seam 'not too tight.' What should the learner look for?",
                evidence_quote="Leave a full centimetre seam allowance—not too tight to the edge",
                answer_text=(
                    "Watch the fabric between stitches: it should lie completely flat with no "
                    "rippling, and stay at least 1 cm inside the raw edge."
                ),
                status="answered",
            )
        ],
        illustration=GeneratedIllustration(
            asset_id=None,
            model_id="illustrative-sample",
            location="local",
            prompt_summary="Illustrative sample layout: Press & Mark -> Backstitch 1 cm -> Clip & Turn",
            html_labels=[
                "1. Press & Chalk 1 cm",
                "2. Even Backstitch",
                "3. Clip Corners & Turn",
            ],
            source_version=1,
            approved_by_teacher=True,
            stale=False,
            status="none",
        ),
        video_job=None,
        share=ShareSettings(enabled=False, publish_consent=False),
        provenance=ProvenanceInfo(),
        created_at="2026-12-05T00:00:00Z",
        updated_at="2026-12-05T00:00:00Z",
        approved_at="2026-12-05T00:00:00Z",
    )
