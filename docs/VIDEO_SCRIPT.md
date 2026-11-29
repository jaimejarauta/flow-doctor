# Video script (target 2:40, under 3:00, English, no music)

Rules: screen recording only (terminal and Jira). No third-party logos in title or thumbnail; say "an MCP client". Own demo data only. DEMO project, 30 issues created the same day, so use `days=0` for stuck.

Connect command (run before recording, not on camera):
`AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f`

## Shots
0:00-0:15 Problem. Voice: "Stand-up means clicking through boards. Blockers hide in links, duplicates pile up. Flow Doctor lets an AI agent answer: what is stuck, why, and what do we unblock first." Show the Jira DEMO board briefly.

0:15-0:35 What it is. Show 10 lines of manifest.yml (`rovo:mcp`, six tools) and the scope line `read:jira-work`. Voice: "A Forge app. Six read-only MCP tools. It runs as the user, so Jira permissions apply."

0:35-1:15 an AI coding assistant, tool call 1. Type: "Give me a health check of DEMO and tell me what to unblock first." AI assistant calls `project-health`. Point at: flow score 36/100, the stuck list, root blockers.

1:15-1:45 Tool call 2. Type: "List everything stuck in DEMO, threshold 0 days." AI assistant calls `find-stuck-issues`. Real output on the dev site: 27 stuck issues. The list is capped at 25, so the result says `total: 27, returned: 25, truncated: true` and AI assistant says "showing 25 of 27". Voice: "The tool tells the agent when a list is cut, so the answer is never silently incomplete."

1:45-2:05 Tool call 3. Type: "Why is <a blocked DEMO key> not shipping?" AI assistant calls `trace-blockers`: the chain and the root blocker.

2:05-2:25 Tool call 4. Type: "Any duplicates of <a DEMO key>?" AI assistant calls `find-similar-issues`: matches with scores.

2:25-2:50 Jira panel. Open DEMO > Flow health. Same health numbers, stuck table, flow metrics, forecast. Show the onboarding card with the MCP command (new site, no history). Voice: "No agent? Same data in Jira."

2:50-2:58 Close. Voice: "Read-only, runs as the user, open source. Link in the description."

## Before recording
- Redeploy and confirm `npm test` is green (27 tests).
- Admin has enabled the tools under Atlassian Administration > Apps > Connected apps > Flow Doctor.
- Pick a blocked key and a duplicate-pair key from DEMO beforehand (`node scripts/seed-demo.mjs --dry-run` lists the seeded links).
- A fresh site has no history: do not claim cycle-time or forecast numbers on DEMO unless you moved issues through statuses for real first. See flow-doctor/DEMO_SCRIPT.md for the CSV backdating plan.
