import { makeResolver } from '@forge/resolver'; // named: default import of this CJS pkg is its exports object under "type": "module"
import { getAppContext } from '@forge/api';
import { stuck, blockers, similar, health, flow, forecastDelivery } from './service.js';

export { stuck, blockers, similar, health, flow, forecastDelivery }; // rovo:mcp action handlers

// UI Kit panel backend
export const handler = makeResolver({
  health: ({ payload }) => health(payload),
  flow: ({ payload }) => flow(payload),
  // App UUID for the MCP URL shown in the panel (ARI "ari:cloud:ecosystem::app/<uuid>" -> uuid).
  info: () => ({ appId: String(getAppContext().appId ?? '').split('/').pop() || null }),
});
