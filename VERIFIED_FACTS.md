# Codegeist 2026 - facts (checked 2026-11-27)

## VERIFIED (https://codegeist2026.devpost.com/rules, read via browser)
- Prize pool "$120K" (https://codegeist2026.devpost.com/). 5,777 participants at check time.
- Submission deadline: Tue 2026-12-22 12:00 pm PT = 21:00 Madrid (CET). Devpost header shows "22 dic 2026 @ 9:00pm GMT+1".
- Judging 2027-01-05 .. 02-03; winners ~2027-02-15.
- Eligibility: individuals of age of majority, teams, orgs. Excluded: residents of Brazil, Quebec, Russia, Belarus, Crimea, Cuba, Iran, N. Korea, Syria, Sudan, Myanmar + OFAC lists. SPAIN IS NOT EXCLUDED. Solo entry OK. No student requirement.
- Must: Forge app, integrates >=1 of Jira, Confluence, JSM, Bitbucket, Teamwork Graph, Rovo; has Forge manifest + >=1 module; new or updated/rebuilt on Forge after 2026-10-27.
- Categories (1 each of 1st $15k + 2 Team 2027 tickets, 2nd $8k, 3rd $5k): Software Teams, Business Teams, Specialized Industries.
- Bonus ($1,500 x 6 each): Best Agents (rovo:agent / agentConnector / skill+action), **Best app with Atlassian MCP (rovo:mcp module, optionally + skill.md)**, Teamwork Graph, Marketplace published (listing link or review ticket). One submission can win 1 grand + 1 bonus.
- Submission: YouTube public video <5 min (judges needn't watch beyond), install link (Forge "start sharing your app"), config instructions, text description, explain how it meets tech requirement, choose category + bonus with write-up. English only. No third-party trademarks / copyrighted music in video.
- Judging (equal weight; stage 1 pass/fail on fit + required APIs): Technological Implementation, Design, Potential Impact, Innovation/Idea, Presentation.
- Participation prize: swag, first 300 eligible entrants.
- Winner paperwork: W-8BEN for non-US; winner pays own taxes.

## VERIFIED (Forge docs, developer.atlassian.com)
- rovo:mcp: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/ - PREVIEW; tools = action keys (max 50), name <=30 chars, one per app. External client endpoint https://mcp.atlassian.com/forge/<appId>, OAuth 2.1, admin must enable per install in Connected apps. From 2027-01-05 apps with rovo:mcp must also define `app.rovo` metadata .
- Tutorial: https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/
- Action module: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/ (handler(payload, context), return string/JSON)
- Getting started: https://developer.atlassian.com/platform/forge/getting-started/ - Node 22.x/24.x LTS, `npm i -g @forge/cli`, `forge login` with API token (id.atlassian.com, Forge app), `forge install --demo-site` (90-day demo site).

- `app.rovo` (https://developer.atlassian.com/platform/forge/manifest-reference/ + changelog entry 2026-11-27): required for rovo:skill/rovo:mcp, enforced 2027-01-05. Fields: `tag` (<=8 chars), `description` (<=100), `keywords` (list, <=50 chars combined). Added to manifest.yml.
- Offline schema check: `node scripts/validate-manifest.mjs` (in flow-doctor) validates against @forge/manifest 13.9.1 bundled in CLI 16.0.0: only errors are missing `app.id` (expected until register) and `app.rovo` unknown (schema predates the 2026-11-27 field; docs say it is valid). Modules (jira:projectPage, rovo:mcp, action, function, resources) validate.
- jira:projectPage UI Kit manifest shape: https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-project-page/ (render: native, resource, resolver.function).

## UNVERIFIED
- Exact install-link steps/limits for judges (read https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app).
- Whether the Jira search endpoint `/rest/api/3/search/jql` params (expand=changelog, fields) behave as coded: untested against a live site.
- `forge lint` result (needs login/app id); UI Kit frontend (src/frontend/index.jsx) never rendered; component props (Select, DynamicTable, Lozenge) coded from memory vs @forge/react 12.6.0 - check with `forge tunnel`/deploy.
- Seeded issues cannot be backdated: stuck threshold 0d needed for demo (panel has a selector).
- Submission count so far; Devpost registration may need account (owner).
- Whether the local Node 26 matters (CLI warns; use nvm 24 for deploy).
