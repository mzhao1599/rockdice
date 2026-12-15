// Pure logic, no DOM (node imports it in the tests): exact odds, the claims each mode makes, names, the share link.
import { SETS } from './sets.js';

export const MIN_FRIENDS = 3, MAX_FRIENDS = 8, MAX_NAME = 16; // MAX_NAME in graphemes (what a person sees as letters)
export const MODES = ['strongest', 'flips'];
// What each mode claims, in whole counts. One die: out of 36 rolls. Two dice each: out of 1296.
//   strongest: every friend beats the next one with one die in at least FLOOR(n)/36 of rolls (7/12 for 3, 2/3 from 4).
//   flips: one die, every edge at least 21/36 (7/12); two dice each, the next friend wins at least 120/1296 more often
//   than they lose (the margin that survived the +-3% paper-bias trials).
export const FLOOR = n => (n === 3 ? 21 : 24);
export const FLIP_ONE = 21, FLIP_MARGIN = 120;
export const COLOURS = ['#c0392b', '#2468b4', '#1e8449', '#b9770e', '#7d3c98', '#117a8b', '#b03a6f', '#5d6d1e'];
export const UNDERLINE = new Set([6, 9, 16, 18, 19]); // read wrong upside down

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
// An exact fraction k/d in lowest terms, with a percent that is never rounded up (58.33... shows as 58.3).
export function frac(k, d) {
  const g = gcd(k, d) || 1;
  return { k, d, str: k === 0 ? '0' : k === d ? '1' : `${k / g}/${d / g}`, pct: Math.floor((1000 * k) / d) / 10 };
}

// One die each: how many of the 36 face pairs a wins, loses, ties.
export function one(a, b) {
  let w = 0, l = 0;
  for (const x of a) for (const y of b) { if (x > y) w++; else if (x < y) l++; }
  return { w, l, t: 36 - w - l, of: 36 };
}
const sums = a => a.flatMap(x => a.map(y => x + y)); // 36 equally likely two-dice totals
// Two dice each (each friend rolls two copies of their die and adds them): out of 36 x 36 = 1296.
export function two(a, b) {
  const sa = sums(a), sb = sums(b);
  let w = 0, l = 0;
  for (const x of sa) for (const y of sb) { if (x > y) w++; else if (x < y) l++; }
  return { w, l, t: 1296 - w - l, of: 1296 };
}

// The exact check the page runs before it shows a set. Returns the edges around the circle (friend i vs friend i+1)
// and whether every claim of the mode holds; a failing set is never shown.
export function checkSet(dice, mode) {
  const n = dice.length, why = [];
  if (n < MIN_FRIENDS || n > MAX_FRIENDS) why.push(`${n} dice`);
  for (const d of dice) if (d.length !== 6 || d.some(v => !Number.isInteger(v) || v < 1 || v > 19)) why.push(`bad faces ${d}`);
  const edges = dice.map((d, i) => ({ i, j: (i + 1) % n, one: one(d, dice[(i + 1) % n]), two: two(dice[(i + 1) % n], d) }));
  // two: the NEXT friend's two dice against this friend's two dice (the reversal)
  for (const e of edges) {
    if (mode === 'strongest' && e.one.w < FLOOR(n)) why.push(`edge ${e.i}: ${e.one.w}/36 < ${FLOOR(n)}/36`);
    if (mode === 'flips') {
      if (e.one.w < FLIP_ONE || e.one.w <= e.one.l) why.push(`edge ${e.i}: ${e.one.w}/36 one die`);
      if (e.two.w - e.two.l < FLIP_MARGIN) why.push(`edge ${e.i}: reversal margin ${e.two.w - e.two.l}/1296`);
    }
  }
  if (!MODES.includes(mode)) why.push(`mode ${mode}`);
  const minOne = Math.min(...edges.map(e => e.one.w));
  return { ok: why.length === 0, why, edges, minOne: frac(minOne, 36) };
}

// Names: split on commas, semicolons or new lines; NFC; control and invisible format characters removed; inner
// spaces collapsed. Refused (with a message to show): fewer than 3 or more than 8, a name over MAX_NAME letters,
// two names that read the same (case ignored).
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export const graphemes = s => (seg ? [...seg.segment(s)].map(x => x.segment) : [...s]);
// Kept on purpose: ZWJ and ZWNJ (emoji families, skin-tone jobs, Persian spelling) and the tag letters of a flag
// like England/Scotland (a black flag, tag letters, cancel tag). Every other format character (bidi controls,
// zero-width space, soft hyphen...) goes, and so does a stray tag letter that is not inside a flag.
const FLAG = '\\u{1F3F4}[\\u{E0020}-\\u{E007E}]+\\u{E007F}';
const STRIP = new RegExp(`(${FLAG})|(?![\\u200C\\u200D])[\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}]`, 'gu');
export function cleanName(s) {
  const t = String(s).normalize('NFC').replace(STRIP, (m, flag) => flag || '').replace(/\s+/gu, ' ').trim().replace(/^[\u200C\u200D ]+|[\u200C\u200D ]+$/gu, '');
  return /[^\u200C\u200D\s]/u.test(t) ? t : '';
}
// Wrap a name so right-to-left text cannot reorder the sentence around it (first-strong isolate, U+2068 ... U+2069).
export const iso = name => `\u2068${name}\u2069`;
// What makes two names "the same": compatibility forms (full-width letters), case, joiners, and common look-alikes
// from Cyrillic and Greek (an "A" that is really Cyrillic).
const LOOK = { 'а': 'a', 'в': 'b', 'е': 'e', 'к': 'k', 'м': 'm', 'н': 'h', 'о': 'o', 'р': 'p', 'с': 'c', 'т': 't', 'х': 'x', 'у': 'y', 'і': 'i', 'ј': 'j', 'ѕ': 's', 'α': 'a', 'β': 'b', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x', 'ζ': 'z', 'η': 'n', 'μ': 'm' };
export const nameKey = x => [...x.normalize('NFKC').toLowerCase().replace(/ß/g, 'ss').replace(/[\u200C\u200D]/g, '')].map(c => LOOK[c] || c).join('');
export function splitNames(text) { return String(text).split(/[,;\n\r]+/).map(cleanName).filter(Boolean); }
export function checkNames(list) {
  const names = list.map(cleanName).filter(Boolean);
  if (names.length < MIN_FRIENDS) return { error: `Type at least ${MIN_FRIENDS} names (you have ${names.length}).` };
  if (names.length > MAX_FRIENDS) return { error: `At most ${MAX_FRIENDS} friends fit one circle (you have ${names.length}).` };
  const long = names.find(x => graphemes(x).length > MAX_NAME);
  if (long) return { error: `"${iso(graphemes(long).slice(0, MAX_NAME).join(''))}…" is too long: keep names to ${MAX_NAME} letters so they fit on the die.` };
  const seen = new Map();
  for (const x of names) {
    const k = nameKey(x);
    if (seen.has(k)) return { error: `"${iso(x)}" is there twice${seen.get(k) === x ? '' : ` (it reads the same as "${iso(seen.get(k))}")`}. Add an initial so each die has its own name.` };
    seen.set(k, x);
  }
  return { names };
}

// Which precomputed set a group gets. Without a pinned variant, the names pick one (so different groups see
// different dice); the share link always pins it, so a friend who opens the link sees the dice that were printed.
export function hashNames(names) {
  let h = 2166136261;
  for (const c of names.join('\u0001')) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
export const variants = (mode, n) => SETS[mode][n].length;
export function makeGame(names, mode, variant) {
  const n = names.length, all = SETS[mode][n];
  const v = Number.isInteger(variant) && variant >= 0 ? variant % all.length : hashNames(names) % all.length;
  const dice = all[v], check = checkSet(dice, mode);
  return { mode, variant: v, count: all.length, check, friends: names.map((name, i) => ({ name, colour: COLOURS[i], faces: dice[i] })) };
}

// Share link: #p=Ann,Bo,Cy&m=flips&v=2 (each name URI-encoded, so it may hold any letter but the separators).
export function encodeHash({ names, mode, variant }) {
  return `#p=${names.map(encodeURIComponent).join(',')}&m=${mode}&v=${variant}`;
}
export function decodeHash(hash) {
  const out = {};
  for (const part of String(hash).replace(/^#/, '').split('&')) {
    const k = part.indexOf('=');
    if (k > 0) out[part.slice(0, k)] = part.slice(k + 1);
  }
  if (out.p === undefined) return { empty: true };
  let names;
  try { names = out.p.split(',').map(decodeURIComponent); } catch { return { error: 'The link is damaged (a name could not be read).' }; }
  const r = checkNames(names);
  if (r.error) return r;
  const mode = MODES.includes(out.m) ? out.m : 'strongest', v = /^\d{1,4}$/.test(out.v || '') ? +out.v : undefined;
  if (out.m !== undefined && !MODES.includes(out.m)) return { error: `This link's mode ("${out.m.slice(0, 12)}") is not one of ${MODES.join(', ')}, so it is not shown.` };
  if (out.v !== undefined && v === undefined) return { error: `This link's dice set number ("${out.v.slice(0, 12)}") is not a number, so it is not shown.` };
  // a pinned set that does not exist is refused, never silently swapped for another (sets.js only ever grows at the end)
  if (v !== undefined && v >= variants(mode, r.names.length)) return { error: `This link's dice set (number ${v + 1}) does not exist for ${r.names.length} friends, so it is not shown.` };
  return { names: r.names, mode, variant: v };
}
