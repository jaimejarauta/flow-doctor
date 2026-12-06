// Blocker map: Custom UI page. No CDN, no network except the Forge bridge. Text is set with textContent only.
import { invoke, view, router } from '@forge/bridge';
import { layout, radius } from './layout.js';
import { pickerMessage } from './picker.js';
import { headline, topSummary } from './headline.js';

const W = 900, H = 560, SVG = 'http://www.w3.org/2000/svg';
const STATE = { root: 'Root blocker', blocked: 'Blocked', clear: 'No open blocker', hidden: 'Hidden or unchecked', done: 'Done' };
// Word legend: shape and outline carry the state as well as colour.
const KEY = { root: 'Root blocker (square)', blocked: 'Blocked', clear: 'Free to start (hollow)', done: 'Done (tick)', hidden: 'Hidden (dashed)' };

// One glyph per state, shared by the map and the legend. Roots are squares, the rest circles.
function glyph(parent, state, r, loop) {
  const body = state === 'root' ? s('rect', { x: -r, y: -r, width: 2 * r, height: 2 * r, rx: 3, class: 'body' }, parent) : s('circle', { r, class: 'body' }, parent);
  if (state === 'done') s('path', { d: `M${-r * 0.5} 0L${-r * 0.1} ${r * 0.4}L${r * 0.55} ${-r * 0.4}`, class: 'tick' }, parent);
  if (loop) s('circle', { r: r + 4, class: 'loopring' }, parent);
  return body;
}
function swatch(state, loop) {
  const svg = s('svg', { viewBox: '-13 -13 26 26', width: 16, height: 16, 'aria-hidden': 'true', class: `sw node n-${state}` });
  glyph(svg, state, 8, loop);
  return svg;
}

const h = (tag, attrs = {}, text) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
};
const s = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
};
const age = (n) => (n.idleDays == null ? 'unknown' : `${n.idleEstimated ? 'at most ' : ''}${n.idleDays}`); // a cut status history only bounds the age
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// A partner in a joint action frees nothing by itself: the number is for the whole group.
const once = (n) => (n.after?.length ? ` once ${n.after.join(' and ')} ${n.after.length === 1 ? 'is' : 'are'} cleared` : ''); // the gain depends on an earlier action
const freesText = (n) => (n.together?.length ? `together with ${n.together.join(' and ')} frees ${plural(n.freed, 'issue')}${once(n)}` : `frees ${plural(n.freed, 'issue')}${once(n)}`);

function summaryText(project, g, top) {
  const by = (st) => g.nodes.filter((n) => n.state === st).length;
  const loops = g.nodes.filter((n) => n.loop).length;
  const parts = [`${plural(by('root'), 'root blocker')}`, `${by('blocked')} blocked`, `${by('clear')} with no open blocker`, `${by('hidden')} hidden or unchecked`, `${by('done')} done`];
  return [
    `Blocker web for ${project}: ${plural(g.nodes.length, 'issue')} with links. ${parts.join(', ')}.`,
    topSummary(top),
    loops ? `${plural(loops, 'issue')} wait on each other in a loop.` : '',
    g.shown < g.total ? `Showing ${g.shown} of ${g.total} issues, and these counts cover the ${g.shown} shown.` : '',
  ].filter(Boolean).join(' ');
}

function table(g) {
  const t = h('table', { class: 'tbl' });
  const head = h('tr');
  for (const c of ['Issue', 'State', 'Owner', 'Days in status', 'Frees', 'Waits on']) head.appendChild(h('th', {}, c));
  t.appendChild(head);
  for (const n of [...g.nodes].sort((a, b) => b.freed - a.freed || a.key.localeCompare(b.key))) {
    const r = h('tr');
    const key = h('td');
    key.appendChild(link(n));
    r.appendChild(key);
    for (const v of [STATE[n.state] + (n.loop ? ' (loop)' : ''), n.owner ?? '', age(n), n.freed ? `${n.freed}${n.together?.length ? ' together' : ''}${n.after?.length ? ` after ${n.after.join(', ')}` : ''}` : '', g.edges.filter((e) => e.from === n.key && !e.done).map((e) => e.to).join(', ')]) r.appendChild(h('td', {}, v));
    t.appendChild(r);
  }
  return t;
}

function link(n) {
  if (!n.summary) return h('span', {}, n.key);
  const a = h('a', { href: '#' }, `${n.key} ${n.summary}`);
  a.addEventListener('click', (e) => { e.preventDefault(); router.navigate(`/browse/${n.key}`); });
  return a;
}

function draw(project, data, app) {
  const g = data.graph;
  app.replaceChildren();
  const top = g.nodes.find((n) => n.top && n.state === 'root');
  const text = summaryText(project, g, top);
  app.appendChild(h('h1', {}, headline(top)));
  const loops = g.nodes.filter((n) => n.loop).length;
  const sub = [`${plural(g.nodes.length, 'issue')} with blocker links in ${project}.`, loops ? `${plural(loops, 'issue')} wait on each other in a loop and need a link removed.` : '', g.shown < g.total ? `Showing ${g.shown} of ${g.total}.` : '', top && (top.frees ?? []).some((k) => !g.nodes.some((n) => n.key === k)) ? `Only ${top.frees.filter((k) => g.nodes.some((n) => n.key === k)).length} of the ${top.freed} issues it frees fit on the map.` : '', data.partial ? 'The read was partial, so issues may be missing.' : '', data.rankingSubset || data.traceTruncated ? 'Some chains were not followed to the end, so the first blocker named here may change.' : ''];
  app.appendChild(h('p', { class: 'sum' }, sub.filter(Boolean).join(' ')));
  if (!g.nodes.length) { app.replaceChildren(h('h1', {}, 'No blocker links yet'), h('p', { class: 'sum' }, data.partial ? 'No blocker links were found in the part of the project we could read. The read was partial, so some may be missing.' : 'Nothing in this project is linked as "is blocked by", so there is nothing to map.')); return; }

  const legend = h('ul', { class: 'legend' });
  for (const [k, label] of Object.entries(KEY)) { const li = h('li', {}, label); li.prepend(swatch(k)); legend.appendChild(li); }
  const lp = h('li', {}, 'In a loop (red)'); lp.prepend(swatch('blocked', true)); legend.appendChild(lp);
  app.appendChild(legend);
  app.appendChild(h('p', { class: 'hint' }, 'An arrow points to the issue that must finish first; a dotted line is a blocker that is already Done. Bigger means it frees more. Hover to see what is freed. Click to open.'));

  const wrap = h('div', { class: 'wrap' });
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': text, class: 'map' });
  const defs = s('defs', {}, svg);
  for (const [id, cls] of [['arrow', 'arrow'], ['arrow-loop', 'arrow loop'], ['arrow-lit', 'arrow lit']]) {
    const m = s('marker', { id, viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '9', markerHeight: '9', markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, defs);
    s('path', { d: 'M0 0L10 5L0 10z', class: cls }, m);
  }
  const pos = layout(g.nodes, g.edges, { width: W, height: H });
  const size = new Map(g.nodes.map((n) => [n.key, radius(n)]));
  const edgeEls = g.edges.map((e) => {
    const a = pos.get(e.from), b = pos.get(e.to);
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const x1 = a.x + (dx / d) * size.get(e.from), y1 = a.y + (dy / d) * size.get(e.from);
    const x2 = b.x - (dx / d) * (size.get(e.to) + (top?.key === e.to ? 11 : 3)), y2 = b.y - (dy / d) * (size.get(e.to) + (top?.key === e.to ? 11 : 3));
    return { e, el: s('line', { x1, y1, x2, y2, class: `edge${e.done ? ' done' : e.loop ? ' loop' : ''}${top && e.to === top.key && top.frees?.includes(e.from) ? ' top' : ''}`, ...(e.done ? {} : { 'marker-end': `url(#${e.loop ? 'arrow-loop' : 'arrow'})` }) }, svg) };
  });
  const tip = h('div', { class: 'tip', hidden: '' });
  const nodeEls = new Map();
  const focus = (n) => {
    const lit = new Set([n.key, ...(n.together ?? []), ...(n.frees ?? [])]);
    svg.classList.add('focus');
    lit.forEach((k) => nodeEls.get(k)?.classList.add('lit'));
    for (const { e, el } of edgeEls) if (lit.has(e.from) && lit.has(e.to)) { el.classList.add('lit'); if (!e.done) el.setAttribute('marker-end', 'url(#arrow-lit)'); }
  };
  const blur = () => {
    svg.classList.remove('focus');
    nodeEls.forEach((g2) => g2.classList.remove('lit'));
    for (const { e, el } of edgeEls) { el.classList.remove('lit'); if (!e.done) el.setAttribute('marker-end', `url(#${e.loop ? 'arrow-loop' : 'arrow'})`); }
  };
  for (const n of g.nodes) {
    const p = pos.get(n.key), r = size.get(n.key);
    const grp = s('g', { class: `node n-${n.state}`, tabindex: '0', role: n.summary ? 'link' : 'img', 'aria-label': `${n.key} ${STATE[n.state]}${n.freed ? `, ${freesText(n)}` : ''}`, transform: `translate(${p.x} ${p.y})` }, svg);
    glyph(grp, n.state, r, n.loop);
    if (n.top) s('circle', { r: r + 9, class: 'ring' }, grp);
    if (g.nodes.length <= 40 || n.state === 'root' || n.loop || n.top) { // big maps label only the issues that matter
      const t = s('text', { y: r + (n.top ? 22 : 14), class: `lbl${n.top ? ' top' : ''}` }, grp);
      t.textContent = n.top && n.freed ? `${n.key}  ${n.together?.length ? 'together free' : 'frees'} ${n.freed}` : n.key;
    }
    nodeEls.set(n.key, grp);
    const show = (ev) => {
      tip.replaceChildren(h('strong', {}, n.key), document.createTextNode(n.summary ? ` ${n.summary}` : n.why === 'no-access' ? ' (not visible to you)' : ' (not loaded)'));
      tip.appendChild(h('div', {}, `${STATE[n.state]}${n.loop ? ', in a loop' : ''}${n.owner ? ` | Owner: ${n.owner === 'UNASSIGNED' ? 'nobody' : n.owner}` : ''} | In status: ${n.idleDays == null ? 'unknown' : `${age(n)} days`}${n.freed ? ` | ${freesText(n).replace(/^./, (c) => c.toUpperCase())}` : ''}`));
      tip.hidden = false;
      const box = wrap.getBoundingClientRect();
      tip.style.left = `${Math.max(0, Math.min(box.width - 260, Math.max(4, (ev.clientX ?? box.left + (p.x / W) * box.width) - box.left + 12)))}px`;
      tip.style.top = `${Math.max(4, (ev.clientY ?? box.top + (p.y / H) * box.height) - box.top + 12)}px`;
      if (n.frees) focus(n);
    };
    const hide = () => { tip.hidden = true; blur(); };
    grp.addEventListener('mousemove', show); grp.addEventListener('focus', () => show({})); grp.addEventListener('mouseleave', hide); grp.addEventListener('blur', hide);
    if (n.summary) {
      const open = () => router.navigate(`/browse/${n.key}`);
      grp.addEventListener('click', open);
      grp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') open(); });
    }
  }
  wrap.appendChild(svg); wrap.appendChild(tip);
  app.appendChild(wrap);
  const det = h('details');
  det.appendChild(h('summary', {}, 'Table view'));
  det.appendChild(table(g));
  app.appendChild(det);
}

// A global page has no project of its own, so the page offers a picker. Selecting a project redraws the map.
let latest = 0; // the newest request wins: a slow reply for a project picked earlier is ignored
async function show(project, body) {
  const mine = ++latest;
  body.replaceChildren(h('p', {}, `Reading ${project}...`));
  try {
    const data = await invoke('graph', { projectKey: project });
    if (mine !== latest) return;
    if (data.unavailable) body.replaceChildren(h('p', {}, data.message));
    else draw(project, data, body);
  } catch (e) {
    if (mine === latest) body.replaceChildren(h('p', {}, `The map could not be loaded: ${e?.message ?? e}`));
  }
}

(async () => {
  const app = document.getElementById('app');
  try {
    try { view.theme.enable()?.catch?.(() => {}); } catch { /* tokens are optional: the page has its own colours */ }
    const res = await invoke('projects');
    const { projects } = res, note = pickerMessage(res);
    if (!projects.length) { app.textContent = note; return; }
    const pick = h('select', { 'aria-label': 'Project' });
    for (const p of projects) pick.appendChild(h('option', { value: p.key }, `${p.name} (${p.key})`));
    const body = h('div');
    pick.addEventListener('change', () => show(pick.value, body));
    app.replaceChildren(h('label', { class: 'pick' }, 'Project '), body);
    app.firstChild.appendChild(pick);
    if (note) app.appendChild(h('p', { class: 'sum' }, note));
    show(pick.value, body);
  } catch (e) {
    app.textContent = `The map could not be loaded: ${e?.message ?? e}`;
  }
})();
