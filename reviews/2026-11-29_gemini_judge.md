### Verdict at a Glance

**Stage One (Pass/Fail): FAIL (as submitted today).**
The app is unregistered (`app.id` is commented out), has never been deployed or rendered against a live Jira site, has a **guaranteed HTTP 400 crash** in `src/service.js` on two of its main tools (`find-stuck-issues` and `project-health`), and ships an empty `DEMO_SCRIPT.md` with no verified UI or install link. If this lands in a judge's queue as-is, it does not make it past Stage One.

Underneath the untested wiring, there *is* a genuinely decent MCP-first core—especially `flow-metrics` and the seeded Monte Carlo `forecast-delivery`—so the gap between "instant reject" and "credible MCP bonus contender" is mostly ~12–16 hours of focused engineering and live verification.

---

### Official Criterion Scores (1–10, graded strictly on what exists right now)

| Criterion (Equal Weight) | Score | One-Line Judge Justification |
|---|---:|---|
| **Technological Implementation** *(tie-breaker)* | **4 / 10** | Clean pure-logic separation and unit tests, but fatally undermined by an untested live integration containing a guaranteed `route` URL-encoding 400 bug, N+1 sequential Jira calls, silent 100-issue truncation that corrupts forecasts, and multiple logic bugs in `flow.js`/`core.js`. |
| **Design** | **3 / 10** | Reads like a CLI/API proof of concept with an unrendered UI Kit page written from memory, broken empty-state UX on fresh sites, and a contradiction between the README and video plan over what the Jira page even displays. |
| **Potential Impact** | **6 / 10** | Solves a real engineering-team pain point with enterprise-friendly least-privilege (`asUser` + `read:jira-work`), but caps at 100 issues, misses non-Jira bottlenecks (PRs/deploys), and relies on toy title-only duplicate matching. |
| **Innovation / Idea** | **5 / 10** | Question-shaped MCP tools + `skill.md` + changelog Monte Carlo forecasting are smart, but "AI Jira stand-up / stuck issues / duplicates" is the single most overcrowded Codegeist cliché and the analytics depth is currently buried behind generic framing. |
| **Presentation** | **4 / 10** | Tight, honest Devpost copy and a sensible 4-minute shot list, dragged down by an empty `DEMO_SCRIPT.md`, stale inaccuracies (`action (x4)` vs. 6), no recorded video, and a demo script that depends on multi-week backdated data your seeder cannot produce. |

*(Composite as-is: **4.4 / 10**. Ceiling after fixing bugs, deploying live, upgrading the UI, and nailing the video: **~7.5 / 10**.)*

---

### Prize Odds Estimate

With **5,976 registered participants** (typically yielding ~300–600 valid submissions), **Software Teams** is by far the most crowded category (~150–300 competing apps for 3 spots). **Best app with Atlassian MCP** has **6 winners** ($1,500 each) and a much smaller pool because `rovo:mcp` is Preview with real admin/OAuth friction.

| Target | Odds As-Is | Odds After Top-5 Fixes + Live Polish | Reality Check |
|---|---:|---:|---|
| **Software Teams Top 3** ($5k–$15k) | **< 1%** | **3% – 8%** | Brutal category. Grand-prize winners typically combine cross-product signals (Jira + Bitbucket/PRs/Confluence), polished interactive UI, and unambiguous "wow" workflows. A read-only, 300-LOC Jira-only analytics app is an underdog for Top 3. |
| **Best app with Atlassian MCP** (6 × $1,500) | **< 1%** | **25% – 40%** | **Your real win condition.** Six slots, preview-API attrition knocks out half the field, and your MCP-first framing (question-shaped analytical tools + `asUser` + `skill.md` + `app.rovo`) is squarely on-brief *if* it installs and works cleanly on Jan 5. |

---

### Disqualification & Judge Install-Test Blockers

#### Guaranteed Crashes / Broken Behavior
1. **Fatal `route` URL-encoding bug (`src/service.js:12, 16, 32`)**:
   ```js
   const search = (jql, extra = '') =>
     jira(route`/rest/api/3/search/jql?jql=${jql}&fields=${FIELDS}&maxResults=100${extra}`);
   ```
   Forge's `route` template tag percent-encodes every `${...}` interpolation. Passing `extra = '&expand=changelog'` turns the query string into `maxResults=100%26expand%3Dchangelog` → **Jira HTTP 400 Bad Request**. Both `find-stuck-issues` and `project-health` (and therefore the Jira `Flow health` page) will crash immediately on first call.
2. **Unregistered / Never-Deployed App (`manifest.yml`)**: `app.id` is commented out, `forge lint` has never run, and `/rest/api/3/search/jql` has never been tested live. No Forge sharing/install link exists yet.
3. **Unrendered UI Kit Frontend (`src/frontend/index.jsx`)**: Missing from this packet and explicitly admitted in `VERIFIED_FACTS.md` to have been *"coded from memory vs @forge/react 12.6.0"* without ever rendering. High probability of a blank/crashing Jira project page on install.
4. **January 5, 2027 `app.rovo` Enforcement Cliff**: Judging starts **2027-01-05 13:00 PT**, the exact date `app.rovo` becomes mandatory for `rovo:mcp`. Your current offline validator (`@forge/manifest` 13.9.1 / CLI 16.0.0) flags `app.rovo` as unknown. If you delete `app.rovo` to make an old CLI deploy, your app risks breaking on judging day 1; you must verify deployment on a CLI/runtime version that accepts `app.rovo`.
5. **Cross-Project Permission Crash (`src/core.js:40` + `src/service.js:7-10`)**: Video Shot 7 promises *"Second user with less access sees less."* If an issue in `DEMO` is blocked by an issue in a restricted project, `getIssue(k)` returns HTTP 403/404, throws in `jira()`, and **crashes `trace-blockers` and `project-health` completely** instead of gracefully omitting/redacting the restricted issue.

#### Judge Install-Test & "Function as Depicted in the Video" Traps
6. **Fresh Judge Site = Empty / Error Responses**:
   - `find-stuck-issues` defaults to `days = 7` → returns `[]` on a judge's new test site.
   - `forecast-delivery` returns an error (`"No resolved issues in the history window: cannot forecast"`) if the judge has no Done issues.
   - `flow-metrics` returns `null` percentiles and `[]` aging alerts.
   - `README.md` still has `<APP_UUID>` as a placeholder—if the real UUID isn't pasted into the Devpost setup instructions (and ideally shown in the Jira UI), judges cannot connect their MCP client.
7. **The Backdating Paradox in Your Video Script**: `VERIFIED_FACTS.md` admits seeded issues cannot be backdated, yet Video Shot 3 asks *"What's stuck in DEMO for over a week?"* and Shot 6b demos *"12 weeks of throughput"* on `DEMO`. If you demo live on a freshly seeded Jira site, every issue has `days = 0` and all throughput piles into Week 0 (weeks 1–11 = `0`). Judges notice faked/inconsistent demo environments immediately.
8. **README vs. Video Feature Mismatch**: `SUBMISSION.md` Shot 6b claims to show Monte Carlo forecasts and flow metrics in the `Flow health` Jira panel, while `README.md` says the panel only renders `project-health`. Shipping less in the installed app than shown in the video directly violates *"function as depicted in the video."*
9. **Stale Submission Text & Missing Files**:
   - `SUBMISSION.md` says `action (x4)` when `manifest.yml` defines **6** actions.
   - `app.rovo.description` omits flow metrics and delivery forecasting.
   - `DEMO_SCRIPT.md` is empty; `skill.md` (central to your MCP bonus claim) is not verified here.
   - `src/flow.js:4` has a stray `// ponytail:` comment (sloppy if a judge reads the repo).
10. **Rule / Disqualification Watch-Items**:
    - **Third-party trademarks in video**: Rules ban third-party trademarks. Shot 3 features Claude Code and mentions Cursor—keep the video focused on terminal text / Jira UI and avoid splashing Anthropic/Cursor marketing logos.
    - **Atlassian Cloud Developer License**: Explicitly required to enter; still unconfirmed.
    - **Node 26 vs. 24**: Deploy with Node 24 LTS (`nvm use 24`) so Forge bundling doesn't introduce runtime mismatches.

---

### Top 5 Changes That Raise Your Score Most Per Hour of Work

#### 1. Fix the Fatal API/Validation Bugs, Deploy Live, and Smoke-Test Everything (~3–4 hrs)
*Highest ROI: moves you from Stage 1 Fail → working app; lifts Tech Impl from 4 → 6.5.*
- **Fix `route` in `src/service.js`**: Never interpolate `&expand=changelog` via `${extra}`. Use an explicit `route` with `&expand=changelog` (or pass `new URLSearchParams(...)` cleanly where supported—verify live).
- **Fix `KEY` validation (`src/service.js:5`)**: Split into `PROJECT_KEY = /^[A-Z][A-Z0-9_]+$/` and `ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/`, normalize `.trim().toUpperCase()`, quote JQL (`project = "${projectKey}"`) so reserved-word project keys (`IN`, `OR`, `AS`, `IS`) don't syntax-error, and sanitize `days` (`Number.isFinite(Number(days)) ? Math.max(0, Number(days)) : 7`).
- **Register, deploy on Node 24, verify `app.rovo` with latest `@forge/cli`**, confirm `forge lint` is clean, generate the real Forge sharing link, and test every single MCP tool + the Jira project page live against a real site.

#### 2. Fix the 4 Algorithmic & Reliability Bugs in `core.js` and `flow.js` (~2–3 hrs)
*Directly protects Technological Implementation (the tie-breaker criterion) when judges inspect code or test non-trivial projects.*
- **Fix `bottleneck` (`src/flow.js:45`)**: Right now `byStatus.find((b) => !b.waiting)` **bans `Blocked` and `In Review` from ever being the bottleneck**—the exact opposite of flow analytics. Exclude `statusCategory === 'done'` (and initial pre-start status, already trimmed by `startOf`), not waiting statuses. Also ignore 0-transition `"Done"` issues when computing `flowEfficiencyPct`.
- **Fix `agingWip` (`src/flow.js:50`)**: Filter `open` to `statusCategory.key === 'indeterminate'` (actual WIP). Right now every unstarted Backlog/To Do ticket falls back to `created` and triggers false `"overdue"` alerts.
- **Fix 100-issue truncation (`src/service.js:36-49`)**: Paginate `/rest/api/3/search/jql` via `nextPageToken` (e.g., up to 500 issues) and stop fetching `expand=changelog` in `forecastDelivery` just to count open issues! Without pagination, any team resolving >8 issues/week gets weeks 5–12 zeroed out, destroying the Monte Carlo forecast. Return `sampled` / `truncated` metadata when capped.
- **Fix N+1 calls, score cap distortion, and 403/404 crashes (`src/core.js:35-94`)**: Seed a shared `Map` cache in `healthReport` from the initial search results (cuts Jira calls by ~80%), catch 403/404 in `traceBlockers` to return `{ key, restricted: true }`, flag `truncated: true` when `maxDepth` is hit, and compute `score` from *uncapped* `blocked`/`duplicates` counts.

#### 3. Upgrade the Jira `Flow health` Page & Solve the Judge Empty-State Problem (~3–4 hrs)
*Lifts Design from 3 → 7 and directly saves the judge install test.*
- Render **both** `health` and `flow` in `src/frontend/index.jsx` (eliminating the README/video contradiction): Health Score lozenge, clickable Root Blockers table, Aging WIP (`overdue`/`watch`) table, Status Time Breakdown showing the real bottleneck, and the 50/85/95% Monte Carlo delivery dates.
- **Add a Judge-Friendly Onboarding / Empty State**: When a newly installed site has 0 stuck issues or 0 resolved history, display a clean callout explaining why (with a 0-day toggle) **plus** a copyable MCP connection card pre-filled with the exact `https://mcp.atlassian.com/forge/<APP_UUID>` command so judges don't have to hunt through docs.

#### 4. Make the MCP + `skill.md` Experience Clearly Best-in-Class (~2–3 hrs)
*Directly targets the 6× $1,500 MCP Bonus and bumps Innovation from 5 → 7.*
- **Upgrade `similarIssues` (`src/core.js:55-68`)**: Extract plain text from `description` (ADF) alongside `summary`, allow 2-char tech tokens (`DB`, `UI`, `S3`, `PR`, `IP`), and use basic TF-IDF or bigram + stemmed overlap (~25 lines of pure JS) so real duplicates don't score `0.00`.
- **Add agent-grade response metadata**: Include `caveats` (e.g., `truncated`, `restrictedBlockersSkipped`, `zeroHistory`), `dataWindowDays`, and `suggestedNextAction` in tool outputs so LLMs don't hallucinate certainty on thin data.
- **Ship a standout `skill.md`** in the public repo with 3–4 crisp multi-tool playbooks (Daily Stand-up Triage, Blocker Root-Cause, Sprint Delivery Confidence Check) + 30-second client setup instructions, and link it prominently in the Bonus write-up.

#### 5. Fix the Demo-Data Paradox, Write `DEMO_SCRIPT.md`, and Record a Tight <4-Min Live Video (~3–4 hrs)
*Lifts Presentation from 4 → 8 and aligns the pitch with your strongest differentiator.*
- **Lead with the actual differentiator**: Reframe slightly from generic "stand-up in one prompt" to **"Flow diagnosis + probabilistic delivery forecasting for any MCP agent"**—stand-up triage is the hook, changelog flow efficiency + Monte Carlo confidence dates are why you beat the other 100 Jira triage bots.
- **Use real multi-week history for the video**: Import a realistic 12-week dataset via Jira's **CSV External System Import** (which supports backdating `Created` and `Resolved` dates) or use an existing site with real history so Shot 3 ("stuck > 7 days") and Shot 6b ("12-week Monte Carlo") are 100% authentic.
- **Reconcile every doc before submission**: Write `DEMO_SCRIPT.md`, fix `action (x4)` → `6` in `SUBMISSION.md`, update `app.rovo.description`, delete `// ponytail:`, verify the public GitHub link for `skill.md`, and keep the YouTube video strictly under 4:15 with zero copyrighted music or third-party trademark splashes.
