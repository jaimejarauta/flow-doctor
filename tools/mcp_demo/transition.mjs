// Move an issue to a status by name using the demo_project credentials helper. usage: node transition.mjs CHK-2 Done
import { connect } from '../demo_project/lib.mjs';
const [key, want] = process.argv.slice(2); const j = connect();
const { transitions } = await j.call('GET', `/issue/${key}/transitions`);
const t = transitions.find(x => x.to.name.toLowerCase() === want.toLowerCase()) ?? process.exit(console.error('no transition to', want) ?? 1);
await j.call('POST', `/issue/${key}/transitions`, { transition: { id: t.id } });
