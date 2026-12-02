// Legs Akimbo: physics. Pure, deterministic, no DOM. Units: metres, kg, seconds.
// x is forward, y is up, the ground is y = 0, positive angles are anticlockwise
// (so a leg with a positive angle points forward).
// Rigid bodies + sequential impulses, warm started, at 480 Hz.

export const TICK = 1 / 60;
export const SUBSTEPS = 8;
export const GOAL = 100;
const DT = TICK / SUBSTEPS;
const ITERATIONS = 10;

export const TUNE = {
  gravity: 9.8,
  friction: 1.0,
  hipSpeed: 4.2, hipTorque: 260,
  kneeSpeed: 4.6, kneeTorque: 190,
  idleTorque: 0.45,   // share of the torque used to hold a joint when no key is down
  ankleSpring: 14, ankleTorque: 75,
  // A helping hand: an outside torque that nudges the torso upright.
  // Turn balanceMax down (about 60) for a meaner game.
  balance: 250, balanceDamp: 20, balanceMax: 120, lean: -0.15,
};

// points: [x, y, radius] ground contact points in body space
const BODIES = {
  torso: { m: 34, w: 0.28, h: 0.62, points: [[0, 0.22, 0.13], [0, -0.22, 0.12]] },
  head: { m: 5, w: 0.22, h: 0.26, points: [[0, 0.02, 0.13]] },
  thighL: { m: 8, w: 0.15, h: 0.44, points: [[0, -0.2, 0.07]] },
  thighR: { m: 8, w: 0.15, h: 0.44, points: [[0, -0.2, 0.07]] },
  calfL: { m: 4, w: 0.11, h: 0.42, points: [[0, 0.16, 0.06]] },
  calfR: { m: 4, w: 0.11, h: 0.42, points: [[0, 0.16, 0.06]] },
  footL: { m: 1.5, w: 0.27, h: 0.08, points: [[-0.12, -0.02, 0.025], [0.12, -0.02, 0.025]] },
  footR: { m: 1.5, w: 0.27, h: 0.08, points: [[-0.12, -0.02, 0.025], [0.12, -0.02, 0.025]] },
  armL: { m: 2, w: 0.09, h: 0.3, points: [] },
  armR: { m: 2, w: 0.09, h: 0.3, points: [] },
  foreL: { m: 1.5, w: 0.08, h: 0.28, points: [[0, -0.14, 0.05]] },
  foreR: { m: 1.5, w: 0.08, h: 0.28, points: [[0, -0.14, 0.05]] },
};
const FATAL = { head: 'head', torso: 'torso', foreL: 'hands', foreR: 'hands' };

// [name, parent, child, parent anchor, child anchor, lower limit, upper limit]
const JOINTS = [
  ['neck', 'torso', 'head', [0, 0.32], [0, -0.15], -0.35, 0.35],
  ['hipL', 'torso', 'thighL', [0, -0.29], [0, 0.22], -0.8, 1.2],
  ['hipR', 'torso', 'thighR', [0, -0.29], [0, 0.22], -0.8, 1.2],
  ['kneeL', 'thighL', 'calfL', [0, -0.22], [0, 0.21], -1.8, -0.02],
  ['kneeR', 'thighR', 'calfR', [0, -0.22], [0, 0.21], -1.8, -0.02],
  ['ankleL', 'calfL', 'footL', [0, -0.21], [-0.06, 0.04], -0.5, 0.45],
  ['ankleR', 'calfR', 'footR', [0, -0.21], [-0.06, 0.04], -0.5, 0.45],
  ['shoulderL', 'torso', 'armL', [0, 0.25], [0, 0.14], -1.3, 1.5],
  ['shoulderR', 'torso', 'armR', [0, 0.25], [0, 0.14], -1.3, 1.5],
  ['elbowL', 'armL', 'foreL', [0, -0.14], [0, 0.13], 0.2, 2.2],
  ['elbowR', 'armR', 'foreR', [0, -0.14], [0, 0.13], 0.2, 2.2],
];
// Starting angles. One foot a little ahead of the other, knees soft.
const POSE = {
  torso: -0.05, head: 0, thighL: 0.24, calfL: -0.06, footL: 0, thighR: -0.05, calfR: -0.35, footR: 0,
  armL: -0.5, foreL: 0.5, armR: 0.4, foreR: 1.5,
};

export function createSim(tune = {}) {
  const s = { t: 0, ticks: 0, tune: { ...TUNE, ...tune }, bodies: {}, joints: {}, contacts: [],
    fallen: null, finished: false, distance: 0, startX: 0 };
  for (const [n, d] of Object.entries(BODIES)) {
    const I = d.m * (d.w * d.w + d.h * d.h) / 12;
    s.bodies[n] = { x: 0, y: 0, a: POSE[n], vx: 0, vy: 0, va: 0, im: 1 / d.m, ii: 1 / I, m: d.m, I, w: d.w, h: d.h };
    for (const p of d.points) s.contacts.push({ body: n, x: p[0], y: p[1], r: p[2], n: 0, t: 0, active: false });
  }
  s.bodies.torso.y = 2;
  for (const [n, pn, cn, pa, ca, lo, hi] of JOINTS) {
    const p = s.bodies[pn], c = s.bodies[cn];
    const [px, py] = rot(p.a, pa[0], pa[1]), [cx, cy] = rot(c.a, ca[0], ca[1]);
    c.x = p.x + px - cx; c.y = p.y + py - cy;
    s.joints[n] = { p: pn, c: cn, pa, ca, lo, hi, jx: 0, jy: 0, jm: 0, jl: 0, jh: 0, speed: 0, torque: 0 };
  }
  // Put the lowest point of either foot on the ground.
  let low = Infinity;
  for (const k of s.contacts) low = Math.min(low, pointY(s, k));
  for (const b of Object.values(s.bodies)) b.y -= low;
  s.startX = s.bodies.torso.x;
  return s;
}

function rot(a, x, y) { const c = Math.cos(a), n = Math.sin(a); return [c * x - n * y, n * x + c * y]; }
function pointY(s, k) { const b = s.bodies[k.body]; return b.y + rot(b.a, k.x, k.y)[1] - k.r; }

// The state is plain data, so a snapshot is a plain deep copy.
export function cloneSim(s) { return structuredClone(s); }

/** World position of a point in body space. */
export function worldPoint(s, name, x, y) {
  const b = s.bodies[name], [rx, ry] = rot(b.a, x, y); return [b.x + rx, b.y + ry];
}

/** Largest gap between the two halves of any joint. */
export function jointError(s) {
  let worst = 0;
  for (const j of Object.values(s.joints)) {
    const a = worldPoint(s, j.p, ...j.pa), b = worldPoint(s, j.c, ...j.ca);
    worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  return worst;
}
export function isFinite(s) {
  return Object.values(s.bodies).every(b => [b.x, b.y, b.a, b.vx, b.vy, b.va].every(Number.isFinite));
}

function setMotors(s, keys) {
  const T = s.tune, J = s.joints, B = s.bodies;
  const hip = (keys.q ? 1 : 0) - (keys.w ? 1 : 0);   // Q: right thigh forward, left back
  const knee = (keys.o ? 1 : 0) - (keys.p ? 1 : 0);  // O: right calf bends, left straightens
  const drive = (j, speed, torque) => { j.speed = speed; j.torque = speed ? torque : torque * T.idleTorque; };
  drive(J.hipR, hip * T.hipSpeed, T.hipTorque);
  drive(J.hipL, -hip * T.hipSpeed, T.hipTorque);
  drive(J.kneeR, -knee * T.kneeSpeed, T.kneeTorque);
  drive(J.kneeL, knee * T.kneeSpeed, T.kneeTorque);
  const servo = (n, target, k, torque, damp = 12) => {
    const j = J[n], err = target - (B[j.c].a - B[j.p].a);
    j.speed = Math.max(-damp, Math.min(damp, k * err)); j.torque = torque;
  };
  servo('ankleL', 0, T.ankleSpring, T.ankleTorque);
  servo('ankleR', 0, T.ankleSpring, T.ankleTorque);
  servo('neck', 0, 10, 25);
  // Arms swing against the legs for free.
  servo('shoulderL', hip ? hip * 0.8 : -0.2, 6, 30);
  servo('shoulderR', hip ? -hip * 0.8 : 0.2, 6, 30);
  servo('elbowL', 1.3, 8, 14);
  servo('elbowR', 1.3, 8, 14);
}

/** Advance one 1/60 s tick. keys: {q,w,o,p} booleans. */
export function step(s, keys) {
  if (!s.finished) for (let i = 0; i < SUBSTEPS; i++) substep(s, s.fallen ? {} : keys);
  s.ticks++; s.t = s.ticks * TICK;
  if (!s.fallen && !s.finished) {
    s.distance = s.bodies.torso.x - s.startX;
    if (s.distance >= GOAL) { s.distance = GOAL; s.finished = true; }
  }
  return s;
}

function substep(s, keys) {
  const T = s.tune, B = s.bodies;
  setMotors(s, keys);
  const limp = !!s.fallen;
  for (const b of Object.values(B)) { b.vy -= T.gravity * DT; b.va *= 0.9995; }
  if (!limp) {
    const t = B.torso;
    let q = T.balance * (T.lean - t.a) - T.balanceDamp * t.va;
    q = Math.max(-T.balanceMax, Math.min(T.balanceMax, q));
    t.va += q * t.ii * DT;
  }

  const js = Object.values(s.joints);
  for (const j of js) {
    const p = B[j.p], c = B[j.c];
    [j.rpx, j.rpy] = rot(p.a, j.pa[0], j.pa[1]);
    [j.rcx, j.rcy] = rot(c.a, j.ca[0], j.ca[1]);
    j.bx = 0.2 / DT * (c.x + j.rcx - p.x - j.rpx);
    j.by = 0.2 / DT * (c.y + j.rcy - p.y - j.rpy);
    const k11 = p.im + c.im + p.ii * j.rpy * j.rpy + c.ii * j.rcy * j.rcy;
    const k12 = -p.ii * j.rpx * j.rpy - c.ii * j.rcx * j.rcy;
    const k22 = p.im + c.im + p.ii * j.rpx * j.rpx + c.ii * j.rcx * j.rcx;
    const det = 1 / (k11 * k22 - k12 * k12);
    j.i11 = k22 * det; j.i12 = -k12 * det; j.i22 = k11 * det;
    j.im = 1 / (p.ii + c.ii);
    const ang = c.a - p.a;
    j.cl = ang - j.lo; j.ch = j.hi - ang;
    if (j.cl > 0.1) j.jl = 0;
    if (j.ch > 0.1) j.jh = 0;
    j.max = j.torque * (limp ? 0.12 : 1) * DT;
    j.jm = Math.max(-j.max, Math.min(j.max, j.jm));
    push(p, c, j, j.jx, j.jy, j.jm + j.jl - j.jh);
  }
  for (const k of s.contacts) {
    const b = B[k.body];
    [k.rx, k.ry] = rot(b.a, k.x, k.y); k.ry -= k.r;
    const sep = b.y + k.ry;
    k.active = sep < 0.01;
    if (!k.active) { k.n = k.t = 0; continue; }
    if (!s.fallen && sep < 0.002 && FATAL[k.body]) s.fallen = FATAL[k.body];
    k.bias = sep > 0 ? sep / DT : Math.max(-1.5, 0.15 / DT * Math.min(0, sep + 0.002));
    k.mn = 1 / (b.im + b.ii * k.rx * k.rx);
    k.mt = 1 / (b.im + b.ii * k.ry * k.ry);
    hit(b, k, k.t, k.n);
  }

  for (let it = 0; it < ITERATIONS; it++) {
    for (const j of js) {
      const p = B[j.p], c = B[j.c];
      // motor
      let old = j.jm;
      j.jm = Math.max(-j.max, Math.min(j.max, old + j.im * (j.speed - (c.va - p.va))));
      let d = j.jm - old; p.va -= p.ii * d; c.va += c.ii * d;
      // limits (soft push back when already past them)
      old = j.jl;
      j.jl = Math.max(0, old - j.im * (c.va - p.va + limitBias(j.cl)));
      d = j.jl - old; p.va -= p.ii * d; c.va += c.ii * d;
      old = j.jh;
      j.jh = Math.max(0, old - j.im * (p.va - c.va + limitBias(j.ch)));
      d = j.jh - old; p.va += p.ii * d; c.va -= c.ii * d;
      // pin
      const ex = -(c.vx - c.va * j.rcy - p.vx + p.va * j.rpy + j.bx);
      const ey = -(c.vy + c.va * j.rcx - p.vy - p.va * j.rpx + j.by);
      const ix = j.i11 * ex + j.i12 * ey, iy = j.i12 * ex + j.i22 * ey;
      j.jx += ix; j.jy += iy;
      push(p, c, j, ix, iy, 0);
    }
    for (const k of s.contacts) {
      if (!k.active) continue;
      const b = B[k.body];
      let old = k.t;
      const lim = T.friction * k.n;
      k.t = Math.max(-lim, Math.min(lim, old - k.mt * (b.vx - b.va * k.ry)));
      hit(b, k, k.t - old, 0);
      old = k.n;
      k.n = Math.max(0, old - k.mn * (b.vy + b.va * k.rx + k.bias));
      hit(b, k, 0, k.n - old);
    }
  }
  for (const b of Object.values(B)) { b.x += b.vx * DT; b.y += b.vy * DT; b.a += b.va * DT; }
}
function limitBias(gap) { return gap > 0 ? gap / DT : Math.max(-4, 0.2 / DT * gap); }
function push(p, c, j, ix, iy, w) {
  p.vx -= p.im * ix; p.vy -= p.im * iy; p.va -= p.ii * (j.rpx * iy - j.rpy * ix + w);
  c.vx += c.im * ix; c.vy += c.im * iy; c.va += c.ii * (j.rcx * iy - j.rcy * ix + w);
}
function hit(b, k, ix, iy) {
  b.vx += b.im * ix; b.vy += b.im * iy; b.va += b.ii * (k.rx * iy - k.ry * ix);
}

/** Repeating key pattern: {T, keys:{q:[start,len],...}} with start and len as fractions of T. */
export function patternKeys(pat, t) {
  const out = {};
  const ph = ((t / pat.T) % 1 + 1) % 1;
  for (const k of 'qwop') { const [a, l] = pat.keys[k]; out[k] = ((ph - a + 1) % 1) < l; }
  return out;
}
