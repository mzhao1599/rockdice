// Break-it r2 findings on names and links: joiners and flag tags survive cleaning, length counts what a person sees,
// look-alike duplicates are refused, a link pinning a set that does not exist is refused, names in sentences are isolated.
import { cleanName, checkNames, graphemes, decodeHash, encodeHash, iso, MAX_NAME } from '../core.js';
import { ok, done } from './lib.mjs';

const keep = { family: '👨‍👩‍👧‍👦', coder: '👩🏽‍💻', scotland: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', persian: 'نیک‌نام' };
for (const [k, v] of Object.entries(keep)) ok(cleanName(v) === v, `${k}: joiners and tag letters kept (${[...cleanName(v)].length} of ${[...v].length} code points)`);
ok(graphemes(keep.family).length === 1 && graphemes(keep.scotland).length === 1, 'a family and a flag are one letter each');
ok(checkNames(['👨‍👩‍👧‍👦'.repeat(5), 'b', 'c']).names?.[0] === '👨‍👩‍👧‍👦'.repeat(5), '5 family emoji fit (5 letters, 35 code points)');
ok(checkNames(['👨‍👩‍👧‍👦'.repeat(MAX_NAME + 1), 'b', 'c']).error?.includes('too long'), `${MAX_NAME + 1} family emoji are too long`);
ok(cleanName('a​b‮c⁦d­e﻿') === 'abcde', 'zero-width space, bidi controls, soft hyphen, BOM still go');
ok(cleanName('x\u{E0041}y') === 'xy', 'a stray tag letter outside a flag goes');
ok(cleanName('‍‌') === '' && cleanName('‍ab‍') === 'ab', 'a name of only joiners is empty; joiners at the ends go');
for (const [a, b] of [['Ann', 'Ａｎｎ'], ['Ann', 'Аnn'], ['Ann', 'ANN'], ['Straße', 'STRASSE'], ['Ann', 'Ann‍']])
  ok(checkNames([a, b, 'Zed']).error?.includes('twice'), `"${a}" and "${b}" read the same: refused`);
ok(!checkNames(['Ann', 'Anna', 'Zed']).error, 'Ann and Anna are different');
for (const h of ['#p=a,b,c&v=99999', '#p=a,b,c&v=-1', '#p=a,b,c&m=FLIPS', '#p=a,b,c&v=NaN', '#p=a,b,c&v=7', '#p=a,b,c&m=flips&v=9999', '#p=a,b,c&m=flips&v=99']) ok(/does not exist|not a number|is not one of/.test(decodeHash(h).error), `${h}: out-of-range or unusable set number refused`);
const last = decodeHash('#p=a,b,c&v=5');
ok(!last.error && last.variant === 5 && decodeHash(encodeHash({ names: ['a', 'b', 'c'], mode: 'strongest', variant: 5 })).variant === 5, 'the last set is still reachable and round-trips');
ok(iso('אבי') === '⁨אבי⁩', 'names in sentences are wrapped in first-strong isolates');
done('names');
