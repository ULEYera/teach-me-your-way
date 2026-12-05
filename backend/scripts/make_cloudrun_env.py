from pathlib import Path

env: dict[str, str] = {}
for line in Path(".env").read_text(encoding="utf-8").splitlines():
    s = line.strip()
    if not s or s.startswith("#") or "=" not in s:
        continue
    k, v = s.split("=", 1)
    env[k.strip()] = v.strip()

env["COOKIE_SECURE"] = "true"
out_lines = [f'{k}: "{v}"' for k, v in env.items()]
out = Path("local_data/cloudrun_env.yaml")
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text("\n".join(out_lines) + "\n", encoding="utf-8")
print("Wrote", out)
