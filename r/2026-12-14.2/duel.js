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
// Score one duel into a tally { a, b, tie } (ties count for neither side).
export function settle(ra, rb, tally) {
  if (ra.total > rb.total) tally.a++; else if (ra.total < rb.total) tally.b++; else tally.tie++;
}
// k duels of a against b.
export function duel(a, b, count, k, tally = { a: 0, b: 0, tie: 0 }) {
  for (let i = 0; i < k; i++) settle(roll(a, count), roll(b, count), tally);
  return tally;
}
