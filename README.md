# Teach Me Your Way

> *"Not just the steps. The way you do it."*

Teach Me Your Way helps an experienced practitioner pass a practical craft or skill to someone they care about—preserving their spoken phrasing, reasoning, visual references, and practical tips in a calm workshop notebook.

- **Live Demo (Cloud Run, `asia-southeast1`)**: https://teach-me-your-way-483980111929.asia-southeast1.run.app
- **Public Sample Lesson**: Immediately available on the landing view (*Hand-Stitched Keepsake Fabric Pouch*, explicitly labelled illustrative).
- **Author Studio**: Protected by a server-validated demo access code (`HttpOnly` HMAC-signed session cookie; code kept out of source/README/git).
- **Documentation**: [Three-Minute Demo Script](docs/DEMO_SCRIPT.md) | [MIT License](LICENSE)

Demo Access Code is tmyw-eec2f3d21dc1

## Verified Google Cloud Models & Regions

| Modality | Model ID | Endpoint Location | Notes |
|---|---|---|---|
| Speech to Text | `gemini-3.5-transcribe` | `global` | Verbatim transcription + word-level approximate timing (`AudioTranscriptionConfig`) |
| Computer Vision | `gemini-4-hydrogen` | `global` | Tool/object extraction and visual-to-step linking (`gemini-4-carbon` returned `504 DEADLINE_EXCEEDED` across `global`/`us`/`eu` probes) |
| Structured Lesson & Grounded Q&A | `gemini-4-hydrogen` | `global` | Structured JSON output (`ThinkingLevel.MEDIUM`/`LOW`); refuses ungrounded answers |
| Image Generation | `gemini-nano-banana-2.1` | `global` | Workshop story-map illustration (`IMAGE` modality; HTML stage labels) |
| Video Generation | `gemini-omni-1.2-flash` | `global` | Async background Interactions API 720p 4s image-to-video, muted by default, labelled *"AI-generated illustration in motion"* |

## Architecture

```mermaid
flowchart LR
  U["Author / Learner Browser<br/>(React + Vite + TypeScript)"] -->|HTTPS + HttpOnly Session| CR["Cloud Run Service (asia-southeast1)<br/>FastAPI + Static SPA"]
  CR -->|Metadata, Jobs, Caps| FS["Cloud Firestore"]
  CR -->|Private Media Proxy| GCS["Private Cloud Storage Bucket"]
  CR -->|Speech-to-Text| STT["Gemini 3.5 Transcribe (global)"]
  CR -->|Vision, Lesson, Q&A| G4["Gemini 4 Hydrogen (global)"]
  CR -->|Story-Map Illustration| NB["Nano Banana 2.1 (global)"]
  CR -->|Async 720p Video Interactions| OMNI["Gemini Omni 1.2 Flash (global)"]
```

## Core Features & Guardrails
- **Four Genuine Google Cloud Modalities** (via `google-genai>=2.34.0`, `enterprise=True`, ADC/Cloud Run service identity):
  1. **Speech to text** (`gemini-4-hydrogen`): preserves phrasing, flags unclear words, keeps original text + optional editable translation, and proposes editable approximate timestamps.
  2. **Computer vision** (`gemini-4-hydrogen`): identifies tools/objects and links photos or short demo clips to steps with explicit confirmation states.
  3. **Image generation** (`gemini-nano-banana-2.1`): generates a workshop story-map illustration without faces or baked-in text; stage labels render as accessible HTML.
  4. **Video generation** (`veo-3.1-fast-generate-001`): asynchronous 720p image-to-video reveal persisted in Firestore across restarts, muted by default, and labelled *"AI-generated illustration in motion"*.
- **Privacy & Cost Controls**:
  - Authoring and paid AI endpoints require a server-validated demo access code (`HttpOnly` HMAC-signed cookie).
  - Private GCS bucket with no public listing; all private/shared media routes verify session ownership or active revocable `noindex` share tokens.
  - Per-lesson generation limits, idempotent Veo job claims, and transactional global request caps (note: request limits and billing alerts bound usage but are not an exact dollar-level guarantee).
  - Delete controls remove stored originals/derivatives and revoke share links immediately.

## Local Development

1. Copy `.env.example` to `.env` (never commit `.env` or credential files).
2. Backend:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
   .\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000
   ```
3. Frontend:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
4. Tests (local mocked unit/integration tests):
   ```powershell
   .\.venv\Scripts\python.exe -m pytest -v
   ```

## Data Processing Notice
Even when Cloud Run is deployed in `asia-southeast1`, Google model inference runs in model-supported endpoints (`global` for Gemini 4 Hydrogen and Nano Banana 2.1; `us-central1` for Veo 3.1 Fast).

## Resource Cleanup (After Event / Evaluation)
To remove deployed project-scoped resources on `justbuildlah26sin-6746`:
```powershell
gcloud run services delete teach-me-your-way --region asia-southeast1 --project justbuildlah26sin-6746
gcloud storage rm -r gs://justbuildlah26sin-6746-tmyw-media
```
Firestore documents can be deleted directly from the Cloud Console or via `DELETE /api/lessons/{id}` for each lesson.

