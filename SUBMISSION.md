# Devpost submission text - Flow Doctor
Category: **Apps for Software Teams** (issue triage). Bonus: **Best app with Atlassian MCP** (rovo:mcp + skill.md). Do not also claim others unless true; Best Agents is arguable (reusable action+skill) but only one bonus can be won, so MCP is the sharpest fit.

## Tagline
Stand-up in one prompt: ask any AI agent what is stuck in Jira, why, and what to unblock first.

## Inspiration
Stand-ups still mean clicking through boards. The real reasons work stalls are invisible in Jira views: an issue idle for three weeks, a blocker buried four links deep, the same bug filed twice. Dashboards show counts; they do not answer "what should we unblock today?"

## What it does
Flow Doctor exposes six read-only tools through the Atlassian MCP server, usable from Rovo agents or any MCP-capable client:
- find-stuck-issues: open issues idle in their current status for N days (computed from the changelog), oldest first, with a nudge (assign / ask / split).
- trace-blockers: walks "is blocked by" links recursively, returns the chain, the unresolved root blockers and whether a dependency loop exists.
- find-similar-issues: scores likely duplicates at triage time.
- project-health: one call returning a 0-100 flow score, stuck list, root blockers ranked by how many issues each one blocks, and duplicate suspects.
- flow-metrics: rebuilds every resolved issue's status timeline from its changelog: cycle-time percentiles, flow efficiency (active vs waiting time), the status where time piles up, and aging-WIP alerts for open issues older than the historical p50/p85.
- forecast-delivery: Monte Carlo simulation (10,000 runs resampling the last 12 weeks of throughput): "these N issues will be done by D50 / D85 / D95". Seeded, so the same data gives the same answer.
The same health report appears in Jira as a project page ("Flow health") for people who do not use an agent.

## How we built it
Forge app with modules rovo:mcp (6 tools), action (x6), function and jira:projectPage (UI Kit). Pure logic in core.js (cycle-safe depth-limited graph walk, changelog age, token-overlap similarity, health score, changelog timeline reconstruction, percentile statistics, seeded Monte Carlo forecast in flow.js) with offline unit tests, including a test that every MCP tool maps to an action, a function and an exported handler. Jira calls run as the invoking user (asUser) with a single scope, read:jira-work; keys are validated before entering JQL. An open-source skill.md teaches third-party agents the tools and playbooks. app.rovo metadata is included for the 2027-01-05 requirement.

## Meeting the technical requirement (Forge + Jira + Rovo MCP)
Forge manifest with rovo:mcp, action, function, jira:projectPage modules; integrates Jira (REST v3 search/issue) and exposes tools via mcp.atlassian.com/forge/<appId>.

## Bonus write-up: Best app with Atlassian MCP
Flow Doctor is built MCP-first: the six tools are the product, the UI is a second client of the same code. flow-doctor/skill.md is the open-source agent skill: a 30-second client setup plus four multi-tool playbooks with exact tool sequences, arguments and caveat handling (partial/capped/truncated/restricted flags): (1) daily stand-up triage (project-health, find-stuck-issues, trace-blockers), (2) blocker root-cause (trace-blockers, cycle and restricted handling), (3) sprint delivery confidence (flow-metrics, then the Monte Carlo forecast-delivery: commit to p85), (4) duplicate cleanup (find-similar-issues, link only at score >= 0.5). Each tool's manifest description starts with "Use when..." so agents pick the right one, and a test fails if skill.md references a tool missing from manifest.yml. Rules: read-only, quote keys verbatim, respect permissions. Tools are deliberately question-shaped and return ranked, agent-readable JSON rather than raw Jira dumps.

## Challenges
rovo:mcp is Preview: external clients need an admin to enable tools per site, so we documented a 5-minute judge setup and added the Jira panel as a fallback. Seeded demo issues cannot be backdated via the REST API, so the panel has a threshold selector (0 days) and an onboarding card for empty projects; the demo project gets real status history from a daily aging script (flow-doctor/scripts/age-demo.mjs), and issues with no status history are reported as unknown age rather than guessed. Keeping logic pure made the graph and scoring testable without a live site.

## Accomplishments
Non-trivial algorithms (cycle-safe blocker roots, ranked blocker impact, changelog-derived flow efficiency, probabilistic delivery forecast with confidence dates) covered by tests; one codebase serves agents and humans; least-privilege scope; ships with a reusable skill.

## What we learned
Agents need question-shaped tools, not API wrappers; permissions-as-caller makes MCP safe to hand to a team.

## What's next
Write actions behind confirmation (assign, link duplicates), Confluence and Bitbucket signals (stale PRs blocking issues), Marketplace listing.

## Video shot list (target under 3:00; rules allow up to 5:00; no music, English)
Shot-by-shot script: docs/VIDEO_SCRIPT.md (about 2:35). The forecast and flow-metrics shots need real status history on DEMO (run flow-doctor/scripts/age-demo.mjs daily, see flow-doctor/DEMO_SCRIPT.md).
Rules: only show your own data/logos; no third-party trademarks or marketing assets (no Atlassian, Anthropic, Cursor logos; plain terminal text and Jira UI footage only; say "an MCP client", not product names, in titles/thumbnail); no copyrighted music.
