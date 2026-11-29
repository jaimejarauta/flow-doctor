# Video script (target 2:35, hard cap 3:00, English, no music)

Rules: screen recording only (terminal and Jira). No third-party logos or product names in title, thumbnail, voice or footage: say "an MCP client" and use a plain terminal theme. Own demo data only.

Prepare (off camera): run `node flow-doctor/scripts/age-demo.mjs` daily so DEMO has real history; connect with `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f`; pick beforehand, and verify the real output of the prompt below (not the dry run) (`seed-demo.mjs --dry-run` lists links) a release issue KEY-A that is blocked, and its shared root blocker KEY-R; admin has enabled the tools under Connected apps > Flow Doctor.

## Shots
0:00-0:08 Hook, on the Jira DEMO board. Voice: "Friday's release is late and three tickets say blocked. Which one blocker do we clear first?"

0:08-0:30 THE ANSWER. Pre-type the prompt, cut the wait for the tool call so the result is on screen by 0:25: "Why is KEY-A not shipping? What should we unblock first?" Tool call `trace-blockers` (then `project-health`). Show the result: root blocker KEY-R, the tickets it holds up. Voice: "One root blocker, KEY-R, holds up the release tickets (say the real number from the output). Clear that first." Cut to Jira, open KEY-R: show assignee and the "blocks" links so the chain is verifiable. Voice: "Jira confirms it: this one, assignee shown in Jira."

0:30-0:55 Why it is trustworthy. Show 10 lines of manifest.yml (`rovo:mcp`, six tools, scope `read:jira-work`). Voice: "A Forge app with six read-only tools. It runs as the user, so Jira permissions apply. Cycles, hidden issues and long lists are flagged, never silently dropped."

0:55-1:25 Whole picture. Prompt: "Give me a health check of DEMO." Tool `project-health`: flow score, stuck list, ranked root blockers. Voice: "Same call ranks every root blocker by how much work it blocks, plus stuck issues and duplicate suspects."

1:25-1:50 Truncation honesty. Prompt: "List everything stuck, threshold 0 days." `find-stuck-issues` returns total vs returned; if the list is under the cap on the day (daily aging removes issues), skip this shot or use threshold 0 on a fresh seed; when `truncated: true` the agent says "showing 25 of N". Voice: "The tool tells the agent when a list is cut."

1:50-2:15 Flow. Prompt: "How fast does DEMO move and when will the open work be done?" Tools `flow-metrics` then `forecast-delivery`: cycle-time p50/p85, bottleneck status, 50/85/95% dates. State the observation window shown in the output (real history from daily aging only; do not claim more). Issues with no status history are labelled unknown.

2:15-2:25 Duplicates. Prompt: "Any duplicates of KEY-D?" `find-similar-issues`: matches with scores.

2:25-2:35 Jira panel, then close. Open DEMO > Flow health: same data for people without an agent. Voice: "Read-only, runs as the user, open source. Install link and skill file in the description."

## Before recording
- Redeploy, `npm test` green (31), `forge lint` clean.
- Check every number you say against the live output; re-record rather than guess.
- Judges install from the production Sharing link (OWNER_STEPS.md); the video can use the dev site.
