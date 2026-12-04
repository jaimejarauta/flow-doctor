"""Narration for the v3 demo video: scene -> beats of (spoken text, on-screen caption). v3 is v2 with two corrections: only the
servers are freed by finishing the review (the migration waits on them), and the assistant scene shows a real tool result,
not a quotation. Still for a judge who sees it once: who has the
problem, the product in one line, one example, the real page, then how it works and the same line again at the end.
Terms: issue, blocked, root blocker, and MCP once, explained. tools/make_video.py re-checks every number."""
VOICE, SPEED, TRIM = "af_heart", 0.85, True  # slowed for a first watch
PAUSES = (0.35, 0.4, 0.4)  # seconds of silence before a scene's first sentence, between sentences, after its last one
EXTRA = {"end": 3.0}       # the end card holds; no other scene adds dead air


def same(*lines): return [(s, s) for s in lines]


NARR = {
    "intro": same(
        "A software team is running late. One task is stuck, waiting on work that nobody is watching.",
        "Teams track tasks in Jira, as tickets called issues. An issue that waits for another one is blocked.",
        "Flow Doctor finds the one issue to fix today, so the rest can move.",
    ),
    "problem": same(
        "Here is an example. The billing migration is late. Jira says it is blocked.",
        "It waits for new servers. And the servers wait for a security review.",
        "The real cause sits at the end of the chain, where nobody is looking.",
    ),
    "answer": [
        *same("Flow Doctor follows the chain to the end. That last issue is the root blocker."),
        *same("Finish the security review, and the servers can move. The migration comes next."),
        *same("So you get one clear line: what to unblock today, and who to ask."),
    ],
    "page": [
        *same("This is the real page inside Jira, called Flow health."),
        ("On top, what to unblock today. Here, one issue with no owner blocks two others.", "On top, what to unblock today. Here, one issue with no owner blocks 2 others."),
        *same("Below, the health score, and each root blocker with its owner."),
    ],
    "score": [
        ("The score starts at one hundred. Blocked, stuck and duplicate issues lower it.", "The score starts at 100. Blocked, stuck and duplicate issues lower it."),
        ("This test project scores eighty. It lost twenty points to blocked work.", "This test project scores 80. It lost 20 points to blocked work."),
    ],
    "built": [
        *same("Flow Doctor is built on Atlassian Forge, and runs on Atlassian's own cloud.",
              "It only reads your issues and the links between them. It stores nothing."),
        ("The same logic serves the Jira page, and AI assistants through M C P: a standard way for them to use tools.",
         "The same logic serves the Jira page, and AI assistants through MCP: a standard way for them to use tools."),
    ],
    "assistant": same(
        "So your AI assistant can ask it too.",
        "This is the real tool result, from the same test project: the score, and one action for today.",
    ),
    "end": same(
        "Flow Doctor shows the one issue to fix today, in Jira or through your AI assistant.",
    ),
}
