import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, step, cloneSim, jointError, isFinite, patternKeys } from '../sim.js';
import { run, randomPattern, rng } from './search.js';

// Found by test/search.js and then hill climbed over a 150 s run.
// Roughly: Q with O, then W with P, about 0.55 s each, with short gaps between.
const GOOD = { T: 1.088, keys: { q: [0.181, 0.395], w: [0.693, 0.399], o: [0.213, 0.306], p: [0.698, 0.315] } };

// 60 s of physics, checking health on every tick. Falling does not end it: the
// heap on the floor must behave too. `limp: false` also clears the fall so the
// motors keep fighting the ground, which is the harshest case.
function soak(keysAt, limp = true) {
  const s = createSim(); let joint = 0, speed = 0, low = 0;
  while (s.ticks < 3600) {
    step(s, keysAt(s.ticks));
    if (!limp) s.fallen = null;
    assert.ok(isFinite(s), `NaN at tick ${s.ticks}`);
    joint = Math.max(joint, jointError(s));
    for (const b of Object.values(s.bodies)) {
      speed = Math.max(speed, Math.hypot(b.vx, b.vy)); low = Math.min(low, b.y);
    }
  }
  assert.ok(joint < 0.05, `joint gap ${joint}`);
  assert.ok(speed < 25, `speed ${speed}`);
  assert.ok(low > -0.1, `sank to ${low}`);
  return { s, joint, speed };
}
const show = (t, r) => t.diagnostic(`${r.s.distance.toFixed(2)} m, worst joint gap ${(r.joint * 1000).toFixed(1)} mm, top speed ${r.speed.toFixed(1)} m/s`);

test('no input: stable and goes nowhere', t => {
  const r = soak(() => ({})); show(t, r);
  assert.ok(Math.abs(r.s.distance) < 2);
});

test('random input stays stable for 60 s (8 seeds, with and without going limp)', t => {
  let worst = { joint: 0, speed: 0 };
  for (let seed = 1; seed <= 8; seed++) for (const limp of [true, false]) {
    const r = rng(seed); let k = {};
    const out = soak(i => { if (i % 6 === 0) k = { q: r() < .5, w: r() < .5, o: r() < .5, p: r() < .5 }; return k; }, limp);
    worst = { joint: Math.max(worst.joint, out.joint), speed: Math.max(worst.speed, out.speed) };
  }
  t.diagnostic(`worst joint gap ${(worst.joint * 1000).toFixed(1)} mm, top speed ${worst.speed.toFixed(1)} m/s`);
});

test('every combination of held keys stays stable for 60 s', t => {
  let far = 0;
  for (let m = 1; m < 16; m++) for (const limp of [true, false]) {
    const r = soak(() => ({ q: m & 1, w: m & 2, o: m & 4, p: m & 8 }), limp);
    if (limp) far = Math.max(far, r.s.distance);
  }
  t.diagnostic(`furthest by just holding keys: ${far.toFixed(2)} m`);
  assert.ok(far < 5);
});

test('deterministic: same input, same result; snapshots continue identically', () => {
  const a = createSim(), b = createSim();
  for (let i = 0; i < 300; i++) { step(a, patternKeys(GOOD, a.t)); step(b, patternKeys(GOOD, b.t)); }
  assert.deepEqual(a, b);
  const c = cloneSim(a);
  for (let i = 0; i < 300; i++) { step(a, patternKeys(GOOD, a.t)); step(c, patternKeys(GOOD, c.t)); }
  assert.deepEqual(a, c);
});

test('falling is detected and freezes the distance', () => {
  const s = createSim();
  while (!s.fallen && s.t < 20) step(s, s.ticks % 42 < 21 ? { q: true, o: true } : { w: true, p: true });
  assert.ok(['head', 'torso', 'hands'].includes(s.fallen), `fallen: ${s.fallen}`);
  const d = s.distance;
  for (let i = 0; i < 120; i++) step(s, { w: true });
  assert.equal(s.distance, d);
});

test('possible: one fixed rhythm reaches 100 m on his feet', t => {
  const r = run(GOOD, 150);
  t.diagnostic(`${r.d.toFixed(1)} m in ${r.t.toFixed(1)} s, fallen: ${r.fallen}, knee contact ${(r.knee * 100).toFixed(1)}% of the time`);
  assert.equal(r.fallen, null);
  assert.ok(r.finished);
  assert.ok(r.knee < 0.02);
});

test('hard: most random rhythms get nowhere', t => {
  const r = rng(9), d = [];
  for (let i = 0; i < 150; i++) d.push(run(randomPattern(r), 30).d);
  d.sort((a, b) => a - b);
  t.diagnostic(`150 random rhythms: median ${d[75].toFixed(1)} m, 90th percentile ${d[135].toFixed(1)} m, best ${d[149].toFixed(1)} m`);
  assert.ok(d[75] < 2 && d[135] < 5);
});

test('a wobbly human-like rhythm gets a few metres, not a hundred', t => {
  const r = rng(4), d = [];
  for (let i = 0; i < 60; i++) {
    const s = createSim(); let side = 0, left = 0.55;
    while (s.t < 60 && !s.fallen && !s.finished) {
      step(s, side ? { w: 1, p: 1 } : { q: 1, o: 1 });
      if ((left -= 1 / 60) <= 0) { side ^= 1; left = 0.55 * (0.8 + 0.4 * r()); }
    }
    d.push(s.distance);
  }
  d.sort((a, b) => a - b);
  t.diagnostic(`Q+O / W+P with 20% timing error: median ${d[30].toFixed(1)} m, best ${d[59].toFixed(1)} m`);
  assert.ok(d[30] > 1 && d[30] < 40);
});
