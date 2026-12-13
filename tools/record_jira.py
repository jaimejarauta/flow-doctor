#!/usr/bin/env python3
"""Capture the Flow health page from Jira for the demo video, without a window, using the profile that
tools/login_profile.py saved. Writes build/jira/health.png. The v1 video shows that file as it is. The v2 video uses the
committed docs/video/assets/flow-health-ft.png: to refresh it, copy a new capture over it and re-place the callouts in
tools/video_v4.html.

Run from the repo root:  uv run --with playwright python tools/record_jira.py <site> <project>
Both arguments are required, for example yoursite.atlassian.net DEMO.

The capture is cropped to the app's own content (score row, tabs, tab panel), so Jira's top bar with the account
avatar is never in the picture. Owner names inside the app's tables are: look at the PNG before building the video.
If a step fails, build/jira/debug.png shows what the browser saw; build/ is gitignored, do not share that file.
"""
import re, sys
from pathlib import Path
from urllib.parse import urljoin
from playwright.sync_api import TimeoutError, sync_playwright
from login_profile import PROFILE, signed_in

import os
OUT = Path(os.environ.get("RJ_OUT") or Path(__file__).resolve().parent.parent / "build" / "jira")  # RJ_OUT / RJ_SCALE: a second pass at 1x gives docs/shots, the 2x pass gives docs/video/assets/hires
if len(sys.argv) < 3: sys.exit("Usage: record_jira.py <site> <project>, e.g. yoursite.atlassian.net DEMO")
SITE, PROJECT = sys.argv[1], sys.argv[2]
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


def crop(page, name, x, y, w, h):
    page.screenshot(path=OUT / name, clip={"x": max(x, 0), "y": max(y, 0), "width": w, "height": h}); print("wrote", OUT / name)


if __name__ == "__main__":
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=True, channel="chromium", viewport=VIEW, device_scale_factor=int(os.environ.get("RJ_SCALE", 2)))
        if not signed_in(ctx, SITE): sys.exit(f"Not signed in to {SITE}. Run first: uv run --with playwright python tools/login_profile.py {SITE}")
        page = ctx.pages[0]; page.goto(f"https://{SITE}/browse/{PROJECT}", wait_until="domcontentloaded")
        PROD_ENV = "d3d9eee8-e33e-46c8-a04a-8c3d33315233"  # production environment id (forge environments list); a development install adds a second, older tab
        tab = page.locator(f'a[href*="{PROD_ENV}"]').first  # the production project tab; its link carries the real app URL
        try: tab.wait_for(state="attached", timeout=30000)
        except TimeoutError: fail(page, f'No "Flow health" tab on project {PROJECT}: add it with "+" at the end of the tabs')
        page.goto(urljoin(page.url, tab.get_attribute("href")), wait_until="domcontentloaded")
        app = app_frame(page)
        try: app.get_by_text("Root blockers").first.wait_for(timeout=60000)  # the Health tab has its data
        except TimeoutError: fail(page, "The Health tab did not finish loading")
        OUT.mkdir(parents=True, exist_ok=True)
        for name, label in [("health.png", "Health"), ("flow.png", "Flow and forecast"), ("standup.png", "Stand")]:
            if not app.get_by_role("tab", name=label).count(): print(f"skipped {label}: the deployed app has no such tab"); continue  # an older deploy
            app.get_by_role("tab", name=label).click(); page.wait_for_timeout(4000)  # ponytail: fixed wait, the other tabs have no loading marker
            tabs, panel = app.get_by_role("tablist").first.bounding_box(), app.get_by_role("tabpanel").first.bounding_box()
            top = max(tabs["y"] - HEADROOM, 0); bottom = min(panel["y"] + panel["height"] + PAD, VIEW["height"])
            crop(page, name, tabs["x"] - PAD, top, tabs["width"] + 2 * PAD, bottom - top)
        # the Blocker map is a global page: open it from the sidebar link, hover the root blocker, crop the app's iframe
        app_id = re.search(r"/apps/([0-9a-f-]{36})/", page.url).group(1)
        page.goto(f"https://{SITE}/jira/apps/{app_id}/x", wait_until="domcontentloaded")  # a 404 page, but Jira's sidebar still lists the app's global pages
        link = page.get_by_role("link", name="Blocker map").first
        link.wait_for(timeout=30000); page.goto(urljoin(page.url, link.get_attribute("href")), wait_until="domcontentloaded")
        for _ in range(60):
            m = next((f for f in page.frames if f.get_by_text("Table view").count()), None)
            if m: break
            page.wait_for_timeout(1000)
        else: fail(page, "The Blocker map did not load")
        m.get_by_text("Root blocker (square)").first.wait_for(timeout=30000); page.wait_for_timeout(3000)
        m.locator("svg:not(.sw) rect").first.hover(); page.wait_for_timeout(1000)  # the root blocker: its tooltip names the owner and what it frees
        f, end = m.frame_element().bounding_box(), m.get_by_text("Table view").first.bounding_box()
        crop(page, "map.png", f["x"], f["y"], f["width"], end["y"] + end["height"] + PAD - f["y"])
        ctx.close(); print("look at every PNG before using it in a video")
