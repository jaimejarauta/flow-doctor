import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const idx = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');

// Offline guard: every MCP tool has an action, a function key and an exported handler.
const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
const tools = [...m.match(/rovo:mcp:[\s\S]*?tools:\n((?:\s+- .+\n)+)/)[1].matchAll(/- (\S+)/g)].map((x) => x[1]);

test('each mcp tool maps to action -> function -> exported handler', () => {
  assert.ok(tools.length >= 4 && tools.length <= 50);
  for (const t of tools) {
    const act = m.match(new RegExp(`- key: ${t}\\n\\s+name: (.+)\\n\\s+function: (\\S+)`));
    assert.ok(act, `action ${t}`);
    assert.ok(act[1].length <= 30, `name <=30 chars: ${act[1]}`);
    const fn = m.match(new RegExp(`- key: ${act[2]}\\n\\s+handler: index\\.(\\w+)`));
    assert.ok(fn, `function ${act[2]}`);
    assert.match(idx, new RegExp(`export \\{[^}]*\\b${fn[1]}\\b|export const ${fn[1]}\\b`), `export ${fn[1]}`);
  }
});

// skill.md must only reference tools that exist, and cover all of them.
test('every tool referenced in skill.md exists in manifest.yml (and vice versa)', () => {
  const skill = readFileSync(new URL('../skill.md', import.meta.url), 'utf8');
  const used = new Set([...skill.matchAll(/`([a-z]+(?:-[a-z]+)+)\(/g)].map((x) => x[1]));
  assert.ok(used.size > 0);
  for (const u of used) assert.ok(tools.includes(u), `skill.md references unknown tool ${u}`);
  for (const t of tools) assert.ok(used.has(t), `skill.md never mentions ${t}`);
  for (const t of tools) assert.match(m, new RegExp(`- key: ${t}\\n(?:.*\\n)*?\\s+description: >\\n\\s+Use `), `description of ${t} should start with "Use"`);
});
