// Blocker map: Custom UI page. No CDN, no network except the Forge bridge. Text is set with textContent only.
import { invoke, view, router } from '@forge/bridge';
import { layout, radius } from './layout.js';

const W = 900, H = 560, SVG = 'http://www.w3.org/2000/svg';
const STATE = { root: 'Root blocker', blocked: 'Blocked', clear: 'No open blocker', hidden: 'Hidden or unchecked', done: 'Done' };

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
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function summaryText(project, g, top) {
  const by = (st) => g.nodes.filter((n) => n.state === st).length;
  const loops = g.nodes.filter((n) => n.loop).length;
  const parts = [`${plural(by('root'), 'root blocker')}`, `${by('blocked')} blocked`, `${by('clear')} with no open blocker`, `${by('hidden')} hidden or unchecked`, `${by('done')} done`];
  return [
    `Blocker web for ${project}: ${plural(g.nodes.length, 'issue')} with links. ${parts.join(', ')}.`,
    top ? `Clearing ${top.key} frees ${plural(top.freed, 'issue')}.` : 'No root blocker frees any issue.',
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
    for (const v of [STATE[n.state] + (n.loop ? ' (loop)' : ''), n.owner ?? '', n.idleDays ?? 'unknown', n.freed || '', g.edges.filter((e) => e.from === n.key).map((e) => e.to).join(', ')]) r.appendChild(h('td', {}, v));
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
  app.appendChild(h('h2', {}, 'Blocker map'));
  app.appendChild(h('p', { class: 'sum' }, text));
  if (!g.nodes.length) { app.appendChild(h('p', {}, 'This project has no blocker links, so there is no web to draw.')); return; }

  const legend = h('p', { class: 'legend' });
  for (const [k, label] of Object.entries(STATE)) { legend.appendChild(h('span', { class: `dot n-${k}` })); legend.appendChild(document.createTextNode(`${label}  `)); }
  legend.appendChild(h('span', { class: 'dot loopdot' })); legend.appendChild(document.createTextNode('Loop  '));
  legend.appendChild(document.createTextNode('Circle size = issues freed. Hover a root blocker to see what it frees. Click an issue to open it.'));
  app.appendChild(legend);

  const wrap = h('div', { class: 'wrap' });
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': text, class: 'map' });
  const defs = s('defs', {}, svg);
  for (const [id, cls] of [['arrow', 'arrow'], ['arrow-loop', 'arrow loop'], ['arrow-lit', 'arrow lit']]) {
    const m = s('marker', { id, viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse' }, defs);
    s('path', { d: 'M0 0L10 5L0 10z', class: cls }, m);
  }
  const pos = layout(g.nodes, g.edges, { width: W, height: H });
  const size = new Map(g.nodes.map((n) => [n.key, radius(n)]));
  const edgeEls = g.edges.map((e) => {
    const a = pos.get(e.from), b = pos.get(e.to);
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const x1 = a.x + (dx / d) * size.get(e.from), y1 = a.y + (dy / d) * size.get(e.from);
    const x2 = b.x - (dx / d) * (size.get(e.to) + 3), y2 = b.y - (dy / d) * (size.get(e.to) + 3);
    return { e, el: s('line', { x1, y1, x2, y2, class: `edge${e.loop ? ' loop' : ''}`, 'marker-end': `url(#${e.loop ? 'arrow-loop' : 'arrow'})` }, svg) };
  });
  const tip = h('div', { class: 'tip', hidden: '' });
  const nodeEls = new Map();
  const by = new Map(g.nodes.map((n) => [n.key, n]));
  const focus = (n) => {
    const lit = new Set([n.key, ...(n.frees ?? [])]);
    svg.classList.add('focus');
    [...lit].forEach((k, i) => { const g2 = nodeEls.get(k); if (g2) { g2.classList.add('lit'); g2.firstChild.style.animationDelay = `${i * 90}ms`; } });
    for (const { e, el } of edgeEls) if (lit.has(e.from) && lit.has(e.to)) { el.classList.add('lit'); el.setAttribute('marker-end', 'url(#arrow-lit)'); }
  };
  const blur = () => {
    svg.classList.remove('focus');
    nodeEls.forEach((g2) => g2.classList.remove('lit'));
    for (const { e, el } of edgeEls) { el.classList.remove('lit'); el.setAttribute('marker-end', `url(#${e.loop ? 'arrow-loop' : 'arrow'})`); }
  };
  for (const n of g.nodes) {
    const p = pos.get(n.key), r = size.get(n.key);
    const grp = s('g', { class: `node n-${n.state}${n.loop ? ' in-loop' : ''}`, tabindex: '0', role: 'link', 'aria-label': `${n.key} ${STATE[n.state]}${n.freed ? `, frees ${n.freed}` : ''}`, transform: `translate(${p.x} ${p.y})` }, svg);
    s('circle', { r, class: 'body' }, grp);
    if (n.top) s('circle', { r: r + 8, class: 'ring' }, grp);
    if (n.state === 'root' || n.freed || n.loop || n.top) { const t = s('text', { y: r + 12, class: 'lbl' }, grp); t.textContent = n.key; }
    nodeEls.set(n.key, grp);
    const show = (ev) => {
      tip.replaceChildren(h('strong', {}, n.key), document.createTextNode(n.summary ? ` ${n.summary}` : n.why === 'no-access' ? ' (not visible to you)' : ' (not loaded)'));
      tip.appendChild(h('div', {}, `${STATE[n.state]}${n.loop ? ', in a loop' : ''}${n.owner ? ` | Owner: ${n.owner === 'UNASSIGNED' ? 'nobody' : n.owner}` : ''} | In status: ${n.idleDays == null ? 'unknown' : `${n.idleDays} days`}${n.freed ? ` | Frees ${plural(n.freed, 'issue')}` : ''}`));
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
  if (data.partial) app.appendChild(h('p', { class: 'note' }, 'The read was partial, so the map may be missing issues.'));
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
    const { projects } = await invoke('projects');
    if (!projects.length) { app.textContent = 'No projects found for your account.'; return; }
    const pick = h('select', { 'aria-label': 'Project' });
    for (const p of projects) pick.appendChild(h('option', { value: p.key }, `${p.name} (${p.key})`));
    const body = h('div');
    pick.addEventListener('change', () => show(pick.value, body));
    app.replaceChildren(h('label', {}, 'Project  '), pick, body);
    show(pick.value, body);
  } catch (e) {
    app.textContent = `The map could not be loaded: ${e?.message ?? e}`;
  }
})();
