// FLYX Lucknow - glass instruments in the screen corners, and floating landmark labels
import * as THREE from 'three';
import { S, DATA, WAYPTS, CFG, clamp, wrap180, deg, KTS, FT, FPM, bus } from './g.js';
import { toggleAP } from './flight.js';
import { click } from './audio.js';

const PANEL = 'rgba(8,14,24,0.42)', LINE = 'rgba(235,242,250,0.85)', DIM = 'rgba(200,214,230,0.55)';
const CYAN = '#4fe0f0', MAGENTA = '#f06be0', GREEN = '#35d070', AMBER = '#f5c542', RED = '#ff5546';

let root, hsi, left, right, labels, scale = 1, acc = 1, touch = false;
const tags = [];
const v3 = new THREE.Vector3();

function makeCanvas(id, w, h) {
  const el = document.createElement('canvas'); el.id = id; el.className = 'gauge';
  root.appendChild(el);
  return { el, w, h, c: el.getContext('2d') };
}

export function initHud() {
  touch = 'ontouchstart' in window || innerWidth <= 900;
  document.body.classList.toggle('touch', touch);
  root = document.createElement('div'); root.id = 'glass'; document.body.appendChild(root);
  labels = document.createElement('div'); labels.id = 'poiWrap'; root.appendChild(labels);
  for (let i = 0; i < 4; i++) {
    const d = document.createElement('div'); d.className = 'poi';
    d.innerHTML = '<b></b><span></span>'; labels.appendChild(d); tags.push(d);
  }
  hsi = makeCanvas('hsiC', 200, 208);
  left = makeCanvas('leftC', 236, 196);
  right = makeCanvas('rightC', 190, 196);
  resize();
  addEventListener('resize', resize);
  addTouchButtons();
}

// touch screens drop the bottom dock, so the few buttons it alone had join the touch row
function addTouchButtons() {
  const row = document.getElementById('tBtns');
  if (!row) return;
  const add = (id, label, fn) => {
    const b = document.createElement('div'); b.id = id; b.className = 'tBtn'; b.textContent = label;
    b.onclick = () => { fn(b); click(); };
    row.appendChild(b);
  };
  add('tAP', 'AP', () => toggleAP());
  add('tHouse', 'HOUSE', () => bus.emit('house'));
  add('tMenu', 'MENU', () => document.getElementById('dPause').click());
}

function resize() {
  scale = clamp(Math.min(innerWidth / 1100, innerHeight / 600), 0.62, 1.2);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  for (const g of [hsi, left, right]) {
    g.el.style.width = g.w * scale + 'px'; g.el.style.height = g.h * scale + 'px';
    g.el.width = Math.round(g.w * scale * dpr); g.el.height = Math.round(g.h * scale * dpr);
    g.c.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  }
}

// ---------- drawing helpers ----------
function box(c, x, y, w, h, fill = PANEL, r = 4) { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
function text(c, s, x, y, size = 10, colour = LINE, align = 'center') {
  c.fillStyle = colour; c.textAlign = align; c.textBaseline = 'middle';
  c.font = `700 ${size}px "Roboto Condensed", "Arial Narrow", Arial, sans-serif`; c.fillText(s, x, y);
}
function line(c, x1, y1, x2, y2, colour = LINE, w = 1.2) { c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
function header(c, x, w, s) { box(c, x, 0, w, 14, 'rgba(8,14,24,0.7)', 3); text(c, s, x + w / 2, 7.5, 9.5); }
const pad3 = n => String(((Math.round(n) % 360) + 360) % 360 || 360).padStart(3, '0');

// a scrolling tape: value in the middle, `perPx` units per pixel
function tape(c, x, y, w, h, value, { step, labelEvery, perPx, target, ticksLeft }) {
  box(c, x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const mid = y + h / 2, half = h / 2 * perPx;
  for (let v = Math.ceil((value - half) / step) * step; v <= value + half; v += step) {
    if (v < 0) continue;
    const yy = mid - (v - value) / perPx, major = v % labelEvery === 0;
    const x0 = ticksLeft ? x : x + w;
    line(c, x0, yy, x0 + (ticksLeft ? 1 : -1) * (major ? 7 : 4), yy, DIM);
    if (major) text(c, v, x + w / 2 + (ticksLeft ? 4 : -4), yy, 10.5);
  }
  if (target != null) {
    const yy = clamp(mid - (target - value) / perPx, y, y + h);
    c.fillStyle = CYAN; c.fillRect(ticksLeft ? x : x + w - 4, yy - 6, 4, 12);
  }
  c.restore();
  box(c, x + 2, mid - 10, w - 4, 20, 'rgba(0,0,0,0.88)', 3);
  c.strokeStyle = LINE; c.lineWidth = 1; c.strokeRect(x + 2.5, mid - 9.5, w - 5, 19);
  text(c, Math.round(value), x + w / 2, mid + 0.5, 13.5);
}

function bar(c, x, y, w, h, frac, colour) {
  box(c, x, y, w, h);
  c.fillStyle = colour; c.fillRect(x + w / 2 - 3, y + h - 3 - (h - 6) * clamp(frac, 0, 1), 6, (h - 6) * clamp(frac, 0, 1));
  c.fillStyle = LINE; const yy = y + h - 3 - (h - 6) * clamp(frac, 0, 1);
  c.beginPath(); c.moveTo(x + w / 2 + 4, yy); c.lineTo(x + w - 2, yy - 4); c.lineTo(x + w - 2, yy + 4); c.fill();
}

// ---------- heading indicator ----------
function drawHSI() {
  const { c, w, h } = hsi, cx = 100, cy = 118, R = 80;
  c.clearRect(0, 0, w, h);
  c.fillStyle = PANEL; c.beginPath(); c.arc(cx, cy, R + 4, 0, 7); c.fill();
  const hdg = S.hdg, at = (a, r) => [cx + Math.sin(a * Math.PI / 180) * r, cy - Math.cos(a * Math.PI / 180) * r];
  for (let d = 0; d < 360; d += 5) {
    const a = d - hdg, len = d % 10 === 0 ? 8 : 4;
    line(c, ...at(a, R), ...at(a, R - len), d % 10 === 0 ? LINE : DIM);
    if (d % 30 === 0) {
      const [x, y] = at(a, R - 18);
      c.save(); c.translate(x, y); c.rotate(a * Math.PI / 180);
      text(c, d % 90 === 0 ? 'NESW'[d / 90] : d / 10, 0, 0, d % 90 === 0 ? 14 : 11);
      c.restore();
    }
  }
  // selected heading bug and the course to the next waypoint
  const bug = S.nav.tgtHdg ?? S.hdg;
  c.save(); c.translate(cx, cy); c.rotate((bug - hdg) * Math.PI / 180);
  c.fillStyle = CYAN; c.beginPath(); c.moveTo(-8, -R - 4); c.lineTo(-8, -R + 4); c.lineTo(0, -R - 1); c.lineTo(8, -R + 4); c.lineTo(8, -R - 4); c.fill();
  c.restore();
  c.save(); c.translate(cx, cy); c.rotate((S.nav.brg - hdg) * Math.PI / 180);
  line(c, 0, -R + 8, 0, -26, MAGENTA, 3); line(c, 0, 26, 0, R - 10, MAGENTA, 3);
  c.fillStyle = MAGENTA; c.beginPath(); c.moveTo(0, -R + 3); c.lineTo(-7, -R + 16); c.lineTo(7, -R + 16); c.fill();
  c.restore();
  // own aircraft
  line(c, cx, cy - 12, cx, cy + 11, LINE, 2.6); line(c, cx - 12, cy - 1, cx + 12, cy - 1, LINE, 2.6); line(c, cx - 5, cy + 10, cx + 5, cy + 10, LINE, 2.2);
  // readouts
  box(c, 0, 4, 66, 18); text(c, 'HDG', 14, 13.5, 9.5); text(c, pad3(bug) + '°', 45, 13.5, 11.5, CYAN);
  box(c, 134, 4, 66, 18); text(c, 'CRS', 148, 13.5, 9.5); text(c, pad3(S.nav.brg) + '°', 179, 13.5, 11.5, MAGENTA);
  box(c, 76, 8, 48, 22, 'rgba(0,0,0,0.85)'); text(c, pad3(hdg) + '°', 100, 19.5, 15);
  c.fillStyle = LINE; c.beginPath(); c.moveTo(94, 31); c.lineTo(106, 31); c.lineTo(100, 39); c.fill();
  const wp = WAYPTS[S.nav.wpt];
  if (wp) {
    box(c, 62, cy + 30, 76, 15); text(c, `${wp.n.split(' ')[0]} ${S.nav.dist.toFixed(1)} NM`, cx, cy + 38, 9.5);
  }
  if (S.nav.ap) { box(c, 70, cy - 42, 26, 14, '#10391f'); text(c, 'AP', 83, cy - 34.5, 9.5, GREEN); }
  if (S.nav.athr) { box(c, 104, cy - 42, 26, 14, '#10391f'); text(c, 'A/T', 117, cy - 34.5, 9.5, GREEN); }
}

// ---------- speed, engines, fuel, angle of attack ----------
function engineGauge(c, y, label, n1) {
  const x = 66, w = 78;
  box(c, x, y, w, 90);
  text(c, label, x + w / 2, y + 8, 9.5);
  const cx = x + w / 2, cy = y + 48, R = 27, a0 = Math.PI * 0.75, a1 = Math.PI * 2.15;
  const ang = v => a0 + (a1 - a0) * clamp(v / 110, 0, 1);
  const arc = (from, to, colour, width) => { c.strokeStyle = colour; c.lineWidth = width; c.beginPath(); c.arc(cx, cy, R, ang(from), ang(to)); c.stroke(); };
  arc(0, 110, 'rgba(255,255,255,0.18)', 4); arc(0, Math.min(n1, 92), GREEN, 4);
  arc(92, 101, AMBER, 4); arc(101, 110, RED, 4);
  const a = ang(n1);
  line(c, cx, cy, cx + Math.cos(a) * (R + 3), cy + Math.sin(a) * (R + 3), LINE, 2.2);
  text(c, n1.toFixed(0) + '%', cx + 9, cy + 13, 12);
  text(c, 'N1', cx - 15, cy + 13, 8.5, DIM);
  text(c, `LVR ${Math.round(S.ctl.thr * 100)}%`, cx, y + 82, 9, S.ctl.rev ? AMBER : LINE);
}

function drawLeft() {
  const { c, w, h } = left, s = S.sys, spec = S.spec;
  c.clearRect(0, 0, w, h);
  const ias = S.v * KTS;
  header(c, 0, 60, 'AIRSPEED');
  const tgt = S.nav.athr && S.nav.tgtSpd ? S.nav.tgtSpd * KTS : null;
  box(c, 0, 15, 60, 13); text(c, tgt == null ? '--- KTS' : Math.round(tgt) + ' KTS', 30, 22, 10, CYAN);
  tape(c, 0, 29, 60, 152, ias, { step: 5, labelEvery: 20, perPx: 0.55, target: tgt });
  box(c, 0, 182, 60, 14); text(c, `TAS ${Math.round(ias * (1 + S.p.y * FT / 1000 * 0.015))}`, 30, 189.5, 10);

  const n1 = s.eng.n1, pair = n1.length >= 4;
  const avg = a => a.reduce((t, v) => t + v, 0) / Math.max(1, a.length);
  engineGauge(c, 14, pair ? 'ENG 1+2' : 'ENGINE #1', pair ? avg(n1.slice(0, 2)) : n1[0] || 0);
  if (n1.length > 1) engineGauge(c, 106, pair ? 'ENG 3+4' : 'ENGINE #2', pair ? avg(n1.slice(2, 4)) : n1[1]);

  const fuel = s.fuel.kg / spec.fuel;
  header(c, 150, 40, 'FUEL'); bar(c, 150, 15, 40, 165, fuel, fuel < 0.1 ? RED : GREEN);
  box(c, 150, 182, 40, 14); text(c, Math.round(fuel * 100) + '%', 170, 189.5, 10);

  const gamma = S.v > 5 ? deg(Math.asin(clamp(S.vs / S.v, -1, 1))) : S.pitch;
  const aoa = S.onGround ? 0 : S.pitch - gamma;
  header(c, 194, 40, 'AOA'); box(c, 194, 15, 40, 165);
  for (let i = 0; i < 14; i++) {
    const lit = aoa >= i * 1.2 - 0.5;
    c.fillStyle = i > 11 ? RED : i > 8 ? AMBER : GREEN; c.globalAlpha = lit ? 0.95 : 0.16;
    c.fillRect(202, 172 - i * 11.4, 24, 7);
  }
  c.globalAlpha = 1;
  box(c, 194, 182, 40, 14); text(c, aoa.toFixed(1) + '°', 214, 189.5, 10);
}

// ---------- flaps, gear, altitude, vertical speed ----------
function drawRight() {
  const { c, w, h } = right, spec = S.spec;
  c.clearRect(0, 0, w, h);
  const n = spec.flaps.length - 1;
  header(c, 0, 36, 'FLAPS'); box(c, 0, 62, 36, 118);
  line(c, 18, 72, 18, 168, DIM, 2);
  for (let i = 0; i <= n; i++) line(c, 13, 72 + 96 * i / n, 23, 72 + 96 * i / n, DIM);
  const fy = 72 + 96 * (spec.heli ? 0 : S.ctl.flaps / n);
  c.fillStyle = LINE; c.beginPath(); c.moveTo(19, fy); c.lineTo(32, fy - 6); c.lineTo(32, fy + 6); c.fill();
  box(c, 0, 182, 36, 14); text(c, spec.heli ? '-' : String(spec.flaps[S.ctl.flaps]), 18, 189.5, 10);

  header(c, 40, 36, 'GEAR'); box(c, 40, 62, 36, 118);
  const down = spec.heli || S.ctl.gear;
  for (const [x, y] of [[58, 76], [50, 92], [66, 92]]) {
    c.fillStyle = down ? GREEN : 'rgba(255,255,255,0.16)'; c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.fill();
  }
  text(c, down ? 'DOWN' : 'UP', 58, 108, 9.5, down ? GREEN : DIM);
  const flag = (y, on, label) => { box(c, 43, y, 30, 15, on ? '#4a3808' : 'rgba(255,255,255,0.06)', 3); text(c, label, 58, y + 8, 8.5, on ? AMBER : DIM); };
  flag(122, S.ctl.spoiler > 0, 'SPLR'); flag(141, S.ctl.brake > 0 || !!S.sys.pbrk, 'BRK'); flag(160, S.ctl.rev, 'REV');
  box(c, 40, 182, 36, 14); text(c, down ? 'DN' : 'UP', 58, 189.5, 10);

  const alt = S.p.y * FT, tgt = S.nav.tgtAlt != null ? S.nav.tgtAlt * FT : null;
  header(c, 80, 62, 'ALTITUDE');
  box(c, 80, 15, 62, 13); text(c, tgt == null ? '-----' : String(Math.round(tgt / 100) * 100), 111, 22, 10, CYAN);
  tape(c, 80, 29, 62, 137, alt, { step: 100, labelEvery: 200, perPx: 5.2, target: tgt, ticksLeft: true });
  box(c, 80, 167, 62, 14); text(c, `QNH ${CFG.QNH || 1013}`, 111, 174.5, 9.5);
  box(c, 80, 182, 62, 14); text(c, `AGL ${Math.round(S.agl * FT)}`, 111, 189.5, 9.5);

  const vs = S.vs * FPM;
  header(c, 146, 44, 'VS'); box(c, 146, 15, 44, 13); text(c, Math.round(vs / 10) * 10, 168, 22, 10);
  box(c, 146, 29, 44, 152);
  const vy = v => 105 - clamp(v / 6000, -1, 1) * 70;
  for (let k = -6; k <= 6; k += 2) { line(c, 146, vy(k * 1000), 153, vy(k * 1000), DIM); text(c, Math.abs(k), 162, vy(k * 1000), 10); }
  c.fillStyle = LINE; c.beginPath(); c.moveTo(170, vy(vs)); c.lineTo(184, vy(vs) - 6); c.lineTo(184, vy(vs) + 6); c.fill();
}

// ---------- landmark labels ----------
function updateLabels(camera) {
  const near = DATA.pois
    .map(p => ({ p, d: Math.hypot(p.x - S.p.x, p.z - S.p.z) }))
    .filter(o => o.d > 700 && o.d < 9000)
    .sort((a, b) => a.d - b.d);
  const used = [];
  let i = 0;
  for (const { p, d } of near) {
    if (i >= tags.length) break;
    v3.set(p.x, 60, p.z).project(camera);
    if (v3.z > 1 || Math.abs(v3.x) > 1 - 160 / innerWidth) continue;
    const x = (v3.x + 1) / 2 * innerWidth, y = (1 - v3.y) / 2 * innerHeight;
    if (y < innerHeight * 0.2 || y > innerHeight * 0.68) continue;
    if (used.some(u => Math.abs(u.x - x) < 150 && Math.abs(u.y - y) < 40)) continue;
    used.push({ x, y });
    const t = tags[i++];
    t.style.display = 'block';
    t.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    t.firstChild.textContent = p.n;
    t.lastChild.textContent = `${(d / 1000).toFixed(1)} km`;
  }
  for (; i < tags.length; i++) tags[i].style.display = 'none';
}

export function updateHud(dt, camera) {
  if (!root) return;
  const on = S.mode === 'fly' && !!S.sys && !!S.ac;
  root.style.display = on ? 'block' : 'none';
  if (!on) return;
  const outside = S.view !== 'cockpit';
  hsi.el.style.display = left.el.style.display = right.el.style.display = outside ? 'block' : 'none';
  if (S.view === 'chase' || S.view === 'free') { labels.style.display = 'block'; updateLabels(camera); }
  else labels.style.display = 'none';
  acc += dt;
  if (acc < 1 / 15 || !outside) return;
  acc = 0;
  drawHSI(); drawLeft(); drawRight();
}
