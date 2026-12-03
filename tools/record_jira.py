#!/usr/bin/env python3
"""Capture the Flow health page from Jira for the demo video, without a window, using the profile that
tools/login_profile.py saved. Writes build/jira/health.png. The v1 video shows that file as it is. The v2 video uses the
committed docs/video/assets/flow-health-ft.png: to refresh it, copy a new capture over it and re-place the callouts in
tools/video_v2.html.

Run from the repo root:  uv run --with playwright python tools/record_jira.py [site [project]]
Defaults: flowdoctor-test.atlassian.net FT. For the richer demo data: jaimejarauta.atlassian.net DEMO.

The capture is cropped to the app's own content (score row, tabs, tab panel), so Jira's top bar with the account
avatar is never in the picture. Owner names inside the app's tables are: look at the PNG before building the video.
If a step fails, build/jira/debug.png shows what the browser saw; build/ is gitignored, do not share that file.
"""
import sys
from pathlib import Path
from urllib.parse import urljoin
from playwright.sync_api import TimeoutError, sync_playwright
from login_profile import PROFILE, signed_in

OUT = Path(__file__).resolve().parent.parent / "build" / "jira"
SITE = sys.argv[1] if len(sys.argv) > 1 else "flowdoctor-test.atlassian.net"; PROJECT = sys.argv[2] if len(sys.argv) > 2 else "FT"
VIEW = {"width": 1100, "height": 2400}  # narrow, so the text stays large in the video; tall, so the Health tab fits without scrolling
HEADROOM, PAD = 64, 16                  # px above the tab row that hold the score and the threshold picker; margin around the crop


def fail(page, why):
    OUT.mkdir(parents=True, exist_ok=True); page.screenshot(path=OUT / "debug.png"); sys.exit(f"{why}. See build/jira/debug.png")


def app_frame(page):
    """The frame that draws the app: the page itself for a native render, or the app's iframe."""
    for _ in range(60):
        for f in page.frames:
            if f.get_by_role("tab", name="Health").count(): return f
        page.wait_for_timeout(1000)
    fail(page, "The Flow health page did not load its tabs within 60 s")


if __name__ == "__main__":
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True, channel="chromium", viewport=VIEW, device_scale_factor=2)
        if not signed_in(ctx, SITE): sys.exit(f"Not signed in to {SITE}. Run first: uv run --with playwright python tools/login_profile.py")
        page = ctx.pages[0]; page.goto(f"https://{SITE}/browse/{PROJECT}", wait_until="domcontentloaded")
        tab = page.get_by_role("link", name="Flow health").first  # the project tab; its link carries the real app URL
        try: tab.wait_for(state="attached", timeout=30000)
        except TimeoutError: fail(page, f'No "Flow health" tab on project {PROJECT}: add it with "+" at the end of the tabs')
        page.goto(urljoin(page.url, tab.get_attribute("href")), wait_until="domcontentloaded")
        app = app_frame(page)
        try: app.get_by_text("Root blockers").first.wait_for(timeout=60000)  # the Health tab has its data
        except TimeoutError: fail(page, "The Health tab did not finish loading")
        tabs, panel = app.get_by_role("tablist").first.bounding_box(), app.get_by_role("tabpanel").first.bounding_box()
        top = max(tabs["y"] - HEADROOM, 0); bottom = min(panel["y"] + panel["height"] + PAD, VIEW["height"])
        OUT.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=OUT / "health.png", clip={"x": max(tabs["x"] - PAD, 0), "y": top, "width": tabs["width"] + 2 * PAD, "height": bottom - top})
        ctx.close(); print("wrote", OUT / "health.png", "- look at it before using it in a video")
