"""End-to-end live verification against the deployed Cloud Run URL.

Usage:
    .venv/Scripts/python.exe -m backend.scripts.e2e_verify_cloudrun <CLOUD_RUN_URL>
"""

import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import httpx


def synthesize_speech_wav(text: str, out_path: Path) -> None:
    """Use Windows System.Speech to generate a real spoken WAV test file locally."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    ps_cmd = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        f"$s.SetOutputToWaveFile('{str(out_path)}'); "
        f"$s.Speak('{text.replace(chr(39), chr(39)*2)}'); "
        "$s.Dispose()"
    )
    subprocess.run(["powershell", "-NoProfile", "-Command", ps_cmd], check=True)


def read_demo_access_code() -> str:
    code = os.getenv("DEMO_ACCESS_CODE", "")
    if code:
        return code
    env_file = Path(".env")
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if line.startswith("DEMO_ACCESS_CODE="):
                return line.split("=", 1)[1].strip()
    raise RuntimeError("DEMO_ACCESS_CODE not found in env or .env")


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: e2e_verify_cloudrun.py <BASE_URL>")
    base_url = sys.argv[1].rstrip("/")
    access_code = read_demo_access_code()

    wav_path = Path("local_data/probes/spoken_test.wav")
    synthesize_speech_wav(
        "First, press the linen fabric flat with a warm iron. Leave a full centimetre seam allowance, "
        "not too tight along the edge, so the fabric does not pull when you turn the pouch right side out. "
        "Clip the corners diagonally and push them out with a blunt wooden stick.",
        wav_path,
    )
    img_path = Path("local_data/probes/probe_illustration.png")
    if not img_path.exists():
        raise RuntimeError("Run preflight_probe first to generate local_data/probes/probe_illustration.png")

    report: dict = {"base_url": base_url, "checks": {}}

    with httpx.Client(base_url=base_url, timeout=180.0) as anon, httpx.Client(
        base_url=base_url, timeout=180.0
    ) as owner, httpx.Client(base_url=base_url, timeout=180.0) as other_user:
        # 1. Health & Sample lesson
        h = anon.get("/api/health")
        h.raise_for_status()
        report["checks"]["health"] = h.json()

        sample = anon.get("/api/sample-lesson")
        sample.raise_for_status()
        report["checks"]["sample_lesson_ok"] = sample.json()["is_sample"] is True

        # Unauthorized check
        report["checks"]["unauth_lessons_status"] = anon.get("/api/lessons").status_code

        # Unlock owner and other_user
        owner.post("/api/auth/unlock", json={"access_code": access_code}).raise_for_status()
        other_user.post("/api/auth/unlock", json={"access_code": access_code}).raise_for_status()

        # Create lesson
        created = owner.post(
            "/api/lessons",
            json={
                "teacher_name": "E2E Tailor Test",
                "learner_name": "Evaluator",
                "skill_title": "Linen Pouch Corner Finish",
                "personal_intro": "Short automated E2E verification lesson.",
                "consent_given": True,
            },
        )
        created.raise_for_status()
        lid = created.json()["id"]
        report["lesson_id"] = lid

        # Upload spoken audio + reference image
        up_audio = owner.post(
            f"/api/lessons/{lid}/media",
            data={"kind": "audio", "duration_sec": "12.0"},
            files={"file": ("spoken_test.wav", wav_path.read_bytes(), "audio/wav")},
        )
        up_audio.raise_for_status()

        up_img = owner.post(
            f"/api/lessons/{lid}/media",
            data={"kind": "image", "caption": "Workbench tools and linen"},
            files={"file": ("workbench.png", img_path.read_bytes(), "image/png")},
        )
        up_img.raise_for_status()
        img_asset_id = up_img.json()["visual_assets"][0]["id"]

        # Ownership check from other authenticated session
        report["checks"]["cross_owner_lesson_status"] = other_user.get(f"/api/lessons/{lid}").status_code
        report["checks"]["cross_owner_media_status"] = other_user.get(
            f"/api/lessons/{lid}/media/{img_asset_id}"
        ).status_code

        # Analyze with Gemini 4 Hydrogen
        analyzed = owner.post(f"/api/lessons/{lid}/analyze")
        analyzed.raise_for_status()
        lesson = analyzed.json()
        report["checks"]["analysis"] = {
            "transcript_len": len(lesson["transcript"]["original_text"]),
            "transcript_preview": lesson["transcript"]["original_text"][:180],
            "steps_count": len(lesson["steps"]),
            "tools_count": len(lesson["tools"]),
            "clarifications_count": len(lesson["clarifications"]),
            "audio_model": lesson["provenance"]["audio_model"],
            "vision_model": lesson["provenance"]["vision_model"],
            "lesson_model": lesson["provenance"]["lesson_model"],
        }

        # Answer first clarification if present
        if lesson["clarifications"]:
            cid = lesson["clarifications"][0]["id"]
            owner.post(
                f"/api/lessons/{lid}/clarifications/{cid}/answer",
                data={"answer_text": "Keep the cloth flat with no ripples between stitches."},
            ).raise_for_status()

        # Generate illustration with Nano Banana 2.1
        illus = owner.post(f"/api/lessons/{lid}/illustration")
        illus.raise_for_status()
        illus_data = illus.json()["illustration"]
        report["checks"]["illustration"] = {
            "status": illus_data["status"],
            "model": illus_data["model_id"],
            "asset_id": illus_data["asset_id"],
            "html_labels": illus_data["html_labels"],
        }
        illus_media = owner.get(f"/api/lessons/{lid}/media/{illus_data['asset_id']}")
        report["checks"]["illustration_bytes_served"] = len(illus_media.content)

        # Approve illustration & lesson
        owner.put(
            f"/api/lessons/{lid}/review",
            json={"illustration_approved": True, "mark_approved": True},
        ).raise_for_status()

        # Start Veo 3.1 Fast twice with same idempotency_key
        idem = f"e2e-idem-{int(time.time())}"
        v1 = owner.post(f"/api/lessons/{lid}/video", json={"idempotency_key": idem})
        v1.raise_for_status()
        v2 = owner.post(f"/api/lessons/{lid}/video", json={"idempotency_key": idem})
        v2.raise_for_status()
        report["checks"]["video_idempotent_same_job"] = v1.json()["job_id"] == v2.json()["job_id"]

        job_id = v1.json()["job_id"]
        # Poll from a fresh httpx client (simulating reload/new session using same cookie)
        for _ in range(30):
            polled = owner.get(f"/api/lessons/{lid}/video/{job_id}")
            polled.raise_for_status()
            pj = polled.json()
            if pj["status"] in ("succeeded", "failed", "cancelled"):
                report["checks"]["video_job"] = {
                    "job_id": pj["job_id"],
                    "status": pj["status"],
                    "model_id": pj["model_id"],
                    "operation_name": pj["operation_name"],
                    "asset_id": pj["asset_id"],
                    "error_message": pj["error_message"],
                }
                if pj["asset_id"]:
                    vid_res = owner.get(f"/api/lessons/{lid}/media/{pj['asset_id']}")
                    report["checks"]["video_bytes_served"] = len(vid_res.content)
                break
            time.sleep(10)

        # Grounded Q&A check (absent detail -> not covered)
        qa_absent = owner.post(
            f"/api/lessons/{lid}/ask",
            json={"question": "What exact iron temperature in Celsius did the teacher specify?"},
        )
        qa_absent.raise_for_status()
        report["checks"]["qa_absent"] = qa_absent.json()

        # Share & revoke check
        shared = owner.post(
            f"/api/lessons/{lid}/share", json={"enabled": True, "publish_consent": True}
        )
        shared.raise_for_status()
        token = shared.json()["share"]["token"]
        pub_get = anon.get(f"/api/shared/{token}")
        report["checks"]["shared_active_status"] = pub_get.status_code
        report["checks"]["shared_noindex_header"] = pub_get.headers.get("X-Robots-Tag")

        owner.post(
            f"/api/lessons/{lid}/share", json={"enabled": False, "publish_consent": False}
        ).raise_for_status()
        report["checks"]["shared_revoked_status"] = anon.get(f"/api/shared/{token}").status_code

        # Cleanup test lesson
        del_res = owner.delete(f"/api/lessons/{lid}")
        del_res.raise_for_status()
        report["checks"]["deleted"] = del_res.json()["deleted"]

    Path("local_data/probes/e2e_cloudrun_report.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
