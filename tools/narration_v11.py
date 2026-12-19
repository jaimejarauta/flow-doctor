"""Narration for the v11 demo video: v10 reworded for a viewer who has never heard of the project (plain words, one message, 3 numbers:
1.5 times, 2 issues, 1 project that did worse; 3 explained terms: MCP, root blocker, Forge). Music bed under the voice (see tools/make_video.py).
Scene -> beats of (spoken text, on-screen caption). tools/make_video.py re-checks every number."""
VOICE, SPEED, TRIM = "af_heart", 0.95, True
PAUSES = (0.5, 0.55, 0.6)  # seconds of silence before a scene's first sentence, between sentences, after its last one
EXTRA = {"end": 1.0}


def same(*lines): return [(s, s) for s in lines]


NARR = {
    "hook": same("Many tickets can be stuck behind one ticket that nobody owns."),
    "intro": same("Meet Flow Doctor. It lives inside Jira, and it finds that one ticket."),
    "wrong": same(
        "Say a coding agent picks up the oldest ticket.",
        "But that ticket is blocked. It waits on a security review that nobody owns.",
    ),
    "pick": [
        ("So the agent first asks Flow Doctor, through M C P: a standard way for AI tools to ask apps for help.",
         "So the agent first asks Flow Doctor, through MCP: a standard way for AI tools to ask apps for help."),
        *same("Flow Doctor answers: do the security review first. It is the root blocker, the ticket that holds up the rest.",
              "Clearing it frees two tickets."),
    ],
    "proof": [
        *same("We tested this on Apache's public Jira, month by month."),
        ("Flow Doctor's pick ended one and a half times more waiting than clearing the oldest blocker first.",
         "Flow Doctor's pick ended 1.5 times more waiting than clearing the oldest blocker first."),
        *same("On one project, it did worse."),
    ],
    "health": same(
        "People get the same answer on a Jira page.",
        "Clear CHK-2 first. Nobody owns it.",
    ),
    "standup": same("The Stand-up tab turns it into sentences for the daily meeting."),
    "map": same(
        "The Blocker map shows who waits on whom.",
        "The square is the root blocker.",
    ),
    "built": same(
        "Flow Doctor runs on Atlassian Forge, Atlassian's own cloud.",
        "It only reads your Jira data, and stores nothing.",
    ),
    "end": same("Flow Doctor: clear the blocker that frees the most work."),
}
