import Resolver from '@forge/resolver';
import { getAppContext } from '@forge/api';
import { stuck, blockers, similar, health, flow, forecastDelivery } from './service.js';

export { stuck, blockers, similar, health, flow, forecastDelivery }; // rovo:mcp action handlers

const resolver = new Resolver(); // UI Kit panel backend
resolver.define('health', ({ payload }) => health(payload));
resolver.define('flow', ({ payload }) => flow(payload));
// App UUID for the MCP URL shown in the panel (ARI "ari:cloud:ecosystem::app/<uuid>" -> uuid).
resolver.define('info', () => ({ appId: String(getAppContext().appId ?? '').split('/').pop() || null }));
export const handler = resolver.getDefinitions();
