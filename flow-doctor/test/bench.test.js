import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, novaIssues } from '../scripts/bench-mcp.mjs';

test('bench: the real health tool reads all 74 NOVA issues from a mocked site and answers in far fewer bytes', async () => {
  assert.equal(novaIssues(Date.now()).length, 74);
  const r = await bench();
  assert.ok(r.reads >= 2, 'open and done searches were read');
  assert.ok(r.answerBytes > 500, 'a real answer came back, not an error');
  assert.ok(r.rawBytes > 3 * r.answerBytes, `raw ${r.rawBytes} vs answer ${r.answerBytes}`);
});
