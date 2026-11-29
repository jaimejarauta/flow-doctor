# HANDOFF - Codegeist 2026 (deadline 2026-12-22 12:00 PT = 21:00 Madrid; aim Dec 18)
Verdict: eligible (Spain allowed, solo ok). Idea: Flow Doctor (flow-doctor/), Forge rovo:mcp app, Software Teams + Best MCP bonus.
Status: logic + manifest + UI Kit panel + skill.md + seed script done, 8 tests pass (now 4 MCP tools incl. project-health), manifest validated offline (`node scripts/validate-manifest.mjs`; expect only app.id/app.rovo notes). Nothing deployed (needs your login).

## Owner steps
1. Node 24: `nvm install 24 && nvm use 24`; `npm i -g @forge/cli`; `forge --version`.
2. Free Atlassian cloud dev site: https://developer.atlassian.com/cloud/ (or `forge install --demo-site`, 90 days). Create project "DEMO" and seed ~30 issues, some linked "blocks", some old/unassigned, a few near-duplicate summaries.
3. API token: id.atlassian.com -> Security -> API tokens with scopes, app = Forge. `forge login` (email + token). `forge settings set usage-analytics false`.
4. Register the app id without losing code: `cd codegeist-2026/flow-doctor && forge register "flow-doctor"` (writes app.id into manifest.yml; if register is unavailable, `forge create` in a temp dir and copy its app id).
5. `npm install && npm test && forge lint && forge deploy && forge install` (choose Jira, your site URL).
6. Admin: Atlassian Administration -> Apps -> Sites -> site -> Connected apps -> Flow Doctor -> enable tools. Then `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f`; `/mcp`, authorize, ask "what is stuck in DEMO?"
7. Fix any live Jira API quirks (see VERIFIED_FACTS unverified list), `forge logs`.
8. `app.rovo`, the UI Kit panel (Jira project > Flow health) and `skill.md` are already in the repo. Seed data: `JIRA_SITE=x.atlassian.net JIRA_EMAIL=you@x JIRA_API_TOKEN=... node scripts/seed-demo.mjs` (try `--dry-run` first; token only via env). Open the Flow health page, set threshold 0d. Replace 960de0e0-becc-43c4-801a-72033cda534f in skill.md; publish skill.md in the repo/Devpost write-up for the MCP bonus.
9. Install link for judges: `forge install --upgrade`/ follow https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app
10. Devpost: Join at https://codegeist2026.devpost.com/ (account + accept rules), record video (script flow-doctor/DEMO_SCRIPT.md), upload public to YouTube, submit with category Software Teams + bonus "Best app with Atlassian MCP" write-up.

## Update 2026-11-28 (rules re-verified, see VERIFIED_FACTS.md; text ready in SUBMISSION.md)
Added: 4th tool `project-health`, manifest consistency test, README judge setup, SUBMISSION.md (Devpost text, category, video shot list).
Judges test by install link, so before submitting verify in a fresh browser/other account that the link installs, and that `app.rovo` passes `forge lint`/deploy (offline validator does not know it; if deploy rejects it, comment it out and note the Jan-5 requirement).
Order of work: steps 1-7 above, then re-check Jira API quirks (search/jql pagination: 100 issues max per call, no nextPageToken loop yet; fine for a demo project), screenshot Flow health panel, record video per SUBMISSION.md, upload public YouTube, create repo (public GitHub, README + skill.md), paste SUBMISSION.md into Devpost, choose Software Teams + MCP bonus, submit by Dec 18. Optional boost: submit for Marketplace listing and add the ticket link (second bonus is not winnable together with MCP, so only if cheap).
