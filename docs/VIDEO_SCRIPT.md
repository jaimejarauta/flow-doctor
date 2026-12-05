# Video script

## Final video: docs/video/flow-doctor-demo-v4.mp4 (1:15, replaces v3)
v4 answers the review of v3 (boring in the middle, all animation, the app never seen): no "what is Jira" scene, it opens on the real Flow health page, the billing-migration chain is cut to about 12 s, the real `project-health` result is shown large, and there is a quiet music bed ("Blip Stream", Kevin MacLeod, CC BY 4.0: docs/video/music/CREDITS.txt, credited on the end card) with tight captions. Terms: issue, root blocker, MCP once. Voice is generated locally (Kokoro af_heart, speed 0.95).

Beats (time, scene, what is on screen):
- 0:00 page: the real Flow health page, panned and zoomed to the line spoken. "Unblock today" card (one issue with no owner holds back two), then the score line (80, minus 20 for blocked work), then the root blockers table.
- 0:23 chain: example only, billing migration -> new servers -> security review; the review is the root blocker, finishing it frees the servers.
- 0:37 built: Atlassian Forge, reads only, stores nothing, same logic for the Jira page and AI assistants through MCP.
- 0:54 assistant: the real `project-health` result (docs/video/assets/project-health-ft.json, trimmed), large.
- 1:06 end card: one line, repo, music credit.

What the footage is: the Jira page is `docs/video/assets/flow-health-ft.png`, a real screenshot of the deployed app on the test site, moved and zoomed by the build; it is not a screen recording. The test site's Jira is in Spanish ("Por hacer" = To Do). The tool result is the saved JSON of one real call, not a live client session. Both would be replaced by real recordings (page with the tab clicks and the map hover; a neutral MCP client such as the MCP Inspector running `project-health`) once `tools/login_profile.py` has a signed-in profile for flowdoctor-test.atlassian.net: the saved profile was signed out when v4 was built.

Rebuild from the repo root (each tool's docstring has the details):
```
/usr/bin/lockf -k /tmp/mac-model.lock uv run --python 3.12 --with kokoro --with soundfile --with "misaki[en]" python tools/tts_kokoro.py v4
uv run --with playwright python tools/make_video.py v4
```
The script lives in `tools/narration_v4.py`, the scenes in `tools/video_v4.html`, the music mix in `with_music()` of `tools/make_video.py`. `tools/login_profile.py` and `tools/record_jira.py` can take a fresh capture after a one-time manual login.

## Screen-recorded version (plan)
Target 2:30, cap 3:00. English, no music. Screen recording of a terminal and Jira only. No third-party logos or product names in the footage, title or thumbnail: say "an MCP client" and use a plain terminal theme. Own demo data only.

## Before recording
- Run `node flow-doctor/scripts/age-demo.mjs` daily so DEMO has real history.
- Connect the client: `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f`. An admin has enabled the tools under Connected apps.
- Run each prompt below once off camera. Say only numbers you see in the live output. Pick `KEY-A`, a blocked release issue, and note the root blocker `KEY-R` it returns.
- Redeploy, `npm test` green, `forge lint` clean.

## Shots
**0:00-0:10, Jira DEMO board.** "Friday's release is late and three tickets say blocked. Which one blocker do we clear first?"

**0:10-0:40, the answer.** Pre-typed prompt: "What should we unblock first in DEMO?" Show the `project-health` call and its `today` list. Read the first action aloud: the issue, the owner (or "no owner"), how many issues it frees, and how long it has sat. Cut to Jira, open `KEY-R`, show the assignee and the "blocks" links. "Jira agrees."

**0:40-1:05, why this one.** "Why is KEY-A not shipping?" Show `trace-blockers`: the tree, the root blocker with owner and idle days. "Every root blocker comes with an owner and an age."

**1:05-1:30, the score.** Open the Flow health page, Health tab. Point at the score and its breakdown line: which factor cost the most. Show the root-blocker table and the stuck list.

**1:30-1:55, honesty about data.** "List everything stuck, threshold 0 days." If the list is cut, the agent says "showing 25 of N". Say: "The tool tells the agent when a list is cut, when a search stopped early, and when an age is unknown." If the list is not cut on the day, skip this shot.

**1:55-2:20, flow and forecast.** "How fast does DEMO move and when will the open work be done?" Show `flow-metrics`, then `forecast-delivery`: median cycle time, the bottleneck status, and the three dates. State the history window from the output and claim nothing beyond it. Show the Flow and forecast tab.

**2:20-2:30, close.** Show 10 lines of `manifest.yml`: `rovo:mcp`, six tools, scope `read:jira-work`. "Read-only, runs as the user, open source. Install link and skill file are in the description."
