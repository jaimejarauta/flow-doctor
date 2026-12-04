#!/usr/bin/env python3
"""One-time Atlassian login for the Jira capture. Opens a browser window with its own profile in build/jira-profile
(gitignored). You log in by hand; this script never sees or stores a password. It closes the window once Jira answers
as a signed-in user, then tools/record_jira.py reuses the profile without a window.

Run from the repo root:  uv run --with playwright python tools/login_profile.py <site> [more sites]   (site: yoursite.atlassian.net)
Log in with email and password: Google sign-in refuses automated browsers. Closing the window cancels.
"""
import sys, time
from pathlib import Path
from playwright.sync_api import Error, sync_playwright

PROFILE = Path(__file__).resolve().parent.parent / "build" / "jira-profile"
SITES = tuple(sys.argv[1:]) or sys.exit("Usage: login_profile.py <site> [more sites], e.g. yoursite.atlassian.net")  # first site is logged in to, the rest are checked
WAIT_MINUTES = 15


def signed_in(ctx, site):  # Jira answers 200 on /myself only with a valid session; the body is never read
    return ctx.request.get(f"https://{site}/rest/api/3/myself").status == 200


if __name__ == "__main__":
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(str(PROFILE), headless=False, viewport={"width": 1280, "height": 860})
        ctx.pages[0].goto(f"https://{SITES[0]}")
        print(f"Log in to {SITES[0]} in the window that opened. Waiting up to {WAIT_MINUTES} minutes.", flush=True)
        try:
            end = time.time() + WAIT_MINUTES * 60
            while not signed_in(ctx, SITES[0]):
                if time.time() > end: sys.exit("Timed out before the login finished. Run the script again.")
                ctx.pages[0].wait_for_timeout(2000)  # raises if the window is closed
            for site in SITES: print(f"{site}: {'signed in' if signed_in(ctx, site) else 'no access with this account'}")
            ctx.close(); print("Profile saved. Next: uv run --with playwright python tools/record_jira.py <site> <project>")
        except Error:
            sys.exit("The window was closed before the login finished. Run the script again.")
