"""Narration for the v1 demo video: scene -> beats of (spoken text, on-screen caption).
One beat is one caption and one animation cue. Numbers are spelled the way they are said; captions carry the digits.
Written for a judge who sees it once and knows nothing about the project: who has the problem first, then the product
and its one-line value, and the same value again at the end. One story (a late migration, its hidden blocker, the one
issue to fix today), three terms (issue, blocked, root blocker) and four numbers (2 issues freed; a score of 80 out of 100, 20 points lost). tools/make_video.py re-checks each number."""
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
        ("Finish the security review, and two issues can move again.", "Finish the security review, and 2 issues can move again."),
        *same("So you get one clear line: what to unblock today, and who to ask."),
    ],
    "page": same(
        "You see it inside Jira, on a page called Flow health.",
        "It lists what to unblock today, with a health score for the project.",
    ),
    "score": [
        ("The score starts at one hundred. Blocked, stuck and duplicate issues lower it.", "The score starts at 100. Blocked, stuck and duplicate issues lower it."),
        ("Our test project scores eighty. It lost twenty points to blocked work.", "Our test project scores 80. It lost 20 points to blocked work."),
    ],
    "assistant": same(
        "Your AI assistant can ask it too.",
        "This is a real answer: the score, and one action for today.",
    ),
    "end": same(
        "Flow Doctor only reads your data. It never changes an issue.",
        "Flow Doctor shows the one issue to fix today, in Jira or through your AI assistant.",
    ),
}
