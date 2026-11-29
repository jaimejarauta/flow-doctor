# Demo script (3:05, YouTube, no music)
0:00-0:20 Problem: stand-up = clicking through boards; blockers hidden in links; dupes pile up. "Flow Doctor turns Jira into three questions any AI agent can ask."
0:20-0:50 Architecture on one slide: Forge app, rovo:mcp, read-only scope, runs as the user. Show manifest 10 lines.
0:50-1:30 an AI coding assistant connected to mcp.atlassian.com/forge/<id>: "What's stuck in DEMO for over a week?" -> ranked list with nudges. Click one issue in Jira to prove it.
1:30-2:10 "Why is DEMO-12 not shipping?" -> blocker chain, root blockers highlighted, cycle warning.
2:10-2:30 New bug filed -> "Any duplicates of DEMO-41?" -> matches with scores.
2:30-2:50 Depth: "When will DEMO's open issues be done?" -> Monte Carlo 50/85/95% dates; "where is time lost?" -> flow efficiency, bottleneck, aging-WIP alerts; same in the panel.
2:50-3:05 Same tools inside a Rovo agent; permissions respected (second user sees less). Close: impact + repo/install link.
