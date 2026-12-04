# Flow Doctor: privacy policy

Last updated: 4 December 2026

Flow Doctor is a Forge app. It runs on Atlassian's Forge platform.

- **What it reads.** For the projects you ask about: issue keys, summaries, statuses, assignee display names, creation and status-change times, resolution dates and blocker links. It reads them through the Jira REST API with the `read:jira-work` scope, as the signed-in user. It sees only what that user can already see.
- **Blockers in other projects.** If an issue is linked to a blocker in another project that the user can see, Flow Doctor reads that blocker too. It returns the blocker's key, summary, status and assignee display name.
- **What it returns.** Tool results contain these fields, for example issue keys with summaries and assignee names in the action list.
- **What it stores.** Nothing. It keeps no copy of your issues, accounts or results. Each request is computed, returned and discarded.
- **What it sends elsewhere.** Nothing from the app itself. It has no external egress and calls no language model. All processing happens inside Atlassian's Forge runtime.
- **MCP clients.** If you connect an MCP client, such as Rovo or another client, the tool results go to that client. Its own policy applies from there.
- **Writes.** None. The app is read-only.

Contact and support: open an issue at https://github.com/jaimejarauta/flow-doctor/issues
