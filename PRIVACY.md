# Flow Doctor: privacy policy

Last updated: 4 December 2026

Flow Doctor is a Forge app. It runs on Atlassian's Forge platform.

- **What it reads and returns:** for the projects you ask about, issue keys, summaries, statuses, assignee display names, creation and status-change timestamps, resolution dates and blocker links. If an issue is linked to a blocker in another project that the signed-in user can see, that blocker is read too, and its key, summary, status and assignee display name are returned. Tool results contain these fields (for example issue keys with summaries and assignee names in the action list). It reads them through the Jira REST API with the `read:jira-work` scope, acting as the signed-in user. It only sees what that user can already see.
- **What it stores:** nothing. It keeps no copy of your issues, accounts or results. Each request is computed and returned, then discarded.
- **What it sends elsewhere:** nothing from the app itself. It has no external egress and calls no LLM; all processing happens inside Atlassian's Forge runtime. The one exception is the MCP path you choose to use: the tool results go back to the MCP client that asked (Rovo, or any client you connect), and that client's own policy applies from there.
- **Writes:** none. The app is read-only.
- **AI clients:** when you connect an MCP client (for example via Rovo MCP), that client receives the tool results you request. How the client handles them is governed by that client's own policy.

Contact and support: open an issue at https://github.com/jaimejarauta/flow-doctor/issues
