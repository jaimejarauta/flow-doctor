# Devpost submission fields

**Project name:** Flow Doctor

**Tagline:** Flow Doctor finds the one blocker to clear first, such as a security review that holds up two issues, and names who to ask.

**Category:** Apps for Software Teams (issue triage)

**Bonus category:** Best app with Atlassian MCP (`rovo:mcp`, with open-source `skill.md`)

**Video (public YouTube, under 5 min):** https://youtu.be/y8Y4bL26eZE (animated explainer, the real Flow health page, and a real `project-health` result from our test project)

**Install link (Forge "start sharing your app"):** [INSTALL_LINK]

**Code repository:** https://github.com/jaimejarauta/flow-doctor (public, MIT)

**Built with:** forge, rovo-mcp, atlassian-mcp, jira-rest-api, javascript, node.js, ui-kit

## Project description

### Inspiration
A stand-up ends with one question. Three tickets are marked blocked, so which do we clear first?

Jira shows each ticket. It does not show that two of them wait on the same security review, which nobody owns. Dashboards count blocked issues. They do not name the one to clear.


### What it does
Fix D-6 today. It frees 2 issues. Nobody owns it. In our scenario, clearing it brings the delivery date about a week closer.

That is the kind of answer Flow Doctor gives: what to clear, who to ask, and what moves next. Assigning an owner is only the first step, because the blocker still has to be cleared. A root blocker is an open issue that others wait on. It "frees" an issue when it is that issue's last open blocker.

It is built for AI assistants. It runs as the user inside Atlassian, with no API tokens. The app sends nothing outside Atlassian, and an MCP client receives only the results it asks for. Seven read-only tools run on the Atlassian MCP server, for Rovo and any MCP client. The same data also appears on a **Flow health** project page in Jira, in two tabs: Health, and Flow and forecast.

The main tool, `project-health`, returns up to three actions for today. Each names an issue, its owner, the issues it frees, and a scenario for how many days sooner the delivery date comes if it is cleared. It also says how long the blocker has held up work, in issue-days. It returns stuck issues, possible duplicates, issues that mention each other without a link, and a health score from 0 to 100.

See the whole blocker web at a glance. The **Blocker map** page draws the issues that have blocker links, up to 150, as circles. Bigger circles free more issues, loops show in red, and hovering the top root lights up everything it would free. (Custom UI, bundled locally, no external calls.)

`standup-brief` gives the same view for a spoken stand-up. It adds what became blocked or unblocked in the last 24 hours, in short sentences.

Five narrower tools cover the rest: `trace-blockers`, `find-stuck-issues`, `find-similar-issues`, `flow-metrics` (cycle time, waiting time, where work piles up) and `forecast-delivery` (delivery dates simulated from past weekly throughput).

### How we built it
Flow Doctor is a Forge app with one read-only scope. Every call runs as the signed-in user, so Jira permissions apply.

The blocker walk and the ranking run inside the Forge function, so the model gets a short answer instead of raw issues. Root blockers are ranked by issues freed, then by issues further down the chain, then by idle time.

The health score is 100 minus a penalty for each share of stuck, blocked and duplicate issues. It is a heuristic, and the breakdown shows what cost the points.

The tests run offline, without a Jira site.

The delivery scenario is simple. We run the seeded forecast twice. In one run the freed issues join the work queue now. In the other they join after the blocker has been stuck about as long again as it already has. Both runs assume all other open work is ready to start. The gap is the scenario's answer, and the app gives none when the open or finished search was cut. It is often 0, because a team with plenty of other work loses nothing while it waits.


### Meeting the technical requirement
The app is a Forge app with a `rovo:mcp` module, its actions, and a Jira project page. It reads Jira through REST v3. We built it on Forge after 2026-10-27.


### Bonus: Best app with Atlassian MCP
The same read-only logic powers the Jira page and the assistant tools. One code path gives both the same answer.

`skill.md` is an open-source skill for other agents. It maps questions to tools, gives five playbooks, and says what an agent must tell the user when data is missing or partial.


### How it differs
Many tools draw blocker chains, and many forecast delivery. We join the two, as a short to-do list rather than a dashboard: one root blocker, its owner, and what clearing it does to the delivery date.


### Challenges
Issues created through the REST API have no status history, so a daily script moves demo issues forward to build some.

An early version called an issue with no history "28 days stuck". Now such an issue has no age and is left out of the stuck count.


### What's next
Write actions behind confirmation, such as assigning an owner. We did not build them because we could not verify how `rovo:mcp` confirms writes. After that, a per-site list of waiting statuses.


### Limits
- Read-only.
- `rovo:mcp` is in preview. A site admin must turn the tools on, each user needs an app consent entry (step 5 below), and the tools are served at `mcp.atlassian.com/forge/<app-id>`.
- The manifest has the `app.rovo` metadata Atlassian requires from 2027-01-05. The latest Forge CLI does not know that key yet, so its schema check flags it. `forge lint` passes.
- Each search reads at most 500 issues. Finished work covers the last 84 days.
- Blockers are links of type Blocks, or any type labelled "is blocked by". Other custom link types are not detected.
- Ranking follows blocker chains within a fixed read budget. Issues behind a blocker we already read cost nothing, and the page says when a chain was not followed to the end.
- Blockers the user cannot see are reported as unverified, not counted as blocking.
- Duplicate detection compares words, not meaning.
- The delivery impact is a scenario from a simple model that assumes all other open work is ready. It is often 0, and it is missing for a project with no finished issues.
- Missing links are found only by key mentions in fetched open issues.
- A new project has no history. Stuck counts and forecasts stay thin until issues age and resolve.
- Each call stops after 20 seconds and returns what it has, marked partial.

## Testing instructions for judges
1. Install with [INSTALL_LINK] on a Jira Cloud site where you can install apps. Nothing needs building.
2. Create a project (we write KEY) with three issues and link them with Jira's standard link type, on the issue that waits (Link issue, "is blocked by"): KEY-1 "Ship the checkout redesign" is blocked by KEY-2; KEY-2 "Approve the security review" has no link; KEY-3 "Write the data migration plan" is blocked by KEY-2. Leave the assignee empty.
3. Open the project, choose **Flow health** in the project tabs (new Jira navigation: click **+** at the end of the tabs, then **Flow health**).
4. Expected on the Health tab: the headline "Clear KEY-2 first", the line "Nobody owns it." (or the assignee's name if Jira auto-assigns), and "Clearing it frees KEY-1, KEY-3"; score 80 / 100. The Flow and forecast tab says "No usable cycle-time sample yet", which is correct for a new project. Optional: move KEY-2 to Done, then refresh (refresh again if the old result shows). The blocked count drops to 0 and the score to 100.
   Blocker map check: open **Blocker map** from the Apps menu in Jira's top bar and choose KEY. The headline reads "Clear KEY-2 first. It frees 2 issues." and KEY-2 is the ringed square. Hover it and KEY-1 and KEY-3 light up.
5. Agents (optional: the page needs none of this, and `rovo:mcp` is in preview). A site admin opens Atlassian Administration, Apps, Sites, your site, Connected apps, Flow Doctor, and turns on each tool. Each user must also have an app consent entry in their Connected apps (id.atlassian.com/manage-profile/apps); without it, calls from a client can fail, so open Flow health once as that user first. Custom agents in Rovo Studio and compatible external MCP clients can then use them. For an external client, run `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f`, then `/mcp`, authorize in the browser (select the same site you enabled the tools on), and ask "Give me a health check of KEY and tell me what to unblock first." The `today` list holds the same action.
6. Empty states: with no blocked issues the page says "Nothing to unblock"; with blocked issues that wait on each other in a loop it says "No single blocker to clear"; with issues that wait only on hidden blockers it says "Blocked by issues you can't see". Forecasts need Done issues from the last 84 days.

## Third party / AI tools statement
- Third party: four direct Forge packages (`@forge/api`, `@forge/bridge`, `@forge/react`, `@forge/resolver`). React comes in through UI Kit's dependency tree (`@forge/react`) and is not a direct dependency. No other runtime dependencies. No external services or LLM calls at runtime.
- AI tools: AI coding assistants helped write the code and docs under our direction. The demo video voice is generated locally with the Kokoro-82M text-to-speech model (voice `af_heart`). No API keys are needed or committed.
- Example data: the example action (D-6) and the billing-migration chain in the video come from seed data with made-up owners and ages. The `project-health` result in the video is real: raw output of the deployed app on our test project, trimmed to the fields shown.
- Data: Flow Doctor stores no Jira data; the app has no external egress. An MCP client you connect receives the tool results you request and applies its own policy (PRIVACY.md).

## Screenshots to upload
Flow health page, Health tab (score, root-blocker table, stuck list): `docs/video/assets/flow-health-ft.png`. Add the Flow and forecast tab and an MCP client showing the `project-health` call only once captured; the repo has just the Health image.
