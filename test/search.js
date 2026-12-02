// Random search plus hill climbing over repeating key patterns.
//   node test/search.js [seconds of CPU] [seed]
// Prints the best pattern found (furthest before a fall, 60 s run).
import { createSim, step, patternKeys } from '../sim.js';

export function rng(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function run(pat, secs = 60, tune) {
  const s = createSim(tune); let best = 0, low = 0, crawl = 0;
  while (s.t < secs && !s.fallen && !s.finished) {
    step(s, patternKeys(pat, s.t));
    if (s.bodies.torso.y < 0.75) low++;
    if (s.contacts.some(k => k.active && /thigh|calf/.test(k.body))) crawl++;
    if (s.distance > best) { best = s.distance; }
    if (s.ticks > 240 && s.distance < 0.3) break;
  }
  return { d: s.distance, best, t: s.t, fallen: s.fallen, finished: s.finished, low: low / s.ticks, knee: crawl / s.ticks };
}
export function randomPattern(r) {
  const keys = {}; for (const k of 'qwop') keys[k] = [r(), 0.1 + 0.5 * r()];
  if (r() < 0.6) { keys.w = [(keys.q[0] + 0.5) % 1, keys.q[1]]; keys.p = [(keys.o[0] + 0.5) % 1, keys.o[1]]; }
  return { T: 0.35 + 1.6 * r(), keys };
}
export function mutate(p, r, size) {
  const n = structuredClone(p); const g = () => (r() + r() + r() - 1.5) * size;
  if (r() < 0.5) n.T = Math.max(0.25, n.T * (1 + g()));
  for (const k of 'qwop') { if (r() < 0.5) n.keys[k][0] = (n.keys[k][0] + g() + 1) % 1;
    if (r() < 0.5) n.keys[k][1] = Math.max(0, Math.min(0.95, n.keys[k][1] + g())); }
  return n;
}
if (process.argv[1]?.endsWith('search.js')) {
  const end = Date.now() + 1000 * (+process.argv[2] || 60), r = rng(+process.argv[3] || 1);
  const upright = process.argv[4] === 'upright';
  const score = x => upright ? x.d * Math.max(0, 1 - 4 * x.knee) : x.d;
  let top = { s: -9 }, n = 0;
  while (Date.now() < end) {
    let cur = { s: -9 };
    for (let i = 0; i < 150; i++) { const p = randomPattern(r), x = run(p, 60); n++; if (score(x) > cur.s) cur = { p, x, s: score(x) }; }
    for (let i = 0; i < 250 && Date.now() < end; i++) {
      const p = mutate(cur.p, r, [0.3, 0.1, 0.03][i % 3]), x = run(p, 60); n++;
      if (score(x) > cur.s) cur = { p, x, s: score(x) };
    }
    if (cur.s > top.s) { top = cur; console.log(n, JSON.stringify(top.x), JSON.stringify(top.p)); }
  }
  console.log('runs', n);
}
