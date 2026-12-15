// Rolling for the duel and the tournament. Fair faces from crypto.getRandomValues (rejection sampling, no modulo bias).
const buf = new Uint32Array(64);
let left = 0;
function u32() { if (!left) { crypto.getRandomValues(buf); left = buf.length; } return buf[--left]; }
export function face() { for (;;) { const x = u32(); if (x < 4294967292) return x % 6; } } // 4294967292 = 6 * 715827882
// One roll of a friend: `count` dice, added. Returns { faces, total }.
export function roll(die, count) {
  const faces = Array.from({ length: count }, () => die[face()]);
  return { faces, total: faces.reduce((a, b) => a + b, 0) };
}
// k duels of a against b; tally { a, b, tie }.
export function duel(a, b, count, k, tally = { a: 0, b: 0, tie: 0 }) {
  for (let i = 0; i < k; i++) {
    const x = roll(a, count).total, y = roll(b, count).total;
    if (x > y) tally.a++; else if (x < y) tally.b++; else tally.tie++;
  }
  return tally;
}
