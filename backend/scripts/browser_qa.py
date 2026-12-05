"""Browser QA & public-safe screenshot capture against the live Cloud Run URL.

Usage:
    .venv/Scripts/python.exe -m backend.scripts.browser_qa <CLOUD_RUN_URL>
"""

import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright


def read_demo_access_code() -> str:
    code = os.getenv("DEMO_ACCESS_CODE", "")
    if code:
        return code
    env_file = Path(".env")
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if line.startswith("DEMO_ACCESS_CODE="):
                return line.split("=", 1)[1].strip()
    return ""


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: browser_qa.py <BASE_URL>")
    base_url = sys.argv[1].rstrip("/")
    out_dir = Path("docs/screenshots")
    out_dir.mkdir(parents=True, exist_ok=True)
    access_code = read_demo_access_code()

    chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
    if not Path(chrome_path).exists():
        chrome_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

    results: dict = {"base_url": base_url, "checks": {}}

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome_path, headless=True)

        # 1. Desktop (1280x800) - Sample Lesson & Learner QA
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        console_errors: list[str] = []
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)

        page.goto(base_url, wait_until="networkidle")
        page.wait_for_selector("text=Hand-Stitched Keepsake Fabric Pouch")
        results["checks"]["desktop_overflow"] = page.evaluate(
            "document.documentElement.scrollWidth <= window.innerWidth"
        )
        page.screenshot(path=str(out_dir / "desktop_sample_lesson.png"), full_page=False)

        # Keyboard ArrowRight navigation check
        page.keyboard.press("ArrowRight")
        page.wait_for_selector("text=Step 2 of 3")
        results["checks"]["keyboard_nav_step2"] = True

        # Grounded Q&A check on Sample Lesson
        page.fill('input[aria-label="Ask a question about this lesson"]', "What iron temperature in Celsius should I use?")
        page.click('button:has-text("Ask")')
        page.wait_for_selector("text=That wasn't covered in this lesson.")
        results["checks"]["sample_qa_not_covered"] = True

        # Unlock Author Studio (never screenshot the typed access code)
        page.click('button:has-text("Author Studio")')
        page.wait_for_selector("#demo-access-code")
        if access_code:
            page.fill("#demo-access-code", access_code)
            page.click('button:has-text("Unlock Authoring")')
            page.wait_for_selector("text=Author Workshop")
            results["checks"]["author_studio_unlocked"] = True
            page.screenshot(path=str(out_dir / "desktop_author_studio.png"), full_page=False)

        results["checks"]["desktop_console_errors"] = console_errors
        ctx.close()

        # 2. Mobile (390x844) - Sample Lesson responsiveness check
        m_ctx = browser.new_context(viewport={"width": 390, "height": 844})
        m_page = m_ctx.new_page()
        m_page.goto(base_url, wait_until="networkidle")
        m_page.wait_for_selector("text=Hand-Stitched Keepsake Fabric Pouch")
        results["checks"]["mobile_overflow"] = m_page.evaluate(
            "document.documentElement.scrollWidth <= window.innerWidth"
        )
        m_page.screenshot(path=str(out_dir / "mobile_sample_lesson.png"), full_page=False)
        m_ctx.close()

        browser.close()

    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
