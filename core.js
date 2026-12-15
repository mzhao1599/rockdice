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
    if (mode !== 'strongest' && mode !== 'flips') why.push(`mode ${mode}`);
  }
  const minOne = Math.min(...edges.map(e => e.one.w));
  return { ok: why.length === 0, why, edges, minOne: frac(minOne, 36), minTwo: frac(Math.min(...edges.map(e => e.two.w)), 1296) };
}

// Names: split on commas, semicolons or new lines; NFC; control and invisible format characters removed; inner
// spaces collapsed. Refused (with a message to show): fewer than 3 or more than 8, a name over MAX_NAME letters,
// two names that read the same (case ignored).
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export const graphemes = s => (seg ? [...seg.segment(s)].map(x => x.segment) : [...s]);
export function cleanName(s) {
  return String(s).normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/gu, ' ').trim();
}
export function splitNames(text) { return String(text).split(/[,;\n\r]+/).map(cleanName).filter(Boolean); }
export function checkNames(list) {
  const names = list.map(cleanName).filter(Boolean);
  if (names.length < MIN_FRIENDS) return { error: `Type at least ${MIN_FRIENDS} names (you have ${names.length}).` };
  if (names.length > MAX_FRIENDS) return { error: `At most ${MAX_FRIENDS} friends fit one circle (you have ${names.length}).` };
  const long = names.find(x => graphemes(x).length > MAX_NAME);
  if (long) return { error: `"${graphemes(long).slice(0, MAX_NAME).join('')}…" is too long: keep names to ${MAX_NAME} letters so they fit on the die.` };
  const seen = new Map();
  for (const x of names) {
    const k = x.toLocaleLowerCase();
    if (seen.has(k)) return { error: `"${x}" is there twice. Add an initial so each die has its own name.` };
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
  return { names: r.names, mode, variant: v };
}
