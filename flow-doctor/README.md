# Flow Doctor
Forge app exposing three Jira tools via the Atlassian MCP server (`rovo:mcp`): `find-stuck-issues`, `trace-blockers`, `find-similar-issues`. Usable by Rovo agents and external MCP clients (Preview, admin must enable).
- Logic: `src/core.js` (pure). Forge glue: `src/index.js`. Manifest: `manifest.yml`.
- Local test: `npm install && npm test`; manifest: `node scripts/validate-manifest.mjs`; seed: `node scripts/seed-demo.mjs --dry-run`
- Deploy: see ../HANDOFF.md (needs `forge login`; app.id is added by `forge register`).
- Scope: `read:jira-work` only; calls run as the invoking user (`asUser`).
