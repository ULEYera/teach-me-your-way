import io
import struct
import wave
from google import genai
from google.genai import types

p = "justbuildlah26sin-6746"

def make_wav():
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        wf.writeframes(b"\x00\x00" * 8000)
    return buf.getvalue()

# 1. gemini-4-carbon (global, generate_content)
print("Testing gemini-4-carbon@global...", flush=True)
c_global = genai.Client(
    enterprise=True, project=p, location="global",
    http_options=types.HttpOptions(timeout=30_000),
)
try:
    r = c_global.models.generate_content(
        model="gemini-4-carbon",
        contents="Reply with OK.",
        config=types.GenerateContentConfig(
            thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW),
            max_output_tokens=16,
        ),
    )
    print("gemini-4-carbon@global OK:", repr(r.text), flush=True)
except Exception as e:
    print("gemini-4-carbon@global ERR:", type(e).__name__, str(e)[:400], flush=True)

# 2. gemini-3.5-transcribe (global, generate_content + interactions)
print("Testing gemini-3.5-transcribe@global generate_content...", flush=True)
try:
    r = c_global.models.generate_content(
        model="gemini-3.5-transcribe",
        contents=[types.Part.from_bytes(data=make_wav(), mime_type="audio/wav"), "Transcribe."],
    )
    print("gemini-3.5-transcribe generate_content OK:", repr(r.text), flush=True)
except Exception as e:
    print("gemini-3.5-transcribe generate_content ERR:", type(e).__name__, str(e)[:400], flush=True)

print("Testing gemini-3.5-transcribe@global interactions.create...", flush=True)
try:
    import base64
    b64 = base64.b64encode(make_wav()).decode("ascii")
    r = c_global.interactions.create(
        model="gemini-3.5-transcribe",
        input=[{"type": "audio", "data": b64, "mime_type": "audio/wav"}],
    )
    print("gemini-3.5-transcribe interactions OK:", repr(getattr(r, "outputs", r))[:300], flush=True)
except Exception as e:
    print("gemini-3.5-transcribe interactions ERR:", type(e).__name__, str(e)[:400], flush=True)

# 3. gemini-omni-1.2-flash (global / us-central1, generate_content + interactions)
for loc in ("global", "us-central1"):
    print(f"Testing gemini-omni-1.2-flash@{loc} generate_content...", flush=True)
    c_loc = genai.Client(
        enterprise=True, project=p, location=loc,
        http_options=types.HttpOptions(timeout=30_000),
    )
    try:
        r = c_loc.models.generate_content(
            model="gemini-omni-1.2-flash",
            contents="Reply with OK.",
        )
        print(f"gemini-omni-1.2-flash@{loc} generate_content OK:", repr(r.text), flush=True)
    except Exception as e:
        print(f"gemini-omni-1.2-flash@{loc} generate_content ERR:", type(e).__name__, str(e)[:400], flush=True)

    print(f"Testing gemini-omni-1.2-flash@{loc} interactions.create...", flush=True)
    try:
        r = c_loc.interactions.create(
            model="gemini-omni-1.2-flash",
            input="A calm 3-second overhead shot of linen cloth on an ivory table.",
        )
        print(f"gemini-omni-1.2-flash@{loc} interactions OK:", repr(getattr(r, "id", r))[:300], flush=True)
    except Exception as e:
        print(f"gemini-omni-1.2-flash@{loc} interactions ERR:", type(e).__name__, str(e)[:400], flush=True)
