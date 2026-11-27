# Strategy
Targets: Software Teams category (1st $15k) + Best app with Atlassian MCP bonus ($1.5k x6). Possibly also Best Agents (add one rovo:agent later).

## Ideas ranked
1. **Flow Doctor (chosen)** - MCP tools that answer what Jira dashboards don't: which issues are stuck in status (from changelog), full blocker chain with root blockers + cycles, duplicate hunting at triage. Real pain, real algorithms (graph walk, similarity), testable offline, hits the MCP bonus directly; works from AI assistant/Cursor via mcp.atlassian.com/forge/<appId> AND Rovo agents.
2. Decision Ledger - MCP tools mining Confluence/Jira for decisions + owners + "what changed since last review". Strong Business-team story but needs NLP-ish extraction; harder to show deterministic correctness.
3. Release Notes Autopilot - fix-version issues -> grouped notes. Crowded idea, low novelty.

## Scoring plan (5 equal criteria)
- Technological: pure core + tests, JQL input validation, per-user permissions (asUser), pagination.
- Design: add a Jira project-page UI Kit module (ranked stuck list + blocker tree) in weekend 2; DONE: Jira project page 'Flow health' (UI Kit) reuses core.js.
- Impact: pitch = "stand-up in one prompt"; quantify with a demo project of ~30 seeded issues.
- Innovation: MCP-first, one app usable from any agent client; ship a skill.md (bonus allows it).
- Presentation: script in flow-doctor/DEMO_SCRIPT.md; film external AI assistant client calling tools.

## Plan
Weekend 1: owner login, deploy, install on demo site, seed issues, verify tools live, fix JQL quirks. Weekend 2: polish panel after live render check,  optional rovo:agent, listing text, video, submit by Dec 18 (buffer).
Risks: rovo:mcp is Preview (external clients need admin toggle; judges need it enabled - document it); app.rovo metadata requirement from Jan 5; Node 26 locally vs CLI 22/24.
