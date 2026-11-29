# OWNER STEPS - production, sharing link, second-site test
AI assistant does NOT run these (production deploy and install need your login). Node 24 first: `export PATH=/opt/homebrew/opt/node@24/bin:$PATH`.

## 1. Deploy to production
```
cd ~/Desktop/Others/Kaggle/codegeist-2026.nosync/flow-doctor
npm install && npm test && forge lint
forge deploy -e production
```
Expect "Deployed". Do NOT run `forge install` for production on your own dev site unless you want to test there too (optional: `forge install -e production --site jaimejarauta.atlassian.net --product jira`, then it would show next to the dev copy).
If deploy complains about `app.rovo`, update the CLI (`npm i -g @forge/cli@latest`) and retry. Only if it still fails, comment out the `rovo:` block under `app:` in manifest.yml, redeploy, and tell AI assistant (it is required from 2027-01-05).

## 2. Turn on distribution (Sharing) and get the install link
1. Open https://developer.atlassian.com/console/myapps/ and click **Flow Doctor** (app id 960de0e0-becc-43c4-801a-72033cda534f).
2. Left menu **Distribution** -> button **Edit**.
3. Set Distribution controls to **Sharing** and select the product **Jira**. Fill the required fields: vendor/contact (your name and email), Privacy policy URL `https://github.com/jaimejarauta/flow-doctor/blob/main/PRIVACY.md` (check the file is in the public repo first), data handling answers (app stores no data, no egress). Click **Save changes**.
4. Back on **Distribution**, under "Share your app" click **Copy link** (shown only for the production environment). Keep it; this is the judge install link. Docs: https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app
5. Do not also submit the app to the Marketplace before judging (it can invalidate the sharing link).

## 3. Test on a second free Atlassian site
1. Create a new free site with a different Atlassian account or a new site name: https://www.atlassian.com/software/jira/free (button **Get it free**). Use a fresh browser profile or private window.
2. Open the copied link while signed in as a site admin of the second site (installing needs site admin), choose the new site and product **Jira**, click **Get app** / **Install**, accept the permission prompt (read:jira-work).
3. Create a project (Jira > Projects > **Create project** > Scrum), add ~5 issues, link two with "is blocked by".
4. Open the project and click the **Flow health** tab in the horizontal project tabs (under "More" if hidden): the panel renders.
5. Enable MCP: https://admin.atlassian.com -> **Apps** -> **Connected apps** (or Apps > Sites > the site > Connected apps) -> **Flow Doctor** -> enable the tools.
6. Add the MCP client: `AI assistant mcp add --transport http flow-doctor https://mcp.atlassian.com/forge/960de0e0-becc-43c4-801a-72033cda534f` then `/mcp` -> authorize with a normal (non-admin) user, selecting the SECOND site in the consent screen -> ask "Give me a health check of <PROJECT KEY, e.g. TEST> and tell me what to unblock first." (a project key, not an issue key), then "Why is <issue key> blocked?" Confirm the 6 tools respond.
7. Report back to AI assistant: link installed OK or not, any error text (no tokens), whether the MCP URL differs from the dev one.

## 4. Before recording
`node flow-doctor/scripts/age-demo.mjs` (once per day until recording). Then follow docs/VIDEO_SCRIPT.md.
