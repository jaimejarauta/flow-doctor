# HANDOFF - Codegeist 2026 (deadline 2026-12-22 12:00 PT = 21:00 Madrid; aim Dec 18)
Flow Doctor (flow-doctor/): Forge app, Software Teams + bonus "Best app with Atlassian MCP". Eligible (Spain, solo).

## State (2026-11-29)
- Deployed to the **development** environment of site jaimejarauta.atlassian.net, installed there. **Not deployed to production yet** (owner step, see OWNER_STEPS.md).
- `rovo:mcp` exposes 6 tools (find-stuck-issues, trace-blockers, find-similar-issues, project-health, flow-metrics, forecast-delivery); live test through an MCP client passed. Jira project page "Flow health" (UI Kit) works. `app.rovo` is in the manifest.
- `npm test`: 31 pass (offline, Node 24). `forge lint`: no issues. Manifest test checks tool -> action -> function -> handler and skill.md <-> manifest.
- Fixed: issues with no changelog are now "unknown age" (flagged `estimated`, excluded from cycle time), not silently "N days stuck".
- Demo data: project DEMO. `flow-doctor/scripts/age-demo.mjs` moves 2-4 unlinked issues one step per calendar day (idempotent per day; token from macOS Keychain `jira-api-token`, never printed) so flow-metrics and the forecast get real history. Run it daily until recording. `seed-demo.mjs` creates the issues and links.
- MCP URL: `https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f` (dev; the production URL needs a check after the production install, same app id).

## Remaining (owner)
1. Production deploy, Sharing link, second-site install test: OWNER_STEPS.md.
2. Record video per docs/VIDEO_SCRIPT.md (root blocker in the first 30 s), upload public to YouTube.
3. Public repo is jaimejarauta/flow-doctor (README, skill.md, PRIVACY.md). Paste SUBMISSION.md into Devpost (https://codegeist2026.devpost.com/), category Software Teams + MCP bonus. Submit by Dec 18.

Order: age-demo daily -> production steps -> record -> submit.
