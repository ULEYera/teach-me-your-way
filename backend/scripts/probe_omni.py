import base64
import time
from pathlib import Path
from google import genai
from google.genai import types

p = "justbuildlah26sin-6746"
c = genai.Client(
    enterprise=True, project=p, location="global",
    http_options=types.HttpOptions(timeout=60_000),
)
png_bytes = Path("local_data/probes/probe_illustration.png").read_bytes()

print("Testing gemini-omni-1.2-flash via interactions.create(background=True)...", flush=True)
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
            if st == "failed":
                print("Error details:", getattr(cur, "error", None), flush=True)
            break
        time.sleep(5)
except Exception as e:
    print("gemini-omni-1.2-flash ERR ->", type(e).__name__, str(e)[:600], flush=True)
