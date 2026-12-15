// Exact rational checks for every shipped set, recomputed here from scratch (not through core.js), plus the page's
// own check (core.checkSet) agreeing. Claims: strongest n=3 every edge >= 7/12, n>=4 every edge >= 2/3 (one die);
// flips every edge >= 7/12 one die AND two dice each the next friend wins >= 120/1296 more often than they lose.
// Ties count for neither side. Also: faces are integers 1..19, at least 3 distinct sets per n and mode.
import { SETS } from '../sets.js';
import { checkSet, makeGame } from '../core.js';
import { ok, note, done } from './lib.mjs';

const cmp = (A, B) => { let w = 0, l = 0; for (const x of A) for (const y of B) { if (x > y) w++; if (x < y) l++; } return [w, l]; };
const totals = d => d.flatMap(x => d.map(y => x + y));
const canon = dice => { const d = dice.map(x => [...x].sort((a, b) => a - b).join(' ')); return d.map((_, k) => [...d.slice(k), ...d.slice(0, k)].join('|')).sort()[0]; };
const summary = {};
for (const mode of ['strongest', 'flips']) for (let n = 3; n <= 8; n++) {
  const list = SETS[mode][n] || [];
  ok(list.length >= 3, `${mode} n=${n}: ${list.length} sets (want >= 3)`);
  ok(new Set(list.map(canon)).size === list.length, `${mode} n=${n}: sets are distinct up to rotation`);
  let minOne = 36, minMargin = 1296;
  list.forEach((dice, v) => {
    const tag = `${mode} n=${n} v=${v}`;
    ok(dice.length === n && dice.every(d => d.length === 6 && d.every(f => Number.isInteger(f) && f >= 1 && f <= 19)), `${tag}: ${n} dice, 6 faces each, 1..19`);
    for (let i = 0; i < n; i++) {
      const a = dice[i], b = dice[(i + 1) % n], [w, l] = cmp(a, b);
      minOne = Math.min(minOne, w);
      ok(w > l, `${tag} edge ${i}: one die ${w}/36 beats ${l}/36`);
      if (mode === 'strongest') ok(w >= (n === 3 ? 21 : 24), `${tag} edge ${i}: ${w}/36 >= ${n === 3 ? '7/12' : '2/3'}`);
      else {
        ok(w >= 21, `${tag} edge ${i}: ${w}/36 >= 7/12`);
        const [w2, l2] = cmp(totals(b), totals(a)); // the next friend's two dice vs this friend's two dice
        minMargin = Math.min(minMargin, w2 - l2);
        ok(w2 - l2 >= 120, `${tag} edge ${i}: reversal ${w2}/1296 vs ${l2}/1296, margin ${w2 - l2} >= 120`);
      }
    }
    const c = checkSet(dice, mode);
    ok(c.ok, `${tag}: core.checkSet agrees (${c.why.join('; ')})`);
    ok(makeGame(Array.from({ length: n }, (_, k) => 'P' + k), mode, v).friends.every((f, k) => f.faces === dice[k]), `${tag}: makeGame hands out this set`);
  });
  summary[`${mode} ${n}`] = { sets: list.length, minOneDie: `${minOne}/36`, ...(mode === 'flips' ? { minReversalMargin: `${minMargin}/1296` } : {}) };
}
// the check must also refuse bad sets (so a broken set can never be shown)
const s3 = SETS.flips[3][0];
ok(!checkSet(s3.map(d => d.map(() => 5)), 'strongest').ok, 'checkSet refuses a set of all-equal dice');
ok(!checkSet([...s3].reverse(), 'flips').ok, 'checkSet refuses a reversed circle');
ok(!checkSet(s3.map(d => d.map(f => f - 1 || 0)), 'flips').ok, 'checkSet refuses a face of 0');
note(JSON.stringify(summary));
done('sets');
