// The paper die: a cube net in millimetres, as plain shapes (no DOM; the page draws them as SVG, the tests check them).
// The net is a strip of 4 squares with one square above and one below square 2. Folding it is simulated in 3D, so
// the 7 glue tabs (one per seam: 14 cut edges glue in 7 pairs) come from the fold, not from a hand-made list.
import { UNDERLINE } from './core.js';

export const S = 21, TAB = 6; // square side and tab depth, mm (6 nets fit one A4 or Letter page)
export const CELLS = [[0, 1], [1, 1], [2, 1], [3, 1], [1, 0], [1, 2]]; // [x, y] in squares; face k of the die is CELLS[k]
export const PAPERS = { a4: { w: 210, h: 297, name: 'A4' }, letter: { w: 215.9, h: 279.4, name: 'Letter' } };
const SIDES = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };

const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
const app = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
// Rolling onto the neighbour at +x turns the outward normal z into x; at +y, z into y (the cube folds behind the page).
const ROT = { R: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], L: [[0, 0, -1], [0, 1, 0], [1, 0, 0]], B: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], T: [[1, 0, 0], [0, 0, -1], [0, 1, 0]] };

// fold(): each square's orientation in 3D, the outward normal of each face, and the 7 seams (pairs of cut edges).
export function fold(cells = CELLS) {
  const at = new Map(cells.map(([x, y], k) => [`${x},${y}`, k]));
  const M = new Map([[0, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]]]), queue = [0];
  while (queue.length) {
    const k = queue.shift(), [x, y] = cells[k];
    for (const [s, [dx, dy]] of Object.entries(SIDES)) {
      const j = at.get(`${x + dx},${y + dy}`);
      if (j !== undefined && !M.has(j)) { M.set(j, mul(M.get(k), ROT[s])); queue.push(j); }
    }
  }
  const normals = cells.map((_, k) => app(M.get(k), [0, 0, 1]).join(','));
  const cut = []; // every edge with no square on the other side
  cells.forEach(([x, y], k) => {
    for (const [s, [dx, dy]] of Object.entries(SIDES)) {
      if (at.has(`${x + dx},${y + dy}`)) continue;
      cut.push({ k, side: s, key: [normals[k], app(M.get(k), [dx, dy, 0]).join(',')].sort().join('|') });
    }
  });
  const seams = new Map();
  for (const e of cut) seams.set(e.key, [...(seams.get(e.key) || []), e]);
  return { normals, cut, seams: [...seams.values()] };
}

// Ends of a cut edge, in mm, walking it so the outside is on the left.
function edgeEnds(k, side) {
  const [x, y] = CELLS[k], X = x * S, Y = y * S;
  return { T: [[X, Y], [X + S, Y]], R: [[X + S, Y], [X + S, Y + S]], B: [[X + S, Y + S], [X, Y + S]], L: [[X, Y + S], [X, Y]] }[side];
}
export function tabPoly(k, side) {
  const [[ax, ay], [bx, by]] = edgeEnds(k, side), ux = (bx - ax) / S, uy = (by - ay) / S, ox = uy, oy = -ux; // o: outward
  return [[ax, ay], [ax + TAB * (ux + ox), ay + TAB * (uy + oy)], [bx - TAB * (ux - ox), by - TAB * (uy - oy)], [bx, by]];
}
const bbox = pts => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

// One tab per seam, choosing the edge of each pair so the whole net (squares and tabs) has the smallest footprint.
export const TABS = (() => {
  const { seams } = fold(), squares = CELLS.flatMap(([x, y]) => [[x * S, y * S], [x * S + S, y * S + S]]);
  let best = null;
  for (let m = 0; m < 1 << seams.length; m++) {
    const pick = seams.map((p, i) => p[(m >> i) & 1]), b = bbox([...squares, ...pick.flatMap(e => tabPoly(e.k, e.side))]);
    const area = (b[2] - b[0]) * (b[3] - b[1]);
    if (!best || area < best.area - 1e-9) best = { area, pick, b };
  }
  return best.pick.map(e => ({ k: e.k, side: e.side }));
})();
export const NET_BOX = bbox([...CELLS.flatMap(([x, y]) => [[x * S, y * S], [x * S + S, y * S + S]]), ...TABS.flatMap(e => tabPoly(e.k, e.side))]);

// The shapes of one friend's net, with its top-left corner (tabs included) at (ox, oy). Shapes:
//   poly {pts, kind: 'glue'|'tab'|'face'}, line {x1,y1,x2,y2, kind: 'cut'|'fold'}, text {x, y, text, size, ...}
export function netShapes(friend, ox, oy) {
  const dx = ox - NET_BOX[0], dy = oy - NET_BOX[1], P = ([x, y]) => [x + dx, y + dy], out = [];
  for (const t of TABS) {
    const pts = tabPoly(t.k, t.side).map(P), c = pts.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
    out.push({ t: 'poly', kind: 'glue', pts, colour: friend.colour }); // fill only: its hinge is a fold line, its other 3 edges are cut lines
    for (let i = 1; i < 4; i++) out.push({ t: 'line', x1: pts[i - 1][0], y1: pts[i - 1][1], x2: pts[i][0], y2: pts[i][1], kind: 'cut', colour: friend.colour });
    out.push({ t: 'text', x: c[0], y: c[1] + 0.8, role: 'glue', text: 'glue', size: 2.2, fill: '#777', rotate: { T: 0, B: 0, L: -90, R: 90 }[t.side] });
  }
  CELLS.forEach(([x, y], k) => {
    const [X, Y] = P([x * S, y * S]), v = friend.faces[k];
    out.push({ t: 'poly', kind: 'face', pts: [[X, Y], [X + S, Y], [X + S, Y + S], [X, Y + S]], colour: friend.colour });
    out.push({ t: 'text', x: X + S / 2, y: Y + S * 0.6, role: 'num', text: String(v), size: 9.5, weight: 700, fill: '#111', underline: UNDERLINE.has(v) });
    out.push({ t: 'text', x: X + S / 2, y: Y + S - 2, role: 'name', text: friend.name, size: 2.6, fill: friend.colour, weight: 600, fit: S - 3 });
  });
  const at = new Set(CELLS.map(([x, y]) => `${x},${y}`)), hinge = new Set(TABS.map(t => `${t.k}${t.side}`));
  CELLS.forEach(([x, y], k) => {
    for (const [s, [ddx, ddy]] of Object.entries(SIDES)) {
      const shared = at.has(`${x + ddx},${y + ddy}`);
      if (shared && (s === 'L' || s === 'T')) continue; // each fold line once
      const [a, b] = edgeEnds(k, s).map(P);
      out.push({ t: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], kind: shared || hinge.has(`${k}${s}`) ? 'fold' : 'cut', colour: friend.colour });
    }
  });
  return out;
}

// Pages: 2 columns x 3 rows of nets, a caption over each, a 50 mm scale bar at the top of every page.
export const MARGIN = 10, HEAD = 16, CAPTION = 5;
export function pages(paperKey, friends, caption = f => f.name) {
  const paper = PAPERS[paperKey], w = NET_BOX[2] - NET_BOX[0], h = NET_BOX[3] - NET_BOX[1];
  const colW = (paper.w - 2 * MARGIN) / 2, rowH = (paper.h - 2 * MARGIN - HEAD) / 3, out = [];
  friends.forEach((f, i) => {
    const p = Math.floor(i / 6), slot = i % 6, col = slot % 2, row = Math.floor(slot / 2);
    if (!out[p]) out[p] = { paper, shapes: scaleBar(MARGIN, MARGIN), nets: [] };
    const x = MARGIN + col * colW + (colW - w) / 2, y = MARGIN + HEAD + row * rowH + CAPTION + (rowH - CAPTION - h) / 2;
    out[p].nets.push({ i, box: [x, y, x + w, y + h] });
    out[p].shapes.push({ t: 'text', x: x + w / 2, y: y - 2, text: caption(f), size: 3.2, fill: f.colour, weight: 700, fit: w });
    out[p].shapes.push(...netShapes(f, x, y));
  });
  return out;
}
export function scaleBar(x, y) {
  const out = [{ t: 'text', x, y: y + 3.5, text: 'rockdice: cut the solid lines, fold the dashed ones, glue the grey tabs.', size: 3.4, anchor: 'start', fill: '#111', weight: 700 }];
  out.push({ t: 'line', x1: x, y1: y + 9, x2: x + 50, y2: y + 9, kind: 'scale', colour: '#111' });
  for (let k = 0; k <= 50; k += 10) out.push({ t: 'line', x1: x + k, y1: y + 7, x2: x + k, y2: y + 11, kind: 'scale', colour: '#111' });
  out.push({ t: 'text', x: x + 53, y: y + 10.2, text: 'This bar is 50 mm. If it is not, print at 100% ("actual size").', size: 2.8, anchor: 'start', fill: '#111' });
  return out;
}
