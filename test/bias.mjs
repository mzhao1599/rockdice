// Paper-bias robustness for every shipped set (each face up to 3% more or less likely, then renormalised).
//   one die (both modes): exact, because the sign of win-minus-loss is bilinear in the weights, so checking all
//   2^12 corners per edge covers the whole box;
//   two dice (flips): 2000 random trials per set with a seed the builder did not use (a model, not a proof).
import { SETS } from '../sets.js';
import { worstCorner1, trials } from '../tools/search/bias.mjs';
import { ok, note, done } from './lib.mjs';

let worstOne = Infinity, nTrials = 0;
for (const mode of ['strongest', 'flips']) for (let n = 3; n <= 8; n++) SETS[mode][n].forEach((dice, v) => {
  const w = worstCorner1(dice, 0.03);
  worstOne = Math.min(worstOne, w);
  ok(w > 0, `${mode} n=${n} v=${v}: one-die cycle survives every +-3% corner (worst margin ${w.toFixed(4)})`);
  if (mode === 'flips') {
    const t = trials(dice, 0.03, 2000, 1234 + n * 10 + v, true);
    nTrials += t.N;
    ok(t.cycle === t.N && t.rev === t.N, `${mode} n=${n} v=${v}: ${t.cycle}/${t.N} cycle, ${t.rev}/${t.N} reversal under random +-3% bias`);
  }
});
note(`worst one-die win-minus-loss margin over all corners: ${worstOne.toFixed(4)}; two-dice random trials: ${nTrials}`);
done('bias');
