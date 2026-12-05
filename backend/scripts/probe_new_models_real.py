import base64
import time
from pathlib import Path
from google import genai
from google.genai import types

p = "justbuildlah26sin-6746"
c = genai.Client(
    enterprise=True, project=p, location="global",
    http_options=types.HttpOptions(timeout=90_000),
)

wav_bytes = Path("local_data/probes/spoken_test.wav").read_bytes()
png_bytes = Path("local_data/probes/probe_illustration.png").read_bytes()

# 1. gemini-3.5-transcribe on real spoken WAV
print("1. Testing gemini-3.5-transcribe on spoken_test.wav...", flush=True)
try:
    r = c.models.generate_content(
        model="gemini-3.5-transcribe",
        contents=[types.Part.from_bytes(data=wav_bytes, mime_type="audio/wav")],
        config=types.GenerateContentConfig(
            audio_transcription_config=types.AudioTranscriptionConfig(
                mode="VERBATIM",
                word_timestamp=True,
            ),
        ),
    )
    print("gemini-3.5-transcribe OK ->", repr((r.text or "")[:300]), flush=True)
except Exception as e:
    print("gemini-3.5-transcribe ERR ->", type(e).__name__, str(e)[:400], flush=True)

# 2. gemini-4-carbon on real image
print("\n2. Testing gemini-4-carbon on probe_illustration.png...", flush=True)
try:
    r = c.models.generate_content(
        model="gemini-4-carbon",
        contents=[
            types.Part.from_bytes(data=png_bytes, mime_type="image/png"),
            "List up to 4 visible tools or objects in one short JSON array.",
        ],
        config=types.GenerateContentConfig(
            thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW),
            max_output_tokens=256,
        ),
    )
    print("gemini-4-carbon OK ->", repr((r.text or "")[:300]), flush=True)
except Exception as e:
    print("gemini-4-carbon ERR ->", type(e).__name__, str(e)[:400], flush=True)

# 3. gemini-omni-1.2-flash via Interactions API (background=True)
print("\n3. Testing gemini-omni-1.2-flash via interactions.create(background=True)...", flush=True)
try:
    b64_img = base64.b64encode(png_bytes).decode("ascii")
    inter = c.interactions.create(
        model="gemini-omni-1.2-flash",
        background=True,
        response_modalities=["video"],
        input=[
            {"type": "image", "data": b64_img, "mime_type": "image/png"},
            {
                "type": "text",
                "text": "Generate a calm 4-second gentle overhead camera reveal of this illustrated sewing workbench. Keep motion subtle and peaceful.",
            },
        ],
    )
    print("Created interaction:", inter.id, "status:", getattr(inter, "status", None), flush=True)
    for i in range(24):
        cur = c.interactions.get(id=inter.id)
        st = getattr(cur, "status", None)
        print(f"Poll {i}: status={st}", flush=True)
        if st in ("completed", "failed", "cancelled", "incomplete"):
            outs = getattr(cur, "outputs", None) or []
            print("Outputs count:", len(outs), flush=True)
            for idx, o in enumerate(outs):
                print(
                    f"  out[{idx}]: type={getattr(o, 'type', None)}, mime={getattr(o, 'mime_type', None)}, has_data={bool(getattr(o, 'data', None))}, uri={getattr(o, 'uri', None)}",
                    flush=True,
                )
            break
        time.sleep(5)
except Exception as e:
    print("gemini-omni-1.2-flash ERR ->", type(e).__name__, str(e)[:500], flush=True)
