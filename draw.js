// Drawing: net shapes to SVG (every name goes in as a text node, never as markup), the print pages, the numbers
// card and the circle diagram.
import { pages, scaleBar, PAPERS, MARGIN } from './net.js';
import { graphemes, UNDERLINE, frac, iso } from './core.js';

const NS = 'http://www.w3.org/2000/svg';
export function el(tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}
// Width guess in the label's own units (no DOM needed, so print pages and tests agree): wide scripts, emoji and
// W/M count a full em, other capitals and digits 0.7, the rest 0.55. It errs wide, so a long name is squeezed, never spilled.
const em = g => (/[\u1100-\uFFFF\p{Extended_Pictographic}]/u.test(g) || /^[\uD800-\uDBFF]/.test(g) ? 1 : /[WM@]/.test(g) ? 1 : /[A-Z0-9]/.test(g) ? 0.7 : 0.55);
export const approxWidth = (s, size) => graphemes(s).reduce((w, g) => w + em(g), 0) * size;
const STYLE = {
  tab: c => ({ fill: '#e4e7ea', stroke: c, 'stroke-width': 0.3 }),
  glue: () => ({ fill: '#e4e7ea', stroke: 'none' }),
  face: c => ({ fill: '#fff', stroke: 'none' }),
  cut: c => ({ stroke: c, 'stroke-width': 0.5, 'stroke-linecap': 'round' }),
  fold: () => ({ stroke: '#888', 'stroke-width': 0.3, 'stroke-dasharray': '1.5 1.2' }),
  scale: () => ({ stroke: '#111', 'stroke-width': 0.4 }),
};
export function drawShapes(parent, shapes) {
  for (const s of shapes) {
    if (s.t === 'poly') parent.append(el('polygon', { points: s.pts.map(p => p.map(v => +v.toFixed(3)).join(',')).join(' '), ...STYLE[s.kind](s.colour) }));
    else if (s.t === 'line') parent.append(el('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, ...STYLE[s.kind](s.colour) }));
    else if (s.t === 'text') {
      const w = approxWidth(s.text, s.size), fit = s.fit && w > s.fit;
      const t = el('text', {
        class: s.role, x: s.x, y: s.y, 'font-size': s.size, 'text-anchor': s.anchor || 'middle', fill: s.fill, 'font-weight': s.weight,
        'font-family': 'Helvetica, Arial, sans-serif', textLength: fit ? s.fit : undefined, lengthAdjust: fit ? 'spacingAndGlyphs' : undefined,
        transform: s.rotate ? `rotate(${s.rotate} ${s.x} ${s.y - 0.8})` : undefined, direction: 'ltr', 'unicode-bidi': 'plaintext',
      }, s.text);
      parent.append(t);
      if (s.underline) { const h = Math.min(w, s.fit || w) / 2; parent.append(el('line', { x1: s.x - h, x2: s.x + h, y1: s.y + 1.2, y2: s.y + 1.2, stroke: s.fill, 'stroke-width': 0.8 })); }
    }
  }
}
export function pageSVG(paper, shapes) {
  const svg = el('svg', { width: `${paper.w}mm`, height: `${paper.h}mm`, viewBox: `0 0 ${paper.w} ${paper.h}` });
  drawShapes(svg, shapes);
  return svg;
}

export const caption = game => (f, i) => {
  const next = game.friends[(i + 1) % game.friends.length].name;
  return game.mode === 'flips' ? `${iso(f.name)}: beats ${iso(next)} (one die each)` : `${iso(f.name)}: beats ${iso(next)}`;
};
export function netPages(game, paperKey) {
  const cap = caption(game);
  return pages(paperKey, game.friends.map((f, i) => ({ ...f, i })), f => cap(f, f.i));
}

// Numbers card: for people with blank dice (write the numbers on), and the rules.
export function cardShapes(game, paperKey) {
  const paper = PAPERS[paperKey], x = MARGIN, out = [...scaleBar(x, MARGIN)];
  out[0] = { ...out[0], text: 'rockdice numbers card: write these on blank dice, one friend per die.' };
  let y = MARGIN + 22;
  const say = (text, size = 3.2, weight = 400) => { out.push({ t: 'text', x, y, text, size, anchor: 'start', fill: '#111', weight }); y += size * 1.7; };
  say('How to play', 4.4, 700);
  say('Two friends each roll their own die. The higher number wins.');
  say('The same number is a tie: it counts for neither side (roll again if you want a winner).');
  say('Around the circle, every friend beats the next one more often than not (row "beats" below).');
  if (game.mode === 'flips') say('Flip: roll your die twice and add the two numbers. Now the circle runs backwards: the next friend beats you.');
  y += 4;
  const n = game.friends.length;
  game.friends.forEach((f, i) => {
    const e = game.check.edges[i], next = game.friends[(i + 1) % n].name;
    out.push({ t: 'poly', kind: 'tab', pts: [[x, y - 5], [x + 5, y - 5], [x + 5, y], [x, y]], colour: f.colour });
    out.push({ t: 'text', role: 'name', x: x + 7, y: y - 0.8, text: f.name, size: 4.2, anchor: 'start', fill: f.colour, weight: 700, fit: 40 });
    f.faces.forEach((v, k) => {
      const cx = x + 56 + k * 13;
      out.push({ t: 'poly', kind: 'face', pts: [[cx - 5.5, y - 6], [cx + 5.5, y - 6], [cx + 5.5, y + 2], [cx - 5.5, y + 2]], colour: f.colour });
      out.push({ t: 'line', x1: cx - 5.5, y1: y - 6, x2: cx + 5.5, y2: y - 6, kind: 'cut', colour: f.colour });
      out.push({ t: 'line', x1: cx - 5.5, y1: y + 2, x2: cx + 5.5, y2: y + 2, kind: 'cut', colour: f.colour });
      out.push({ t: 'text', x: cx, y: y, text: String(v), size: 5, fill: '#111', weight: 700, underline: UNDERLINE.has(v) });
    });
    out.push({ t: 'text', x: x + 56 + 6 * 13, y: y - 0.8, text: `beats ${next} in ${e.one.w} of 36`, size: 3.2, anchor: 'start', fill: '#333', fit: paper.w - MARGIN - (x + 56 + 6 * 13) });
    y += 13;
  });
  y += 2;
  say('Underlined numbers (6, 9, 16, 18, 19) are underlined so they are not misread upside down.', 3);
  say('Ties count for neither side. Odds are exact counts out of 36 rolls (one die) or 1296 (two dice each).', 3);
  return [{ paper, shapes: out }];
}

export function fillPrint(area, pagesList) {
  area.replaceChildren(...pagesList.map(p => {
    const d = document.createElement('div');
    d.className = 'page'; d.style.width = `${p.paper.w}mm`; d.style.height = `${p.paper.h}mm`;
    d.append(pageSVG(p.paper, p.shapes));
    return d;
  }));
  document.getElementById('pageSize').textContent = `@page { size: ${pagesList[0].paper.w}mm ${pagesList[0].paper.h}mm; margin: 0; }`;
}

// The circle: friends on a ring, an arrow from each to the one they beat, labelled with the exact chance.
// view 'one': friend i -> i+1 (one die). view 'two': i+1 -> i (two dice each; flips mode only).
export function drawRing(svg, game, view, { W = 360, H = 330, R = 118, font = 13 } = {}) {
  svg.replaceChildren();
  const n = game.friends.length, cx = W / 2, cy = H / 2 + 2, pos = i => { const a = -Math.PI / 2 + (2 * Math.PI * i) / n; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; };
  const defs = el('defs');
  const mk = el('marker', { id: 'ah', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' });
  mk.append(el('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#17212b' }));
  defs.append(mk);
  svg.append(defs);
  const r = 22;
  game.check.edges.forEach(e => {
    const [from, to] = view === 'two' ? [e.j, e.i] : [e.i, e.j], c = view === 'two' ? e.two : e.one;
    const [x1, y1] = pos(from), [x2, y2] = pos(to), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    const ux = dx / L, uy = dy / L, bend = 0.18 * L;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; // the arrow bows outward from the centre
    const ox = (x1 + x2) / 2 - cx, oy = (y1 + y2) / 2 - cy, ol = Math.hypot(ox, oy) || 1, qx = mx + (ox / ol) * bend, qy = my + (oy / ol) * bend;
    svg.append(el('path', { d: `M${x1 + ux * r},${y1 + uy * r} Q${qx},${qy} ${x2 - ux * r},${y2 - uy * r}`, fill: 'none', stroke: '#17212b', 'stroke-width': 1.6, 'marker-end': 'url(#ah)' }));
    const lx = (x1 + x2) / 4 + qx / 2 + (ox / ol) * (n > 5 ? 20 : 14), ly = (y1 + y2) / 4 + qy / 2 + (oy / ol) * (n > 5 ? 20 : 14);
    const f = frac(c.w, c.of);
    svg.append(el('text', { x: lx, y: ly + 4, 'text-anchor': 'middle', 'font-size': font - 1, 'font-weight': 700, fill: '#17212b', stroke: '#fff', 'stroke-width': 4, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }, f.str));
  });
  game.friends.forEach((f, i) => {
    const [x, y] = pos(i);
    svg.append(el('circle', { cx: x, cy: y, r, fill: f.colour }));
    const name = graphemes(f.name), short = name.length > 7 ? name.slice(0, 6).join('') + '…' : f.name;
    svg.append(el('text', { x, y: y + 4.5, 'text-anchor': 'middle', 'font-size': font, 'font-weight': 700, fill: '#fff', direction: 'ltr', 'unicode-bidi': 'plaintext' }, short));
  });
}
