// Net geometry: folding the net puts the 6 faces on 6 distinct sides of a cube; the 14 cut edges glue in 7 pairs
// with exactly one tab per pair; no tab overlaps a square or another tab; each friend's 6 faces and name are drawn;
// pages hold 6 nets inside the margins of A4 and Letter at 1 unit = 1 mm, with a 50 mm scale bar.
import { fold, TABS, tabPoly, CELLS, S, NET_BOX, netShapes, pages, PAPERS, MARGIN } from '../net.js';
import { makeGame } from '../core.js';
import { ok, note, done } from './lib.mjs';

const f = fold();
ok(new Set(f.normals).size === 6, `6 distinct face normals: ${f.normals.join(' ')}`);
ok(f.normals.every(v => v.split(',').map(Number).filter(x => x !== 0).length === 1), 'each normal is an axis direction');
ok(f.cut.length === 14, `14 cut edges (${f.cut.length})`);
ok(f.seams.length === 7 && f.seams.every(p => p.length === 2), '7 seams, 2 edges each');
ok(CELLS[4][0] === 1 && CELLS[5][0] === 1 && CELLS.slice(0, 4).every(([x, y], k) => x === k && y === 1), 'strip of 4, top and bottom on square 2');
ok(TABS.length === 7, '7 glue tabs');
ok(f.seams.every(p => p.filter(e => TABS.some(t => t.k === e.k && t.side === e.side)).length === 1), 'exactly one tab per seam');
// convex polygon overlap with positive area (separating axis test, touching counts as apart)
const axes = P => P.map((p, i) => { const q = P[(i + 1) % P.length]; return [q[1] - p[1], p[0] - q[0]]; });
const proj = (P, a) => P.map(p => p[0] * a[0] + p[1] * a[1]);
const overlap = (A, B) => [...axes(A), ...axes(B)].every(a => { const pa = proj(A, a), pb = proj(B, a); return Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) > 1e-6; });
const squares = CELLS.map(([x, y]) => [[x * S, y * S], [x * S + S, y * S], [x * S + S, y * S + S], [x * S, y * S + S]]);
const tabs = TABS.map(t => tabPoly(t.k, t.side));
ok(tabs.every(T => squares.every(Q => !overlap(T, Q))), 'no tab overlaps a square');
ok(tabs.every((T, i) => tabs.every((U, j) => i === j || !overlap(T, U))), 'no tab overlaps another tab');
ok(squares.every((Q, i) => squares.every((R, j) => i === j || !overlap(Q, R))), 'squares do not overlap');

const game = makeGame(['Ava', 'Ben', 'Cleo', 'Dev', 'Eli', 'Fay', 'Gus', 'Hana'], 'flips', 0);
for (const fr of game.friends) {
  const sh = netShapes(fr, 0, 0), faces = sh.filter(s => s.t === 'poly' && s.kind === 'face'), nums = sh.filter(s => s.t === 'text' && s.size === 9.5);
  ok(faces.length === 6 && nums.map(s => +s.text).join() === fr.faces.join(), `${fr.name}: 6 faces carry ${fr.faces.join(' ')} in order`);
  ok(sh.filter(s => s.t === 'text' && s.text === fr.name).length === 6, `${fr.name}: name on every face`);
  ok(sh.filter(s => s.t === 'line' && s.kind === 'cut').length === 14 && sh.filter(s => s.t === 'line' && s.kind === 'fold').length === 5, `${fr.name}: 14 cut lines, 5 fold lines`);
  ok(nums.every(s => s.underline === [6, 9, 16, 18, 19].includes(+s.text)), `${fr.name}: 6/9/16/18/19 underlined, others not`);
}
for (const key of Object.keys(PAPERS)) for (let n = 3; n <= 8; n++) {
  const P = pages(key, game.friends.slice(0, n)), paper = PAPERS[key];
  ok(P.length === Math.ceil(n / 6) && P.every((p, i) => p.nets.length === Math.min(6, n - 6 * i)), `${key} n=${n}: ${P.length} page(s), 6 nets per page`);
  for (const p of P) {
    const pts = p.shapes.flatMap(s => s.t === 'poly' ? s.pts : s.t === 'line' ? [[s.x1, s.y1], [s.x2, s.y2]] : [[s.x, s.y]]);
    ok(pts.every(([x, y]) => x >= MARGIN - 1e-6 && y >= MARGIN - 1e-6 && x <= paper.w - MARGIN + 1e-6 && y <= paper.h - MARGIN + 1e-6), `${key} n=${n}: everything inside the ${MARGIN} mm margins`);
    ok(p.nets.every((a, i) => p.nets.every((b, j) => i === j || a.box[2] <= b.box[0] || b.box[2] <= a.box[0] || a.box[3] <= b.box[1] || b.box[3] <= a.box[1])), `${key} n=${n}: nets do not overlap`);
    const bar = p.shapes.filter(s => s.t === 'line' && s.kind === 'scale'), long = bar.find(s => s.y1 === s.y2);
    ok(long && long.x2 - long.x1 === 50 && bar.length === 7, `${key} n=${n}: 50 mm scale bar with 10 mm ticks`);
  }
}
note(`square ${S} mm, tab ${NET_BOX[0] * -1} mm, net ${NET_BOX[2] - NET_BOX[0]} x ${NET_BOX[3] - NET_BOX[1]} mm`);
done('net');
