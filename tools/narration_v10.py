"""Narration for the v10 demo video (plan in docs/VIDEO_SCRIPT.md): coding agents pick the wrong ticket, Flow Doctor names the right one
(a real next-issue-for-agent call), the Apache replay says it helps, the same answer for people (Health, Stand-up, Blocker map), how it is built, end card.
Scene -> beats of (spoken text, on-screen caption). tools/make_video.py re-checks every number."""
VOICE, SPEED, TRIM = "af_heart", 0.95, True
PAUSES = (0.5, 0.55, 0.6)  # seconds of silence before a scene's first sentence, between sentences, after its last one
EXTRA = {"end": 0.5}
CLIP_END = 12.0  # mcp-next.mp4 shows its answer by 4 s, then holds
HOLD = (1.0, 0.0)  # no pause inside the clip


def same(*lines): return [(s, s) for s in lines]


NARR = {
    "wrong": same(
        "Coding agents now pick up tickets on their own. This one took the oldest ticket.",
        "It cannot move. It is blocked: it waits on a security review that nobody owns.",
    ),
    "pick": [
        ("Before it starts, the agent asks Flow Doctor, through M C P: a standard way for assistants to use tools.",
         "Before it starts, the agent asks Flow Doctor, through MCP: a standard way for assistants to use tools."),
        *same("Flow Doctor names the root blocker: the issue that holds up the rest. It is the review."),
    ],
    "proof": [
        *same("Does that help? We replayed Apache's public Jira, project by project.",
              "Each month, we compared Flow Doctor's pick with clearing the oldest blocker first."),
        ("Our pick would have ended one and a half times as much waiting.", "Our pick would have ended 1.5 times as much waiting."),
        *same("Not on every project: on one, it did worse."),
    ],
    "health": [
        *same("People see the same answer on a Jira page."),
        ("It says: clear CHK-2 first. Nobody owns it, and clearing it frees two issues.",
         "It says: Clear CHK-2 first. Nobody owns it. Clearing it frees 2 issues."),
        *same("Below, a table lists every root blocker."),
    ],
    "standup": same(
        "The Stand-up tab turns it into sentences for the daily meeting.",
        "First, what to fix today: CHK-2.",
    ),
    "map": same(
        "The Blocker map draws how issues wait on each other.",
        "The ringed square is the root blocker.",
    ),
    "built": same(
        "Flow Doctor runs on Atlassian Forge, Atlassian's own cloud.",
        "It reads your Jira data, never changes it, and stores nothing.",
        "The same answers go to AI assistants, and to your team.",
    ),
    "end": same("Flow Doctor: clear the blocker that frees the most work."),
}
