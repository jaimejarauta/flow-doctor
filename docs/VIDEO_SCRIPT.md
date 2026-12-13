# Video script

## Current cut: docs/video/flow-doctor-demo-v9.mp4 (2:08)

v9 = v8 with every Jira scene recaptured from the production app (Health "Clear CHK-2 first", Stand-up tab, How we count) and narration quoting the on-screen text. Not uploaded yet: v8 is the public https://youtu.be/7uo13q-JTnk, still linked from Devpost and the README until v9 is uploaded. Voice only (Kokoro-82M, voice `af_heart`, speed 0.95), no music. Older cuts stay in `docs/video/`.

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
