# Demo data

The demo site needs history: status changes over several weeks. REST-created issues get today's date and no status history, so we build it two ways.

## Daily aging
`flow-doctor/scripts/seed-demo.mjs` creates the issues and links from `fixtures/demo-issues.json` (`--dry-run` prints the calls). `flow-doctor/scripts/age-demo.mjs` then moves two to four unlinked issues one status forward per calendar day, once per day. `seed-demo.mjs` takes `JIRA_SITE`, `JIRA_EMAIL` and `JIRA_API_TOKEN` from the environment. `age-demo.mjs` takes the token and email from the macOS keychain item `jira-api-token` and requires `JIRA_SITE`; its `--dry-run` is authenticated (it reads the keychain and Jira) and skips only the transitions. The longer the script runs before recording, the more cycle-time and throughput data the forecast has.

## Backdated import (optional)
A CSV import can backdate Created and Resolved.
1. Build a CSV of about 60 rows: Summary, Issue Type, Status, Assignee, Created, Resolved (blank for open). Spread Resolved over 12 weeks, 3 to 8 per week. Add about 12 open rows created 2 to 6 weeks ago.
2. Jira, Settings, System, External System Import, CSV. Map the columns to "Date created" and "Date resolved". The date format is a Java SimpleDateFormat string that must match the file, for example `yyyy-MM-dd HH:mm`.
3. Import one row first and check the dates. Reports disagree on whether these fields can be set. Flow Doctor reads the status-category change date, but if it is more than a day after the Resolved date and no status change in the changelog backs it, the Resolved date is used instead (`completedAt` in `flow-doctor/src/core.js`). So an import-day stamp alone does not hide the weekly history, but only if Resolved was set correctly. In that case rely on the daily aging script above.
4. Imports write no status transitions. An imported issue that goes straight to Done has no known work start, so the app leaves it out of cycle time and flow efficiency. It still counts for throughput and the forecast. Cycle time and the bottleneck need real transitions, so move a few live issues through the workflow the day before recording.

If backdating fails, show the empty state, set the threshold to 0 days, and say that a new site has no history.
