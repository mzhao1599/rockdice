// The page: names -> a checked dice set -> circle, odds table, duel, print. State lives in the #fragment.
import { splitNames, checkNames, makeGame, encodeHash, decodeHash, frac, one, two, iso, FLIP_MARGIN, UNDERLINE } from './core.js';
import { drawRing, netPages, cardShapes, fillPrint, pageSVG, drawShapes, el } from './draw.js';
import { netShapes, NET_BOX } from './net.js';
import { roll, duel, settle } from './duel.js';
import { SITE_URL } from './config.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const LETTER = /^(en-(US|CA)|es-(MX|US)|fil|en-PH)/i.test(navigator.language || '');
const S = { names: [], mode: 'strongest', variant: 0, view: 'one', paper: LETTER ? 'letter' : 'a4', game: null, a: 0, b: 1, tally: null, tour: null, busy: false, run: 0 };
window.rockdice = S;

// The share link is built from the state, never copied from the address bar (which may hold a damaged hash or ?og).
const shareUrl = () => location.origin + location.pathname + encodeHash(S);
// While an error shows, the dice on screen are the last good group, not what is typed: printing or copying them would mislead.
const say = (text, err = false) => {
  $('status').textContent = text; $('status').className = err ? 'err' : '';
  for (const id of ['printNets', 'printCard', 'copy', 'share']) $(id).disabled = err;
};
// A roll in progress belongs to one run. Anything that changes the duel (reset, pick, view, new group) ends the run, so
// its pending frames stop and the buttons come back.
const cancelRun = () => { S.run++; S.busy = false; };
const pct = f => `${f.str} (${f.pct}%)`;
const press = (id, on) => $(id).setAttribute('aria-pressed', String(on));
const diceEach = () => (S.view === 'two' ? 2 : 1);
const odds = (a, b) => (S.view === 'two' ? two(a, b) : one(a, b)); // a's wins/losses/ties against b in the current view

// Load a group; the set is checked with exact fractions first and never shown if it fails.
function load(names, mode, variant, { writeHash = true, keepStatus = false } = {}) {
  const game = makeGame(names, mode, variant);
  if (!game.check.ok) { say(`This dice set failed its exact check (${game.check.why[0]}), so it is not shown. Try "Other dice".`, true); console.error(game.check.why); return; }
  Object.assign(S, { names, mode, variant: game.variant, game, tour: null });
  if (mode !== 'flips') S.view = 'one';
  if (S.a >= names.length || S.b >= names.length || S.a === S.b) { S.a = 0; S.b = 1; }
  S.tally = null; cancelRun();
  if (!keepStatus) say('');
  else for (const id of ['printNets', 'printCard', 'copy', 'share']) $(id).disabled = false; // these dice are the group on screen
  if (writeHash) history.replaceState(null, '', encodeHash(S));
  render();
}

function render() {
  const g = S.game, n = g.friends.length, c = g.check;
  press('mStrong', S.mode === 'strongest'); press('mFlips', S.mode === 'flips');
  press('vOne', S.view === 'one'); press('vTwo', S.view === 'two');
  $('viewRow').hidden = S.mode !== 'flips';
  $('other').textContent = `Other dice (${g.variant + 1} of ${g.count})`;
  const margin = Math.min(...c.edges.map(e => e.two.w - e.two.l));
  $('modeNote').textContent = S.mode === 'strongest'
    ? `One die each: every friend beats the next one in at least ${pct(c.minOne)} of rolls, the best our search found for ${n} friends.`
    : `One die each: every friend beats the next in at least ${pct(c.minOne)} of rolls. Two dice each (roll your die twice and add): the circle turns around, and the next friend wins more often than they lose by at least ${pct(frac(margin, 1296))} of rolls (we ask for ${FLIP_MARGIN}/1296).`;
  $('friends').replaceChildren(...g.friends.map(f => {
    const chip = document.createElement('span'), sw = document.createElement('i'), b = document.createElement('b');
    chip.className = 'chip'; sw.style.background = f.colour; b.textContent = f.faces.join(' ');
    chip.append(sw, document.createTextNode(iso(f.name)), b);
    return chip;
  }));
  drawRing($('ring'), g, S.view);
  renderEdges(); renderMatrix(); renderDuel(); renderPreview();
}

function renderEdges() {
  const g = S.game, two_ = S.view === 'two';
  $('edges').replaceChildren(...g.check.edges.map((e, k) => {
    const A = g.friends[e.i].name, B = g.friends[e.j].name, li = document.createElement('li'), c = two_ ? e.two : e.one;
    const [W, L] = two_ ? [B, A] : [A, B];
    li.append(document.createTextNode(`${iso(W)} beats ${iso(L)}${two_ ? ' with two dice each' : ''}: ${pct(frac(c.w, c.of))}. ${iso(L)} wins ${pct(frac(c.l, c.of))}, tie ${pct(frac(c.t, c.of))}.`));
    if (S.tour) {
      const t = S.tour[k], s = document.createElement('span');
      s.className = 'seen'; s.textContent = `Played ${t.a + t.b + t.tie} times: ${iso(W)} won ${two_ ? t.b : t.a}, ${iso(L)} won ${two_ ? t.a : t.b}, ${t.tie} ties.`;
      li.append(s);
    }
    return li;
  }));
}

function renderMatrix() {
  const g = S.game, n = g.friends.length, two_ = S.view === 'two', t = $('matrix');
  const head = document.createElement('tr');
  head.append(document.createElement('th'));
  for (const f of g.friends) { const th = document.createElement('th'); th.textContent = f.name; th.style.color = f.colour; th.scope = 'col'; head.append(th); }
  const rows = g.friends.map((f, i) => {
    const tr = document.createElement('tr'), th = document.createElement('th');
    th.textContent = f.name; th.style.color = f.colour; th.scope = 'row'; tr.append(th);
    g.friends.forEach((h, j) => {
      const td = document.createElement('td');
      if (i === j) { td.className = 'self'; td.textContent = '–'; } else {
        const c = odds(f.faces, h.faces), p = frac(c.w, c.of);
        const circle = two_ ? j === (i + n - 1) % n : j === (i + 1) % n;
        td.className = (c.w > c.l ? 'win' : c.w < c.l ? 'lose' : '') + (circle ? ' circle' : '');
        td.title = `${iso(f.name)} vs ${iso(h.name)}, ${two_ ? 'two dice each' : 'one die'}: wins ${frac(c.w, c.of).str}, loses ${frac(c.l, c.of).str}, ties ${frac(c.t, c.of).str}`;
        const sm = document.createElement('small'); sm.textContent = `${p.pct}%`;
        td.append(document.createTextNode(p.str), sm);
      }
      tr.append(td);
    });
    return tr;
  });
  t.replaceChildren(head, ...rows);
}

// Duel: two friends, roll many times, watch the tally settle on the exact odds.
function dieEl(v, colour, spin) {
  const d = document.createElement('div'), s = document.createElement('span');
  d.className = 'die' + (UNDERLINE.has(v) ? ' u' : '') + (spin ? ' spin' : ''); d.style.borderColor = colour;
  s.textContent = v === null ? '?' : v; d.append(s);
  return d;
}
function showRoll(ra, rb, spin = false) {
  const g = S.game, A = g.friends[S.a], B = g.friends[S.b], count = diceEach();
  $('diceA').replaceChildren(...(ra ? ra.faces : Array(count).fill(null)).map(v => dieEl(v, A.colour, spin)));
  $('diceB').replaceChildren(...(rb ? rb.faces : Array(count).fill(null)).map(v => dieEl(v, B.colour, spin)));
  $('sumA').textContent = ra && count === 2 ? `= ${ra.total}` : '';
  $('sumB').textContent = rb && count === 2 ? `= ${rb.total}` : '';
}
function renderDuel() {
  const g = S.game, A = g.friends[S.a], B = g.friends[S.b];
  for (const [id, sel] of [['pickA', S.a], ['pickB', S.b]]) {
    $(id).replaceChildren(...g.friends.map((f, i) => Object.assign(document.createElement('option'), { value: i, textContent: f.name, selected: i === sel })));
  }
  $('nameA').textContent = A.name; $('nameA').style.color = A.colour;
  $('nameB').textContent = B.name; $('nameB').style.color = B.colour;
  if (!S.busy) showRoll(null, null);
  renderTally();
}
function renderTally() {
  const g = S.game, A = g.friends[S.a], B = g.friends[S.b], two_ = S.view === 'two';
  const c = odds(A.faces, B.faces), t = S.tally || { a: 0, b: 0, tie: 0 }, N = t.a + t.b + t.tie;
  $('tA').style.background = A.colour; $('tB').style.background = B.colour;
  $('tA').style.width = `${N ? (100 * t.a) / N : 0}%`; $('tT').style.width = `${N ? (100 * t.tie) / N : 0}%`; $('tB').style.width = `${N ? (100 * t.b) / N : 0}%`;
  $('mark').style.left = `${(100 * c.w) / c.of}%`;
  const a = iso(A.name), b = iso(B.name), exact = `Exact${two_ ? ' (two dice each)' : ''}: ${a} ${pct(frac(c.w, c.of))}, tie ${pct(frac(c.t, c.of))}, ${b} ${pct(frac(c.l, c.of))}.`;
  $('duelText').textContent = N ? `After ${N} rolls: ${a} ${t.a} (${Math.round((100 * t.a) / N)}%), tie ${t.tie}, ${b} ${t.b} (${Math.round((100 * t.b) / N)}%). ${exact} The black line marks ${a}'s exact chance.` : `${exact} Roll to watch it happen.`;
}
function rollMany(k) {
  if (S.busy) return;
  const g = S.game, A = g.friends[S.a].faces, B = g.friends[S.b].faces, count = diceEach();
  S.tally ||= { a: 0, b: 0, tie: 0 };
  S.busy = true;
  const run = ++S.run, tally = S.tally;
  // one roll: 12 frames of spinning faces, then the scored roll; many: ~40 frames, each scoring a batch and showing its last roll
  const frames = k === 1 ? 12 : 40, per = Math.ceil(k / frames);
  const play = () => { const ra = roll(A, count), rb = roll(B, count); settle(ra, rb, tally); showRoll(ra, rb); renderTally(); };
  let done = 0, f = 0;
  const step = () => {
    if (run !== S.run) return; // cancelled: the new state owns the screen now
    f++;
    if (k === 1 && f < frames) { showRoll(roll(A, count), roll(B, count), true); return requestAnimationFrame(step); }
    const m = k === 1 ? 1 : Math.min(per, k - done);
    duel(A, B, count, m - 1, tally); play(); done += m;
    if (done < k) return requestAnimationFrame(step);
    S.busy = false;
  };
  requestAnimationFrame(step);
}

function renderPreview() {
  const p = netPages(S.game, S.paper)[0];
  $('preview').replaceChildren(pageSVG(p.paper, p.shapes));
  press('pA4', S.paper === 'a4'); press('pLetter', S.paper === 'letter');
}
function doPrint(sheet) {
  fillPrint($('printArea'), sheet === 'card' ? cardShapes(S.game, S.paper) : netPages(S.game, S.paper));
  window.print();
}

// The 1200 x 630 social card (?og), screenshotted by a headless browser for og.png.
function showOg() {
  const names = ['Ava', 'Ben', 'Cleo', 'Dev', 'Eli'], g = makeGame(names, 'strongest', 0), box = document.createElement('div');
  box.id = 'og';
  box.innerHTML = '<div style="position:absolute;left:60px;top:40px;width:560px;font-family:system-ui,sans-serif;color:#17212b">'
    + '<div style="font-size:92px;font-weight:800;letter-spacing:-2px">rock<span style="color:#b03a2e">dice</span></div>'
    + '<div style="font-size:40px;font-weight:700;line-height:1.15;margin-top:14px">A paper die for each friend. Every die beats the next one.</div>'
    + '<div style="font-size:26px;color:#56636f;margin-top:18px;line-height:1.3">Exact odds, shown as fractions. Flips mode: two dice each turns the circle around.</div></div>'
    + `<div style="position:absolute;left:620px;top:560px;width:560px;text-align:center;font:600 26px system-ui,sans-serif;color:#56636f">${SITE_URL}</div>`;
  const ring = el('svg', { viewBox: '0 0 360 330', width: 560, height: 513, style: 'position:absolute;left:620px;top:20px' });
  drawRing(ring, g, 'one', { font: 14 });
  const w = NET_BOX[2] - NET_BOX[0], h = NET_BOX[3] - NET_BOX[1], net = el('svg', { viewBox: `-1 -1 ${w + 2} ${h + 2}`, width: 270, height: 270 * (h + 2) / (w + 2), style: 'position:absolute;left:60px;top:408px' });
  drawShapes(net, netShapes(g.friends[0], 0, 0));
  box.append(ring, net);
  document.body.append(box);
  document.body.style.overflow = 'hidden';
  S.og = true;
}

function fromHash({ writeHash, keepStatus } = {}) {
  const h = decodeHash(location.hash);
  if (h.error) { say(h.error, true); return false; }
  if (h.empty) return false;
  $('names').value = h.names.join(', ');
  load(h.names, h.mode, h.variant, { writeHash, keepStatus });
  return true;
}

function init() {
  if (params.has('og')) return showOg();
  if (!fromHash({ writeHash: false })) {
    const r = checkNames(splitNames($('names').value));
    load(r.names, 'strongest', undefined, { writeHash: false, keepStatus: true });
  }
  const pr = params.get('print');
  if (pr === 'a4' || pr === 'letter') { // headless PDF check: the page shows only what it would print
    S.paper = pr;
    fillPrint($('printArea'), params.get('sheet') === 'card' ? cardShapes(S.game, S.paper) : netPages(S.game, S.paper));
    document.body.classList.add('printonly');
    S.printReady = true;
    return;
  }
  let timer;
  $('names').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const r = checkNames(splitNames($('names').value));
      if (r.error) return say(r.error, true);
      say('');
      if (r.names.join('\n') !== S.names.join('\n')) load(r.names, S.mode);
    }, 250);
  });
  $('mStrong').onclick = () => S.mode !== 'strongest' && load(S.names, 'strongest');
  $('mFlips').onclick = () => S.mode !== 'flips' && load(S.names, 'flips');
  $('other').onclick = () => load(S.names, S.mode, (S.variant + 1) % S.game.count);
  $('vOne').onclick = () => { S.view = 'one'; S.tally = S.tour = null; cancelRun(); render(); };
  $('vTwo').onclick = () => { S.view = 'two'; S.tally = S.tour = null; cancelRun(); render(); };
  const pick = (which, other) => () => {
    const v = +$(which === 'a' ? 'pickA' : 'pickB').value;
    if (v === S[other]) S[other] = S[which];
    S[which] = v; S.tally = null; cancelRun(); renderDuel();
  };
  $('pickA').onchange = pick('a', 'b'); $('pickB').onchange = pick('b', 'a');
  $('roll1').onclick = () => rollMany(1);
  $('roll100').onclick = () => rollMany(100);
  $('roll1000').onclick = () => rollMany(1000);
  $('reset').onclick = () => { S.tally = null; cancelRun(); renderTally(); showRoll(null, null); };
  $('tourney').onclick = () => {
    const g = S.game, count = diceEach();
    S.tour = g.check.edges.map(e => duel(g.friends[e.i].faces, g.friends[e.j].faces, count, 100));
    renderEdges();
  };
  $('pA4').onclick = () => { S.paper = 'a4'; renderPreview(); };
  $('pLetter').onclick = () => { S.paper = 'letter'; renderPreview(); };
  $('printNets').onclick = () => doPrint('nets');
  $('printCard').onclick = () => doPrint('card');
  $('copy').onclick = async () => {
    const url = shareUrl();
    try { await navigator.clipboard.writeText(url); say('Link copied. Anyone who opens it sees these exact dice.'); }
    catch { say(`Copy this link: ${url}`); }
    S.copied = url;
  };
  if (navigator.share) {
    $('share').hidden = false;
    $('share').onclick = () => navigator.share({ title: 'rockdice', text: `Our dice circle: ${S.names.join(', ')}`, url: shareUrl() }).catch(() => {});
  }
  addEventListener('hashchange', () => fromHash({ writeHash: false }));
  addEventListener('afterprint', () => $('printArea').replaceChildren());
  S.ready = true;
}
init();
