import { renderLayers } from './layers-view.js';
const [D, M] = await Promise.all(['data.json', 'models.json'].map(async f => (await fetch(new URL(f, import.meta.url))).json()));

/* ---- data ---- */
const S = D.sentences, V = D.verbs;
S.forEach((s, i) => { s.id = i; });
const P = D.pairs.map(([a, b, m, mc, mi, mf, s, r], id) => ({
  id, a, b, m, by: [mc, mi, mf], s, r, v: S[a].v,
  mean: r.reduce((x, y) => x + y, 0) / r.length / 100,
  kind: S[a].g === S[b].g ? 'cc' : 'cb',
}));
const pairOf = (a, b) => P.find(p => (p.a === a && p.b === b) || (p.a === b && p.b === a));
const byVerb = v => S.filter(s => s.v === v);
const KINDS = ['contentful', 'bleached', 'templatic'];
const COLORS = ['#415da5', '#c65a11', '#168a6a'];
const typeColor = v => (V[v].type === 'manner' ? '#c65a11' : '#415da5');
const expit = x => 1 / (1 + Math.exp(-x));
const logit = p => Math.log(p / (1 - p));
/* The three measures, with overlap shown as non-overlap as in the paper's figures. */
const MEASURES = [
  { name: 'Probability of <i>in</i>', short: '<i>in</i>', get: s => s.m[0], ticks: [.01, .1, .5, .9, .99] },
  { name: 'Probability of non-overlap under <i>in</i>', short: 'non-overlap, <i>in</i>', get: s => -s.m[1], ticks: [.003, .01, .03, .1, .25, .5] },
  { name: 'Probability of non-overlap under <i>for</i>', short: 'non-overlap, <i>for</i>', get: s => -s.m[2], ticks: [.003, .01, .03, .1, .25, .5] },
];
for (const m of MEASURES) {
  const x = S.map(m.get), pad = (Math.max(...x) - Math.min(...x)) * .04;
  m.dom = [Math.min(...x) - pad, Math.max(...x) + pad];
  m.ticks = m.ticks.filter(t => logit(t) > m.dom[0] && logit(t) < m.dom[1]);
}
const pct = p => (p < .001 ? '<.001' : p < .1 ? p.toFixed(3) : p.toFixed(2)).replace(/^(<?)0\./, '$1.');
const tick = p => String(+p.toFixed(3)).replace(/^0\./, '.');
const two = x => x.toFixed(2).replace(/^(-?)0\./, '$1.');
const unitName = u => (u === 'millenia' ? 'millennia' : u);

/* ---- dom ---- */
const view = document.getElementById('view'), tip = document.getElementById('tip');
const NS = 'http://www.w3.org/2000/svg';
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'html') e.innerHTML = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(x => x != null));
  return e;
}
function g(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e[k] = v; else if (v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x != null));
  return e;
}
/* SVG text from a string that may hold <i>. */
function label(attrs, html) {
  const t = g('text', attrs);
  for (const [i, part] of html.split(/<\/?i>/).entries())
    if (part) t.append(i % 2 ? g('tspan', { 'font-style': 'italic' }, part) : part);
  return t;
}
const svg = (w, ht, name) => g('svg', { viewBox: `0 0 ${w} ${ht}`, role: 'img', 'aria-label': name });
const scale = ([a, b], [c, d]) => x => c + (x - a) / (b - a) * (d - c);
function hover(e, html) {
  e.onpointerenter = e.onpointermove = ev => {
    tip.innerHTML = html(); tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, ev.clientX + 14)) + 'px';
    tip.style.top = (ev.clientY + r.height + 24 > innerHeight ? ev.clientY - r.height - 12 : ev.clientY + 16) + 'px';
  };
  e.onpointerleave = () => { tip.hidden = true; };
  return e;
}
const senseName = (v, id) => { const x = V[v].senses.find(y => y[0] === id); return x ? `${id} (${x[1]})` : id; };
const sentTip = s => `${s.t}<br>${MEASURES.map(m => `${m.name} ${pct(expit(m.get(s)))}`).join('<br>')}`;
const key = (shape, text, html) => h('span', {}, shape, html ? h('span', { html: text }) : text);
function shapeMark(x, y, r, kind, fill, extra = {}) {
  const a = kind === 'bleached' ? { fill: '#fff', style: `stroke:${fill};stroke-width:2` }
    : kind === 'templatic' ? { fill: '#fff', style: `stroke:${fill};stroke-width:2;stroke-dasharray:2 2` } : { fill };
  return g('circle', { class: 'pt', cx: x, cy: y, r, ...a, ...extra });
}
const keyMark = (kind, fill) => { const s = g('svg', { viewBox: '0 0 14 14', 'aria-hidden': 'true' }); s.append(shapeMark(7, 7, 5, kind, fill)); return s; };

function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = q => q.reduce((acc, x) => {
    while (acc.length > 1 && cross(acc.at(-2), acc.at(-1), x) <= 0) acc.pop();
    acc.push(x); return acc;
  }, []);
  return [...half(p).slice(0, -1), ...half([...p].reverse()).slice(0, -1)];
}
const hullPath = (pts, fill, op = .16) => g('path', {
  d: 'M' + hull(pts).map(p => p.map(z => z.toFixed(1)).join(',')).join('L') + 'Z',
  fill, 'fill-opacity': op, stroke: fill, 'stroke-opacity': op, 'stroke-width': pts.length < 3 ? 4 : 1, 'stroke-linejoin': 'round' });

/* ---- state ---- */
const state = { kinds: new Set(['contentful', 'bleached']), y: 1, query: '', strip: 0, order: 'class', cc: true, cb: true, verb: '', pair: null };

/* ---- the plane ---- */
function frame(w, ht, mx, my, box) {
  const s = svg(w, ht, `Sentences by ${mx.name} and ${my.name}`.replace(/<\/?i>/g, ''));
  const X = scale(mx.dom, [box.l, w - box.r]), Y = scale(my.dom, [ht - box.b, box.t]);
  for (const t of mx.ticks) {
    s.append(g('line', { class: 'grid', x1: X(logit(t)), x2: X(logit(t)), y1: box.t, y2: ht - box.b }),
      g('text', { x: X(logit(t)), y: ht - box.b + 18, 'text-anchor': 'middle' }, tick(t)));
  }
  for (const t of my.ticks) {
    s.append(g('line', { class: 'grid', y1: Y(logit(t)), y2: Y(logit(t)), x1: box.l, x2: w - box.r }),
      g('text', { x: box.l - 8, y: Y(logit(t)) + 4, 'text-anchor': 'end' }, tick(t)));
  }
  s.append(g('rect', { class: 'axis', fill: 'none', x: box.l, y: box.t, width: w - box.l - box.r, height: ht - box.t - box.b }),
    label({ class: 'title', x: (box.l + w - box.r) / 2, y: ht - 6, 'text-anchor': 'middle' }, mx.name),
    label({ class: 'title', transform: `translate(14 ${(box.t + ht - box.b) / 2}) rotate(-90)`, 'text-anchor': 'middle' }, my.name));
  return { s, X, Y };
}
const BOX = { l: 62, r: 10, t: 8, b: 48 };
const width = (frac, max) => {
  const c = Math.max(290, Math.min(1270, document.documentElement.clientWidth) - 30);
  return Math.round(Math.max(280, Math.min(max, document.documentElement.clientWidth <= 960 ? c : c * frac)));
};

function overviewPlane(go) {
  const w = width(.6, 740), ht = Math.round(Math.max(320, w * .66));
  const mx = MEASURES[0], my = MEASURES[state.y];
  const { s, X, Y } = frame(w, ht, mx, my, BOX);
  const under = g('g'); s.append(under);
  const dots = [];
  for (const x of S.filter(q => state.kinds.has(q.g))) {
    const c = shapeMark(X(mx.get(x)), Y(my.get(x)), 4.5, x.g, typeColor(x.v), { 'data-v': x.v });
    hover(c, () => sentTip(x));
    const enter = c.onpointerenter;
    c.onpointerenter = e => { enter(e); focus(x.v); };
    c.onpointerleave = () => { tip.hidden = true; focus(null); };
    c.onclick = () => go(x.v, x.id);
    dots.push([x, c]); s.append(c);
  }
  function focus(v) {
    under.replaceChildren();
    for (const [x, c] of dots) c.classList.toggle('off', v != null && x.v !== v);
    if (v) {
      const p = dots.filter(([x]) => x.v === v).map(([x]) => [X(mx.get(x)), Y(my.get(x))]);
      if (p.length) under.append(hullPath(p, typeColor(v), .22));
    }
  }
  return { node: s, focus };
}
function tile(v) {
  const w = 150, ht = 118, mx = MEASURES[0], my = MEASURES[state.y];
  const X = scale(mx.dom, [6, w - 6]), Y = scale(my.dom, [ht - 6, 6]);
  const s = g('svg', { viewBox: `0 0 ${w} ${ht}`, 'aria-hidden': 'true' });
  s.append(g('line', { class: 'axis', x1: X(0), x2: X(0), y1: 0, y2: ht }));
  const xs = byVerb(v).filter(q => state.kinds.has(q.g));
  const pts = xs.map(q => [X(mx.get(q)), Y(my.get(q))]);
  if (pts.length) s.append(hullPath(pts, typeColor(v), .22));
  xs.forEach((q, i) => s.append(g('circle', { cx: pts[i][0], cy: pts[i][1], r: 3, fill: typeColor(v) })));
  return s;
}

/* ---- shared controls ---- */
const kindBoxes = () => h('fieldset', {}, h('legend', {}, 'Sentences'), KINDS.map(k => h('label', {},
  h('input', { type: 'checkbox', checked: state.kinds.has(k), onchange: e => { state.kinds[e.target.checked ? 'add' : 'delete'](k); render(); } }), k)));
const radios = (name, legend, options, value, set) => h('fieldset', {}, h('legend', {}, legend), options.map(([v, text]) => h('label', {},
  h('input', { type: 'radio', name, checked: v === value, onchange: () => { set(v); render(); } }), h('span', { html: text }))));
const yRadios = () => radios('y', 'Vertical axis', [[1, 'non-overlap under <i>in</i>'], [2, 'non-overlap under <i>for</i>']], state.y, v => { state.y = v; });

/* ---- verbs ---- */
function verbsView() {
  const go = (v, id) => { location.hash = `#/verb/${v}${id == null ? '' : `?a=${id}`}`; };
  const plane = overviewPlane(go);
  const tiles = [];
  const classes = D.classes.map(c => h('div', { class: 'class' }, h('h3', {}, c.name), h('div', { class: 'pairs' },
    c.pairs.map(p => h('div', { class: 'pair' }, p.map(v => {
      const a = h('a', { class: 'tile', href: `#/verb/${v}`, onpointerenter: () => plane.focus(v), onpointerleave: () => plane.focus(null),
        onfocus: () => plane.focus(v), onblur: () => plane.focus(null) }, h('b', {}, v), tile(v));
      tiles.push([v, a]); return a;
    }))))));
  const search = e => {
    const q = (state.query = e ? e.target.value : state.query).trim().toLowerCase();
    for (const [v, a] of tiles) a.classList.toggle('miss', !!q && !v.startsWith(q) && !byVerb(v).some(s => s.t.toLowerCase().includes(q))
      && !V[v].senses.some(s => s.join(' ').includes(q)));
  };
  const out = [
    h('h2', {}, 'Where each sentence falls'),
    h('div', { class: 'controls' }, h('label', {}, 'Find', h('input', { type: 'search', placeholder: 'a verb or a word', value: state.query, oninput: search })), kindBoxes(), yRadios()),
    h('div', { class: 'overview' },
      h('div', {}, plane.node, h('div', { class: 'legend' },
        key(keyMark('contentful', '#c65a11'), 'manner verb'), key(keyMark('contentful', '#415da5'), 'result verb'),
        key(keyMark('contentful', '#45525c'), 'contentful'), key(keyMark('bleached', '#45525c'), 'bleached'),
        state.kinds.has('templatic') ? key(keyMark('templatic', '#45525c'), 'templatic') : null)),
      h('div', { class: 'about' },
        h('p', { html: 'Each point is one sentence. The horizontal axis is the probability that participants choose <i>in</i> over <i>for</i> in Experiment 1a. The vertical axis is the probability that, with the modifier given, they say the event took up none of its time span in Experiment 1b.' }),
        h('p', {}, 'Both come from the models in the paper, with the duration of the modifier held at the one typical of the sentence.'),
        h('p', {}, 'A verb’s sentences match one another aspectually to the extent that its shaded region is tight. Choose a verb below to see its senses and sentences and to compare two of them.'),
        h('p', { class: 'quiet' }, `${D.trials.cloze.toLocaleString()} responses from ${D.participants.cloze} participants in Experiment 1a, ${D.trials.proportion.toLocaleString()} from ${D.participants.proportion} in Experiment 1b, and ${D.trials.similarity.toLocaleString()} from ${D.participants.similarity} in Experiment 2.`))),
    ...classes];
  view.replaceChildren(...out); search();
}

/* ---- one verb ---- */
function strip(s, m, color) {
  const w = 74, X = scale(m.dom, [4, w - 4]);
  const e = g('svg', { class: 'mini', viewBox: `0 0 ${w} 18`, 'aria-hidden': 'true' });
  e.append(g('line', { class: 'axis', x1: 0, x2: w, y1: 9, y2: 9 }), g('circle', { cx: X(m.get(s)), cy: 9, r: 4.5, fill: color }));
  return e;
}
function verbView(v, q) {
  const list = byVerb(v).filter(s => state.kinds.has(s.g)), names = V[v].senses.map(x => x[0]);
  const color = s => (s.g === 'contentful' ? COLORS[names.indexOf(s.from[0][0])] : '#66727b');
  let a = S[+q.get('a')], b = S[+q.get('b')];
  if (!q.get('a') || !a || a.v !== v) a = null;
  if (!q.get('b') || !b || b.v !== v) b = null;
  const pick = s => {
    let x = a, y = b;
    if (x === s) { x = y; y = null; } else if (y === s) y = null; else if (!x) x = s; else y = s;
    const p = new URLSearchParams(); if (x) p.set('a', x.id); if (y) p.set('b', y.id);
    const u = `#/verb/${v}${[...p].length ? '?' + p : ''}`;
    const scroll = scrollY; history.replaceState(null, '', u); render(); scrollTo(0, scroll);
  };
  const w = width(.44, 560), ht = Math.round(w * .82), mx = MEASURES[0], my = MEASURES[state.y];
  const { s: fig, X, Y } = frame(w, ht, mx, my, BOX);
  const xy = s => [X(mx.get(s)), Y(my.get(s))];
  for (const n of names) {
    const p = list.filter(s => s.g === 'contentful' && s.from[0][0] === n).map(xy);
    if (p.length > 1) fig.append(hullPath(p, COLORS[names.indexOf(n)]));
  }
  const rows = new Map();
  for (const s of list) {
    const c = shapeMark(...xy(s), 6, s.g, color(s));
    hover(c, () => sentTip(s)); c.onclick = () => pick(s);
    const en = c.onpointerenter;
    c.onpointerenter = e => { en(e); rows.get(s)?.classList.add('sel'); };
    c.onpointerleave = () => { tip.hidden = true; if (s !== a && s !== b) rows.get(s)?.classList.remove('sel'); };
    fig.append(c);
  }
  for (const [s, n] of [[a, 'A'], [b, 'B']]) if (s && list.includes(s)) {
    const [x, y] = xy(s); const flip = x > w - 50;
    fig.append(g('circle', { class: 'ring', cx: x, cy: y, r: 10 }), g('text', { class: 'title', x: x + (flip ? -14 : 14), y: y + 5, 'text-anchor': flip ? 'end' : 'start' }, n));
  }
  const body = h('tbody');
  const group = (title, xs) => {
    if (!xs.length) return;
    body.append(h('tr', { class: 'group' }, h('th', { colspan: 5, scope: 'rowgroup' }, title)));
    for (const s of xs) {
      const mark = s === a ? 'A' : s === b ? 'B' : null;
      const r = h('tr', { class: 'row' + (mark ? ' sel' : ''), onclick: () => pick(s) },
        h('td', {}, h('button', { type: 'button', 'aria-pressed': !!mark + '' }, mark ? h('span', { class: 'mark' }, mark) : null, s.t)),
        MEASURES.map(m => { const t = h('td', {}, strip(s, m, color(s))); hover(t, () => `${m.name} ${pct(expit(m.get(s)))}`); return t; }),
        h('td', { class: 'quiet' }, s.unit));
      rows.set(s, r); body.append(r);
    }
  };
  V[v].senses.forEach(([n, gloss]) => group(`${n}, ${gloss}`, list.filter(s => s.g === 'contentful' && s.from[0][0] === n)));
  group('Bleached', list.filter(s => s.g === 'bleached')); group('Templatic', list.filter(s => s.g === 'templatic'));
  const all = D.classes.flatMap(c => c.pairs.flat()), cls = D.classes.find(c => c.pairs.flat().includes(v));
  const partner = cls.pairs.find(p => p.includes(v)).find(x => x !== v);
  view.replaceChildren(
    h('div', { class: 'verbhead' }, h('h2', {}, h('i', {}, v)),
      h('p', {}, `${cls.name}, ${V[v].type} verb paired with `, h('a', { href: `#/verb/${partner}` }, h('i', {}, partner))),
      h('label', {}, 'Verb ', h('select', { onchange: e => { location.hash = `#/verb/${e.target.value}`; } }, all.map(x => h('option', { value: x, selected: x === v }, x))))),
    h('div', { class: 'controls' }, kindBoxes(), yRadios()),
    h('div', { class: 'cols' },
      h('div', {}, fig, h('div', { class: 'legend' }, names.filter(n => list.some(s => s.g === 'contentful' && s.from[0][0] === n)).map((n, i) => key(keyMark('contentful', COLORS[names.indexOf(n)]), n)),
        state.kinds.has('bleached') ? key(keyMark('bleached', '#66727b'), 'bleached') : null, state.kinds.has('templatic') ? key(keyMark('templatic', '#66727b'), 'templatic') : null)),
      h('div', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Sentence'), MEASURES.map(m => h('th', { html: m.short })), h('th', {}, 'Typical unit'))), body),
        h('p', { class: 'quiet', style: 'margin-top:12px' }, 'Choose one sentence to see the responses to it and a second to compare them.'))),
    ...(a && b ? [comparison(a, b)] : []),
    ...(a ? [h('section', {}, h('h3', {}, 'Responses in Experiments 1a and 1b'), h('div', { class: b ? 'two' : '' }, responses(a, b ? 'A' : null, b ? [a, b] : [a]), b ? responses(b, 'B', [a, b]) : null))] : []),
    ratedPairs(v));
}

/* ---- responses to one sentence ---- */
function durations(s, w, shown) {
  const counts = s.cloze, hi = p => Math.max(1, ...shown.flatMap(x => x.cloze[p]));
  const l = 44, step = (w - l - 4) / D.units.length;
  const up = Math.max(34, hi('in') * 10 + 18), down = Math.max(30, hi('for') * 10 + 18), mid = up, ht = up + down + 72;
  const f = svg(w, ht, `Temporal modifiers given for ${s.t}`);
  f.append(g('line', { class: 'axis', x1: l, x2: w, y1: mid, y2: mid }),
    label({ class: 'title', x: 0, y: mid - 10 }, '<i>in</i>'), label({ class: 'title', x: 0, y: mid + 20 }, '<i>for</i>'));
  D.units.forEach((u, i) => {
    const x = l + step * (i + .5);
    for (const [p, dir] of [['in', -1], ['for', 1]]) {
      const n = counts[p][i];
      if (n) {
        const bar = g('rect', { x: x - Math.min(13, step * .36), width: Math.min(26, step * .72), y: dir < 0 ? mid - n * 10 : mid + 1, height: n * 10 - 1, rx: 2, fill: '#415da5' });
        hover(bar, () => `${n} of ${sum(counts.in) + sum(counts.for)} participants chose <i>${p}</i> with ${unitName(u)}`);
        f.append(bar, g('text', { x, y: dir < 0 ? mid - n * 10 - 4 : mid + n * 10 + 13, 'text-anchor': 'middle' }, n));
      }
    }
    f.append(g('text', { transform: `translate(${x + 3} ${mid + down + 14}) rotate(-38)`, 'text-anchor': 'end', style: 'font-size:11.5px' }, unitName(u)));
  });
  return f;
}
const sum = x => x.reduce((a, b) => a + b, 0);
const OPTIONS = ['none', 'less than half', 'about half', 'more than half', 'the entirety'];
function proportions(s, w, shown) {
  const l = 112, gap = 20, c = (w - l - gap) / 2;
  const ht = 5 * 24 + 34, f = svg(w, ht, `Proportion of the time span in which the event was happening for ${s.t}`);
  OPTIONS.forEach((o, i) => f.append(g('text', { x: l - 12, y: 42 + i * 24, 'text-anchor': 'end' }, o)));
  const hi = Math.max(...shown.flatMap(x => Object.values(x.overlap).flatMap(o => o[1])));
  ['in', 'for'].forEach((p, k) => {
    const x0 = l + k * (c + gap);
    if (!s.overlap[p]) { f.append(label({ x: x0, y: 14 }, `not asked with <i>${p}</i>`)); return; }
    const [mod, n] = s.overlap[p], X = scale([0, hi], [0, c - 26]);
    f.append(label({ class: 'title', x: x0, y: 14 }, `<i>${p}</i> ${mod}`.replace('millenia', 'millennia')), g('line', { class: 'axis', x1: x0, x2: x0, y1: 24, y2: 24 + 120 }));
    n.forEach((v, i) => {
      const bar = g('rect', { x: x0, y: 29 + i * 24, width: Math.max(1, X(v)), height: 15, rx: 2, fill: i ? '#415da5' : '#c65a11' });
      hover(bar, () => `${v} of ${sum(n)} said ${OPTIONS[i]} of it`);
      if (v) f.append(bar);
      f.append(g('text', { x: x0 + (v ? X(v) : 0) + 6, y: 41 + i * 24 }, v));
    });
  });
  return f;
}
function responses(s, mark, shown) {
  const w = width(mark ? .47 : .6, mark ? 600 : 720);
  const weights = s.w ? h('p', { class: 'quiet' }, 'Sense weights ' + [...s.w].filter(x => x[2] >= .005).sort((x, y) => y[2] - x[2]).map(([r, c, m]) => `${senseName(s.v, r)}, ${c} ${two(m)}`).join('. ') + '.')
    : h('p', { class: 'quiet' }, `${senseName(s.v, s.from[0][0])}, ${s.from[0][1]}`);
  return h('div', { class: 'resp', style: mark ? '' : 'max-width:720px' }, h('h3', {}, mark ? h('span', { class: 'mark' }, mark) : null, s.t), weights,
    h('h4', {}, 'Modifier participants chose in Experiment 1a'), durations(s, w, shown),
    h('h4', {}, 'How much of the time span the event took up in Experiment 1b'), proportions(s, w, shown));
}

/* ---- two sentences ---- */
function between(a, b, m, value, w) {
  const X = scale(m.dom, [6, w - 6]), f = svg(w, 64, m.name.replace(/<\/?i>/g, ''));
  const [lo, hi] = [m.get(a), m.get(b)].sort((x, y) => x - y);
  f.append(g('rect', { x: X(lo), width: X(hi) - X(lo), y: 12, height: 26, fill: '#e1ba0d', 'fill-opacity': .3 }));
  for (const s of S) if (s !== a && s !== b) {
    const inside = m.get(s) > lo && m.get(s) < hi;
    f.append(g('line', { x1: X(m.get(s)), x2: X(m.get(s)), y1: 17, y2: 33, stroke: inside ? '#8a7200' : '#c9cfd3', 'stroke-width': 1 }));
  }
  let [xa, xb] = [X(m.get(a)), X(m.get(b))]; const close = Math.abs(xa - xb) < 16;
  for (const [x, n] of [[xa, 'A'], [xb, 'B']]) f.append(g('line', { x1: x, x2: x, y1: 8, y2: 42, stroke: '#45525c', 'stroke-width': 3 }),
    g('text', { class: 'title', x: close ? x + ((n === 'A') === (xa <= xb) ? -6 : 6) : x, y: 58, 'text-anchor': close ? ((n === 'A') === (xa <= xb) ? 'end' : 'start') : 'middle' }, n));
  return f;
}
function ratingStrip(p, w) {
  const X = scale([0, 100], [8, w - 8]), bins = new Map(), f = svg(w, 110, 'Ratings of the pair');
  f.append(g('line', { class: 'axis', x1: 8, x2: w - 8, y1: 74, y2: 74 }));
  for (const r of p.r) {
    const k = Math.round(r / 2.5), n = bins.get(k) ?? 0; bins.set(k, n + 1);
    f.append(hover(g('circle', { cx: X(k * 2.5), cy: 67 - n * 10, r: 4.5, fill: '#415da5' }), () => `rating ${r}`));
  }
  f.append(g('path', { d: `M${X(p.mean * 100)},76l-6,10h12z`, fill: '#45525c' }),
    g('text', { x: 0, y: 104 }, 'completely identical'), g('text', { x: w, y: 104, 'text-anchor': 'end' }, 'extremely different'));
  const top = Math.max(...bins.values());
  if (top > 6) { f.setAttribute('viewBox', `0 ${-(top - 6) * 10} ${w} ${110 + (top - 6) * 10}`); }
  return f;
}
function comparison(a, b) {
  const p = pairOf(a.id, b.id), w = width(.56, 700);
  const left = h('div', {}, MEASURES.map((m, i) => h('div', {}, h('p', { html: m.name + (p ? ` <span class="quiet">match ${two(p.by[i])}</span>` : '') }), between(a, b, m, p?.by[i], w))),
    h('p', { class: 'quiet' }, 'Each line is one of the 312 sentences at its mean across posterior draws. Those in the shaded region lie between A and B.'));
  const stat = (x, text) => h('div', {}, h('p', { class: 'big' }, two(x)), h('p', {}, text));
  return h('section', {}, h('h3', {}, 'A and B compared'),
    h('p', {}, h('span', { class: 'mark' }, 'A'), a.t), h('p', { style: 'margin:6px 0 26px' }, h('span', { class: 'mark' }, 'B'), b.t),
    p ? h('div', { class: 'stats' },
      stat(p.m, 'Aspectual match, the probability that another sentence does not lie between them on any of the three measures'),
      stat(p.s, 'Probability that the two are interpreted under the same sense'), stat(p.mean, 'Mean dissimilarity rating in Experiment 2')) : h('p', { style: 'margin-bottom:26px' }, 'Experiment 2 did not include this pair.'),
    h('div', { class: 'cols compare' }, left, p ? h('div', {}, h('p', {}, 'Ratings in Experiment 2'), ratingStrip(p, width(.36, 460)), h('p', { class: 'quiet' }, `${p.r.length} ratings. The triangle is their mean.`)) : null));
}
function pairTable(ps) {
  const sorts = { match: (x, y) => y.m - x.m, sense: (x, y) => y.s - x.s, rating: (x, y) => x.mean - y.mean };
  const rows = [...ps].sort(sorts[state.sort ?? 'match']);
  const th = (k, t) => h('th', { class: 'n', 'aria-sort': (state.sort ?? 'match') === k ? 'descending' : null }, h('button', { type: 'button', onclick: () => { const y = scrollY; state.sort = k; render(); scrollTo(0, y); } }, t));
  return h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Pairs' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Pair'), th('match', 'Aspectual match'), th('sense', 'Same sense'), th('rating', 'Mean dissimilarity'))),
    h('tbody', {}, rows.map(p => h('tr', {}, h('td', { style: 'padding:7px 12px 7px 0' }, h('a', { href: `#/verb/${p.v}?a=${p.a}&b=${p.b}`, style: 'font-weight:400' }, `${S[p.a].t} ${S[p.b].t}`)),
      h('td', { class: 'n' }, two(p.m)), h('td', { class: 'n' }, two(p.s)), h('td', { class: 'n' }, two(p.mean)))))));
}
const ratedPairs = v => { const ps = P.filter(p => p.v === v); return h('section', {}, h('h3', {}, `Pairs with ${v} rated in Experiment 2`), pairTable(ps)); };

/* ---- variation ---- */
const GROUPS = { participant: 'participant', listid: 'list', sentence: 'sentence', argument_forms: 'argument forms', verb: 'verb',
  mmverb_sense1verb_sense2verb_sense3verb_sense4: 'verb sense', time_unit: 'time unit', duration: 'duration' };
function groupChart(fit, w) {
  const gs = Object.entries(M[fit]).sort((x, y) => y[1].sd[0] - x[1].sd[0]), l = 118, r = 64, hi = Math.max(...gs.map(x => x[1].sd[2]));
  const X = scale([0, hi], [l, w - r]), f = svg(w, gs.length * 32 + 58, 'Standard deviation of the random effects by grouping');
  for (let t = 0; t <= hi; t += hi > 3 ? 1 : .5) f.append(g('line', { class: 'grid', x1: X(t), x2: X(t), y1: 22, y2: gs.length * 32 + 22 }), g('text', { x: X(t), y: gs.length * 32 + 38, 'text-anchor': 'middle' }, t));
  f.append(g('text', { x: w, y: 14, 'text-anchor': 'end' }, 'share'), g('text', { class: 'title', x: (l + w - r) / 2, y: gs.length * 32 + 56, 'text-anchor': 'middle' }, 'Random-effect SD (log-odds)'));
  gs.forEach(([k, d], i) => {
    const y = 38 + i * 32, on = ['verb', 'mmverb_sense1verb_sense2verb_sense3verb_sense4', 'sentence'].includes(k), c = on ? '#415da5' : '#9aa4ab';
    const row = g('g', {}, g('rect', { x: 0, y: y - 16, width: w, height: 32, fill: 'transparent' }), g('text', { class: on ? 'title' : '', x: l - 12, y: y + 4, 'text-anchor': 'end' }, GROUPS[k]),
      g('line', { x1: X(d.sd[1]), x2: X(d.sd[2]), y1: y, y2: y, stroke: c, 'stroke-width': 2 }), g('circle', { cx: X(d.sd[0]), cy: y, r: 5.5, fill: c }),
      g('text', { x: w, y: y + 4, 'text-anchor': 'end' }, (d.share[0] * 100).toFixed(d.share[0] < .01 ? 1 : 0) + '%'));
    hover(row, () => `${GROUPS[k]}<br>SD ${two(d.sd[0])} [${two(d.sd[1])}, ${two(d.sd[2])}]<br>share of variance ${(d.share[0] * 100).toFixed(1)}% [${(d.share[1] * 100).toFixed(1)}, ${(d.share[2] * 100).toFixed(1)}]`);
    f.append(row);
  });
  return f;
}
function strips() {
  const m = MEASURES[state.strip], w = width(1, 1240), l = 108, rowH = 25;
  const rng = v => { const x = byVerb(v).filter(s => state.kinds.has(s.g)).map(m.get); return x.length ? Math.max(...x) - Math.min(...x) : 0; };
  let groups = D.classes.map(c => [c.name, c.pairs.flat()]);
  if (state.order === 'spread') groups = [['', groups.flatMap(x => x[1]).sort((x, y) => rng(y) - rng(x))]];
  const ht = groups.reduce((t, [n, vs]) => t + (n ? 40 : 10) + vs.length * rowH, 0) + 80;
  const X = scale(m.dom, [l, w - 12]), f = svg(w, ht, `Sentences of each verb by ${m.name}`.replace(/<\/?i>/g, ''));
  for (const t of m.ticks) f.append(g('line', { class: 'grid', x1: X(logit(t)), x2: X(logit(t)), y1: 24, y2: ht - 46 }), g('text', { x: X(logit(t)), y: 14, 'text-anchor': 'middle' }, tick(t)), g('text', { x: X(logit(t)), y: ht - 28, 'text-anchor': 'middle' }, tick(t)));
  f.append(label({ class: 'title', x: (l + w) / 2, y: ht - 6, 'text-anchor': 'middle' }, m.name));
  let y = 24;
  for (const [n, vs] of groups) {
    y += n ? 40 : 10;
    if (n) f.append(g('text', { class: 'title', x: 0, y: y - 16 }, n), g('line', { class: 'axis', x1: 0, x2: w, y1: y - 9, y2: y - 9 }));
    for (const v of vs) {
      const xs = byVerb(v).filter(s => state.kinds.has(s.g)), c = y + rowH / 2 - 4;
      const a = g('a', { href: `#/verb/${v}`, 'aria-label': v }, g('text', { x: l - 14, y: c + 4, 'text-anchor': 'end', style: `font-size:14px;font-style:italic;fill:#45525c` }, v));
      f.append(a);
      for (const [i, [id]] of V[v].senses.entries()) {
        const p = xs.filter(s => s.g === 'contentful' && s.from[0][0] === id).map(m.get);
        if (p.length > 1) f.append(g('line', { x1: X(Math.min(...p)), x2: X(Math.max(...p)), y1: c + (i - (V[v].senses.length - 1) / 2) * 4, y2: c + (i - (V[v].senses.length - 1) / 2) * 4, stroke: typeColor(v), 'stroke-opacity': .4, 'stroke-width': 2 }));
      }
      for (const s of xs) {
        const off = s.g === 'contentful' ? (V[v].senses.findIndex(q => q[0] === s.from[0][0]) - (V[v].senses.length - 1) / 2) * 4 : 0;
        const d = shapeMark(X(m.get(s)), c + off, 4.5, s.g, typeColor(v));
        hover(d, () => sentTip(s)); d.onclick = () => { location.hash = `#/verb/${v}?a=${s.id}`; };
        f.append(d);
      }
      y += rowH;
    }
  }
  return f;
}
function variationView() {
  const w = width(.46, 590);
  view.replaceChildren(h('h2', {}, 'How much sentences vary'),
    h('p', { class: 'lead' }, 'The models of Experiments 1a and 1b have random effects for each of these groupings. Verbs, verb senses, and sentences are in blue.'),
    h('div', { class: 'two', style: 'margin-top:34px' }, h('div', {}, h('h3', { html: 'Experiment 1a, choosing <i>in</i>' }), groupChart('cloze', w)),
      h('div', {}, h('h3', {}, 'Experiment 1b, overlap'), groupChart('proportion', w))),
    h('p', { class: 'quiet', style: 'margin-top:14px' }, 'Points are posterior medians and lines are 95% credible intervals. The share is the median share of the total variance.'),
    h('section', {}, h('h3', {}, 'The sentences of each verb'),
      h('div', { class: 'controls' }, radios('strip', 'Measure', MEASURES.map((m, i) => [i, m.short]), state.strip, v => { state.strip = v; }),
        radios('order', 'Order', [['class', 'by class'], ['spread', 'by spread']], state.order, v => { state.order = v; }), kindBoxes()),
      strips(),
      h('div', { class: 'legend' }, key(keyMark('contentful', '#c65a11'), 'manner verb'), key(keyMark('contentful', '#415da5'), 'result verb'), key(keyMark('bleached', '#45525c'), 'bleached'), h('span', {}, 'A line joins the contentful sentences of one sense.'))));
}

/* ---- similarity ---- */
const mix = p => { const a = [0xd7, 0x30, 0x27], b = [0x45, 0x75, 0xb4]; return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * p)).join(',')})`; };
function similarityView() {
  const ps = P.filter(p => state[p.kind] && (!state.verb || p.v === state.verb));
  const w = width(1, 1240), ht = Math.round(Math.max(340, Math.min(580, w * .5))), box = { l: 58, r: 14, t: 8, b: 48 };
  const f = svg(w, ht, 'Mean dissimilarity rating by aspectual match');
  const X = scale([0, 1], [box.l, w - box.r]), Y = scale([0, 1], [ht - box.b, box.t]);
  for (const t of [0, .2, .4, .6, .8, 1]) f.append(g('line', { class: 'grid', x1: X(t), x2: X(t), y1: box.t, y2: ht - box.b }), g('text', { x: X(t), y: ht - box.b + 18, 'text-anchor': 'middle' }, t));
  for (const t of [0, .25, .5, .75, 1]) f.append(g('line', { class: 'grid', x1: box.l, x2: w - box.r, y1: Y(t), y2: Y(t) }), g('text', { x: box.l - 8, y: Y(t) + 4, 'text-anchor': 'end' }, t));
  f.append(g('text', { class: 'title', x: (box.l + w) / 2, y: ht - 6, 'text-anchor': 'middle' }, 'Aspectual match'),
    g('text', { class: 'title', transform: `translate(14 ${(ht - box.b) / 2}) rotate(-90)`, 'text-anchor': 'middle' }, 'Mean dissimilarity rating'));
  for (const r of M.ratings) {
    const kind = r.generality.startsWith('bleached') ? 'cb' : 'cc'; if (!state[kind]) continue;
    f.append(g('path', { d: 'M' + r.x.map((x, i) => `${X(x)},${Y(r.hi[i])}`).join('L') + 'L' + r.x.map((x, i) => `${X(x)},${Y(r.lo[i])}`).reverse().join('L') + 'Z', fill: mix(r.sense), 'fill-opacity': .1 }));
  }
  for (const p of ps) {
    const c = g('circle', { class: 'pt', cx: X(p.m), cy: Y(p.mean), r: state.verb ? 6 : 4.5, ...(p.kind === 'cc' ? { fill: mix(p.s), 'fill-opacity': .75 } : { fill: '#fff', style: `stroke:${mix(p.s)};stroke-width:1.8` }) });
    hover(c, () => `${S[p.a].t}<br>${S[p.b].t}<br>match ${two(p.m)}, same sense ${two(p.s)}, dissimilarity ${two(p.mean)}`);
    c.onclick = () => { location.hash = `#/verb/${p.v}?a=${p.a}&b=${p.b}`; };
    f.append(c);
  }
  for (const r of M.ratings) {
    const kind = r.generality.startsWith('bleached') ? 'cb' : 'cc'; if (!state[kind]) continue;
    f.append(g('path', { d: 'M' + r.x.map((x, i) => `${X(x)},${Y(r.y[i])}`).join('L'), fill: 'none', stroke: mix(r.sense), 'stroke-width': 3, 'stroke-dasharray': kind === 'cb' ? '9 7' : null, 'pointer-events': 'none' }));
  }
  const check = (k, t) => h('label', {}, h('input', { type: 'checkbox', checked: state[k], onchange: e => { state[k] = e.target.checked; render(); } }), t);
  view.replaceChildren(h('h2', {}, 'Aspectual match and judged similarity'),
    h('p', { class: 'lead' }, 'Each point is a pair of sentences with the same verb from Experiment 2. Lower ratings mean greater similarity. The lines are the model’s expected ratings for pairs whose same-sense probability is 0 or 1, with 95% credible intervals.'),
    h('div', { class: 'controls' }, h('label', {}, 'Verb', h('select', { onchange: e => { state.verb = e.target.value; render(); } }, h('option', { value: '' }, 'all verbs'), Object.keys(V).sort().map(v => h('option', { value: v, selected: v === state.verb }, v)))),
      h('fieldset', {}, h('legend', {}, 'Pairs'), check('cc', 'contentful and contentful'), check('cb', 'contentful and bleached')),
      h('button', { class: 'button', type: 'button', onclick: () => download(ps) }, `Download ${ps.length} pairs`)),
    f, h('div', { class: 'legend' }, key(keyMark('contentful', mix(0)), 'same-sense probability 0'), key(keyMark('contentful', mix(1)), 'same-sense probability 1'),
      key(keyMark('contentful', '#45525c'), 'contentful and contentful, solid line'), key(keyMark('bleached', '#45525c'), 'contentful and bleached, dashed line')),
    h('section', {}, h('h3', {}, 'Pairs'), pairTable(ps)));
}
function download(ps) {
  const q = x => `"${String(x).replace(/"/g, '""')}"`;
  const lines = ['verb,sentence1,sentence2,generality1,generality2,aspect_match,match_cloze,match_overlap_in,match_overlap_for,p_same_sense,mean_dissimilarity,n_ratings',
    ...ps.map(p => [p.v, q(S[p.a].t), q(S[p.b].t), S[p.a].g, S[p.b].g, p.m, ...p.by, p.s, p.mean.toFixed(4), p.r.length].join(','))];
  const u = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }));
  const a = h('a', { href: u, download: 'aspect-is-not-fixed-pairs.csv' }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
}

/* ---- routing ---- */
function render() {
  tip.hidden = true;
  const [path, query] = location.hash.slice(2).split('?'), [name, arg] = path.split('/');
  const tab = ['variation', 'similarity', 'layers'].includes(name) ? name : 'verbs';
  document.querySelectorAll('.aspect-explorer .tabs a').forEach(a => (a.hash === `#/${tab}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (name === 'verb' && V[arg]) verbView(arg, new URLSearchParams(query)); else if (name === 'variation') variationView();
  else if (name === 'similarity') similarityView(); else if (name === 'layers') void renderLayers(view); else verbsView();
}
addEventListener('hashchange', () => {
  render();
  const y = document.querySelector('.aspect-explorer').getBoundingClientRect().top + scrollY;
  if (scrollY > y) scrollTo({ top: y, behavior: 'instant' });
  if (location.hash.includes('/verb/') && scrollY < y) scrollTo({ top: y, behavior: 'instant' });
});
let last = innerWidth;
addEventListener('resize', () => { if (innerWidth !== last) { last = innerWidth; render(); } });
render();
