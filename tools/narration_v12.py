"""Narration for the v12 demo video: v9 (the cut on YouTube) with a new hook, an intro slide, one sentence on the Apache replay, what Flow Doctor adds over other apps, a card-style MCP scene and a music bed. Scene -> beats of (spoken text, on-screen caption). tools/make_video_v12.py re-checks every number."""
VOICE, SPEED, TRIM = "af_heart", 0.95, True
PAUSES = (0.2, 0.3, 0.25)  # seconds of silence before a scene's first sentence, between sentences, after its last one
EXTRA = {"end": 0.6}  # the end card holds briefly after the last word


def same(*lines): return [(s, s) for s in lines]


NARR = {
    "hook": same("Somewhere in your Jira, a ticket nobody owns is quietly holding up the rest."),
    "chain": [
        *same("The new release is late, and Jira shows it as blocked.",
              "It waits on new servers, and the servers wait on a security review.",
              "That review is the root blocker. It waits on nothing, but it holds up everything behind it.",
              "Flow Doctor finds that issue for you, and names who should clear it."),
    ],
    "intro": same("Meet Flow Doctor."),
    "health": [
        *same("Here we can see its Flow health page, on a small test project."),
        ("At the top it says: clear CHK-2 first. Nobody owns it, and clearing it frees 2 issues.",
         "At the top it says: Clear CHK-2 first. Nobody owns it. Clearing it frees 2 issues."),
        *same("Below, a table lists every root blocker, biggest first, with its owner."),
        ("The health score is eighty out of a hundred. Blocked issues cost it twenty points.",
         "The health score is 80 of 100. Blocked issues cost it 20 points."),
        *same("The How we count button explains every number."),
    ],
    "flow": same(
        "Now let's look at the Flow and forecast tab.",
        "It shows how long work takes, and when the open work is likely to be done.",
        "This test project is new, so the tab says: no finished work to measure yet. It does not guess.",
    ),
    "standup": [
        *same("The Stand-up tab gives a few sentences to read out at the daily meeting."),
        ("First, what to fix today: CHK-2, which frees two issues.", "First, what to fix today: CHK-2, which frees 2 issues."),
        *same("Then, which issues became blocked or unblocked in the last day. None did."),
    ],
    "map": same(
        "Now let's open the Blocker map. It draws how issues wait on each other.",
        "The squares are root blockers, and the ringed one is the first to clear. Point at it to see its owner, and what it frees.",
    ),
    "adds": same(
        "Other Jira apps also draw blocker maps.",
        "Flow Doctor goes further: it picks the root blocker to clear first, says who should clear it, and tells AI assistants.",
    ),
    "built": [
        *same("Flow Doctor is built on Atlassian Forge.",
              "It reads your Jira data, never changes it, and stores nothing."),
        ("The same answers also go to AI assistants through M C P.",
         "The same answers also go to AI assistants through MCP."),
    ],
    "assistant": [
        *same("Now let's see an AI assistant use it. Here it calls Flow Doctor on the test project."),
        *same("Flow Doctor answers: fix the security review today. Nobody owns it."),
        *same("Next, we mark that review as done in Jira."),
        ("Then we ask again. The score is a hundred, and nothing is left to unblock.",
         "Then we ask again. The score is 100, and nothing is left to unblock."),
    ],
    "end": same(
        "Flow Doctor shows what to clear first, and who to ask, in Jira or through your AI assistant.",
    ),
}
