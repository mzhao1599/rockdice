// Paper-die bias proxy (from the kill-test's an.py): every face's chance is scaled by a factor in [1-eps, 1+eps]
// and the die renormalised. Used by build-sets.mjs (a flips set ships only if it survives every trial) and test/bias.mjs.
// A set's identity up to who sits where: each die's faces sorted, the circle turned to its smallest rotation.
export const canon = dice => {
  const d = dice.map(x => [...x].sort((a, b) => a - b).join(' '));
  return d.map((_, k) => [...d.slice(k), ...d.slice(0, k)].join('|')).sort()[0];
};
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const norm = w => { const t = w.reduce((a, b) => a + b, 0); return w.map(x => x / t); };
export const randomWeights = (r, eps) => norm(Array.from({ length: 6 }, () => 1 + eps * (2 * r() - 1)));
// P(a wins) - P(a loses), one die each, faces weighted pa / pb
export function edge1(a, pa, b, pb) {
  let m = 0;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) m += a[i] > b[j] ? pa[i] * pb[j] : a[i] < b[j] ? -pa[i] * pb[j] : 0;
  return m;
}
const dist2 = (a, p) => { const out = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) out.push([a[i] + a[j], p[i] * p[j]]); return out; };
export function edge2(a, pa, b, pb) {
  const A = dist2(a, pa), B = dist2(b, pb);
  let m = 0;
  for (const [x, p] of A) for (const [y, q] of B) m += x > y ? p * q : x < y ? -p * q : 0;
  return m;
}
// One die: the sign of the win-minus-loss margin is bilinear in the two dice's weights, so its minimum over the
// +-eps box is at a corner: checking all 2^12 corners per edge is exact. Returns the smallest margin seen.
export function worstCorner1(dice, eps) {
  let worst = Infinity;
  const n = dice.length, corner = m => norm(Array.from({ length: 6 }, (_, i) => 1 + eps * ((m >> i) & 1 ? 1 : -1)));
  const C = Array.from({ length: 64 }, (_, m) => corner(m));
  for (let i = 0; i < n; i++) for (const pa of C) for (const pb of C) worst = Math.min(worst, edge1(dice[i], pa, dice[(i + 1) % n], pb));
  return worst;
}
// Random trials: how many of N keep every one-die edge and (flips) every two-dice reversal.
export function trials(dice, eps, N, seed, flips) {
  const r = rng(seed), n = dice.length;
  let cycle = 0, rev = 0;
  for (let t = 0; t < N; t++) {
    const p = dice.map(() => randomWeights(r, eps));
    let ok = true, okr = true;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (edge1(dice[i], p[i], dice[j], p[j]) <= 0) ok = false;
      if (flips && edge2(dice[j], p[j], dice[i], p[i]) <= 0) okr = false;
    }
    cycle += ok; rev += okr;
  }
  return { N, cycle, rev };
}
