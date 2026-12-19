"""Narration for the v13 demo video: v9 (the cut on YouTube) with a new hook, an intro slide, one sentence on the Apache replay, what Flow Doctor adds over other apps, a card-style MCP scene and a music bed. Scene -> beats of (spoken text, on-screen caption). tools/make_video_v13.py re-checks every number."""
VOICE, SPEED, TRIM = "af_heart", 0.95, True
PAUSES = (0.2, 0.3, 0.25)  # seconds of silence before a scene's first sentence, between sentences, after its last one
EXTRA = {"end": 0.6, "intro": 1.2}  # the end card holds briefly after the last word


def same(*lines): return [(s, s) for s in lines]


NARR = {
    "hook": same("Somewhere in your Jira, a ticket nobody owns is quietly holding up the rest."),
    "chain": [
        *same("The new release is late, and Jira shows it as blocked.",
              "It waits on new servers, and the servers wait on a security review.",
              "That review is the root blocker. It waits on nothing, but it holds up everything behind it.",
              "Flow Doctor finds that issue for you, and names who should clear it."),
    ],
    "intro": same("Meet Flow Doctor: a Jira app that finds the one blocker holding up the most work, and who should clear it."),
    "tabs": same("Flow Doctor gives you three tabs: Flow health, Flow and forecast, and Stand-up."),
    "health": [
        *same("First, the Flow health tab, on a small test project."),
        ("At the top: clear CHK-2 first. Nobody owns it, and it frees two issues.",
         "At the top: Clear CHK-2 first. Nobody owns it, and it frees 2 issues."),
        *same("Below, a table lists each root blocker and its owner."),
        ("The health score is eighty out of a hundred. Blocked issues cost it twenty points.",
         "The health score is 80 of 100. Blocked issues cost it 20 points."),
    ],
    "flow": same(
        "Next, the Flow and forecast tab.",
        "It shows how long work takes, and when open work will likely finish.",
        "This project is new, so it says: no finished work to measure yet. It does not guess.",
    ),
    "standup": [
        *same("Last, the Stand-up tab: a few sentences to read at the daily meeting."),
        ("It says what to fix today: CHK-2, which frees two issues.", "It says what to fix today: CHK-2, which frees 2 issues."),
        *same("And which issues became blocked or unblocked since yesterday. None did."),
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
        ("You can also reach Flow Doctor through M C P, so an AI assistant or coding agent knows which ticket to work on to free the most work.",
         "You can also reach Flow Doctor through MCP, so an AI assistant or coding agent knows which ticket to work on to free the most work."),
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
