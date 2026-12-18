import { makeResolver } from '@forge/resolver'; // named: default import of this CJS pkg is its exports object under "type": "module"
import { stuck, blockers, similar, health, flow, forecastDelivery, standup, nextIssue, projects } from './service.js';

export { stuck, blockers, similar, health, flow, forecastDelivery, standup, nextIssue }; // rovo:mcp action handlers

// UI Kit panel backend
export const handler = makeResolver({
  health: ({ payload }) => health(payload),
  projects: () => projects(),
  graph: ({ payload }) => health({ ...payload, graph: true }),
  flow: ({ payload }) => flow(payload),
  standup: ({ payload }) => standup(payload),
});
