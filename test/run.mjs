// Every test, one after another; exit 1 if any fails. usage: node test/run.mjs [--no-browser]
import { spawnSync } from 'child_process';
const here = new URL('.', import.meta.url).pathname;
const list = ['sets', 'bias', 'net', 'names', 'fuzz', 'release', ...(process.argv.includes('--no-browser') ? [] : ['browser'])];
let bad = [];
for (const t of list) {
  const t0 = Date.now(), r = spawnSync('node', [here + t + '.mjs'], { encoding: 'utf8' });
  console.log(`${r.status === 0 ? 'PASS' : 'FAIL'} ${t} (${((Date.now() - t0) / 1000).toFixed(1)} s) ${(r.stdout.trim().split('\n').pop() || '')}`);
  if (r.status !== 0) { bad.push(t); console.log((r.stdout + r.stderr).split('\n').filter(l => /FAIL|Error/.test(l)).slice(0, 10).join('\n')); }
}
console.log(bad.length ? `FAILED: ${bad.join(', ')}` : 'ALL PASS');
process.exit(bad.length ? 1 : 0);
