#!/usr/bin/env node
// Optional: writes nova-history.csv, ~60 resolved NOVA issues over 12 weeks (3-8 a week) plus 10 open ones created 2-6 weeks ago,
// for Jira's CSV import (Settings > System > External System Import > CSV), which can backdate Created and Resolved. No network calls.
//   node tools/demo_project/history-csv.mjs [--out file.csv] [--today YYYY-MM-DD]
// Columns: Summary, Issue Type, Status, Assignee (from NOVA_ASSIGNEE, may be empty), Created, Resolved, Labels, Description. Date format: yyyy-MM-dd HH:mm
import { writeFileSync } from 'node:fs';
import { SPEC, HISTORY_LABEL, jaccard } from './nova-data.mjs';
import { prng } from './lib.mjs';

const args = process.argv.slice(2), val = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const out = val('--out', new URL('./nova-history.csv', import.meta.url).pathname), today = Date.parse(val('--today', new Date().toISOString().slice(0, 10)));
const rnd = prng('nova-history');

const verbs = ['Add', 'Fix', 'Update', 'Remove', 'Document', 'Review', 'Migrate', 'Test', 'Improve', 'Replace'];
const things = ['voucher banner', 'currency switcher', 'stock warning', 'gift wrap option', 'order notes field', 'postcode lookup cache',
  'cookie consent text', 'basket icon badge', 'loyalty points line', 'invoice address toggle', 'phone number mask', 'delivery instructions box',
  'express lane label', 'checkout progress bar', 'back button behaviour', 'session timeout notice', 'terms checkbox', 'newsletter tick box',
  'coupon field focus', 'sticky pay button', 'shipping icon set', 'stepper animation', 'tooltip copy', 'region selector', 'tax id field',
  'company name field', 'country dropdown order', 'basket thumbnails', 'low stock badge', 'wishlist link', 'trust badges', 'help chat entry',
  'receipt wording', 'email footer links', 'sms delivery alert', 'locale number format', 'date picker limits', 'favicon', 'skeleton loaders',
  'image lazy loading', 'font preloading', 'retry banner', 'offline message', 'form autofill hints', 'password manager support', 'error summary box',
  'screen reader labels', 'focus order', 'reduced motion mode', 'dark mode tokens', 'analytics consent', 'event naming guide', 'cart api docs',
  'staging seed data', 'test card list', 'smoke test script', 'deploy checklist', 'sandbox keys rotation', 'log redaction rules', 'alert thresholds',
  'support macros', 'copy deck', 'release notes', 'pricing rounding rule', 'vat display setting', 'basket expiry notice', 'carrier logo sizes'];
const types = ['Task', 'Task', 'Task', 'Story', 'Bug'];
const weekly = [5, 4, 6, 5, 4, 6, 5, 5, 6, 4, 5, 5]; // oldest week first, total 60
const fmt = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
const at = (day, hour) => Date.parse(`${new Date(day).toISOString().slice(0, 10)}T00:00:00Z`) + (hour + rnd()) * 36e5;
const q = (s) => `"${String(s).replaceAll('"', '""')}"`;

const rows = []; let n = 0;
weekly.forEach((c, w) => {
  for (let k = 0; k < c; k++) {
    const resolved = at(today - (12 - w) * 7 * 864e5 + Math.floor(rnd() * 5) * 864e5, 9 + Math.floor(rnd() * 8));
    const age = 1 + Math.floor(rnd() * rnd() * 14); // many quick ones, a few long ones
    const type = types[n % types.length];
    rows.push([`${verbs[n % verbs.length]} ${things[n]}`, type, 'Done', fmt(resolved - age * 864e5 - rnd() * 36e5 * 6), fmt(resolved), 'Earlier checkout work, imported for history.']);
    n++;
  }
});
for (let k = 0; k < 10; k++) { // open and old: they show up as stuck, with an honest age
  const created = at(today - (14 + Math.floor(rnd() * 29)) * 864e5, 10);
  rows.push([`${verbs[n % verbs.length]} ${things[n]}`, 'Task', k % 3 ? 'To Do' : 'In Progress', fmt(created), '', 'Older backlog item, never picked up.']);
  n++;
}
// sanity: history must not look like duplicates of each other or of the seeded open issues
const open = [...SPEC.filter((s) => s.type !== 'Epic' && s.st !== 'done').map((s) => s.summary), ...rows.filter((r) => !r[4]).map((r) => r[0])];
let worst = 0;
for (const r of rows.filter((r) => !r[4])) for (const o of open) if (o !== r[0]) worst = Math.max(worst, jaccard(r[0], o));
const assignee = process.env.NOVA_ASSIGNEE ?? '';
const head = ['Summary', 'Issue Type', 'Status', 'Assignee', 'Created', 'Resolved', 'Labels', 'Description'];
writeFileSync(out, [head, ...rows.map((r) => [r[0], r[1], r[2], assignee, r[3], r[4], HISTORY_LABEL, r[5]])].map((r) => r.map(q).join(',')).join('\n') + '\n');
console.log(`Wrote ${rows.length} rows (${rows.filter((r) => r[4]).length} resolved, ${rows.filter((r) => !r[4]).length} open) to ${out}. Worst open-vs-open word overlap: ${worst.toFixed(2)}.`);
