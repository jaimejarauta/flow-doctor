# HANDOFF - Codegeist 2026 (deadline 2026-12-22 12:00 PT = 21:00 Madrid; aim Dec 18)
Verdict: eligible (Spain allowed, solo ok). Idea: Flow Doctor (flow-doctor/), Forge rovo:mcp app, Software Teams + Best MCP bonus.
Status: logic + manifest done, 4 tests pass. Nothing deployed (needs your login).

## Owner steps
1. Node 24: `nvm install 24 && nvm use 24`; `npm i -g @forge/cli`; `forge --version`.
2. Free Atlassian cloud dev site: https://developer.atlassian.com/cloud/ (or `forge install --demo-site`, 90 days). Create project "DEMO" and seed ~30 issues, some linked "blocks", some old/unassigned, a few near-duplicate summaries.
3. API token: id.atlassian.com -> Security -> API tokens with scopes, app = Forge. `forge login` (email + token). `forge settings set usage-analytics false`.
4. Register the app id without losing code: `cd codegeist-2026/flow-doctor && forge register "flow-doctor"` (writes app.id into manifest.yml; if register is unavailable, `forge create` in a temp dir and copy its app id).
5. `npm install && npm test && forge lint && forge deploy && forge install` (choose Jira, your site URL).
6. Admin: Atlassian Administration -> Apps -> Sites -> site -> Connected apps -> Flow Doctor -> enable tools. Then `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/<APP_UUID>`; `/mcp`, authorize, ask "what is stuck in DEMO?"
7. Fix any live Jira API quirks (see VERIFIED_FACTS unverified list), `forge logs`.
8. Add `app.rovo` metadata (required from 2027-01-05), optional UI Kit panel, skill.md.
9. Install link for judges: `forge install --upgrade`/ follow https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app
10. Devpost: Join at https://codegeist2026.devpost.com/ (account + accept rules), record video (script flow-doctor/DEMO_SCRIPT.md), upload public to YouTube, submit with category Software Teams + bonus "Best app with Atlassian MCP" write-up.
