# Video script

## Final video: docs/video/flow-doctor-demo-v4.mp4 (1:15)
v4 opens on the real Flow health page, cuts the billing-migration chain to about 12 seconds, and shows the real `project-health` result large. Voice only: there is no music, because the rules ask for no copyrighted music. Terms: issue, root blocker, MCP once. Voice is generated locally (Kokoro af_heart, speed 0.95).

Beats (time, scene, what is on screen):
- 0:00 page: the real Flow health page, panned and zoomed to the line spoken. "Unblock today" card (one issue with no owner holds back two), then the score line (80, minus 20 for blocked work), then the root blockers table.
- 0:23 chain: example only, billing migration -> new servers -> security review; the review is the root blocker, finishing it frees the servers.
- 0:37 built: Atlassian Forge, reads Jira data, stores nothing, same logic for the Jira page and AI assistants through MCP.
- 0:54 assistant: the real `project-health` result (docs/video/assets/project-health-ft.json, trimmed), large. The test site is in Spanish, and the slide says "Por hacer" means "To Do".
- 1:06 end card: what to clear first, repo.

What the footage is: the Jira page is `docs/video/assets/flow-health-ft.png`, a real screenshot of the deployed app on the test site, moved and zoomed by the build; it is not a screen recording. The tool result is the saved JSON of one real call, not a live client session. The video does not show the tool being called, or Jira changing after a blocker is cleared. A live clip for that is the owner's optional step 3 in OWNER_STEPS.md.

## Rebuild (the one current recipe)
From the repo root:
```
/usr/bin/lockf -k /tmp/mac-model.lock uv run --python 3.12 --with kokoro --with soundfile --with "misaki[en]" python tools/tts_kokoro.py v4
uv run --with playwright python tools/make_video.py v4
```
The script lives in `tools/narration_v4.py`, the scenes in `tools/video_v4.html`, the build in `tools/make_video.py` (its docstring says where every number on screen comes from). `tools/login_profile.py` and `tools/record_jira.py` can take a fresh Jira capture after a one-time manual login. Older cuts (v1 to v3) are kept only as scripts.

## Live clip (owner, optional, about 30 s)
English, no music. Terminal and Jira only. No third-party logos or product names in the footage, title or thumbnail: say "an MCP client" and use a plain terminal theme. Own demo data only.
1. Connect a client to the app's MCP endpoint (README, agent setup). An admin must have enabled the tools under Connected apps.
2. Ask "What should we unblock first in FT?". Show the `project-health` call and its first action.
3. In Jira, move the blocker (FT-3) to Done. Refresh Flow health: the blocked count drops and the score returns to 100.
Say only what is on screen.
