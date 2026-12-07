# Devpost submission fields

**Project name:** Flow Doctor

**Tagline:** Flow Doctor finds the blocker to clear first and names who to ask.

**Category:** Apps for Software Teams (issue triage)

**Bonus category:** Best app with Atlassian MCP (`rovo:mcp`, with open-source `skill.md`)

**Video (public YouTube, under 5 min):** https://youtu.be/Wq0OInj7PcE (the v4 cut, 1:29: animated explainer, a screenshot of the Flow health page, and live calls from an AI assistant to the deployed app on a test project)

**Install link (Forge "start sharing your app"):** [INSTALL_LINK]

**Code repository:** https://github.com/jaimejarauta/flow-doctor (public, MIT)

**Built with:** forge, rovo-mcp, atlassian-mcp, jira-rest-api, javascript, node.js, ui-kit

## Project description

### Inspiration
A stand-up ends with one question. Three tickets are marked blocked, so which do we clear first?

Jira shows each ticket, and dashboards count blocked issues. Neither names the one to clear.


### What it does
On that project, two of the three tickets wait on the same security review, and nobody owns it. Flow Doctor answers: "Fix the security review today. It frees 2 issues. Nobody owns it."

That is the answer: what to clear, who to ask, and what moves next. A root blocker is an open issue that others wait on and that waits on nothing open itself. It "frees" an issue when it is that issue's last open blocker. When tickets need several blockers cleared together, the answer names the group that frees the most and what each ticket still waits on.

It is built for AI assistants. Seven read-only tools run on the Atlassian MCP server, for Rovo and compatible MCP clients, as the signed-in user, with no API tokens. The app sends nothing outside Atlassian. The same data also appears on a **Flow health** project page in Jira and on a **Blocker map** page, which draws the issues that have blocker links and lights up what the top blocker would free.

The main tool, `project-health`, returns up to three actions for today, stuck issues, possible duplicates and a health score. `standup-brief` turns it into short sentences for a spoken stand-up, with what became blocked or unblocked in the last 24 hours on issues that are still open. The **Stand-up** tab on Flow health shows the same sentences. Where a number is a scenario or an estimate, the answer says so.

### How we built it
Flow Doctor is a Forge app with one read-only scope. The blocker walk and the ranking run inside the Forge function, so the model gets a short answer instead of raw issues. The tests run offline, without a Jira site. The README explains the ranking, the delivery scenario and the forecast.

### Meeting the technical requirement
The app is a Forge app with a `rovo:mcp` module, its actions, and a Jira project page. It reads Jira through REST v3. We built it on Forge after 2026-10-27.

### Bonus: Best app with Atlassian MCP
The same read-only logic powers the Jira page and the assistant tools, so both give the same answer. `skill.md` is an open-source skill for other agents. It maps questions to tools and says what an agent must tell the user when data is missing or partial.

On our 74-issue NOVA test project, the project-health answer is about 8 KB, while the issue and history data it is worked out from is about 53 KB, so the assistant reads the answer, not the raw data. Run `npm run bench` in `flow-doctor` to check; it is offline and counts only the fields Flow Doctor asks Jira for, so a plain Jira client would read more.

### How it differs
Many tools draw blocker chains, and many forecast delivery. We join the two as a short to-do list rather than a dashboard: one blocker, its owner, and what clearing it moves.

### Challenges
Issues created through the REST API start with no status changes, so a daily script moves demo issues forward to build some. An early version called an issue whose history Jira did not return "28 days stuck". Now such an issue has no age and is left out of the stuck count.

### What's next
Write actions behind confirmation, such as assigning an owner. We did not build them because we could not verify how `rovo:mcp` confirms writes. After that, a per-site list of waiting statuses.

### Limits
- Read-only. `rovo:mcp` is in preview: a site admin must turn the tools on, and each user needs an app consent entry (step 5.2 of the testing instructions).
- Each search reads at most 500 issues. Finished work covers the last 84 days. A cut search is marked partial, and the page says when a chain was not followed to the end.
- Blockers are links of type Blocks, or any type labelled "is blocked by". Blockers the user cannot see are reported as unverified, not counted as blocking.
- Duplicate detection compares words, not meaning. A new project has no history, so stuck counts and forecasts stay thin until issues age and resolve.

## Testing instructions for judges
1. Install with [INSTALL_LINK] on a Jira Cloud site where you can install apps. Nothing needs building.
2. Create a project (we write KEY) with three issues and link them with Jira's standard link type, on the issue that waits (Link issue, "is blocked by"): KEY-1 "Ship the checkout redesign" is blocked by KEY-2; KEY-2 "Approve the security review" has no link; KEY-3 "Write the data migration plan" is blocked by KEY-2. Leave the assignee empty.
3. Open the project, choose **Flow health** in the project tabs (new Jira navigation: click **+** at the end of the tabs, then **Flow health**).
4. Expected on the Health tab: the headline "Clear KEY-2 first", the line "Nobody owns it." (or the assignee's name if Jira auto-assigns), and "Clearing it frees KEY-1, KEY-3"; "Health 80 of 100". The Flow and forecast tab says "No usable cycle-time sample yet", which is correct for a new project. The Stand-up tab starts with "Fix KEY-2 today. It frees 2 issues. Nobody owns it." (or the assignee's name).
   Blocker map check: open **Blocker map** from the Apps menu in Jira's top bar and choose KEY. The headline reads "Clear KEY-2 first. It frees 2 issues. Nobody owns it." and KEY-2 is the ringed square. Hover it and KEY-1 and KEY-3 light up.
5. Agents (optional: the page needs none of this, and `rovo:mcp` is in preview).
   1. A site admin opens Atlassian Administration, Apps, Sites, your site, Connected apps, Flow Doctor, and turns on each tool.
   2. Each user opens Flow health once, so they have an app consent entry (id.atlassian.com/manage-profile/apps). Without it, client calls can fail.
   3. Connect Rovo Studio or an MCP client with the command and endpoint in the README's agent setup. Authorize in the browser and pick the same site.
   4. Ask "Give me a health check of KEY and tell me what to unblock first." The `today` list holds the same action.
6. Empty states: with no blocked issues the page says "Nothing to unblock"; with blocked issues that wait on each other in a loop it says "No single blocker to clear"; with issues that wait only on hidden blockers it says "Blockers we could not check". Forecasts need Done issues from the last 84 days.
7. Optional, last: move KEY-2 to Done, then refresh (refresh again if the old result shows). The Health tab now says "Nothing to unblock" and the score rises from 80 to 100. The map then has no highlighted root, which is correct.

## Third party / AI tools statement
- Third party: four direct Forge packages (`@forge/api`, `@forge/bridge`, `@forge/react`, `@forge/resolver`). React comes in through UI Kit's dependency tree (`@forge/react`) and is not a direct dependency. The Blocker map page is bundled from source and includes parts of lodash and tslib (licence texts in `flow-doctor/static/map/dist/THIRD_PARTY_NOTICES.txt`). No other runtime dependencies. No external services or LLM calls at runtime.
- AI tools: AI coding assistants helped write the code and docs under our direction. The demo video voice is generated locally with the Kokoro-82M text-to-speech model (voice `af_heart`). No API keys are needed or committed.
- Example data: the billing-migration chain in the video is an example from seed data. The MCP scene is a terminal layout of real, live calls to the deployed app on a test project (CHK): ask, the app names the blocker, the blocker is moved to Done in Jira, ask again. It is not a screen capture. The Jira page in the video is a screenshot of the test site, not a screen recording.
- Data: Flow Doctor stores no Jira data; the app has no external egress. An MCP client you connect receives the tool results you request and applies its own policy (PRIVACY.md).

## Screenshots to upload
Take these on the redeployed app, on a project with blockers: the Health tab, the Flow and forecast tab, the Stand-up tab, the Blocker map, and an MCP client showing the `project-health` call. `docs/video/assets/flow-health-ft.png` comes from an older build and no longer matches the page, so do not upload it.
