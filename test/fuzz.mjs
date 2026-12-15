// 300 random name lists (unicode scripts, RTL, emoji with joiners, combining marks, invisible characters, markup,
// duplicates that differ only in case or spacing, long names, empty and whitespace-only entries, 0..11 names).
// Each must be either accepted (3..8 clean, distinct names that fit, a checked dice set, a share link that round-trips
// to the same dice, every name drawn on its net as plain text) or refused with a message. Nothing may throw.
// Then damaged share links. usage: node test/fuzz.mjs [seed]
import { splitNames, checkNames, makeGame, encodeHash, decodeHash, graphemes, MAX_NAME, variants, cleanName, nameKey } from '../core.js';
import { netShapes } from '../net.js';
import { rng } from '../tools/search/bias.mjs';
import { ok, note, done } from './lib.mjs';

const r = rng(+(process.argv[2] || 2026));
const pick = a => a[Math.floor(r() * a.length)];
const POOL = ['Ava', 'Ben', 'cleo', 'Dev', 'Élodie', 'Zoë', 'José', 'Søren', '李雷', '韩梅梅', 'さくら', '민준', 'Ольга', 'Δημήτρης',
  'محمد', 'שרה', 'अनन्या', 'ภูมิ', '👩‍👩‍👧', '🏳️‍🌈', '🇯🇵 Ken', 'émile', 'A​B', '‮evil', '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>', '"quote"', "O'Neil", 'a&b', '%41%', '#hash', 'x=y', 'Ann-Marie', 'J', '  spaced   out  ',
  '\t\ttabbed', 'Mary Jane Watson-Parker', '\u0000nul', '\u200d', '   '];
const LONG = ['Wolfeschlegelsteinhausenbergerdorff', '🙂'.repeat(17), 'ab'.repeat(9), '👩‍👩‍👧'.repeat(16)]; // 16 graphemes is the limit
const SEP = [',', ', ', ';', '\n', ' ,  ', '\r\n', ',,'];
let accepted = 0, refused = 0;
const reasons = {};
for (let k = 0; k < 300; k++) {
  const count = r() < 0.2 ? Math.floor(r() * 12) : 3 + Math.floor(r() * 6), names = [];
  for (let i = 0; i < count; i++) {
    let x = r() < 0.03 ? pick(LONG) : pick(POOL);
    if (r() < 0.04 && names.length) x = pick(names).toUpperCase(); // duplicate by case
    else if (r() < 0.03 && names.length) x = ' ' + pick(names) + '  '; // duplicate by spacing
    else if (r() < 0.6) x = x + ' ' + (i + 1);
    names.push(x);
  }
  const text = names.map(x => x + pick(SEP)).join('');
  let res;
  try { res = checkNames(splitNames(text)); } catch (e) { ok(false, `#${k} threw: ${e.message} on ${JSON.stringify(text)}`); continue; }
  if (res.error) {
    refused++; reasons[res.error.replace(/".*"/, '"…"').replace(/\d+/g, 'N').slice(0, 40)] = 1 + (reasons[res.error.replace(/".*"/, '"…"').replace(/\d+/g, 'N').slice(0, 40)] || 0);
    ok(typeof res.error === 'string' && res.error.length > 10, `#${k}: refusal has a message`);
    continue;
  }
  accepted++;
  const N = res.names;
  ok(N.length >= 3 && N.length <= 8, `#${k}: 3..8 names`);
  ok(N.every(x => x && x === x.trim() && graphemes(x).length <= MAX_NAME && cleanName(x) === x && !/[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD]/u.test(x)), `#${k}: names clean and short: ${JSON.stringify(N)}`);
  ok(new Set(N.map(nameKey)).size === N.length, `#${k}: names distinct`);
  for (const mode of ['strongest', 'flips']) {
    const v = r() < 0.5 ? undefined : Math.floor(r() * 20), g = makeGame(N, mode, v);
    ok(g.check.ok && g.friends.length === N.length && g.variant < variants(mode, N.length), `#${k} ${mode}: checked set of ${N.length}`);
    const back = decodeHash(encodeHash({ names: N, mode, variant: g.variant }));
    ok(!back.error && back.names.join('\n') === N.join('\n') && back.mode === mode && back.variant === g.variant, `#${k} ${mode}: share link round-trips ${JSON.stringify(back)}`);
    const g2 = makeGame(back.names, back.mode, back.variant);
    ok(g2.friends.every((f, i) => f.faces === g.friends[i].faces), `#${k} ${mode}: link gives the same dice`);
    ok(g.friends.every(f => netShapes(f, 0, 0).filter(s => s.t === 'text' && s.role === 'name' && s.text === f.name).length === 6), `#${k} ${mode}: each name drawn verbatim on its net ${JSON.stringify(g.friends.map(f => [f.name, f.faces]))}`);
  }
}
ok(accepted >= 60 && refused >= 60, `both outcomes exercised: ${accepted} accepted, ${refused} refused`);
note(`refusals: ${JSON.stringify(reasons)}`);
// damaged or hostile share links
for (const h of ['', '#', '#p=', '#p=%E0%A4%A', '#p=%', '#p=a,b', '#p=a,b,c,d,e,f,g,h,i', '#p=Ann,ann,Bo', '#p=Ann,Bo,Cy&m=evil&v=-1', '#p=Ann,Bo,Cy&v=99999999',
  '#p=Ann,Bo,Cy&m=flips&v=9999', '#m=flips', '#p=' + 'x'.repeat(5000) + ',b,c', '#p=%3Cscript%3E,%F0%9F%99%82,%D7%A9', '#p=Ann,Bo,Cy&&&=&p=x']) {
  let d;
  try { d = decodeHash(h); } catch (e) { ok(false, `link ${h.slice(0, 40)} threw ${e.message}`); continue; }
  ok(d.empty || d.error || (d.names.length >= 3 && makeGame(d.names, d.mode, d.variant).check.ok), `link ${h.slice(0, 40)} -> ${JSON.stringify(d).slice(0, 90)}`);
}
done('fuzz');
