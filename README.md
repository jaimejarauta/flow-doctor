# Flow Doctor

Two tickets are waiting on one unassigned task. Here's the task to pick up first: "Clear CHK-2 first. Nobody owns it. Clearing it frees CHK-1, CHK-3."

Coding agents now pick up Jira tickets on their own. They often take the oldest ticket, or the top of the backlog. Meanwhile one review that nobody owns holds up other tickets, and no agent ever looks at it.

Flow Doctor shows a Jira team, and the coding agents working for it, which blocked issue to clear first. It shows who owns it now, or that nobody does.
It is built for team leads, scrum masters and developers who run a daily stand-up, and for the AI assistants and coding agents that help them.

We replayed 12 years of public Apache Jira history as a historical proxy of the Health ranking. In a matched comparison (same number of tickets), its pick would have ended about 1.36 times as many issue-days of waiting as clearing the oldest root blockers first. It was worse on two of seven projects. [How we checked](#does-the-pick-help-we-replayed-apaches-jira).

- Demo video (2:17): https://youtu.be/RKLHRraDBEs
- Install: use the install link in the Devpost entry. You build nothing.
- Repository: https://github.com/jaimejarauta/flow-doctor

Built on Atlassian Forge for Codegeist 2026. It only reads Jira. It runs in Forge and stores no Jira data. Connected assistants receive the results they request.

```mermaid
flowchart LR
    J[Jira issues and their<br>'is blocked by' links] --> F[Flow Doctor]
    F --> P[Flow health page in Jira]
    F --> M[Blocker map page]
    F --> A[AI assistants and coding agents, through MCP]
```

![The Health tab: "Clear CHK-2 first. Nobody owns it. Clearing it frees CHK-1, CHK-3."](docs/shots/01-health.png)

## A few words first

- **Issue:** one piece of work in Jira, such as a task or a bug. Each has a key, like `CHK-2`.
- **Blocker:** an issue that another issue waits on. In Jira you record it with the link "is blocked by".
- **Root blocker:** a blocker that waits on nothing open itself. Chains of blockers end at one.
- **Frees:** a blocker frees an issue when it is the last open thing that issue waits on.
- **Stuck:** started work that has sat in the same status longer than a limit you pick (7 days by default).
- **MCP:** a standard way for AI assistants to use tools. Rovo is Atlassian's AI assistant.

## What it answers

The examples below come from a three-issue test project, `CHK`. Two issues wait on a security review, `CHK-2`, and nobody owns it.

1. **What do we unblock today?** (Health tab)
   - You see one action at the top: "Clear CHK-2 first. Nobody owns it. Clearing it frees CHK-1, CHK-3."
   - Below it: a table of root blockers, biggest first, with owners. Then the stuck issues, possible duplicates and a health score from 0 to 100. This project scores 80, because two of its three issues are blocked.
   - Use it to start the day knowing which issue to clear and who to ask.
2. **When will the open work be done?** (Flow and forecast tab)
   - You see how long work usually takes, the statuses where it waits, and the open work that is getting old.
   - You also see delivery dates. Flow Doctor replays the team's past weeks many times and gives the dates by which 50%, 85% and 95% of the simulated runs finished. In past Apache checks those dates held in 62%, 77% and 83% of cases.
   - On a new project with no finished work, the tab says so instead of guessing.
   - It lets you give a delivery date based on how the team has actually worked.
3. **What do I say at stand-up?** (Stand-up tab)
   - You see a few short sentences to read out: "Fix CHK-2 today. It frees 2 issues. Nobody owns it." Then "CHK-1 became blocked by CHK-2 in the last 24 hours."
   - The daily meeting can run from that one short list.
4. **How does everything connect?** (Blocker map page, in Jira's Apps menu)
   - You see a picture of up to 150 linked issues. The root blocker to clear first is a ringed square. Point at it to light up the issues it frees.
   - It shows the team why one issue holds up the others.
5. **Can my AI assistant answer the same questions?** (MCP tools, for Rovo and other MCP clients)
   - Eight read-only tools give the same answers. Ask "Give me a health check of CHK and tell me what to unblock first", and the assistant gets the same action as the page.
   - The tools work out the answer inside Atlassian's cloud, so the assistant reads a short answer, not hundreds of raw issues.
   - `skill.md` tells any assistant which tool to call and what to say when data is missing.
   - You can ask your assistant what to unblock, without opening Jira.
6. **Which ticket should my coding agent take?** (MCP tool `next-issue-for-agent`)
   - Before a coding agent starts work, it asks Flow Doctor for a ticket. It gets a recommendation: the root blocker that nobody owned when we read it and that is the highest-ranked unowned root blocker, with the reason. On `CHK` the answer is `CHK-2`: "It waits on nothing open, and nobody owns it. Clearing it frees CHK-1, CHK-3." That ticket is a security review, so the agent hands it to a person instead of doing it.
   - The answer keeps what the ticket frees alone apart from what it frees only after other tickets are cleared, and names those tickets and their owners.
   - If Flow Doctor finds a dependency loop, cannot read a blocker, or its search was cut, it says so and tells the agent to ask a person. It only says "nothing is blocked" when it could read everything.
   - The answer also names the ticket an agent going by age would take. On `CHK` that is `CHK-1`, which cannot move until `CHK-2` is done.
   - Blockers a person owns are never handed out. They come back in a separate list, so the agent can tell the team.
   - Flow Doctor does not reserve tickets. The agent checks in Jira that the ticket is still unassigned right before it starts, and assigns it first.
   - Your agents work on what unblocks the team, not on what is oldest.

## What it adds to existing tools

Other Jira apps already draw blocker maps or find the longest chain. Flow Doctor adds the decision: it ranks every root blocker by how much work clearing it frees, flags the ones nobody owns, and gives the same pick to the team (Flow health, Stand-up) and to AI coding agents through MCP (`next-issue-for-agent`).

## Does the pick help? We replayed Apache's Jira

Apache's Jira is public. We read the blocker links and finish dates of 7 large projects: Kafka, Hadoop, Hive, Spark, HBase, Flink and Cassandra. For the first day of every month from 2014 to 2025 (988 project snapshots), we rebuilt each project as it was that day and ran Flow Doctor's ranking on it. We compared its pick with a simple rule: "clear the oldest open blocker first".

- **Issue-day:** one issue waiting for one day. For each issue a pick frees, we count the days it really went on waiting on that blocker afterwards, at most a year per issue.
- **Result:** the replay is a historical proxy of the Health ranking (assignees were blanked, so it does not test the agent's ownership filter). Against the same number of oldest root blockers per snapshot, Flow Doctor's pick would have ended about 572,000 issue-days of waiting against 420,000 (about 1.36 times, `matchedRatio` in `docs/backtest-apache.json`). Against one oldest blocker it is 1.5 times, but that compares up to six tickets with one.
- In the matched comparison it did much better on Hive and Hadoop, better on Spark, about the same on Kafka, slightly worse on Flink and HBase, and worse on Cassandra. It is not a win everywhere.
- **Forecast check:** across 1,035 project snapshots, actual completions met the simulated 50%, 85% and 95% dates in 62%, 77% and 83% of checks.
- **Limits:** a link shows that one issue waits on another, not that it caused the delay. A blocker that stays open is counted again each month. Links to other projects are left out.

To check the published numbers, use [docs/backtest-apache.json](docs/backtest-apache.json): every snapshot's picks and waiting days are in it, and the totals and `matchedRatio` in `summary` add up from those rows. To replay from scratch: `node scripts/backtest-apache.mjs` in `flow-doctor`. It reads Apache's public Jira without a login, one request a second, about 8 minutes the first time, and keeps the answers on disk (not in Git). A fresh replay reads today's Jira and runs up to today's date, so its numbers will differ a little from the published ones. The method is in [docs/REFERENCE.md](docs/REFERENCE.md#apache-backtest).

Many tools draw blocker chains, and many forecast delivery. Flow Doctor joins the two: it picks one root blocker, names its owner, and says what clearing it changes. It also hands that pick to coding agents, so they stop taking the oldest ticket.

## Install and first run (judges)

You need a Jira Cloud site where you can install apps.

1. Install the app with the install link in the Devpost entry.
2. Open a project and choose **Flow health** in the project tabs. In new Jira navigation, click **+** at the end of the tabs, then **Flow health**.

### Two-minute check on a new project

Create a project (any key; we write `KEY`) and three issues. Link them on the issue that waits: **Link issue**, then "is blocked by".

| Issue | Summary | Link |
|---|---|---|
| KEY-1 | Ship the checkout redesign | is blocked by KEY-2 |
| KEY-2 | Approve the security review | none |
| KEY-3 | Write the data migration plan | is blocked by KEY-2 |

Leave the assignee empty. Open **Flow health**. You should see:

- **Health tab:** the headline "Clear KEY-2 first", the line "Nobody owns it." and "Clearing it frees KEY-1, KEY-3." If Jira assigns new issues automatically, you see the assignee's name instead ("<name> owns it.").
- **Score:** "Health 80 of 100". The score starts at 100 and loses 20 for blocked work. Nothing is stuck yet, because the issues are new.
- **Flow and forecast tab:** "No finished work to measure yet". That is correct for a new project.
- **Stand-up tab:** the first line "Fix KEY-2 today. It frees 2 issues. Nobody owns it."
- **Blocker map** (Apps menu, then choose KEY): "Clear KEY-2 first. It frees 2 issues. Nobody owns it." Point at the ringed square, and KEY-1 and KEY-3 light up.

Then move KEY-2 to Done and refresh. The Health tab says "Nothing to unblock", and the score is 100.

`flow-doctor/fixtures/first-run.json` holds this example, and `npm test` checks the expected values. A new project has no history yet, so stuck lists and forecasts stay empty until issues age and get done. [docs/demo-data.md](docs/demo-data.md) shows how to build history for a test.

### Use it from an AI assistant (optional)

The page needs none of this. Atlassian's MCP support for apps (`rovo:mcp`) is in preview.

1. A site admin opens Atlassian Administration, then **Apps**, **Sites**, your site, **Connected apps**, **Flow Doctor**, and turns on each tool. They are off until then.
2. Each user opens **Flow health** once. This gives Atlassian the user's consent for the app (see https://id.atlassian.com/manage-profile/apps). Without it, calls from an assistant can fail.
3. Custom agents in Rovo Studio can now use the tools. For another MCP client, add the server URL `https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f` to its MCP server settings (HTTP transport). In a JSON config this is usually `{"mcpServers": {"flow-doctor": {"type": "http", "url": "https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f"}}}`; the exact keys vary by client.
4. Sign in through the browser when the client asks, and pick the site where you turned the tools on.
5. Ask: "Give me a health check of KEY and tell me what to unblock first."

## How it works

- Flow Doctor reads the project's open issues, their status history and their "is blocked by" links, as the signed-in user. Jira permissions apply.
- It follows each chain of links to its root blocker. It ranks root blockers by how many issues they free.
- The top one becomes today's action, with its owner.
- The same code serves the Jira page, the Blocker map and the MCP tools, so they all give the same answer.

The tools, the ranking, the score and the flow numbers are explained in [docs/REFERENCE.md](docs/REFERENCE.md).

## Limits

- **It only reads.** It cannot assign an owner or move an issue for you.
- **It only sees "is blocked by" links.** Other link types, such as "depends on", are not followed.
- **It reads up to 500 open issues per search,** and finished work from the last 12 weeks. When a search is cut, the page says so.
- **It cannot see what you cannot see.** Blockers hidden by permissions are reported as unchecked, not counted.
- **New projects show little.** Stuck lists and forecasts need history: issues that have aged and been finished.
- **Duplicates are found by shared words,** not meaning. A person confirms them.

The full list is in [docs/LIMITS.md](docs/LIMITS.md).

## Privacy and licence

Flow Doctor reads Jira data inside Atlassian's cloud and stores none of it. An MCP client you connect receives the results you ask for. Details: [PRIVACY.md](PRIVACY.md). MIT licence.

This project was written with AI coding assistants. The demo video voice is generated locally with the Kokoro-82M text-to-speech model.
