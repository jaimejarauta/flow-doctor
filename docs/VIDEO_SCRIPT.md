Uploaded: v8 (https://youtu.be/Ya2BEOb3xPs, 2:00, public, 2026-12-13) = v7 (sharp 2x Jira captures) without the yellow notes in the AI-assistant scene. Devpost and the README link v8. Older cuts stay in `docs/video/`.

# Video script

## Current cut: docs/video/flow-doctor-demo-v6.mp4 (2:00)

v6 is v5 with three fixes. Not uploaded yet: Devpost and the README still link v4 (https://youtu.be/Wq0OInj7PcE). v4 and v5 stay in `docs/video/`.

- **Plainer example.** The chain is now "the new release is late" (it waits on new servers, which wait on a security review), on screen and in the voice. The seed issue D-4 in `flow-doctor/fixtures/demo-issues.json` is now "Ship the new app release"; the app's tests still pass.
- **No dead air.** v5 sat still and silent for 8 s after the MCP clip (1:53 to 2:01): the clip's last 10 s are a held frame, and the scene added 7.5 s on top. v6 cuts the clip at its final answer (`CLIP_END` in `tools/narration_v6.py`) and drops the extra hold.
- **Designed end card.** Navy background with a slow blue glow, a three-issue chain whose root blocker turns green and frees the rest, the name, "What to clear first, and who to ask", the repository address in a pill, and "Built on Atlassian Forge · read-only · open source".
- **Screenshots.** The build uses the Retina retakes in `docs/video/assets/hires/` when all four are there at twice the size of `docs/shots/`, else `docs/shots/` (`SHOTS` in `tools/make_video.py`; it prints which).

Scenes, voice and on-screen notes are otherwise as in v5 below (with "new release" in place of "billing migration"). Rebuild with `v6` in place of `v5` in the commands at the end.

## Previous cut: docs/video/flow-doctor-demo-v5.mp4 (2:11)

v5 is the plain-language cut. It tells one story: a team has a blocked issue, Flow Doctor finds the one issue to clear, and then each part of the app answers one question. Voice only, no music. It is not uploaded yet: the Devpost entry and the README still link the v4 cut (https://youtu.be/Wq0OInj7PcE, 1:29), which stays in `docs/video/flow-doctor-demo-v4.mp4`.

Terms explained on screen: root blocker, MCP. Numbers said: 2, 80, 100.

| Time | Scene | What is on screen | Voice |
|---|---|---|---|
| 0:00 | The problem | An example chain: billing migration, then new servers, then security review, marked as the root blocker. | "Here is a problem every software team knows. The billing migration is late, and Jira shows it as blocked. It waits on new servers, and the servers wait on a security review. That review is the root blocker. It waits on nothing, but it holds up everything behind it. Flow Doctor finds that issue for you, and names who should clear it." |
| 0:22 | Health tab | Screenshot of the Health tab on test project CHK. A blue ring moves from the action card to the root blocker table to the score. | "Here we can see its Flow health page, on a small test project. At the top is one action: clear CHK-2 first. Nobody owns it, and clearing it frees two issues. Below, a table lists every root blocker, biggest first, with its owner. The health score is eighty out of a hundred. Blocked work cost it points." |
| 0:42 | Flow and forecast tab | Screenshot of the tab; ring on the "no finished work yet" message. | "Now let's look at the Flow and forecast tab. It shows how long work takes, and when the open work is likely to be done. This test project is new, with no finished work yet, so the tab says so instead of guessing." |
| 0:56 | Stand-up tab | Screenshot; ring on the first line, then on the two "became blocked" lines. | "The Stand-up tab gives a few sentences to read out at the daily meeting. First, what to fix today. Then, which issues became blocked in the last day." |
| 1:07 | Blocker map | Screenshot of the map; ring on the square, then on its tooltip. | "Now let's open the Blocker map. It draws how issues wait on each other. The ringed square is the root blocker. Point at it to see its owner, and what it frees." |
| 1:17 | How it is built | Diagram: Jira, Flow Doctor, the Jira page and AI assistants, inside Atlassian's cloud. | "Flow Doctor is built on Atlassian Forge, and runs on Atlassian's own cloud. It reads your Jira data, never changes it, and stores nothing. The same answers also go to AI assistants through MCP: a standard way for them to use tools." |
| 1:34 | AI assistant | The terminal replay of real MCP calls (below), with one note per step. | "Now let's see an AI assistant use it. Here it calls Flow Doctor on the test project. Look at the line that starts with today. It names the security review, and says nobody owns it. Next, we mark that review as done in Jira. Then we ask again. The score is a hundred, and nothing is left to unblock." |
| 2:01 | End card | Flow Doctor, "What to clear first", the repository address. | "Flow Doctor shows what to clear first, and who to ask, in Jira or through your AI assistant." |

### On-screen notes in the terminal scene

The terminal shows three commands. A yellow note beside them says what each one does and which line to read:

1. `project-health projectKey=CHK`. Note: "project-health is Flow Doctor's main tool. It runs on project CHK."
2. Same output. Note: "Read the today line: fix CHK-2, nobody owns it."
3. `jira move CHK-2 Done`. Note: "This step moves CHK-2 to Done in Jira."
4. `project-health projectKey=CHK` again. Note: "The same call again: score 100, nothing to unblock."

## What the footage is

- **Jira pages:** the four screenshots in `docs/shots/` (the Devpost screenshots), taken from the deployed app on test project CHK, cropped to the page and zoomed. They are not screen recordings. The Flow and forecast screenshot still shows the empty-state wording from before the latest text change; recapture it after the redeploy, then rebuild.
- **Example chain:** the seed project in `flow-doctor/fixtures/demo-issues.json`, run through the app's own code at build time.
- **AI assistant scene:** `docs/video/assets/mcp-live.mp4`, a terminal layout of real calls to the deployed app on project CHK (`tools/mcp_demo/record.py`). It is not a screen capture. The raw answers are in `docs/video/assets/mcp-chk-before.json` and `mcp-chk-after.json`.
- **Voice:** Kokoro-82M, generated locally (voice `af_heart`, speed 0.95).

## Rebuild

From the repo root:

```
uv run --python 3.12 --with kokoro --with soundfile --with "misaki[en]" python tools/tts_kokoro.py v5
uv run --with playwright python tools/make_video.py v5
```

The script is in `tools/narration_v5.py` (voice, captions and the terminal notes), the scenes in `tools/video_v5.html`, the build in `tools/make_video.py`. The build checks every number the video says against the app's own code and the saved MCP answers, and fails if they differ. Older cuts are kept as scripts (`narration_v1.py` to `narration_v4.py`).
