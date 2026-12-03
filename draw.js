// Canvas art. Reads the simulation, never changes it.
import { worldPoint, GOAL } from './sim.js';

const SKIN = '#eab48f', SKIN_FAR = '#cf9674', INK = '#1c2b4a', RED = '#c8102e', BLUE = '#1f3f93', WHITE = '#fff';
const SIGNS = ['GO ON, DANIEL', 'LEFT, THEN RIGHT', 'NICE VEST', 'KNEES UP', 'LOOKING... UPRIGHT', 'TEA AT THE END', 'HALFWAY-ISH', 'OTHER LEG', 'BEND IT', 'SO CLOSE'];
const CROWD = ['#d9564a', '#e8a33d', '#4b8f6b', '#6a67b5', '#3f7fa6', '#b8577f'];
let camX = null;

export function draw(g, s, v) {
  const groundY = Math.min(v.floor - 34, v.h * 0.8);
  const k = Math.min(v.w / 3.6, (groundY - 100) / 2.5, 260);   // pixels per metre
  const target = s.bodies.torso.x + Math.min(0.9, v.w / k * 0.12);
  if (camX === null || s.ticks < 2) camX = target;
  camX += (target - camX) * 0.18;
  const X = x => (x - camX) * k + v.w / 2, Y = y => groundY - y * k;
  g.setTransform(v.ratio, 0, 0, v.ratio, 0, 0);

  // sky and stand
  g.fillStyle = '#bfe3f2'; g.fillRect(0, 0, v.w, v.h);
  const far = camX * 0.5 * k, standTop = groundY - 1.5 * k;
  g.fillStyle = '#8ea5bf'; g.fillRect(0, standTop, v.w, 1.5 * k);
  const gap = 0.34 * k;
  for (let row = 0; row < 3; row++) {
    const first = Math.floor((far - gap) / gap);
    for (let i = first; i * gap - far < v.w + gap; i++) {
      const h = Math.abs(Math.imul(i * 7 + row * 131, 2654435761) >> 8);
      if (h % 5 === 0) continue;
      const bob = Math.sin(s.t * 5 + h) * 0.02 * k;
      const x = i * gap - far + (row % 2) * gap / 2, y = standTop + (0.26 + row * 0.38) * k + bob;
      g.fillStyle = CROWD[h % CROWD.length]; g.beginPath(); g.ellipse(x, y + 0.24 * k, 0.13 * k, 0.2 * k, 0, 0, 7); g.fill();
      g.fillStyle = ['#f0c6a2', '#9a6a4b', '#d9a27a'][h % 3]; circle(g, x, y, 0.085 * k);
    }
  }
  // hoardings, grass, track
  g.fillStyle = INK; g.fillRect(0, groundY - 0.4 * k, v.w, 0.3 * k);
  g.fillStyle = '#6fae5c'; g.fillRect(0, groundY - 0.1 * k, v.w, 0.1 * k);
  g.fillStyle = '#b9553c'; g.fillRect(0, groundY, v.w, v.h - groundY);
  g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(0, groundY, v.w, 2);
  const left = camX - v.w / 2 / k - 1, right = camX + v.w / 2 / k + 1;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let m = Math.ceil(left); m <= right; m++) {
    if (m < 0 || m > GOAL) continue;
    g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(X(m) - 1, groundY, 2, m % 5 ? 8 : 16);
    if (m % 5 === 0) { g.fillStyle = WHITE; g.font = '700 14px sans-serif'; g.fillText(`${m} m`, X(m), groundY + 26); }
    if (m % 10 === 4) { g.fillStyle = WHITE; g.font = `700 ${Math.round(0.17 * k)}px sans-serif`; g.fillText(m === 4 && v.name ? `GO ON, ${v.name.toUpperCase()}` : SIGNS[(m - 4) / 10], X(m), groundY - 0.25 * k); }
  }
  if (v.best > 0.5 && v.best < GOAL) flag(g, X(v.best), groundY, k);
  post(g, X(0), groundY, k, 'START'); post(g, X(GOAL), groundY, k, 'FINISH');
  if (!s.finished) { g.strokeStyle = WHITE; g.lineWidth = 5; g.beginPath(); g.moveTo(X(GOAL), Y(1.15)); g.lineTo(X(GOAL) + 0.15 * k, Y(1.1)); g.stroke(); }

  runner(g, s, k, X, Y);
}
function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function flag(g, x, y, k) {
  g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 0.5 * k); g.stroke();
  g.fillStyle = '#f2c230'; g.beginPath(); g.moveTo(x, y - 0.5 * k); g.lineTo(x + 0.25 * k, y - 0.41 * k); g.lineTo(x, y - 0.32 * k); g.fill();
}
function post(g, x, y, k, text) {
  g.fillStyle = INK; g.fillRect(x - 3, y - 2.15 * k, 6, 2.15 * k);
  g.fillStyle = RED; g.fillRect(x - 0.38 * k, y - 2.35 * k, 0.76 * k, 0.26 * k);
  g.fillStyle = WHITE; g.font = `800 ${Math.round(0.15 * k)}px sans-serif`; g.fillText(text, x, y - 2.22 * k);
}

function runner(g, s, k, X, Y) {
  const W = (n, x, y) => { const p = worldPoint(s, n, x, y); return [X(p[0]), Y(p[1])]; };
  const limb = (n, y0, y1, w, color) => {
    const a = W(n, 0, y0), b = W(n, 0, y1);
    g.lineCap = 'round'; g.beginPath(); g.moveTo(...a); g.lineTo(...b);
    g.strokeStyle = INK; g.lineWidth = w * k + 4; g.stroke(); g.strokeStyle = color; g.lineWidth = w * k; g.stroke();
  };
  const local = (n, fn) => {
    const b = s.bodies[n]; g.save(); g.translate(X(b.x), Y(b.y)); g.rotate(-b.a); g.scale(k, -k); fn(); g.restore();
  };
  const leg = (side, skin) => {
    limb('calf' + side, 0.2, -0.17, 0.115, skin);
    const sock = [W('calf' + side, 0, -0.09), W('calf' + side, 0, -0.18)];
    g.lineCap = 'butt'; g.strokeStyle = WHITE; g.lineWidth = 0.115 * k; g.beginPath(); g.moveTo(...sock[0]); g.lineTo(...sock[1]); g.stroke();
    local('foot' + side, () => {
      g.fillStyle = side === 'R' ? RED : '#98203a'; g.strokeStyle = INK; g.lineWidth = 0.014;
      g.beginPath(); g.moveTo(-0.14, -0.03); g.lineTo(-0.14, 0.06); g.quadraticCurveTo(-0.03, 0.07, 0.02, 0.05); g.quadraticCurveTo(0.14, 0.02, 0.15, -0.03); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = WHITE; g.fillRect(-0.14, -0.045, 0.29, 0.025);
    });
    limb('thigh' + side, 0.2, -0.2, 0.15, skin);
    limb('thigh' + side, 0.2, -0.02, 0.19, side === 'R' ? BLUE : '#17306f');
  };
  const arm = (side, skin) => {
    limb('arm' + side, 0.13, -0.13, 0.085, skin); limb('fore' + side, 0.12, -0.11, 0.075, skin);
    g.fillStyle = INK; circle(g, ...W('fore' + side, 0, -0.14), 0.06 * k + 1.5);
    g.fillStyle = skin; circle(g, ...W('fore' + side, 0, -0.14), 0.06 * k);
  };
  arm('L', SKIN_FAR); leg('L', SKIN_FAR);
  leg('R', SKIN);
  limb('head', -0.1, -0.2, 0.1, SKIN_FAR);
  local('torso', () => {
    g.beginPath(); g.moveTo(-0.11, 0.33); g.quadraticCurveTo(0, 0.28, 0.1, 0.33); g.quadraticCurveTo(0.17, 0.2, 0.16, 0.05);
    g.quadraticCurveTo(0.21, -0.1, 0.15, -0.3); g.lineTo(-0.14, -0.3); g.quadraticCurveTo(-0.19, 0.05, -0.11, 0.33); g.closePath();
    g.strokeStyle = INK; g.lineWidth = 0.02; g.stroke(); g.fillStyle = WHITE; g.fill();
    g.save(); g.clip();
    g.fillStyle = BLUE; g.fillRect(-0.3, -0.36, 0.6, 0.2);
    g.fillStyle = RED; g.fillRect(-0.3, -0.16, 0.6, 0.07);
    g.fillStyle = BLUE; g.fillRect(-0.3, 0.22, 0.6, 0.2); g.fillStyle = RED; g.fillRect(-0.3, 0.17, 0.6, 0.05);
    g.restore();
    g.fillStyle = '#fffef8'; g.strokeStyle = INK; g.lineWidth = 0.008; g.fillRect(-0.02, -0.06, 0.15, 0.19); g.strokeRect(-0.02, -0.06, 0.15, 0.19);
    g.save(); g.translate(0.055, 0.035); g.scale(0.01, -0.01); g.fillStyle = INK; g.font = '800 8px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('40+', 0, 0.5); g.restore();
    g.fillStyle = BLUE; g.fillRect(-0.145, -0.33, 0.3, 0.07);
  });
  local('head', () => {
    g.strokeStyle = INK; g.lineWidth = 0.016;
    g.fillStyle = SKIN; g.beginPath(); g.ellipse(0, 0, 0.12, 0.145, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(0.125, -0.015, 0.04, 0.03, 0, 0, 7); g.fill(); g.stroke();      // nose
    g.fillStyle = '#8b8378'; g.beginPath(); g.ellipse(-0.085, -0.01, 0.045, 0.085, 0, 0, 7); g.fill();   // what hair remains
    g.fillStyle = SKIN; g.beginPath(); g.arc(-0.025, -0.02, 0.03, 0, 7); g.fill(); g.stroke();          // ear
    g.fillStyle = RED; g.fillRect(-0.112, 0.055, 0.225, 0.04); g.fillStyle = WHITE; g.fillRect(-0.112, 0.068, 0.225, 0.013);
    if (s.fallen) {
      g.lineWidth = 0.014;
      g.beginPath(); g.moveTo(0.04, 0.04); g.lineTo(0.08, 0); g.moveTo(0.08, 0.04); g.lineTo(0.04, 0); g.stroke();
    } else {
      g.fillStyle = WHITE; g.beginPath(); g.arc(0.06, 0.02, 0.03, 0, 7); g.fill(); g.lineWidth = 0.008; g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(0.07, 0.02, 0.012, 0, 7); g.fill();
    }
    const worried = Math.abs(s.bodies.torso.a) > 0.4 || s.fallen;
    g.lineWidth = 0.014; g.beginPath();
    if (s.finished || !worried) g.arc(0.06, -0.06, 0.04, Math.PI * 1.1, Math.PI * 1.9); else g.ellipse(0.07, -0.085, 0.022, 0.028, 0, 0, 7);
    g.stroke();
  });
  arm('R', SKIN);
}
