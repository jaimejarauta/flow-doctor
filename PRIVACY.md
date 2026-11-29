# Flow Doctor: privacy policy

Last updated: 29 November 2026

Flow Doctor is a Forge app that runs on Atlassian's infrastructure ("Runs on Atlassian").

- **What it reads:** Jira issues, their status history (changelog) and issue links in the projects you ask about, through the Jira REST API with the `read:jira-work` scope, acting as the signed-in user. It only sees what that user can already see.
- **What it stores:** nothing. It keeps no copy of your issues, accounts or results. Each request is computed and returned, then discarded.
- **What it sends elsewhere:** nothing. It has no external egress; all processing happens inside Atlassian's Forge runtime.
- **Writes:** none. The app is read-only.
- **AI clients:** when you connect an MCP client (for example via Rovo MCP), that client receives the tool results you request. How the client handles them is governed by that client's own policy.

Contact and support: open an issue at https://github.com/jaimejarauta/flow-doctor/issues
