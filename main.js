// Browser side: input, loop, score, screens.
import { createSim, step, TICK, GOAL } from './sim.js';
import { draw } from './draw.js';

const $ = id => document.getElementById(id);
const canvas = $('c'), ctx = canvas.getContext('2d');
const KEY = 'legs-akimbo-best';
const load = () => { try { return Math.max(0, parseFloat(localStorage.getItem(KEY)) || 0); } catch { return 0; } };
const save = v => { try { localStorage.setItem(KEY, v.toFixed(2)); } catch { /* private mode */ } };

const QUIPS = {
  head: ['Led with the head. Brave.', 'The track would like its space back.', 'Personal best for facial contact.'],
  torso: ['Having a little lie down.', 'A strong start to a nap.', 'The physio has put the kettle on.'],
  hands: ['Hands down, the funniest effort today.', 'Excellent press-up. Wrong event.', 'Lost a contact lens? Sure.'],
};
const BACKWARDS = 'Wrong way. The finish is on the right.';

let sim, keys, started, acc, last = 0, best = load(), endedAt = 0, shown = '', newBest;
let pointers = new Map();   // pointerId -> key
const down = new Set();     // keyboard keys held

function reset() {
  sim = createSim(); keys = {}; started = false; acc = 0; newBest = false;
  card('Legs Akimbo', ['Q and W swing the thighs. O and P bend the calves.', `Run ${GOAL} metres. Press any of the four to begin.`]);
}
function card(title, lines) {
  const html = title ? `<h1>${title}</h1>` + lines.map(l => `<p>${l}</p>`).join('') : '';
  if (html !== shown) { $('card').innerHTML = shown = html; }
  $('card').hidden = !title;
}
function readKeys() {
  keys = {};
  for (const k of down) keys[k] = true;
  for (const k of pointers.values()) keys[k] = true;
  for (const b of document.querySelectorAll('.pad')) b.classList.toggle('on', !!keys[b.dataset.k]);
  if (!started && !sim.fallen && (keys.q || keys.w || keys.o || keys.p)) { started = true; card(''); }
}
function over() { return sim.fallen || sim.finished; }
function end() {
  endedAt = performance.now();
  if (sim.distance > best) { best = sim.distance; newBest = true; save(best); }
  const how = matchMedia('(pointer: coarse)').matches ? 'Tap the track to try again.' : 'Press R to try again.';
  const pb = newBest ? 'New best!' : `Best: ${best.toFixed(1)} m`;
  if (sim.finished) card('You actually did it', [`${GOAL} metres in ${sim.t.toFixed(1)} seconds.`, 'The knees have asked not to be named.', how]);
  else {
    const list = QUIPS[sim.fallen];
    const quip = sim.distance < -0.3 ? BACKWARDS : list[sim.ticks % list.length];
    card(`${sim.distance.toFixed(1)} metres`, [quip, pb, how]);
  }
}

addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (k === 'r' && !e.repeat) { reset(); readKeys(); return; }
  if ('qwop'.includes(k) && k.length === 1) { e.preventDefault(); if (!e.repeat) { down.add(k); readKeys(); } }
});
addEventListener('keyup', e => { down.delete(e.key.toLowerCase()); readKeys(); });
const letGo = () => { down.clear(); pointers.clear(); readKeys(); };
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
for (const b of document.querySelectorAll('.pad')) {
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pointers.set(e.pointerId, b.dataset.k); readKeys(); });
}
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (pointers.delete(e.pointerId)) readKeys(); });
addEventListener('contextmenu', e => e.preventDefault());
// A short pause stops a frantic last press from skipping the result.
canvas.addEventListener('pointerdown', () => { if (over() && performance.now() - endedAt > 500) { reset(); readKeys(); } });
$('again').addEventListener('click', e => { e.currentTarget.blur(); reset(); readKeys(); });

function resize() {
  const r = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * r); canvas.height = Math.round(innerHeight * r);
}
addEventListener('resize', resize);

function frame(now) {
  acc = Math.min(acc + (now - last) / 1000, 0.1); last = now;
  while (acc >= TICK) {
    acc -= TICK;
    if (!started) continue;
    const was = over();
    step(sim, keys);
    if (over() && !was) end();
  }
  $('dist').textContent = `${sim.distance.toFixed(1).replace('-0.0', '0.0')} m`;
  $('sub').textContent = `${sim.t && started && !sim.fallen ? sim.t.toFixed(1) + ' s, ' : ''}best ${best.toFixed(1)} m`;
  const pads = $('pads').getBoundingClientRect();
  draw(ctx, sim, { w: innerWidth, h: innerHeight, ratio: canvas.width / innerWidth, floor: pads.top, best });
  requestAnimationFrame(frame);
}
resize(); reset(); requestAnimationFrame(t => { last = t; frame(t); });

// For testing from the console.
window.legs = { get sim() { return sim; }, feed(k) { down.clear(); for (const c of k) down.add(c); readKeys(); } };
