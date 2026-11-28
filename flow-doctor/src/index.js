import Resolver from '@forge/resolver';
import { stuck, blockers, similar, health } from './service.js';

export { stuck, blockers, similar, health }; // rovo:mcp action handlers

const resolver = new Resolver(); // UI Kit panel backend
resolver.define('health', ({ payload }) => health(payload));
export const handler = resolver.getDefinitions();
