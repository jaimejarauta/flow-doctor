"""Narration for the v7 demo video (v6 with sharp 2x Jira captures from tools/record_jira.py; the Health line follows the deployed page): scene -> beats of (spoken text, on-screen caption). v5 is the plain-language cut: the problem first,
then one scene per part of the app (Health, Flow and forecast, Stand-up, Blocker map), then how it is built and the live MCP calls,
with spoken transitions. It reuses the v4 footage plus the Devpost screenshots in docs/shots. tools/make_video.py re-checks every number."""
VOICE, SPEED, TRIM = "af_heart", 0.95, True
PAUSES = (0.5, 0.55, 0.6)  # seconds of silence before a scene's first sentence, between sentences, after its last one
EXTRA = {"end": 0.5}  # the end card holds briefly after the last word
CLIP_END = 14.4  # mcp-live.mp4 shows its final answer by 14.3 s, then only holds: the build drops that tail
HOLD = (8.5, 3.0)  # the MCP clip pauses 3 s before its "jira move" step, so the move appears as it is spoken


def same(*lines): return [(s, s) for s in lines]


NARR = {
    "chain": [
        *same("Here is a problem every software team knows. The new release is late, and Jira shows it as blocked.",
              "It waits on new servers, and the servers wait on a security review.",
              "That review is the root blocker. It waits on nothing, but it holds up everything behind it.",
              "Flow Doctor finds that issue for you, and names who should clear it."),
    ],
    "health": [
        *same("Here we can see its Flow health page, on a small test project."),
        ("At the top is one action: assign an owner to CHK-2. Nobody owns it, and it blocks two issues.",
         "At the top is one action: assign an owner to CHK-2. Nobody owns it, and it blocks 2 issues."),
        *same("Below, a table lists every root blocker, biggest first, with its owner."),
        ("The health score is eighty out of a hundred. Blocked work cost it points.",
         "The health score is 80 out of 100. Blocked work cost it points."),
    ],
    "flow": same(
        "Now let's look at the Flow and forecast tab.",
        "It shows how long work takes, and when the open work is likely to be done.",
        "This test project is new, with no finished work yet, so the tab says so instead of guessing.",
    ),
    "standup": same(
        "The Stand-up tab gives a few sentences to read out at the daily meeting.",
        "First, what to fix today. Then, which issues became blocked in the last day.",
    ),
    "map": same(
        "Now let's open the Blocker map. It draws how issues wait on each other.",
        "The ringed square is the root blocker. Point at it to see its owner, and what it frees.",
    ),
    "built": [
        *same("Flow Doctor is built on Atlassian Forge, and runs on Atlassian's own cloud.",
              "It reads your Jira data, never changes it, and stores nothing."),
        ("The same answers also go to AI assistants through M C P: a standard way for them to use tools.",
         "The same answers also go to AI assistants through MCP: a standard way for them to use tools."),
    ],
    "assistant": [
        *same("Now let's see an AI assistant use it. Here it calls Flow Doctor on the test project."),
        *same("Look at the line that starts with today. It names the security review, and says nobody owns it."),
        *same("Next, we mark that review as done in Jira."),
        ("Then we ask again. The score is a hundred, and nothing is left to unblock.",
         "Then we ask again. The score is 100, and nothing is left to unblock."),
    ],
    "end": same(
        "Flow Doctor shows what to clear first, and who to ask, in Jira or through your AI assistant.",
    ),
}

# On-screen notes for the terminal scene, one per beat: what the command does and which line to read.
NOTES = {
    "assistant": [
        "project-health is Flow Doctor's main tool. It runs on project CHK.",
        "Read the today line: fix CHK-2, nobody owns it.",
        "This step moves CHK-2 to Done in Jira.",
        "The same call again: score 100, nothing to unblock.",
    ],
}
