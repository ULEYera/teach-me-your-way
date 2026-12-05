# Teach Me Your Way

> *"Not just the steps. The way you do it."*

Teach Me Your Way helps an experienced practitioner pass a practical craft or skill to someone they care about—preserving their spoken phrasing, reasoning, visual references, and practical tips in a calm workshop notebook.

## Architecture

```mermaid
flowchart LR
  U["Author / Learner Browser<br/>(React + Vite + TypeScript)"] -->|HTTPS + HttpOnly Session| CR["Cloud Run Service (asia-southeast1)<br/>FastAPI + Static SPA"]
  CR -->|Metadata, Jobs, Caps| FS["Cloud Firestore"]
  CR -->|Private Media Proxy| GCS["Private Cloud Storage Bucket"]
  CR -->|Audio, Vision, Lesson, Q&A| G4["Gemini 4 Hydrogen (global)"]
  CR -->|Story-Map Illustration| NB["Nano Banana 2.1 (global)"]
  CR -->|Async 720p Video LRO| VEO["Veo 3.1 Fast (us-central1)"]
  VEO -->|Output MP4| GCS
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
