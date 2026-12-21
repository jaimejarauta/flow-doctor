# Devpost submission fields

**Project name:** Flow Doctor

**Tagline:** Flow Doctor shows a Jira team, and its coding agents, which blocked issue to clear first, and who owns it now.

**Category:** Apps for Software Teams (issue triage)

**Bonus category:** Best app with Atlassian MCP (`rovo:mcp`, with the open-source `skill.md`)

**Video (public YouTube, under 5 min):** https://youtu.be/RKLHRraDBEs (2:17, Jira scenes captured from the production app). It shows the problem (one unowned blocker holding up the rest), the three tabs (Flow health, Flow and forecast, Stand-up) on a test project, the blocker map on a larger demo project, what Flow Doctor adds to existing blocker maps, and an AI assistant asking Flow Doctor through MCP which ticket to work on. Music: "Where Dreams Drift" by Ketsa, CC BY 4.0.

**Install link (Forge "start sharing your app"):** https://developer.atlassian.com/console/install/960de0e0-becc-43c4-801a-72033cda534f?signature=AYABeDXttj%2B%2FgUABrhscUuO9MJAAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBYNjxjz%2BekxnkpX3xf2FmsQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDDNOPHyj4Ve6KCEKRAIBEIA7lFWUIcRl3KskQuA0E0LhO0zDTmyOIWFrfqkNBpSOrobNtEy0ClQdVdtWP4C5mk%2FoJ3BNyORHperRaeMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGL5zfBJEasHA8ZDT4dMHfbAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjTRINQzdNGEmXg0vAgEQgDv0sGsu1oTQN2cUCxKlqu7%2FZ7Ia%2FfyapMFNYyxfK8Pe1NCeZaacOK%2BlHoxXDHuKRz%2FDcDIZB%2BkkCWPmmgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaKHqTerC1qBxH6Q2MnAmsUAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxbQ%2FD6bfbzUXfMU3gCARCAO4BJP29Z9TLeKVL3Luza0CWeYHN58%2FTe5dEGToSwFMuYVRJ%2FLBsNkwjGDFwC8wBTw1%2FnOzDhJR51%2FAa%2BAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEeXKGzgph%2BJ0pcdhJz6Mrz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL9afck4%2Fw2w5trFaA289H1BHzvWFcvEnUeJqNJnlawgr1px0Nu5NSOzMaHk%2BAD5LybwKJE82deTy5Heq%2FKdkjutQg%3D&product=jira

**Code repository:** https://github.com/jaimejarauta/flow-doctor (public, MIT)

**Built with:** forge, rovo-mcp, atlassian-mcp, jira-rest-api, javascript, node.js, ui-kit

## Project description

Two tickets are waiting on one unassigned task. Here's the task to pick up first: "Fix CHK-2 today. It frees 2 issues. Nobody owns it."

### Inspiration
Coding agents now pick up Jira tickets on their own. They take the oldest ticket, or the top of the backlog. Meanwhile one review that nobody owns holds up three other tickets.

A stand-up often ends with the same question: three issues are blocked, so which do we clear first?

Jira shows each issue, and dashboards count the blocked ones. Neither names the one issue to clear.

### What it does
Flow Doctor answers that question with one action, its current owner (or that nobody owns it) and what moves next.

A few words first:
- **Blocker:** an issue that another issue waits on. Jira records it with the link "is blocked by".
- **Root blocker:** a blocker that waits on nothing open itself. Chains of blockers end at one.
- **Frees:** a blocker frees an issue when it is the last open thing that issue waits on.
- **MCP:** a standard way for AI assistants to use tools.

On our test project, two of three issues wait on a security review, and nobody owns it. That is the example above.

It gives the answer in four places:
- **Health tab** (on the Flow health page in each Jira project). It answers "what do we unblock today?". You see the action, a table of root blockers with owners, stuck issues, possible duplicates and a health score from 0 to 100. Use it to start the day knowing which issue to clear and who to ask.
- **Flow and forecast tab.** It answers "when will the open work be done?". You see how long work usually takes, where it waits, and delivery dates from the team's past weeks. Each date is the share of simulated runs (50%, 85%, 95%) that finished by then. On past Apache projects those dates held in 62%, 77% and 83% of checks.
- **Stand-up tab.** It answers "what do I say at stand-up?". You see a few short sentences: the actions, then what became blocked or unblocked in the last 24 hours, then the issues stuck longest. The daily meeting can run from that one short list.
- **Blocker map** (Jira's Apps menu). It answers "how does everything connect?". You see up to 150 linked issues, with the root blocker to clear first drawn as a ringed square. It shows the team why one issue holds up the others.

AI assistants get the same answers. Eight read-only tools run on the Atlassian MCP server, for Rovo and other MCP clients. You can ask your assistant what to unblock without opening Jira.

Coding agents can ask for work. The tool `next-issue-for-agent` recommends the blocker that nobody owned when we read it and that frees the most other issues, with the reason. It keeps what the ticket frees alone apart from what it frees only after other tickets are cleared, and names those tickets and their owners. Blockers a person owns are not handed out. Approval-type work goes to a human, and the agent checks ownership again right before it starts, because Flow Doctor does not reserve tickets. If it finds a loop, an unreadable blocker or a cut search, it says so and the agent asks a person. The answer also names the ticket the agent would have taken by age.

We replayed public Apache Jira history as a historical proxy of the Health ranking: 7 projects, the first day of every month from 2014 to 2025 (988 project snapshots). Flow Doctor's pick, with up to six tickets, ended 1.5 times as much waiting as one oldest blocker. That compares more tickets with fewer. A matched recomputation with an equal number of oldest root blockers per snapshot gives about 1.36 times. It was worse on two of the seven projects (HBase and Cassandra). The replay blanks assignees, so it does not test the agent's ownership filter. The method, the script and the raw results are in the repository.

When a number is an estimate, or a search was cut short, the answer says so.

### How we built it
- Flow Doctor is a Forge app with one read-only permission (`read:jira-work`). It runs as the signed-in user, so Jira permissions apply. It needs no API tokens.
- It reads open issues, their status history and their "is blocked by" links through the Jira REST API.
- It follows each chain to its root blocker and ranks root blockers by how many issues they free. The top one becomes today's action.
- The same code serves the Jira page, the Blocker map and the MCP tools, so they all give the same answer.
- The tests run offline, without a Jira site. The README and `docs/REFERENCE.md` explain the ranking, the score and the forecast.

### Meeting the technical requirement
- Flow Doctor is a Forge app, built on Forge after 2026-10-27.
- Its manifest has a Jira project page (`jira:projectPage`), a Jira global page for the Blocker map, and a `rovo:mcp` module with eight actions.
- It reads Jira through the REST API v3.

### Bonus: Best app with Atlassian MCP
- The eight tools are exposed through the Atlassian MCP server with `rovo:mcp`.
- One tool exists only for agents: `next-issue-for-agent` tells a coding agent which ticket to take, so agents clear what holds the team up instead of taking the oldest ticket.
- The Jira page and the tools share the same read-only code, so an assistant and a person see the same answer.
- The tools do the work inside Atlassian's cloud and return a short answer. In an offline comparison on generated data shaped like our 74-issue test project, the answer is about 8 KB, while the raw issue data behind it is about 53 KB (`npm run bench`). It is a synthetic payload comparison, not a live Jira measurement.
- `skill.md` is an open-source skill for other agents. It maps questions to tools, and says what to tell the user when data is missing or partial.

### How it differs
Other Jira apps already draw blocker maps, find the longest chain, or forecast delivery, and Atlassian's own MCP server gives AI assistants plain Jira reads. Flow Doctor adds the decision on top: across the whole project it picks the one root blocker that frees the most work, flags it when nobody owns it, and hands that pick to people (Flow health, Stand-up) and to AI coding agents (the `next-issue-for-agent` MCP tool). A short to-do list rather than a dashboard: one blocker, its owner, and what clearing it moves.

### Challenges
- Issues created through the API start with no status history. So a daily script moved our demo issues forward, to build some history.
- An early version called an issue "28 days stuck" when Jira returned none of its history. Now such an issue has no age and is left out of the stuck count.

### What's next
- Actions that change Jira, such as assigning an owner, after the user confirms. We did not build them because we could not check how `rovo:mcp` asks for confirmation.
- A per-site setting for which statuses count as waiting.

### Limits
- **It only reads.** `rovo:mcp` is in preview: a site admin must turn the tools on, and each user must give the app consent once (step 5.2 below).
- **It reads up to 500 issues per search,** and finished work from the last 12 weeks. A cut search is marked as partial.
- **It only sees "is blocked by" links** (the Blocks link type, or any type with that label). Blockers the user cannot see are reported as unchecked, not counted.
- **Duplicates are found by shared words,** not meaning. A new project has no history, so stuck lists and forecasts stay empty until issues age and get done.

## Testing instructions for judges
1. Install with https://developer.atlassian.com/console/install/960de0e0-becc-43c4-801a-72033cda534f?signature=AYABeDXttj%2B%2FgUABrhscUuO9MJAAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBYNjxjz%2BekxnkpX3xf2FmsQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDDNOPHyj4Ve6KCEKRAIBEIA7lFWUIcRl3KskQuA0E0LhO0zDTmyOIWFrfqkNBpSOrobNtEy0ClQdVdtWP4C5mk%2FoJ3BNyORHperRaeMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGL5zfBJEasHA8ZDT4dMHfbAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjTRINQzdNGEmXg0vAgEQgDv0sGsu1oTQN2cUCxKlqu7%2FZ7Ia%2FfyapMFNYyxfK8Pe1NCeZaacOK%2BlHoxXDHuKRz%2FDcDIZB%2BkkCWPmmgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaKHqTerC1qBxH6Q2MnAmsUAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxbQ%2FD6bfbzUXfMU3gCARCAO4BJP29Z9TLeKVL3Luza0CWeYHN58%2FTe5dEGToSwFMuYVRJ%2FLBsNkwjGDFwC8wBTw1%2FnOzDhJR51%2FAa%2BAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEeXKGzgph%2BJ0pcdhJz6Mrz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL9afck4%2Fw2w5trFaA289H1BHzvWFcvEnUeJqNJnlawgr1px0Nu5NSOzMaHk%2BAD5LybwKJE82deTy5Heq%2FKdkjutQg%3D&product=jira on a Jira Cloud site where you can install apps. Nothing needs building.
2. Create a project (we write KEY) with three issues. Link them on the issue that waits (Link issue, then "is blocked by"):
   - KEY-1 "Ship the checkout redesign" is blocked by KEY-2.
   - KEY-2 "Approve the security review" has no link.
   - KEY-3 "Write the data migration plan" is blocked by KEY-2.
   - Leave the assignee empty.
3. Open the project and choose **Flow health** in the project tabs. In new Jira navigation, click **+** at the end of the tabs, then **Flow health**.
4. Check what you see:
   - Health tab: the headline "Clear KEY-2 first", the line "Nobody owns it." (or the assignee's name, if Jira assigns new issues automatically), "Clearing it frees KEY-1, KEY-3." and "Health 80 of 100".
   - Flow and forecast tab: "No finished work to measure yet". That is correct for a new project.
   - Stand-up tab: the first line "Fix KEY-2 today. It frees 2 issues. Nobody owns it." (or the assignee's name).
   - Blocker map: open **Blocker map** from the Apps menu in Jira's top bar and choose KEY. The headline reads "Clear KEY-2 first. It frees 2 issues. Nobody owns it." KEY-2 is the ringed square. Point at it, and KEY-1 and KEY-3 light up.
5. Optional: use the tools from an AI assistant. The page needs none of this, and `rovo:mcp` is in preview. Steps 1 to 3 below set it up. Then run these two checks.
   - Agent tool: ask it to call `next-issue-for-agent` on KEY. Expected pick: KEY-2 "Approve the security review", because nobody owns it. It skips KEY-1 "Ship the checkout redesign", the oldest unowned ticket, which is itself blocked (`insteadOf`). It frees KEY-1 and KEY-3. KEY-2 is an approval, so a good agent hands it to a person. Our saved response on the CHK test project is `docs/video/assets/mcp-chk-next.json`. The new response fields (`state`, `conditionalFrees`, `prerequisites`) go live after the next deploy to production.
   - Health tool: ask "Give me a health check of KEY and tell me what to unblock first." The answer's `today` list holds the same action.
   1. A site admin opens Atlassian Administration, then Apps, Sites, your site, Connected apps, Flow Doctor, and turns on each tool.
   2. Each user opens Flow health once, to give the app consent (id.atlassian.com/manage-profile/apps). Without it, calls from an assistant can fail.
   3. Connect Rovo Studio, or an MCP client with the command and address in the README ("Use it from an AI assistant"). Sign in through the browser and pick the same site.
6. Empty states:
   - No blocked issues, nothing stuck and no unchecked blockers: "Nothing to unblock".
   - Blocked issues that wait on each other in a loop: "No single blocker to clear".
   - Issues that wait only on blockers you cannot see: "Blockers we could not check".
   - Forecasts need issues finished in the last 12 weeks.
7. Optional, last: move KEY-2 to Done, then refresh (twice if the old result still shows). The Health tab now says "Nothing to unblock", and the score rises from 80 to 100. The map has no ringed square, which is correct.
8. Optional second path, about 15 minutes: the forecast and the delivery estimate. The three-issue test cannot show them, because they need history.
   - In a separate project, import a CSV with Created and Resolved dates in the past (steps in [docs/demo-data.md](demo-data.md)):
     - about 40 Done issues, resolved over 8 to 12 weeks (3 to 8 a week);
     - about 12 open issues, created 3 to 6 weeks ago;
     - one open, unassigned issue "Approve the security review" that 3 other open issues are "blocked by" (add the links in Jira).
   - Open **Flow health**. The Flow and forecast tab shows delivery dates for 50%, 85% and 95%.
   - The Health tab names the security review. Its first action card adds "Clearing it brings the delivery date about N weeks closer in this scenario.", or says the date does not move by a whole week. When there is no estimate, **How we count** says why (for example, the blocker has not been stuck for a week yet).
   - Before trusting the dates, check that the finished issues spread over several weeks (**How we count** on the Flow and forecast tab says in how many of the last weeks issues were finished). If Jira set the Resolved date to the import day, the history is missing: there is no forecast, or only a rough one marked as such. That comes from the import, not from Flow Doctor.

## Third party / AI tools statement
- **Third-party code:** four direct Forge packages (`@forge/api`, `@forge/bridge`, `@forge/react`, `@forge/resolver`). React comes in through UI Kit (`@forge/react`) and is not a direct dependency. The Blocker map page is bundled from source and includes parts of lodash, tslib and iframe-resizer (MIT; licence texts in `flow-doctor/static/map/dist/THIRD_PARTY_NOTICES.txt`). No other runtime dependencies. No external services or language-model calls at runtime.
- **AI tools:** AI coding assistants helped write the code and docs under our direction. The demo video voice is generated locally with the Kokoro-82M text-to-speech model (voice `af_heart`). No API keys are needed or committed.
- **Example data:** the MCP scene is drawn as cards from one real call to the deployed app's `project-health` tool on a test project (CHK), before and after the review is marked done; it is not a screen capture. The Jira pages in the video are screenshots of the test sites (CHK, and DEMO for the blocker map), not screen recordings. Music: "Where Dreams Drift" by Ketsa, CC BY 4.0.
- **Data:** Flow Doctor runs in Forge and stores no Jira data. Connected assistants receive the results they request and apply their own policy (PRIVACY.md).

## Screenshots to upload
`docs/shots/01-health.png` (Health tab), `02-flow.png` (Flow and forecast), `03-standup.png` (Stand-up), `04-map.png` (Blocker map). All from the deployed app on the CHK test project.
