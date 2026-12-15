// tools/release.mjs on a throwaway git repo (breakit 18d968a finding 15): the committed ledger refuses a VERSION
// re-released with other bytes even from a fresh clone (no local dist), absolute "/x" paths in index.html are
// rewritten or refused, and only tracked files ship. Never touches the real tools/releases.json.
// usage: node test/release.mjs [scratch dir]   (exit 1 on any failure)
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'fs';
import { execFileSync, spawnSync } from 'child_process';
import { join } from 'path';
import { tmpdir } from 'os';

const TOOL = new URL('../tools/release.mjs', import.meta.url).pathname;
const W = process.argv[2] || join(tmpdir(), `rd-release-test-${process.pid}`);
rmSync(W, { recursive: true, force: true });
const repo = join(W, 'repo'), ledger = join(W, 'releases.json');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { stdio: 'ignore' });
const put = (f, s) => { mkdirSync(join(repo, f, '..'), { recursive: true }); writeFileSync(join(repo, f), s); };
const page = (v, extra = '') => `<!doctype html><link rel="icon" href="/icon.png">${extra}<script>const VERSION = '${v}';\nconst RELEASE = false;</script>`;
const release = out => {
  const r = spawnSync('node', [TOOL, '--src', repo, '--out', join(W, out), '--ledger', ledger], { encoding: 'utf8' });
  return { code: r.status, text: r.stdout + r.stderr };
};

mkdirSync(repo, { recursive: true });
git('init', '-q'); git('config', 'user.email', 't@t'); git('config', 'user.name', 't');
put('index.html', page('1')); put('app.js', "import './core.js';\n"); put('core.js', 'export const a = 1;\n');
put('icon.png', 'png');
git('add', '-A'); git('commit', '-qm', 'one');
put('scratch.js', 'secret notes\n'); // untracked: must not ship

let r = release('distA');
ok(r.code === 0, `first release ships (${r.text.trim().split('\n').pop()})`);
ok(!existsSync(join(W, 'distA/r/1/scratch.js')), 'an untracked file does not ship');
ok(/untracked/i.test(r.text) && r.text.includes('scratch.js'), 'the untracked file is named in a warning');
ok(readFileSync(join(W, 'distA/index.html'), 'utf8').includes('href="./r/1/icon.png"'), 'absolute href="/icon.png" is rewritten into the release');
const led = existsSync(ledger) && JSON.parse(readFileSync(ledger, 'utf8'));
ok(led && led['1'] && led['1']['app.js']?.length === 64, 'the ledger records VERSION 1 with a hash per file');

// a fresh clone (no dist) with other bytes under the same VERSION is refused by the ledger
put('core.js', 'export const a = 2;\n'); git('commit', '-qam', 'two');
r = release('distB');
ok(r.code !== 0 && /already released/i.test(r.text), `same VERSION, other bytes, no local dist: refused (${r.text.trim().split('\n').pop()})`);
// the same bytes again are fine
git('checkout', '-q', 'HEAD~1', '--', 'core.js');
r = release('distC');
ok(r.code === 0, 'same VERSION, same bytes, fresh dist: allowed');

// a new VERSION into a dist that lacks the old release: allowed, with a warning naming it
put('index.html', page('2')); git('commit', '-qam', 'three');
r = release('distD');
ok(r.code === 0 && /missing/i.test(r.text) && /\b1\b/.test(r.text.split('\n').find(l => /missing/i.test(l)) || ''), `older release missing from the dist is warned about (${(r.text.split('\n').find(l => /missing/i.test(l)) || 'no warning').trim()})`);

// an absolute path to a file that is not shipped is refused
put('index.html', page('3', '<img src="/nope.png">')); git('commit', '-qam', 'four');
r = release('distE');
ok(r.code !== 0 && r.text.includes('/nope.png'), 'absolute src="/nope.png" (not shipped) is refused');

// the real repo: a release build into a scratch dist with a scratch ledger (tools/releases.json untouched)
{
  const real = new URL('..', import.meta.url).pathname, out = join(W, 'real-dist'), led = join(W, 'real-ledger.json');
  const rr = spawnSync('node', [TOOL, '--src', real, '--out', out, '--ledger', led], { encoding: 'utf8' });
  const V = readFileSync(join(real, 'index.html'), 'utf8').match(/const VERSION = '([^']+)'/)[1];
  ok(rr.status === 0, `real release builds (${(rr.stdout + rr.stderr).trim().split('\n').pop()})`);
  const idx = existsSync(join(out, 'index.html')) ? readFileSync(join(out, 'index.html'), 'utf8') : '';
  ok(idx.includes('const RELEASE = true;'), 'dist/index.html is the release page');
  for (const f of ['app.js', 'core.js', 'sets.js', 'net.js', 'draw.js', 'duel.js', 'config.js', 'og.png']) ok(existsSync(join(out, 'r', V, f)), `r/${V}/${f} shipped`);
  ok(existsSync(join(out, 'og.png')), 'og.png at the dist root for crawlers');
  ok(!existsSync(join(out, 'r', V, 'test')) && !existsSync(join(out, 'r', V, 'tools')), 'tests and tools do not ship');
  if (process.env.KEEP_DIST) { const { cpSync } = await import('fs'); cpSync(out, process.env.KEEP_DIST, { recursive: true }); }
}

rmSync(W, { recursive: true, force: true });
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
