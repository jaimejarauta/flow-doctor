# Video script

## Current cut: docs/video/flow-doctor-demo-v13.mp4 (2:17), built 2026-12-19
v9's narration and scene order, with a new hook, a "Meet Flow Doctor" intro (logo `docs/video/assets/flow-doctor-logo.svg`), a three-tabs signpost, simpler tab wording, a larger blocker map from project DEMO (`docs/video/assets/map-demo.png`), a "what it adds" card, and a visual MCP scene. Music: "Where Dreams Drift" by Ketsa, CC BY 4.0 (`docs/video/music/CREDITS.txt`). Narration: `docs/video/narration-v13.txt` (source `tools/narration_v13.py`). Rebuild:

```
HF_HOME=<local dir> uv run --python 3.12 --with kokoro --with "torch>=2.6,<2.9" --with "numpy<2.3" --with soundfile --with "misaki[en]" python tools/tts_kokoro.py v13
uv run --no-project --with playwright==1.66.0 python tools/make_video_v13.py v13
```


## Earlier cut: v10 (1:26, agent reframe; files removed, plan kept for reference)

Built as planned, with these differences: the MCP scene is one real `next-issue-for-agent` call recorded by `tools/mcp_demo/record_next.py` (`mcp-next.mp4`, raw answer `mcp-chk-next.json`; `record.py` no longer works because the inspector/mcp-remote path gets "Protocol or method header mismatch", so the new script calls the server directly with the saved login token); the chart compares waiting ended, scaled from `docs/backtest-apache.json`; the build asserts the picks, the 1.5 ratio and that Cassandra is the only project below 0.95. Numbers said: 2, 1.5, 7. Terms explained: blocked, root blocker, MCP. Rebuild:

```
HF_HOME=<local dir> uv run --python 3.12 --with kokoro --with "torch>=2.6,<2.9" --with "numpy<2.3" --with soundfile --with "misaki[en]" python tools/tts_kokoro.py v10
uv run --with playwright python tools/make_video.py v10
```

Plan (as written before recording):

One message: "Your coding agents are picking the wrong tickets. Flow Doctor tells them, and your team, which one to clear first." About 90 s. Three numbers at most: frees 2 issues, 1.5 times, 7 projects. Three terms at most, each explained when it appears: blocker, root blocker, MCP.

1. **The wrong ticket (0-15 s).** A coding agent takes the oldest ticket, CHK-1, and stalls: CHK-1 waits on a security review, CHK-2, that nobody owns. Narration: "Coding agents now pick up tickets on their own. This one took the oldest ticket. It can't move: it waits on a review nobody owns."
2. **Flow Doctor names the right one (15-35 s).** The MCP terminal scene, re-recorded with `tools/mcp_demo/record.py`: the agent calls `next-issue-for-agent` on CHK and gets CHK-2, "Clearing it frees CHK-1, CHK-3", and `insteadOf` CHK-1, blocked. Narration: "Before it starts, the agent asks Flow Doctor. It gets the root blocker, the one issue that frees the others."
3. **Does that help? (35-50 s).** One chart: waiting ended on 988 past days in 7 Apache projects, Flow Doctor's pick against "oldest blocker first", 1.5 times. Narration: "We replayed twelve years of Apache's public Jira. Clearing our pick would have ended one and a half times as much waiting. Not on every project: it lost on one of seven."
4. **The same answer for people (50-75 s).** Keep the v9 Health tab and Stand-up tab footage ("Clear CHK-2 first", "Fix CHK-2 today. It frees 2 issues.") and the Blocker map shot.
5. **How it is built (75-85 s).** Keep the v9 diagram: Forge, read-only, stores nothing, the same answers through MCP.
6. **End card (85-90 s).** "Flow Doctor: clear the blocker that frees the most work." Repo link.

Before recording: deploy the app with the new tool to production (owner OK needed), turn the tool on under Connected apps, and record real calls. The chart takes its numbers from `docs/backtest-apache.json`, and the build check should compare them like the other numbers.

## Previous cut: docs/video/flow-doctor-demo-v9.mp4 (2:08)

v9 = v8 with every Jira scene recaptured from the production app (Health "Clear CHK-2 first", Stand-up tab, How we count) and narration quoting the on-screen text. On YouTube at https://youtu.be/7uo13q-JTnk (2:08), linked from Devpost and the README. Voice only (Kokoro-82M, voice `af_heart`, speed 0.95), no music. Older cuts keep only their captions and narration in `docs/video/`.

Narration and on-screen captions: `docs/video/narration-v9.txt` (source: `tools/narration_v9.py`). Scenes:

1. **Problem.** An example chain (the new release is late, waits on new servers, which wait on a security review). The review is the root blocker.
2. **Flow health.** Screenshot of the Health tab on test project CHK: one action (assign an owner to CHK-2), the root blocker table, health score 80 of 100.
3. **Flow and forecast tab.** Screenshot of its empty state: no finished work yet, so no forecast is shown.
4. **Stand-up tab.** Screenshot: the sentences for the daily meeting.
5. **Blocker map.** Screenshot with the root blocker ringed and its tooltip.
6. **How it is built.** Diagram: Forge, read-only, stores nothing, same answers to AI assistants through MCP.
7. **AI assistant.** `docs/video/assets/mcp-live.mp4`: a terminal layout (not a screen capture) of real MCP calls to the deployed app on CHK: ask, blocker named, CHK-2 moved to Done, ask again, score 100. Raw answers: `docs/video/assets/mcp-chk-before.json` and `mcp-chk-after.json`.
8. **End card.**

Jira pages are the Retina screenshots in `docs/video/assets/hires/` (else `docs/shots/`, see `SHOTS` in `tools/make_video.py`), not screen recordings. The example chain is the seed project in `flow-doctor/fixtures/demo-issues.json`.

## Rebuild

From the repo root:

```
uv run --python 3.12 --with kokoro --with soundfile --with "misaki[en]" python tools/tts_kokoro.py v9
uv run --with playwright python tools/make_video.py v9
```

Scenes are in `tools/video_v9.html`. The build checks every number the video says against the app's own code and the saved MCP answers, and fails if they differ.
