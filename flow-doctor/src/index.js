import Resolver from '@forge/resolver';
import { stuck, blockers, similar, health, flow, forecastDelivery } from './service.js';

export { stuck, blockers, similar, health, flow, forecastDelivery }; // rovo:mcp action handlers

const resolver = new Resolver(); // UI Kit panel backend
resolver.define('health', ({ payload }) => health(payload));
resolver.define('flow', ({ payload }) => flow(payload));
export const handler = resolver.getDefinitions();
