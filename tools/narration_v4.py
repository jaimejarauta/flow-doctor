"""Narration for the v4 demo video: scene -> beats of (spoken text, on-screen caption). v4 answers the v3 review: no "what is Jira"
scene, the real Flow health page first, the billing-migration chain cut to about ten seconds, the real tool result large,
no music (the rules ask for none that is copyrighted). tools/make_video.py re-checks every number."""
VOICE, SPEED, TRIM = "af_heart", 0.95, True
PAUSES = (0.6, 0.65, 0.7)  # seconds of silence before a scene's first sentence, between sentences, after its last one
EXTRA = {"end": 3.0, "assistant": 7.5}  # the end card holds; the MCP clip plays out to its final answer; no other scene adds dead air


def same(*lines): return [(s, s) for s in lines]


NARR = {
    "page": [
        *same("Flow Doctor puts one answer at the top of your Jira project: what to unblock today."),
        ("Here, one issue with no owner is holding back two others.", "Here, one issue with no owner is holding back 2 others."),
        ("Below it sits a health score. This test project scores eighty, and loses twenty points to blocked work.",
         "Below it sits a health score. This test project scores 80, and loses 20 points to blocked work."),
        *same("And a table names each root blocker, the issue at the very end of a chain, with its owner."),
    ],
    "chain": same(
        "Say the billing migration is late, and Jira shows it as blocked.",
        "It waits on new servers, and the servers wait on a security review.",
        "That review is the root blocker. Finish it, and the servers can move.",
    ),
    "built": [
        *same("Flow Doctor is built on Atlassian Forge, and runs on Atlassian's own cloud.",
              "It reads your Jira data, never changes it, and stores nothing."),
        ("The same logic also serves AI assistants through M C P: a standard way for them to use tools.",
         "The same logic also serves AI assistants through MCP: a standard way for them to use tools."),
    ],
    "assistant": [
        *same("So an AI assistant can ask the same question. Here it calls the live app on a test project."),
        *same("The app names the blocker, the security review, and says nobody owns it."),
        *same("We mark that review as done in Jira."),
        ("Ask again, and the score is a hundred. Nothing left to unblock.", "Ask again, and the score is 100. Nothing left to unblock."),
    ],
    "end": same(
        "Flow Doctor shows what to clear first today, in Jira or through your AI assistant.",
    ),
}
