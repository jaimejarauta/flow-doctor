# Nova Checkout demo project

Builds a realistic Jira project (`NOVA`, 74 issues) for Flow Doctor demos, then keeps it moving a little every day.
Needs Node 18+ (the repo uses node@24). Nothing is installed. Credentials come from the environment and are never printed:

    export JIRA_SITE=yoursite.atlassian.net JIRA_EMAIL=you@example.com JIRA_API_TOKEN=...

(`JIRA_API_TOKEN` can also come from the macOS keychain item `jira-api-token`.)

## Steps
1. Look first, no network: `node tools/demo_project/seed.mjs --dry-run` prints the plan and a summary of blockers, duplicates and hidden links.
2. Seed: `node tools/demo_project/seed.mjs`. It creates the team-managed project if it can (if not, it tells you to create it by hand: Projects > Create project > Kanban > Team-managed, name "Nova Checkout", key NOVA) and then the issues, epics, links and statuses. Re-running only fills in what is missing. Issues carry the label `nova-seed`.
3. Optional history: `node tools/demo_project/history-csv.mjs` writes `nova-history.csv` (60 resolved issues over 12 weeks, 10 old open ones). Import it in Jira under Settings, System, External System Import, CSV; map Created and Resolved to "Date created" and "Date resolved" with format `yyyy-MM-dd HH:mm`. Try the first rows alone to check the dates stick. See `docs/demo-data.md`.
4. Daily: `node tools/demo_project/daily.mjs` once a day (cron, or by hand). It moves a few issues forward, resolves a few, and now and then reopens one, adds a blocker or removes one. The choice depends only on the date, and a second run on the same day does nothing. `--dry-run` simulates from the seed data with no network; add `--days 14` to preview two weeks.

## Notes
- The story is fixed: a root blocker "Security review for payment provider" (unassigned) holds five payment issues, a five-hop chain starts at the tax credentials, three cart issues block each other in a loop, one issue is blocked by an open issue in `DEMO` (set `CROSS_PROJECT` to change), 6 near-duplicate pairs, 4 issues mention another key with no link. Issues in these stories have the label `nova-pinned`, and `daily.mjs` never touches them. Remove the label to release one.
- Team-managed software projects have only To Do, In Progress and Done. Adding an "In Review" status (Project settings, Board, Columns) is optional; the scripts use it when it exists.
- Real users: the site may have only one human, so everyone is assigned to you and the persona (Priya, Marcus, ...) is in the label `who-<name>` and the description. Map personas to real accounts with `NOVA_USERS="priya=<accountId>,marcus=<accountId>"`. Four issues are left unassigned on purpose.
- REST-created issues get today's date, so stuck ages and cycle times grow with each daily run. Use the CSV for instant history.
