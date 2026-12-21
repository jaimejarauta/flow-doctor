# Flow Doctor: privacy policy

Last updated: 4 December 2026

Flow Doctor is a Forge app. It runs on Atlassian's Forge platform.

- **What it reads.** For the projects you ask about: issue keys, summaries, descriptions (only to find issues that mention each other without a link), statuses, assignee display names, creation and status-change times, issue-link changes, resolution dates and blocker links. It reads them through the Jira REST API with the `read:jira-work` scope, as the signed-in user. It sees only what that user can already see.
- **Blockers in other projects.** If an issue is linked to a blocker in another project that the user can see, Flow Doctor reads that blocker too. It returns the blocker's key, summary, status and assignee display name.
- **What it returns.** Tool results contain these fields, for example issue keys with summaries and assignee names in the action list.
- **What it stores.** Nothing. It keeps no copy of your issues, accounts or results. Each request is computed, returned and discarded.
- **What it sends elsewhere.** Flow Doctor makes no external network requests and calls no language model. Connected MCP clients receive the requested tool results and handle them under their own policies. Results can include summaries and assignee display names for accessible cross-project blockers, and restricted issue keys already present on readable Jira links.
- **MCP clients.** If you connect an MCP client, such as Rovo or another client, it receives the results of the tools it calls: issue keys, summaries, owners and ages. Its own policy applies from there. Descriptions are read to find links but are not returned.
- **Writes.** None. The app is read-only.

Contact and support: open an issue at https://github.com/jaimejarauta/flow-doctor/issues
