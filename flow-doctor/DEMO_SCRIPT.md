# Demo data plan (video: under 3:00 on YouTube; Codegeist rules allow up to 5:00; no music, English)
The shot list lives in ../docs/VIDEO_SCRIPT.md (single source of truth).

Rules: terminal text and Jira UI footage only. No third-party logos or product names on screen or in title/thumbnail ("an MCP client"). Own data only.

## 0. Demo data (do this once, owner only)
REST seeding (`scripts/seed-demo.mjs`) creates issues "now": no history. For a believable 12-week story use Jira CSV import, which can backdate Created and Resolved:
1. Build a CSV (~60 rows): Summary, Issue Type, Status, Assignee, Created, Resolved (blank for open), Issue key optional. Spread Resolved over the last 12 weeks, 3 to 8 per week; ~12 open rows created 2 to 6 weeks ago, 3 of them In Progress; add the duplicate pairs and an "is blocked by" chain afterwards with `seed-demo.mjs` links or by hand.
2. Jira > Settings > System > External System Import > CSV (admin; the plain "Import issues from CSV" menu may not list Date created/resolved). Map the columns to Issue Fields "Date created" and "Date resolved" (not custom fields). Enter the date format as Java SimpleDateFormat exactly matching the file, e.g. `yyyy-MM-dd HH:mm`.
3. Import ONE row first on a sandbox project and check Created/Resolved on the issue; a 2025 community report claims these are read-only, other sources (Atlassian KB "How to retain created date while importing issues") say it works.
4. Known limit: imports write no status-change history. Imported Done issues give cycle time = Created to Resolved; flow efficiency and bottleneck need real transitions, so for that shot move a few live issues through To Do, In Progress, Blocked, In Review, Done for real a day before recording and mention "history builds as the team works".
5. Fallback if backdating fails: show the Flow health empty-state card, use threshold 0 days, and say plainly that a fresh site has no history.

## 1. Shot list
See ../docs/VIDEO_SCRIPT.md (about 2:35). Daily progress on DEMO: `node flow-doctor/scripts/age-demo.mjs`.
