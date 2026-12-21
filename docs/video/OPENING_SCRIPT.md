# New video opening (30-40 s): a real next-issue-for-agent call on production 2.20.0

One message: an agent that takes the oldest ticket wastes its time; Flow Doctor sends it to the ticket that holds up the most work.
Numbers used: two (tickets freed), one (change). Nothing else.

## Jira state to set up first (project key LAUNCH, assignee empty on all four)

Create in this order, so LAUNCH-1 is the oldest:
1. LAUNCH-1 "Ship the checkout redesign": is blocked by LAUNCH-2.
2. LAUNCH-2 "Fix the failing checkout integration test": no link.
3. LAUNCH-3 "Write the data migration plan": is blocked by LAUNCH-2.
4. LAUNCH-4 "Send the release notes": is blocked by LAUNCH-3.

Why four: LAUNCH-2 frees LAUNCH-1 and LAUNCH-3 (two). After LAUNCH-2 is Done, LAUNCH-3 becomes a free ticket that holds up LAUNCH-4, so the second answer has something to pick. With only three tickets the second call returns nothing to pick (the tool only names blockers that hold something up).

Expected first answer: pick LAUNCH-2, frees LAUNCH-1 and LAUNCH-3, `insteadOf` LAUNCH-1 (blocked).
Expected second answer (after LAUNCH-2 is Done): pick LAUNCH-3, frees LAUNCH-4. Both answers were checked against `nextIssue` in flow-doctor/src/service.js with mocked Jira data, not yet on the live site: do a dry run before recording.

## Shot list

| Sec | Screen | Action | Voiceover |
|---|---|---|---|
| 0-4 | Jira board LAUNCH, four cards, no assignees | Hold. Slow zoom on LAUNCH-1 (oldest, left) | "A coding agent is about to pick up work. Four tickets, and nobody owns any of them." |
| 4-9 | Terminal or MCP client, empty prompt | Type: `Which Jira ticket in LAUNCH should I work on next? Ask Flow Doctor.` Press Enter | "So it asks Flow Doctor which one to take." |
| 9-17 | Tool call `next-issue-for-agent projectKey=LAUNCH` returns | Highlight three JSON fields: `"issue": "LAUNCH-2"`, `"frees": [LAUNCH-1, LAUNCH-3]`, and `insteadOf` LAUNCH-1 with `"blocked": true` | "The oldest ticket is blocked, so Flow Doctor skips it. It picks the failing test, because clearing it frees two tickets." |
| 17-23 | Jira, LAUNCH-2 | Move LAUNCH-2 to Done (the one change). Show the board: LAUNCH-1 and LAUNCH-3 no longer flagged blocked | "We make one change in Jira: the test is fixed." |
| 23-28 | Same prompt window | Type: `Ask again: which ticket next?` Press Enter | "The agent asks again." |
| 28-36 | Tool call returns | Highlight `"issue": "LAUNCH-3"`, `"frees": [LAUNCH-4]`, and `insteadOf` LAUNCH-1 with `"blocked": false` | "Now the answer has moved on. Now it points at the ticket that holds up the release notes." |
| 36-40 | Title card: Flow Doctor logo (docs/video/assets/flow-doctor-logo.png) | Cut to the existing v13 intro | "Flow Doctor points people, and their agents, at what holds up the most work." |

Voiceover is about 85 words: at the v13 narration pace (Kokoro af_heart) that fits 36-40 s. If it runs long, cut the last line.
Terms to avoid on screen or in speech: MCP, root blocker, JSON. Say "ticket", "frees", "blocked".

## How to record (owner)

1. Create the LAUNCH project and the four tickets above. Leave Assignee empty (turn off auto-assign in project settings if it fills it).
2. Check Flow Doctor is on production 2.20.0 on the site, and the admin has turned on the tools (Atlassian Administration, Connected apps, Flow Doctor) and you opened Flow health once for consent.
3. Dry run in the MCP client first. Confirm the first answer is LAUNCH-2 and `insteadOf` LAUNCH-1. If it differs, stop and tell the orchestrator.
4. Reset: move LAUNCH-2 back to its first status for the take. After the Done change wait a few seconds, then ask again (Jira may serve the old result once; ask again if so, cut the wait in editing).
5. Screen settings: 1920x1080, font size 34 or larger in the terminal, hide other tabs and notifications.
6. Record in two takes (before the change, after the change) so the Jira cut is clean. Do not show the install URL or tokens.
7. Keep the real tool output on screen unedited. Do not trim fields in the recording, only highlight.
8. Send the clip to the orchestrator. Then LAUNCH can be deleted or left; it is a test project.
