# Devpost paste blocks

Source of truth: docs/DEVPOST_SUBMISSION.md (copied verbatim). Paste each block into the field named by its heading, replacing the old text.

## Tagline

Flow Doctor shows a Jira team, and its coding agents, which blocked issue to clear first, and who owns it now.

## Project description (first paragraph, above "Inspiration")

Two tickets are waiting on one unassigned task. Here's the task to pick up first: "Fix CHK-2 today. It frees 2 issues. Nobody owns it."

## Project description: "What it does" section (replace everything under that heading)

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

## Testing instructions for judges: step 5 (replace the whole step, including its sub-items)

5. Optional: use the tools from an AI assistant. The page needs none of this, and `rovo:mcp` is in preview. Steps 1 to 3 below set it up. Then run these two checks.
   - Agent tool: ask it to call `next-issue-for-agent` on KEY. Expected pick: KEY-2 "Approve the security review", because nobody owns it. It skips KEY-1 "Ship the checkout redesign", the oldest unowned ticket, which is itself blocked (`insteadOf`). It frees KEY-1 and KEY-3. KEY-2 is an approval, so a good agent hands it to a person. Our saved response on the CHK test project is `docs/video/assets/mcp-chk-next.json`. The new response fields (`state`, `conditionalFrees`, `prerequisites`) go live after the next deploy to production.
   - Health tool: ask "Give me a health check of KEY and tell me what to unblock first." The answer's `today` list holds the same action.
   1. A site admin opens Atlassian Administration, then Apps, Sites, your site, Connected apps, Flow Doctor, and turns on each tool.
   2. Each user opens Flow health once, to give the app consent (id.atlassian.com/manage-profile/apps). Without it, calls from an assistant can fail.
   3. Connect Rovo Studio, or an MCP client with the command and address in the README ("Use it from an AI assistant"). Sign in through the browser and pick the same site.

## Third party / AI tools statement: Data bullet

- **Data:** Flow Doctor runs in Forge and stores no Jira data. Connected assistants receive the results they request and apply their own policy (PRIVACY.md).

## Check

- Step 5 still says the new response fields "go live after the next deploy to production". Production is now 2.18.0 (fix 6bac881), so that sentence is out of date. Drop it in DEVPOST_SUBMISSION.md before pasting.
- Step 5 agent check expects KEY-2 to be picked and "frees KEY-1 and KEY-3": matches `nextIssue` in src/service.js (frees alone, `insteadOf` = oldest unowned ticket, here KEY-1 which is itself blocked).
- If the new video opening replaces v13's MCP scene, the video line and the "Example data" bullet (MCP scene drawn as cards from a project-health call) no longer match. Not part of this paste.
- The top paragraph and the "What it does" example use CHK-2 (the test project); the judge steps use KEY. Intentional, not drift.
