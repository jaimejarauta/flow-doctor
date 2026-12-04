# Video script

## Final video: docs/video/flow-doctor-demo-v3.mp4 (1:51, replaces v2)
v3 corrects v2: finishing the review frees only the issue that waits on it directly, and the assistant scene shows a real `project-health` result (docs/video/assets/project-health-ft.json), not a quotation. A 1:51 animated draft for a judge who sees it once: who has the problem, the product in one line, one example chain, the "unblock today" answer, the real Flow health page, the health score, how the app is built, the AI assistant, and the same line again at the end. Terms: issue, blocked, root blocker, and MCP once. Voice is generated locally, no music. v1 (1:27, placeholder instead of the real page) is kept next to it.

Rebuild from the repo root (each tool's docstring has the details):
```
/usr/bin/lockf -k /tmp/mac-model.lock uv run --python 3.12 --with kokoro --with soundfile --with "misaki[en]" python tools/tts_kokoro.py v3
uv run --with playwright python tools/make_video.py v3
```
The script lives in `tools/narration_v3.py`, the scenes in `tools/video_v3.html`. The Jira page is `docs/video/assets/flow-health-ft.png`, a cropped screenshot of the test site. `tools/login_profile.py` and `tools/record_jira.py` can take a fresh capture after a one-time manual login.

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
