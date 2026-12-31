// FlyDav Lucknow - everything drawn on the cockpit screens. Each function paints one display from a
// snapshot of the flight, so what the instruments say is what the aircraft is doing.
import { CFG, S, DATA, WAYPTS, clamp, wrap180, rad, KTS, FT, FPM, NM } from './g.js';

export function snapshot() {
  const n = S.nav;
  return {
    t: S.t, x: S.p.x, z: S.p.z, y: S.p.y,
    ias: Math.max(0, S.v * KTS), v: S.v, alt: S.p.y * FT, ra: Math.max(0, S.agl * FT), vs: S.vs * FPM,
    hdg: ((S.hdg % 360) + 360) % 360, pitch: S.pitch, roll: S.roll, ground: S.onGround, stall: S.stall,
    thr: S.ctl.thr, rev: S.ctl.rev, flaps: S.ctl.flaps, spoiler: S.ctl.spoiler, gear: S.ctl.gear, brake: S.ctl.brake,
    ap: n.ap, athr: n.athr, loc: n.locMode, armed: n.appArmed, locDev: n.locDev || 0, gsDev: n.gsDev || 0,
    tgtSpd: n.tgtSpd ? n.tgtSpd * KTS : null, tgtAlt: n.tgtAlt != null ? n.tgtAlt * FT : null, tgtHdg: n.tgtHdg,
    wpt: n.wpt, dist: n.dist || 0, spec: S.spec, sys: S.sys,
  };
}

// ---------- small drawing helpers ----------
const FONT = "'Barlow', 'Arial Narrow', Arial, sans-serif";
const WHITE = '#f4f6f8', GREEN = '#35e04a', CYAN = '#22d9f5', AMBER = '#ffb020', RED = '#ff2f22', MAGENTA = '#ff5ad6', YELLOW = '#ffe313';
const TAU = Math.PI * 2;

function text(c, s, x, y, px, color = WHITE, align = 'center', weight = 600) {
  c.font = `${weight} ${px}px ${FONT}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  c.fillText(s, x, y);
}
function line(c, x1, y1, x2, y2, color, w = 2) {
  if (color) c.strokeStyle = color; c.lineWidth = w;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
function path(c, pts, close) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  if (close) c.closePath();
}
function ring(c, x, y, r, color, w = 2, a0 = 0, a1 = TAU) { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, a0, a1); c.stroke(); }
function frame(c, x, y, w, h, color, lw = 2, fill) {
  if (fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
  c.strokeStyle = color; c.lineWidth = lw; c.strokeRect(x, y, w, h);
}
const clear = (c, w, h, color = '#020406') => { c.fillStyle = color; c.fillRect(0, 0, w, h); };
const pad = (v, n) => String(Math.abs(Math.round(v))).padStart(n, '0');
const hdg3 = h => pad(((Math.round(h) % 360) + 360) % 360 || 360, 3);
const blink = (d, hz = 3) => Math.sin(d.t * hz * TAU) > 0;
const tat = () => 17, gw = d => Math.round((d.spec.mass + (d.sys.fuel.kg - d.spec.fuel)) / 100) * 100;
const utc = () => { const n = new Date(); return pad(n.getUTCHours(), 2) + ':' + pad(n.getUTCMinutes(), 2); };

// heading-up projection of a world point onto a map centred on the aircraft
function mapper(d, ox, oy, ppm) {
  const h = rad(d.hdg), fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
  return (x, z) => {
    const dx = x - d.x, dz = z - d.z;
    return [ox + (dx * rx + dz * rz) * ppm, oy - (dx * fx + dz * fz) * ppm];
  };
}

// ---------- attitude, shared by the flight displays ----------
function horizon(c, d, cx, cy, ppd, half, sky, ground, ladder = true) {
  c.save();
  c.translate(cx, cy); c.rotate(-rad(d.roll)); c.translate(0, d.pitch * ppd);
  c.fillStyle = sky; c.fillRect(-half, -half * 4, half * 2, half * 4);
  c.fillStyle = ground; c.fillRect(-half, 0, half * 2, half * 4);
  line(c, -half, 0, half, 0, WHITE, 2);
  if (ladder) for (let p = -60; p <= 60; p += 2.5) {
    if (!p || Math.abs(p - d.pitch) > 22) continue;
    const y = -p * ppd, w = p % 10 === 0 ? 34 : p % 5 === 0 ? 18 : 8;
    line(c, -w, y, w, y, WHITE, 2);
    if (p % 10 === 0) { text(c, Math.abs(p), -w - 14, y, 16); text(c, Math.abs(p), w + 14, y, 16); }
  }
  c.restore();
}

function bank(c, d, cx, cy, r) {
  for (const a of [-45, -30, -20, -10, 10, 20, 30, 45]) {
    const s = Math.sin(rad(a)), k = -Math.cos(rad(a)), r2 = r + (a % 30 === 0 ? 13 : 8);
    line(c, cx + s * r, cy + k * r, cx + s * r2, cy + k * r2, WHITE, 2);
  }
  c.fillStyle = YELLOW; path(c, [[cx, cy - r], [cx - 8, cy - r - 13], [cx + 8, cy - r - 13]], true); c.fill();
  c.save(); c.translate(cx, cy); c.rotate(-rad(d.roll));
  c.strokeStyle = YELLOW; c.lineWidth = 2; path(c, [[0, -r + 2], [-9, -r + 16], [9, -r + 16]], true); c.stroke();
  c.strokeRect(-11, -r + 19, 22, 6);
  c.restore();
}

// ---------- Airbus primary flight display ----------
export function airbusPFD(c, d) {
  clear(c, 400, 400, '#000');
  const cx = 186, cy = 206;
  // attitude, with the rounded sides an Airbus display has
  c.save();
  c.beginPath(); c.rect(cx - 98, cy - 108, 196, 216); c.clip();
  c.beginPath(); c.arc(cx, cy, 128, 0, TAU); c.clip();
  horizon(c, d, cx, cy, 5.2, 260, '#168fe0', '#7c4c1c');
  if (d.ra < 2500 && !d.ground) text(c, d.ra < 50 ? Math.round(d.ra) : Math.round(d.ra / 10) * 10, cx, cy + 86, 24, d.ra < 400 && !d.gear && !d.spec.heli ? AMBER : GREEN, 'center', 700);
  c.restore();
  bank(c, d, cx, cy, 112);
  // the yellow aeroplane
  c.fillStyle = '#000'; c.strokeStyle = YELLOW; c.lineWidth = 2;
  for (const s of [-1, 1]) {
    path(c, [[cx + s * 76, cy - 4], [cx + s * 36, cy - 4], [cx + s * 36, cy + 15], [cx + s * 43, cy + 15], [cx + s * 43, cy + 4], [cx + s * 76, cy + 4]], true); c.fill(); c.stroke();
  }
  c.fillRect(cx - 4, cy - 4, 8, 8); c.strokeRect(cx - 4, cy - 4, 8, 8);

  // what the autoflight is doing, along the top
  for (const x of [80, 160, 240, 320]) line(c, x, 6, x, 56, '#8b929b', 1.5);
  if (d.athr) text(c, 'SPEED', 40, 18, 18, GREEN);
  else if (d.thr > 0.9) { text(c, 'MAN', 40, 17, 17); text(c, 'TOGA', 40, 37, 17); frame(c, 8, 6, 64, 42, WHITE, 1.5); }
  if (d.ap) {
    text(c, d.loc ? 'G/S' : Math.abs(d.vs) < 400 ? 'ALT CRZ' : d.vs > 0 ? 'OP CLB' : 'OP DES', 120, 18, 18, GREEN);
    text(c, d.loc ? 'LOC' : 'NAV', 200, 18, 18, GREEN);
  }
  if (d.armed && !d.loc) { text(c, 'G/S', 120, 38, 17, CYAN); text(c, 'LOC', 200, 38, 17, CYAN); }
  if (d.loc) { text(c, 'CAT 3', 280, 18, 17); text(c, 'SINGLE', 280, 38, 16); }
  text(c, d.ap ? 'AP1' : '', 360, 16, 17); text(c, '1FD2', 360, 33, 16); if (d.athr) text(c, 'A/THR', 360, 50, 16);

  // speed tape
  const k = 2.3, stall = d.spec.vS * KTS, app = d.spec.vApp * KTS, vmax = d.spec.vMax * KTS * 0.94;
  c.save(); c.beginPath(); c.rect(8, 96, 78, 220); c.clip();
  c.fillStyle = '#555b64'; c.fillRect(10, 96, 52, 220);
  for (let v = Math.max(0, Math.ceil((d.ias - 55) / 10) * 10); v <= d.ias + 55; v += 10) {
    const y = cy - (v - d.ias) * k;
    line(c, 52, y, 62, y, WHITE, 2);
    if (v % 20 === 0) text(c, v, 31, y, 19);
  }
  if (!d.spec.heli) {
    const barber = (top, bottom) => { for (let y = top; y < bottom; y += 14) { c.fillStyle = RED; c.fillRect(63, y, 8, 7); } };
    const ys = cy - (stall - d.ias) * k, ya = cy - (app - d.ias) * k, ym = cy - (vmax - d.ias) * k;
    if (!d.ground) { c.fillStyle = AMBER; c.fillRect(63, ya, 4, Math.max(0, ys - ya)); barber(ys, 320); }
    barber(96 + ((ym - 96) % 14) - 14, ym);
  }
  if (d.athr && d.tgtSpd) {
    const y = cy - (d.tgtSpd - d.ias) * k;
    if (y > 98 && y < 314) { c.strokeStyle = CYAN; c.lineWidth = 2; path(c, [[63, y], [77, y - 8], [77, y + 8]], true); c.stroke(); }
    else text(c, Math.round(d.tgtSpd), 36, y < cy ? 108 : 306, 18, CYAN);
  }
  c.restore();
  line(c, 8, cy, 66, cy, YELLOW, 3);
  c.fillStyle = YELLOW; path(c, [[64, cy], [80, cy - 6], [80, cy + 6]], true); c.fill();

  // altitude tape
  const ka = 0.23;
  c.save(); c.beginPath(); c.rect(300, 96, 56, 220); c.clip();
  c.fillStyle = '#555b64'; c.fillRect(304, 96, 48, 220);
  for (let a = Math.ceil((d.alt - 550) / 100) * 100; a <= d.alt + 550; a += 100) {
    const y = cy - (a - d.alt) * ka;
    line(c, 304, y, 311, y, WHITE, 2);
    if (a % 500 === 0) text(c, pad(a / 100, 3), 331, y, 17);
  }
  // the ground coming up
  const yg = cy + d.ra * ka;
  if (yg < 316) { c.fillStyle = '#8a5a22'; c.fillRect(352, yg, 4, 316 - yg); line(c, 304, yg, 356, yg, AMBER, 2); }
  c.restore();
  frame(c, 298, cy - 17, 64, 34, YELLOW, 2, '#000');
  const rounded = Math.round(d.alt / 20) * 20;
  text(c, Math.floor(rounded / 100), 337, cy, 24, GREEN, 'right', 700); text(c, pad(rounded % 100, 2), 340, cy + 1, 18, GREEN, 'left', 700);
  if (d.ap && d.tgtAlt != null) text(c, Math.round(d.tgtAlt / 100) * 100, 328, 84, 18, CYAN);
  text(c, 'QNH 1013', 328, 330, 15, CYAN);

  // vertical speed
  c.fillStyle = '#3b4048'; path(c, [[366, 100], [380, 100], [394, 140], [394, 272], [380, 312], [366, 312]], true); c.fill();
  const vsy = v => cy - Math.sign(v) * (Math.min(Math.abs(v), 1000) / 1000 * 44 + clamp(Math.abs(v) - 1000, 0, 1000) / 1000 * 30 + clamp(Math.abs(v) - 2000, 0, 4000) / 4000 * 24);
  for (const v of [-6000, -2000, -1000, 0, 1000, 2000, 6000]) { line(c, 366, vsy(v), 372, vsy(v), WHITE, v ? 2 : 4); if (v) text(c, Math.abs(v) / 1000, 377, vsy(v), 11); }
  line(c, 372, vsy(d.vs), 398, cy + (vsy(d.vs) - cy) * 0.3, GREEN, 3);
  if (Math.abs(d.vs) > 200) { frame(c, 368, vsy(d.vs) + (d.vs > 0 ? -18 : 4), 28, 15, '#000', 1, '#000'); text(c, pad(d.vs / 100, 2), 382, vsy(d.vs) + (d.vs > 0 ? -10 : 12), 14, GREEN); }

  // heading tape
  c.save(); c.beginPath(); c.rect(88, 344, 196, 42); c.clip();
  c.fillStyle = '#555b64'; c.fillRect(88, 344, 196, 42);
  for (let h = -30; h <= 30; h++) {
    const v = Math.round(d.hdg) + h; if (v % 5) continue;
    const x = cx + (v - d.hdg) * 4;
    line(c, x, 344, x, v % 10 ? 350 : 355, WHITE, 2);
    if (v % 10 === 0) { const n = ((v % 360) + 360) % 360; text(c, n / 10, x, 367, n % 30 ? 15 : 19); }
  }
  if (d.ap && d.tgtHdg != null) { const x = cx + clamp(wrap180(d.tgtHdg - d.hdg), -24, 24) * 4; c.strokeStyle = CYAN; c.lineWidth = 2; path(c, [[x, 344], [x - 6, 336], [x + 6, 336]], true); c.stroke(); }
  c.restore();
  line(c, cx, 336, cx, 358, YELLOW, 3);

  // ILS
  if (d.loc || d.armed) {
    for (const i of [-2, -1, 1, 2]) { ring(c, cx + i * 30, cy + 123, 4, WHITE, 1.5); ring(c, cx + 104, cy + i * 36, 4, WHITE, 1.5); }
    line(c, cx, cy + 116, cx, cy + 130, YELLOW, 2); line(c, cx + 96, cy, cx + 112, cy, YELLOW, 2);
    c.strokeStyle = MAGENTA; c.lineWidth = 2.5;
    for (const [x, y] of [[cx + clamp(d.locDev, -1, 1) * 68, cy + 123], [cx + 104, cy - clamp(d.gsDev, -1, 1) * 80]]) { path(c, [[x, y - 8], [x + 7, y], [x, y + 8], [x - 7, y]], true); c.stroke(); }
    text(c, CFG.ILS27.name, 12, 346, 17, MAGENTA, 'left'); text(c, CFG.ILS27.freq, 12, 364, 17, WHITE, 'left');
  }
  if (d.stall && blink(d)) { text(c, 'STALL   STALL', cx, cy - 56, 28, RED, 'center', 700); }
}

// ---------- Airbus navigation display (arc) ----------
export function airbusND(c, d) {
  clear(c, 400, 400, '#000');
  const ox = 200, oy = 326, R = 238, range = 10 * NM, to = mapper(d, ox, oy, R / range);
  c.save(); c.beginPath(); c.rect(0, 0, 400, 368); c.clip();
  // runway, navaid and the flight plan
  c.strokeStyle = GREEN; c.lineWidth = 2; c.beginPath();
  WAYPTS.forEach((w, i) => { const [x, y] = to(w.x, w.z); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
  const [ax, ay] = to(CFG.RWY.x0, 0), [bx, by] = to(CFG.RWY.x1, 0);
  line(c, ax, ay, bx, by, WHITE, 6); line(c, ax, ay, bx, by, '#000', 2);
  text(c, 'VILK27', bx + 6, by + 14, 14, WHITE, 'left');
  const [vx, vy] = to(CFG.VOR.x, CFG.VOR.z);
  ring(c, vx, vy, 7, MAGENTA, 2); line(c, vx - 12, vy, vx + 12, vy, MAGENTA, 1.5); line(c, vx, vy - 12, vx, vy + 12, MAGENTA, 1.5);
  WAYPTS.forEach((w, i) => {
    const [x, y] = to(w.x, w.z), col = i === d.wpt ? WHITE : GREEN;
    c.strokeStyle = col; c.lineWidth = 2; path(c, [[x, y - 7], [x + 6, y], [x, y + 7], [x - 6, y]], true); c.stroke();
    text(c, w.n.split(' ')[0], x + 10, y + 10, 15, col, 'left');
  });
  c.restore();
  // compass arc and range rings
  ring(c, ox, oy, R, WHITE, 2, rad(-140), rad(-40));
  c.setLineDash([8, 9]); ring(c, ox, oy, R / 2, '#cfd4da', 1.5, Math.PI, TAU); c.setLineDash([]);
  text(c, '5', ox - R / 2 * 0.72, oy - R / 2 * 0.74, 15, CYAN); text(c, '10', ox - R * 0.72, oy - R * 0.74, 15, CYAN);
  for (let h = 0; h < 360; h += 5) {
    const a = wrap180(h - d.hdg); if (Math.abs(a) > 50) continue;
    c.save(); c.translate(ox, oy); c.rotate(rad(a));
    line(c, 0, -R, 0, -R - (h % 10 ? 5 : 10), WHITE, 2);
    if (h % 10 === 0) text(c, h / 10, 0, -R - 20, h % 30 ? 13 : 18);
    c.restore();
  }
  if (d.ap && d.tgtHdg != null) { const a = rad(clamp(wrap180(d.tgtHdg - d.hdg), -48, 48)); c.save(); c.translate(ox, oy); c.rotate(a); c.strokeStyle = CYAN; c.lineWidth = 2; path(c, [[0, -R], [-7, -R - 12], [7, -R - 12]], true); c.stroke(); c.restore(); }
  frame(c, ox - 27, 40, 54, 26, WHITE, 1.5, '#000'); text(c, hdg3(d.hdg), ox, 54, 20, GREEN, 'center', 700);
  line(c, ox, oy - R - 4, ox, oy - R + 14, YELLOW, 3);
  // own aircraft
  line(c, ox, oy - 14, ox, oy + 16, YELLOW, 3); line(c, ox - 17, oy, ox + 17, oy, YELLOW, 3); line(c, ox - 7, oy + 14, ox + 7, oy + 14, YELLOW, 3);
  // corners
  text(c, 'GS', 10, 16, 15, WHITE, 'left'); text(c, Math.round(d.ias * (1 + d.alt / 60000)), 32, 16, 19, GREEN, 'left');
  text(c, 'TAS', 80, 16, 15, WHITE, 'left'); text(c, Math.round(d.ias * (1 + d.alt / 60000) + 4), 112, 16, 19, GREEN, 'left');
  text(c, `${pad(CFG.WIND.dir, 3)}°/${Math.round(CFG.WIND.spd * KTS)}`, 10, 38, 17, GREEN, 'left');
  const w = WAYPTS[d.wpt];
  if (w) {
    text(c, w.n.split(' ')[0], 344, 16, 18, WHITE, 'right');
    text(c, hdg3(Math.atan2(w.x - d.x, -(w.z - d.z)) * 180 / Math.PI) + '°', 394, 16, 16, GREEN, 'right');
    text(c, d.dist.toFixed(1), 372, 38, 19, GREEN, 'right'); text(c, 'NM', 394, 38, 14, CYAN, 'right');
  }
  text(c, 'VOR1', 10, 376, 15, WHITE, 'left'); text(c, CFG.VOR.name, 10, 392, 16, WHITE, 'left');
  text(c, (Math.hypot(CFG.VOR.x - d.x, CFG.VOR.z - d.z) / NM).toFixed(1) + ' NM', 54, 392, 16, GREEN, 'left');
  text(c, 'ARC 10', 390, 392, 15, CYAN, 'right');
}

// ---------- Airbus engine / warning display ----------
function dial(c, x, y, r, v, max, red, label) {
  const a0 = Math.PI * 0.86, sweep = Math.PI * 1.3;
  ring(c, x, y, r, WHITE, 2.5, a0, a0 + sweep * red / max);
  ring(c, x, y, r, RED, 4, a0 + sweep * red / max, a0 + sweep);
  for (let i = 0; i <= 10; i += 2) { const a = a0 + sweep * i / 11; line(c, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6), WHITE, 2); }
  const a = a0 + sweep * clamp(v / max, 0, 1);
  line(c, x, y, x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5), GREEN, 3.5);
  frame(c, x - 4, y + r * 0.2, r + 12, r * 0.52, '#aab2bc', 1.5, '#000');
  text(c, label, x + r + 3, y + r * 0.47, r * 0.46, GREEN, 'right', 700);
}

const FLAP_NAMES = { 5: ['0', '1', '2', '3', 'FULL'], 3: ['0', '1', 'FULL'], 2: ['0', 'ON'], 1: ['0'] };
export const flapName = d => FLAP_NAMES[d.spec.flaps.length]?.[d.flaps] ?? String(d.flaps);

export function airbusEWD(c, d) {
  clear(c, 400, 400, '#000');
  const s = d.sys, n = d.spec.eng, xs = n === 4 ? [52, 138, 262, 348] : [110, 290], r = n === 4 ? 36 : 48;
  for (let i = 0; i < n; i++) {
    dial(c, xs[i], 68, r, s.eng.n1[i], 110, 104, s.eng.n1[i].toFixed(1));
    dial(c, xs[i], 162, r * 0.72, s.eng.egt[i], 1000, 900, Math.round(s.eng.egt[i]));
    text(c, s.eng.n2[i].toFixed(1), xs[i], 218, 18, GREEN);
    text(c, Math.round(s.eng.running[i] ? (300 + s.eng.n1[i] ** 2 * 0.22) * d.spec.flow / 0.85 : 0) , xs[i], 242, 18, GREEN);
    if (d.rev && !d.spec.heli) text(c, 'REV', xs[i], 40, 18, d.ground ? GREEN : AMBER);
  }
  text(c, 'N1', 200, 60, 18); text(c, '%', 200, 80, 15, CYAN);
  text(c, 'EGT', 200, 152, 16); text(c, '°C', 200, 170, 14, CYAN);
  text(c, 'N2 %', 200, 218, 15); text(c, 'FF KG/H', 200, 242, 13);
  text(c, d.thr > 0.9 ? 'TOGA' : d.thr > 0.72 ? 'FLX' : 'CL', 392, 16, 18, CYAN, 'right');
  line(c, 0, 262, 400, 262, '#8b929b', 1.5);
  // flaps and the fuel on board
  text(c, 'FOB : ' + Math.round(s.fuel.kg / 10) * 10 + ' KG', 10, 280, 18, WHITE, 'left');
  text(c, 'FLAPS', 250, 280, 15, WHITE, 'left');
  c.strokeStyle = WHITE; c.lineWidth = 2; path(c, [[290, 292], [318, 284], [350, 292]], true); c.stroke();
  const f = d.flaps / Math.max(1, d.spec.flaps.length - 1);
  line(c, 290, 292, 290 - 30 * f, 292 + 14 * f, d.flaps ? GREEN : WHITE, 4);
  line(c, 350, 292, 350 + 34 * f, 292 + 18 * f, d.flaps ? GREEN : WHITE, 4);
  text(c, flapName(d), 320, 312, 20, d.flaps ? GREEN : CYAN, 'center', 700);
  line(c, 0, 326, 400, 326, '#8b929b', 1.5);
  // memos
  const left = [], right = [];
  if (d.ground && s.eng.running.some(Boolean) && !s.pbrk && d.ias < 60) {
    left.push(['T.O', CYAN], ['SPLRS ........ ARM', CYAN], ['FLAPS ...... ' + (d.flaps ? 'T.O' : '1+F'), d.flaps ? GREEN : CYAN]);
  } else if (!d.ground && d.gear && !d.spec.heli && d.ra < 2000) {
    const full = d.flaps >= d.spec.flaps.length - 1;
    left.push(['LDG   GEAR DN', GREEN], ['SIGNS ........ ON', s.sbelt ? GREEN : CYAN], ['FLAPS .... ' + (full ? 'FULL' : 'FULL'), full ? GREEN : CYAN]);
  } else {
    if (s.sbelt) left.push(['SEAT BELTS', GREEN], ['NO SMOKING', GREEN]);
  }
  if (s.pbrk) right.push(['PARK BRK', d.ground ? GREEN : AMBER]);
  if (s.apu.running) right.push(['APU AVAIL', GREEN]);
  if (d.spoiler) right.push(['SPEED BRK', !d.ground && d.thr > 0.3 ? AMBER : GREEN]);
  if (s.lights.ldg) right.push(['LDG LT', GREEN]);
  if (s.fuel.kg < d.spec.fuel * 0.12) right.push(['FUEL LO LVL', AMBER]);
  if (s.bat.lvl < 20) right.push(['ELEC BAT LO', AMBER]);
  if (s.doors.some(x => x.open)) right.push(['DOOR OPEN', AMBER]);
  left.slice(0, 4).forEach((m, i) => text(c, m[0], 10, 343 + i * 17, 16, m[1], 'left'));
  right.slice(0, 4).forEach((m, i) => text(c, m[0], 250, 343 + i * 17, 16, m[1], 'left'));
}

// ---------- Airbus system display: the page that matters right now ----------
function planTop(c, x, y, s) {
  c.strokeStyle = '#8b929b'; c.lineWidth = 2;
  path(c, [[x, y - 100 * s], [x + 14 * s, y - 80 * s], [x + 14 * s, y - 18 * s], [x + 96 * s, y + 22 * s], [x + 96 * s, y + 36 * s], [x + 14 * s, y + 16 * s], [x + 13 * s, y + 62 * s], [x + 38 * s, y + 84 * s], [x + 38 * s, y + 94 * s], [x, y + 86 * s],
    [x - 38 * s, y + 94 * s], [x - 38 * s, y + 84 * s], [x - 13 * s, y + 62 * s], [x - 14 * s, y + 16 * s], [x - 96 * s, y + 36 * s], [x - 96 * s, y + 22 * s], [x - 14 * s, y - 18 * s], [x - 14 * s, y - 80 * s]], true);
  c.stroke();
}
export function airbusSD(c, d) {
  clear(c, 400, 400, '#000');
  const s = d.sys;
  const starting = s.eng.running.some((r, i) => !r && s.eng.n2[i] > 3);
  const page = s.doors.some(x => x.open) ? 'DOOR/OXY' : s.apu.on && !s.apu.running ? 'APU' : starting ? 'ENGINE' : d.gear && d.ground ? 'WHEEL' : d.gear && !d.spec.heli ? 'WHEEL' : 'CRUISE';
  text(c, page, 12, 18, 22, WHITE, 'left', 700); line(c, 12, 32, 12 + page.length * 12, 32, WHITE, 2);
  if (page === 'DOOR/OXY') {
    planTop(c, 200, 190, 1.35);
    s.doors.forEach((door, i) => {
      const left = door.id.endsWith('L'), row = Math.max(0, parseInt(door.id, 10) - 1) || 0, cargo = door.id === 'CARGO';
      const x = cargo ? 222 : left ? 160 : 224, y = cargo ? 230 : 92 + row * 56;
      frame(c, x, y, 16, 26, door.open ? AMBER : GREEN, 2.5, door.open ? '#3a2600' : '#000');
      text(c, door.id, left && !cargo ? x - 26 : x + 40, y + 13, 16, door.open ? AMBER : WHITE);
    });
  } else if (page === 'APU') {
    dial(c, 120, 140, 56, s.apu.rpm, 110, 100, Math.round(s.apu.rpm)); text(c, 'N %', 120, 224, 16);
    dial(c, 290, 140, 56, s.apu.rpm * 6.4, 1000, 900, Math.round(s.apu.rpm * 6.4)); text(c, 'EGT °C', 290, 224, 16);
    text(c, 'APU GEN', 200, 290, 18); text(c, s.apu.gen ? '115V 400HZ' : 'OFF', 200, 314, 18, s.apu.gen ? GREEN : WHITE);
  } else if (page === 'ENGINE') {
    for (let i = 0; i < d.spec.eng; i++) {
      const x = 400 * (i + 0.5) / d.spec.eng;
      text(c, 'F.USED', x, 62, 15); text(c, Math.round(Math.max(0, d.spec.fuel - s.fuel.kg) / d.spec.eng), x, 84, 20, GREEN);
      dial(c, x, 160, d.spec.eng === 4 ? 32 : 46, s.eng.n2[i] * 0.55, 110, 100, Math.round(s.eng.n2[i] * 0.55));
      text(c, 'IGN A', x, 250, 17, s.eng.running[i] ? WHITE : GREEN);
      text(c, 'START VALVE', x, 282, 13); line(c, x, 294, x, 324, s.eng.running[i] ? WHITE : GREEN, 3); ring(c, x, 309, 15, GREEN, 2);
    }
  } else if (page === 'WHEEL') {
    const down = d.gear > 0;
    for (const [x, y, id] of [[200, 90, 'N'], [112, 190, 'L'], [288, 190, 'R']]) {
      c.fillStyle = down ? GREEN : '#000'; path(c, [[x - 14, y - 12], [x + 14, y - 12], [x, y + 14]], true); if (down) c.fill();
      ring(c, x - 24, y + 42, 17, WHITE, 2, Math.PI * 0.8, Math.PI * 2.2); ring(c, x + 24, y + 42, 17, WHITE, 2, Math.PI * 0.8, Math.PI * 2.2);
      const temp = Math.round((60 + d.brake * 240) / 5) * 5;
      if (id !== 'N') { text(c, temp, x - 24, y + 44, 14, temp > 250 ? AMBER : GREEN); text(c, temp + 5, x + 24, y + 44, 14, GREEN); }
      text(c, id === 'N' ? '180' : '200', x - 24, y + 72, 15, GREEN); text(c, id === 'N' ? '181' : '201', x + 24, y + 72, 15, GREEN);
    }
    text(c, 'PSI', 200, 262, 14, CYAN);
    text(c, 'BRAKES', 200, 236, 15, d.brake ? GREEN : '#8b929b');
    if (d.spoiler) for (let i = -5; i <= 5; i++) if (i) line(c, 200 + i * 26, 308, 200 + i * 26, 288, GREEN, 4);
  } else {
    planTop(c, 200, 176, 0.5);
    for (let i = 0; i < Math.min(2, d.spec.eng); i++) {
      const x = i ? 330 : 70;
      text(c, 'F.USED', x, 66, 15); text(c, Math.round(Math.max(0, d.spec.fuel - s.fuel.kg) / d.spec.eng), x, 88, 20, GREEN);
      text(c, 'OIL QT', x, 128, 15); text(c, (17.4 - i * 0.3).toFixed(1), x, 150, 20, GREEN);
      text(c, 'VIB N1', x, 188, 15); text(c, (0.4 + s.eng.n1[i] / 400).toFixed(1), x, 210, 20, GREEN);
    }
    text(c, 'CAB ALT', 70, 270, 15); text(c, Math.round(Math.min(d.alt, 8000) * 0.4 / 50) * 50, 70, 292, 20, GREEN);
    text(c, 'CKPT', 180, 270, 15); text(c, '22°', 180, 292, 20, GREEN);
    text(c, 'CABIN', 290, 270, 15); text(c, '23°', 290, 292, 20, GREEN);
  }
  line(c, 0, 342, 400, 342, '#8b929b', 1.5);
  text(c, 'TAT', 10, 360, 15, WHITE, 'left'); text(c, '+' + tat() + ' °C', 48, 360, 17, GREEN, 'left');
  text(c, 'SAT', 10, 382, 15, WHITE, 'left'); text(c, '+' + (tat() - 3) + ' °C', 48, 382, 17, GREEN, 'left');
  text(c, utc(), 200, 370, 22, GREEN);
  text(c, 'GW', 278, 370, 15, WHITE, 'left'); text(c, gw(d) + ' KG', 390, 370, 17, GREEN, 'right');
}

// ---------- standby instrument ----------
export function standby(c, d) {
  clear(c, 256, 256, '#000');
  c.save(); c.beginPath(); c.rect(56, 34, 144, 176); c.clip();
  horizon(c, d, 128, 122, 3.6, 200, '#1780cc', '#6e4318', false);
  for (let p = -20; p <= 20; p += 10) if (p) { c.save(); c.translate(128, 122); c.rotate(-rad(d.roll)); line(c, -24, (d.pitch - p) * 3.6, 24, (d.pitch - p) * 3.6, WHITE, 2); c.restore(); }
  c.restore();
  line(c, 84, 122, 112, 122, YELLOW, 4); line(c, 144, 122, 172, 122, YELLOW, 4); frame(c, 125, 119, 6, 6, YELLOW, 2);
  frame(c, 4, 106, 54, 32, WHITE, 1.5, '#000'); text(c, Math.round(d.ias), 31, 123, 22, GREEN, 'center', 700);
  frame(c, 196, 106, 56, 32, WHITE, 1.5, '#000'); text(c, Math.round(d.alt / 10) * 10, 224, 123, 19, GREEN, 'center', 700);
  text(c, '1013', 128, 232, 20, CYAN);
}

// ---------- flight management keyboard unit screen ----------
export function mcdu(c, d, side) {
  clear(c, 256, 208, '#04120c');
  const rows = side < 0 ? WAYPTS.slice(Math.max(0, d.wpt - 1), d.wpt + 5) : null;
  if (rows) {
    text(c, 'F-PLN   VT-DAV', 128, 14, 17);
    let px = d.x, pz = d.z;
    rows.forEach((w, i) => {
      const y = 38 + i * 26, active = WAYPTS.indexOf(w) === d.wpt;
      const nm = Math.hypot(w.x - px, w.z - pz) / NM; px = w.x; pz = w.z;
      text(c, w.n.split(' ')[0], 8, y, 19, active ? WHITE : GREEN, 'left', 700);
      text(c, nm.toFixed(0) + ' NM', 150, y, 15, GREEN, 'right');
      text(c, i ? '---/ ----' : Math.round(d.ias) + '/' + Math.round(d.alt / 100) * 100, 248, y, 15, GREEN, 'right');
    });
    text(c, 'DEST VILK   FOB ' + (d.sys.fuel.kg / 1000).toFixed(1), 8, 194, 15, WHITE, 'left');
  } else {
    text(c, 'RADIO NAV', 128, 14, 17);
    [['VOR1/FREQ', CFG.VOR.name + '/' + CFG.VOR.freq], ['ILS/FREQ', CFG.ILS27.name + '/' + CFG.ILS27.freq], ['CRS', String(CFG.ILS27.crs)], ['ATC', 'FDV213  SQ 2000'], ['FLIGHT', 'VT-DAV  LKO']].forEach((r, i) => {
      text(c, r[0], 8, 36 + i * 32, 13, WHITE, 'left'); text(c, r[1], 8, 52 + i * 32, 18, i < 3 ? CYAN : GREEN, 'left', 700);
    });
  }
}

// ---------- autopilot panel windows ----------
export function fcu(c, d) {
  clear(c, 512, 64, '#06080a');
  const cell = (x, w, label, value, dot) => {
    text(c, label, x + w / 2, 13, 14, '#c9ced6');
    text(c, value, x + w / 2 - (dot ? 7 : 0), 42, 32, '#ffd9a0', 'center', 700);
    if (dot) { c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(x + w - 14, 42, 5, 0, TAU); c.fill(); }
  };
  cell(4, 110, 'SPD', d.athr && d.tgtSpd ? pad(d.tgtSpd, 3) : '---', d.athr);
  cell(132, 110, 'HDG   LAT', d.ap ? '---' : hdg3(d.hdg), d.ap);
  cell(262, 128, 'ALT', pad(Math.round((d.ap && d.tgtAlt != null ? d.tgtAlt : d.alt) / 100) * 100, 5), d.ap);
  cell(398, 110, 'V/S', d.ap ? '-----' : (d.vs >= 0 ? '+' : '-') + pad(Math.round(d.vs / 100) * 100, 4));
}

// ---------- moving map (business jet and helicopter) ----------
export function movingMap(c, d, w, h, rangeNM = 8) {
  clear(c, w, h, '#0a0f14');
  const ox = w / 2, oy = h * 0.68, R = h * 0.56, to = mapper(d, ox, oy, R / (rangeNM * NM));
  const stroke = (pts, color, width) => { c.strokeStyle = color; c.lineWidth = width; c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => { const [x, y] = to(p.x, p.z); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); };
  stroke(DATA.river, '#1d5d8f', 7);
  for (const r of DATA.roads) if (r.pts) stroke(r.pts, r.maj ? '#59636f' : '#323a44', r.maj ? 2 : 1);
  stroke(WAYPTS, MAGENTA, 2.5);
  stroke([{ x: CFG.RWY.x0, z: 0 }, { x: CFG.RWY.x1, z: 0 }], WHITE, 5);
  WAYPTS.forEach((p, i) => {
    const [x, y] = to(p.x, p.z), col = i === d.wpt ? MAGENTA : WHITE;
    ring(c, x, y, 4, col, 2); text(c, p.n.split(' ')[0], x + 8, y - 8, 15, col, 'left');
  });
  ring(c, ox, oy, R / 2, '#6b7480', 1.5); ring(c, ox, oy, R, '#8b929b', 1.5);
  for (let a = 0; a < 360; a += 30) {
    const r = rad(a - d.hdg);
    text(c, a === 0 ? 'N' : a === 90 ? 'E' : a === 180 ? 'S' : a === 270 ? 'W' : a / 10, ox + Math.sin(r) * (R + 13), oy - Math.cos(r) * (R + 13), 15, a % 90 ? '#c9ced6' : CYAN);
  }
  c.fillStyle = WHITE; path(c, [[ox, oy - 14], [ox + 11, oy + 12], [ox, oy + 5], [ox - 11, oy + 12]], true); c.fill();
  c.fillStyle = '#05080b'; c.fillRect(0, 0, w, 30);
  text(c, 'HDG ' + hdg3(d.hdg), 10, 15, 18, GREEN, 'left', 700);
  text(c, rangeNM + ' NM', w - 10, 15, 17, CYAN, 'right');
  const wp = WAYPTS[d.wpt];
  if (wp) text(c, wp.n.split(' ')[0] + '  ' + d.dist.toFixed(1) + ' NM', w / 2, 15, 18, MAGENTA);
}

// ---------- synthetic vision: a small 3D view of the real city layout ----------
function eye3d(d, f) {
  const h = rad(d.hdg), th = rad(d.pitch), st = Math.sin(th), ct = Math.cos(th), sh = Math.sin(h), ch = Math.cos(h);
  const cam = (x, y, z) => {
    const dx = x - d.x, dy = y - (d.y + 3), dz = z - d.z;
    const fwd = dx * sh - dz * ch, right = dx * ch + dz * sh;
    return [right, -fwd * st + dy * ct, fwd * ct + dy * st];
  };
  const proj = p => [f * p[0] / p[2], -f * p[1] / p[2]];
  const clip = (a, b, near = 20) => {
    if (a[2] < near && b[2] < near) return null;
    const cut = (p, q) => { const t = (near - p[2]) / (q[2] - p[2]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, near]; };
    return [a[2] < near ? cut(a, b) : a, b[2] < near ? cut(b, a) : b];
  };
  return {
    cam, proj,
    seg(c, a, b) {
      const s = clip(cam(...a), cam(...b)); if (!s) return;
      const p = proj(s[0]), q = proj(s[1]);
      c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]);
    },
    poly(c, pts) {
      let poly = pts.map(p => cam(...p));
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], s = clip(a, b);
        if (s) { out.push(s[0]); if (b[2] < 20) out.push(s[1]); }
      }
      if (out.length < 3) return;
      c.beginPath(); out.forEach((p, i) => { const [x, y] = proj(p); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath();
    },
  };
}
function runwayPoly(view, c, pad2 = 0) {
  const w = CFG.RWY.w / 2 + pad2;
  view.poly(c, [[CFG.RWY.x0, 0, -w], [CFG.RWY.x1, 0, -w], [CFG.RWY.x1, 0, w], [CFG.RWY.x0, 0, w]]);
}
function synthetic(c, d, cx, cy, f, w, h) {
  const view = eye3d(d, f);
  c.save(); c.translate(cx, cy); c.rotate(-rad(d.roll));
  const hy = f * Math.tan(rad(d.pitch)), R = w + h;
  let g = c.createLinearGradient(0, hy - h, 0, hy); g.addColorStop(0, '#0a3f86'); g.addColorStop(1, '#79bdf0');
  c.fillStyle = g; c.fillRect(-R, hy - R * 2, R * 2, R * 2);
  g = c.createLinearGradient(0, hy, 0, hy + h); g.addColorStop(0, '#7d8658'); g.addColorStop(0.25, '#5d6b34'); g.addColorStop(1, '#3b4420');
  c.fillStyle = g; c.fillRect(-R, hy, R * 2, R * 2);
  c.strokeStyle = 'rgba(226,232,200,0.22)'; c.lineWidth = 1; c.beginPath();
  const step = 1000, gx = Math.round(d.x / step) * step, gz = Math.round(d.z / step) * step;
  for (let i = -9; i <= 9; i++) {
    view.seg(c, [gx + i * step, 0, gz - 9 * step], [gx + i * step, 0, gz + 9 * step]);
    view.seg(c, [gx - 9 * step, 0, gz + i * step], [gx + 9 * step, 0, gz + i * step]);
  }
  c.stroke();
  for (let i = 1; i < DATA.river.length; i++) {
    const a = DATA.river[i - 1], b = DATA.river[i], dist = Math.hypot((a.x + b.x) / 2 - d.x, (a.z + b.z) / 2 - d.z);
    c.strokeStyle = '#2f6ea6'; c.lineWidth = clamp(f * 130 / Math.max(dist, 300), 1.5, 24); c.beginPath(); view.seg(c, [a.x, 0, a.z], [b.x, 0, b.z]); c.stroke();
  }
  c.fillStyle = '#2b2e33'; runwayPoly(view, c, 4); c.fill(); c.strokeStyle = WHITE; c.lineWidth = 1.5; runwayPoly(view, c); c.stroke();
  c.restore();
}

// ---------- business-jet primary flight display ----------
export function jetPFD(c, d) {
  const W = 640, H = 400, cx = 320, cy = 186, f = 430;
  clear(c, W, H);
  synthetic(c, d, cx, cy, f, W, H);
  // pitch ladder
  c.save(); c.translate(cx, cy); c.rotate(-rad(d.roll));
  c.beginPath(); c.rect(-120, -120, 240, 240); c.clip();
  for (let p = -30; p <= 30; p += 5) {
    const y = -f * Math.tan(rad(p - d.pitch)), wd = p % 10 ? 30 : 58;
    if (!p) { line(c, -200, y, 200, y, WHITE, 1.5); continue; }
    c.setLineDash(p < 0 ? [10, 6] : []); line(c, -wd, y, -22, y, WHITE, 2); line(c, 22, y, wd, y, WHITE, 2); c.setLineDash([]);
    text(c, Math.abs(p), -wd - 14, y, 16); text(c, Math.abs(p), wd + 14, y, 16);
  }
  c.restore();
  bank(c, d, cx, cy, 132);
  // flight path marker and boresight
  const fpa = Math.atan2(d.vs / FPM, Math.max(d.v, 12)), fy = cy + f * Math.tan(rad(d.pitch) - fpa);
  ring(c, cx, fy, 9, GREEN, 2.5); line(c, cx - 24, fy, cx - 9, fy, GREEN, 2.5); line(c, cx + 9, fy, cx + 24, fy, GREEN, 2.5); line(c, cx, fy - 9, cx, fy - 18, GREEN, 2.5);
  c.strokeStyle = YELLOW; c.lineWidth = 4; path(c, [[cx - 66, cy], [cx - 26, cy], [cx - 13, cy + 13], [cx, cy], [cx + 13, cy + 13], [cx + 26, cy], [cx + 66, cy]]); c.stroke();
  if (d.ra < 2500 && !d.ground) { frame(c, cx - 34, cy + 84, 68, 24, '#8b929b', 1, 'rgba(0,0,0,0.55)'); text(c, Math.round(d.ra / 10) * 10, cx, cy + 97, 19, GREEN, 'center', 700); }

  tapes(c, d, 24, 530, 56, 316);
  // heading rose
  const hx = 320, hy = 470, R = 138;
  c.fillStyle = 'rgba(4,8,14,0.6)'; c.beginPath(); c.arc(hx, hy, R, Math.PI, TAU); c.fill();
  for (let a = 0; a < 360; a += 10) {
    const r = rad(a - d.hdg);
    if (Math.cos(r) < 0.3) continue;
    line(c, hx + Math.sin(r) * R, hy - Math.cos(r) * R, hx + Math.sin(r) * (R - (a % 30 ? 6 : 11)), hy - Math.cos(r) * (R - (a % 30 ? 6 : 11)), WHITE, 2);
    if (a % 30 === 0) text(c, a === 0 ? 'N' : a === 90 ? 'E' : a === 180 ? 'S' : a === 270 ? 'W' : a / 10, hx + Math.sin(r) * (R - 24), hy - Math.cos(r) * (R - 24), 17);
  }
  const wp = WAYPTS[d.wpt];
  if (wp) { const r = rad(Math.atan2(wp.x - d.x, -(wp.z - d.z)) * 180 / Math.PI - d.hdg); line(c, hx + Math.sin(r) * 40, hy - Math.cos(r) * 40, hx + Math.sin(r) * (R - 34), hy - Math.cos(r) * (R - 34), MAGENTA, 3); }
  frame(c, hx - 30, hy - R - 28, 60, 24, WHITE, 1.5, '#000'); text(c, hdg3(d.hdg), hx, hy - R - 15, 20, GREEN, 'center', 700);
  // flight guidance, along the top
  c.fillStyle = 'rgba(0,0,0,0.78)'; c.fillRect(120, 0, 400, 30);
  if (d.athr) text(c, 'AT SPD', 160, 15, 17, GREEN);
  if (d.ap) { text(c, d.loc ? 'LOC' : 'LNAV', 270, 15, 17, GREEN); text(c, d.loc ? 'GS' : 'VALT', 360, 15, 17, GREEN); text(c, 'AP', 450, 15, 18, GREEN, 'center', 700); }
  else text(c, 'FD', 450, 15, 17, WHITE);
  if (d.armed && !d.loc) text(c, 'APR ARM', 360, 15, 16, WHITE);
  if (d.loc || d.armed) {
    for (const i of [-2, -1, 1, 2]) { ring(c, cx + i * 34, 318, 4, WHITE, 1.5); ring(c, 500, cy + i * 34, 4, WHITE, 1.5); }
    c.fillStyle = MAGENTA;
    for (const [x, y] of [[cx + clamp(d.locDev, -1, 1) * 76, 318], [500, cy - clamp(d.gsDev, -1, 1) * 76]]) { path(c, [[x, y - 8], [x + 7, y], [x, y + 8], [x - 7, y]], true); c.fill(); }
  }
  if (d.stall && blink(d)) text(c, 'STALL', cx, 80, 34, RED, 'center', 700);
}

// airspeed and altitude tapes for the wide displays
function tapes(c, d, sx, ax, y0, y1) {
  const cy = (y0 + y1) / 2 - 0, h = y1 - y0;
  c.save(); c.beginPath(); c.rect(sx, y0, 72, h); c.clip();
  c.fillStyle = 'rgba(6,10,16,0.62)'; c.fillRect(sx, y0, 72, h);
  for (let v = Math.max(0, Math.ceil((d.ias - 70) / 10) * 10); v <= d.ias + 70; v += 10) {
    const y = cy - (v - d.ias) * 2.2; line(c, sx + 60, y, sx + 72, y, WHITE, 2);
    if (v % 20 === 0) text(c, v, sx + 52, y, 19, WHITE, 'right');
  }
  c.restore();
  frame(c, sx, cy - 19, 62, 38, WHITE, 2, '#000'); text(c, Math.round(d.ias), sx + 54, cy + 1, 26, WHITE, 'right', 700);
  c.save(); c.beginPath(); c.rect(ax, y0, 84, h); c.clip();
  c.fillStyle = 'rgba(6,10,16,0.62)'; c.fillRect(ax, y0, 84, h);
  for (let a = Math.ceil((d.alt - 600) / 100) * 100; a <= d.alt + 600; a += 100) {
    const y = cy - (a - d.alt) * 0.24; line(c, ax, y, ax + 10, y, WHITE, 2);
    if (a % 200 === 0) text(c, a, ax + 16, y, 17, WHITE, 'left');
  }
  c.restore();
  frame(c, ax + 6, cy - 19, 78, 38, WHITE, 2, '#000'); text(c, Math.round(d.alt / 10) * 10, ax + 76, cy + 1, 24, WHITE, 'right', 700);
  if (d.athr && d.tgtSpd) text(c, Math.round(d.tgtSpd), sx + 36, y0 - 14, 20, CYAN);
  if (d.ap && d.tgtAlt != null) text(c, Math.round(d.tgtAlt / 100) * 100, ax + 42, y0 - 14, 20, CYAN);
  text(c, (d.vs >= 0 ? '+' : '-') + pad(Math.round(d.vs / 50) * 50, 1), ax + 42, y1 + 16, 18, GREEN);
  text(c, '1013 HPA', ax + 42, y1 + 36, 15, CYAN);
}

// ---------- engines and systems (business jet, helicopter) ----------
function column(c, x, y, h, v, max, label, value, warn = 0.94) {
  frame(c, x - 11, y, 22, h, '#8b929b', 1.5, '#05080b');
  const t = clamp(v / max, 0, 1);
  c.fillStyle = t > warn ? RED : GREEN; c.fillRect(x - 8, y + h - t * (h - 4) - 2, 16, t * (h - 4));
  line(c, x - 15, y + h * (1 - warn), x + 15, y + h * (1 - warn), RED, 2);
  text(c, label, x, y - 12, 14, '#c9ced6'); text(c, value, x, y + h + 16, 18, GREEN, 'center', 700);
}
export function jetSystems(c, d) {
  const s = d.sys, W = 640, H = 400;
  clear(c, W, H, '#05080c');
  text(c, 'ENGINES', 14, 18, 18, CYAN, 'left', 700);
  for (let i = 0; i < 2; i++) {
    const x = 70 + i * 62;
    column(c, x, 56, 96, s.eng.n1[i] * 0.0165 + (s.eng.running[i] ? 0 : 0), 1.8, 'EPR', (1 + s.eng.n1[i] * 0.0066).toFixed(2));
    column(c, x + 150, 56, 96, s.eng.egt[i], 950, 'TGT', Math.round(s.eng.egt[i]));
    column(c, x, 212, 96, s.eng.n1[i], 110, 'LP %', s.eng.n1[i].toFixed(1));
    column(c, x + 150, 212, 96, s.eng.n2[i], 110, 'HP %', s.eng.n2[i].toFixed(1));
  }
  line(c, 352, 8, 352, H - 8, '#2a323c', 2);
  // crew alerting messages
  const cas = [];
  if (s.doors.some(x => x.open)) cas.push(['Main Door Open', AMBER]);
  if (s.fuel.kg < d.spec.fuel * 0.12) cas.push(['Fuel Level Low', AMBER]);
  if (s.bat.lvl < 20) cas.push(['Battery Low', AMBER]);
  if (d.stall) cas.push(['Stall', RED]);
  if (s.pbrk) cas.push(['Parking Brake On', CYAN]);
  if (s.apu.running) cas.push(['APU On', CYAN]);
  if (d.spoiler) cas.push(['Speed Brakes Extended', CYAN]);
  if (s.sbelt) cas.push(['Seat Belts On', CYAN]);
  if (s.lights.ldg) cas.push(['Landing Lights On', CYAN]);
  cas.slice(0, 8).forEach((m, i) => text(c, m[0], 368, 24 + i * 22, 18, m[1], 'left'));
  text(c, 'FUEL LB', 368, 224, 15, '#c9ced6', 'left'); text(c, Math.round(s.fuel.kg * 2.2046 / 10) * 10, 626, 224, 22, GREEN, 'right', 700);
  text(c, 'GEAR', 368, 258, 15, '#c9ced6', 'left');
  for (let i = 0; i < 3; i++) { const x = 470 + i * 52; frame(c, x, 246, 40, 24, d.gear ? GREEN : '#8b929b', 2); text(c, d.gear ? 'DN' : 'UP', x + 20, 259, 16, d.gear ? GREEN : WHITE); }
  text(c, 'FLAPS', 368, 296, 15, '#c9ced6', 'left'); text(c, ['UP', '20', '39'][d.flaps] || d.flaps, 626, 296, 22, GREEN, 'right', 700);
  frame(c, 440, 288, 130, 14, '#8b929b', 1); c.fillStyle = GREEN; c.fillRect(442, 290, 126 * d.flaps / Math.max(1, d.spec.flaps.length - 1), 10);
  text(c, 'BRAKE', 368, 330, 15, '#c9ced6', 'left'); text(c, d.brake ? 'APPLIED' : 'OFF', 626, 330, 18, d.brake ? GREEN : WHITE, 'right');
  text(c, 'TAT +' + tat() + '°C', 368, 372, 17, GREEN, 'left'); text(c, utc() + 'Z', 626, 372, 19, GREEN, 'right');
  text(c, 'HYD 3000 3000', 14, 372, 16, GREEN, 'left'); text(c, 'GW ' + Math.round(gw(d) * 2.2046 / 100) * 100, 338, 372, 16, GREEN, 'right');
}

// ---------- helicopter ----------
export function heliPFD(c, d) {
  const W = 320, H = 400;
  clear(c, W, H);
  c.save(); c.beginPath(); c.rect(0, 30, W, 290); c.clip();
  horizon(c, d, 160, 175, 4.4, 420, '#1b7fd0', '#705028');
  c.restore();
  bank(c, d, 160, 175, 112);
  line(c, 92, 175, 138, 175, YELLOW, 4); line(c, 182, 175, 228, 175, YELLOW, 4); frame(c, 156, 171, 8, 8, YELLOW, 2);
  frame(c, 4, 158, 62, 34, WHITE, 2, '#000'); text(c, Math.round(d.ias), 58, 176, 24, WHITE, 'right', 700); text(c, 'KT', 34, 204, 14, CYAN);
  frame(c, 244, 158, 72, 34, WHITE, 2, '#000'); text(c, Math.round(d.alt / 10) * 10, 310, 176, 21, WHITE, 'right', 700); text(c, 'FT', 280, 204, 14, CYAN);
  text(c, (d.vs >= 0 ? '+' : '-') + pad(Math.round(d.vs / 50) * 50, 1), 280, 228, 18, GREEN);
  if (d.ra < 1500) { frame(c, 122, 268, 76, 26, '#8b929b', 1, 'rgba(0,0,0,0.6)'); text(c, 'R ' + Math.round(d.ra), 160, 282, 20, d.ra < 100 ? AMBER : GREEN, 'center', 700); }
  text(c, d.ap ? 'AP  NAV  ALT' : 'MANUAL', 160, 15, 18, d.ap ? GREEN : WHITE);
  c.fillStyle = '#0b1117'; c.fillRect(0, 322, W, 78);
  for (let h = -40; h <= 40; h++) {
    const v = Math.round(d.hdg) + h; if (v % 5) continue;
    const x = 160 + (v - d.hdg) * 3.8;
    line(c, x, 336, x, v % 10 ? 342 : 348, WHITE, 2);
    if (v % 30 === 0) { const n = ((v % 360) + 360) % 360; text(c, n === 0 ? 'N' : n === 90 ? 'E' : n === 180 ? 'S' : n === 270 ? 'W' : n / 10, x, 362, 18); }
  }
  c.fillStyle = YELLOW; path(c, [[160, 336], [153, 324], [167, 324]], true); c.fill();
  text(c, hdg3(d.hdg), 160, 386, 20, GREEN, 'center', 700);
}
export function heliEngines(c, d) {
  const s = d.sys, W = 320, H = 400;
  clear(c, W, H, '#05080c');
  const running = s.eng.running.filter(Boolean).length;
  const nr = running ? 100 - (d.thr - 0.5) * 2 : s.eng.n1[0] * 0.9;
  const tq = i => s.eng.running[i] ? clamp(28 + d.thr * 68, 0, 110) : 0;
  text(c, 'ROTOR / ENGINE', 160, 18, 18, CYAN, 'center', 700);
  dial(c, 110, 110, 62, nr, 120, 107, Math.round(nr)); text(c, 'NR %', 110, 198, 16);
  column(c, 232, 56, 118, tq(0), 115, 'TQ1', Math.round(tq(0))); column(c, 282, 56, 118, tq(1), 115, 'TQ2', Math.round(tq(1)));
  column(c, 56, 244, 96, s.eng.egt[0], 950, 'T4-1', Math.round(s.eng.egt[0])); column(c, 112, 244, 96, s.eng.egt[1] ?? 0, 950, 'T4-2', Math.round(s.eng.egt[1] ?? 0));
  column(c, 190, 244, 96, s.eng.n2[0], 115, 'NG1', s.eng.n2[0].toFixed(0)); column(c, 244, 244, 96, s.eng.n2[1] ?? 0, 115, 'NG2', (s.eng.n2[1] ?? 0).toFixed(0));
  text(c, 'FUEL ' + Math.round(s.fuel.kg) + ' KG', 160, 386, 19, GREEN);
}

// round steam gauges for the helicopter's standby set
function face(c, label) {
  clear(c, 256, 256, '#0c0d0f');
  c.fillStyle = '#050607'; c.beginPath(); c.arc(128, 128, 120, 0, TAU); c.fill();
  ring(c, 128, 128, 120, '#4a4e55', 8);
  if (label) text(c, label, 128, 176, 20, '#c9ced6');
}
function needle(c, a, len, width, color = WHITE) {
  c.save(); c.translate(128, 128); c.rotate(a);
  c.fillStyle = color; path(c, [[-width, 18], [-width * 0.6, -len + 12], [0, -len], [width * 0.6, -len + 12], [width, 18]], true); c.fill();
  c.restore();
  c.fillStyle = '#23262b'; c.beginPath(); c.arc(128, 128, 9, 0, TAU); c.fill();
}
export function gaugeSpeed(c, d) {
  face(c, 'KNOTS');
  for (let v = 0; v <= 180; v += 10) {
    const a = v / 200 * TAU;
    line(c, 128 + Math.sin(a) * 104, 128 - Math.cos(a) * 104, 128 + Math.sin(a) * (v % 20 ? 92 : 86), 128 - Math.cos(a) * (v % 20 ? 92 : 86), WHITE, v % 20 ? 2 : 4);
    if (v % 40 === 0) text(c, v, 128 + Math.sin(a) * 66, 128 - Math.cos(a) * 66, 22);
  }
  ring(c, 128, 128, 108, GREEN, 6, -Math.PI / 2, -Math.PI / 2 + 140 / 200 * TAU); ring(c, 128, 128, 108, RED, 8, -Math.PI / 2 + 157 / 200 * TAU, -Math.PI / 2 + 162 / 200 * TAU);
  needle(c, clamp(d.ias, 0, 190) / 200 * TAU, 100, 6);
}
export function gaugeAlt(c, d) {
  face(c, 'ALT  FEET');
  for (let v = 0; v < 50; v++) {
    const a = v / 50 * TAU;
    line(c, 128 + Math.sin(a) * 108, 128 - Math.cos(a) * 108, 128 + Math.sin(a) * (v % 5 ? 100 : 90), 128 - Math.cos(a) * (v % 5 ? 100 : 90), WHITE, v % 5 ? 2 : 4);
    if (v % 5 === 0) text(c, v / 5, 128 + Math.sin(a) * 72, 128 - Math.cos(a) * 72, 24);
  }
  frame(c, 92, 150, 72, 18, '#4a4e55', 1, '#000'); text(c, pad(d.alt, 5), 128, 160, 16);
  needle(c, (d.alt % 10000) / 10000 * TAU, 62, 9);
  needle(c, (d.alt % 1000) / 1000 * TAU, 102, 5);
}
export function gaugeAttitude(c, d) {
  face(c);
  c.save(); c.beginPath(); c.arc(128, 128, 104, 0, TAU); c.clip();
  horizon(c, d, 128, 128, 3.4, 260, '#2b7ec6', '#6b4a24', false);
  c.restore();
  c.save(); c.translate(128, 128); c.rotate(-rad(d.roll));
  for (const p of [-20, -10, 10, 20]) line(c, -30, (d.pitch - p) * 3.4, 30, (d.pitch - p) * 3.4, WHITE, 2);
  c.restore();
  bank(c, d, 128, 128, 90);
  line(c, 66, 128, 106, 128, '#ffb020', 6); line(c, 150, 128, 190, 128, '#ffb020', 6); ring(c, 128, 128, 5, '#ffb020', 4);
}

// ---------- flying wing ----------
export function wingStatus(c, d) {
  clear(c, 400, 400, '#03070a');
  text(c, 'FLIGHT CONTROLS', 200, 20, 20, CYAN, 'center', 700);
  const body = [[200, 90], [388, 224], [352, 252], [300, 222], [256, 262], [224, 232], [200, 256], [176, 232], [144, 262], [100, 222], [48, 252], [12, 224]];
  c.strokeStyle = GREEN; c.lineWidth = 2.5; path(c, body, true); c.stroke();
  const roll = clamp(S.ctl.roll, -1, 1), pitch = clamp(S.ctl.pitch, -1, 1), yaw = clamp(S.ctl.yaw, -1, 1);
  const surf = [[48, 252, roll - yaw], [122, 241, roll * 0.6 - pitch], [160, 246, -pitch], [240, 246, -pitch], [278, 241, -roll * 0.6 - pitch], [352, 252, -roll + yaw]];
  surf.forEach(([x, y, v]) => {
    frame(c, x - 12, y + 26, 24, 74, '#8b929b', 1.5);
    const t = clamp(v, -1, 1);
    c.fillStyle = WHITE; c.fillRect(x - 10, y + 63 + t * 33 - 3, 20, 6);
    text(c, Math.round(t * 30), x, y + 114, 15, GREEN);
  });
  text(c, d.gear ? 'GEAR DOWN' : 'GEAR UP', 14, 376, 17, d.gear ? GREEN : WHITE, 'left');
  text(c, d.ap ? 'AP ENGAGED' : 'MANUAL', 386, 376, 17, d.ap ? GREEN : WHITE, 'right');
  text(c, 'G ' + (1 / Math.max(0.3, Math.cos(rad(d.roll)))).toFixed(1), 200, 376, 17, GREEN);
}
export function wingEngines(c, d) {
  const s = d.sys;
  clear(c, 400, 400, '#03070a');
  text(c, 'EICAS', 200, 20, 20, CYAN, 'center', 700);
  for (let i = 0; i < 4; i++) {
    const x = 62 + i * 92;
    column(c, x, 66, 130, s.eng.n1[i], 110, 'N1 ' + (i + 1), Math.round(s.eng.n1[i]));
    column(c, x, 250, 80, s.eng.egt[i], 950, 'EGT', Math.round(s.eng.egt[i]));
  }
  text(c, 'FUEL ' + (s.fuel.kg / 1000).toFixed(1) + ' T', 14, 378, 18, GREEN, 'left');
  text(c, 'THR ' + Math.round(d.thr * 100) + '%', 386, 378, 18, GREEN, 'right');
}

// ---------- head-up display: drawn so it lines up with the real world outside ----------
// f is the focal length in canvas pixels; (bx, by) is where the aircraft's nose points on the glass
export function hud(c, d, W, H, f, bx, by) {
  c.clearRect(0, 0, W, H);
  const G = '#5dff8a';
  c.save(); c.shadowColor = 'rgba(40,255,110,0.55)'; c.shadowBlur = 3;
  c.save(); c.translate(bx, by); c.rotate(-rad(d.roll));
  for (let p = -15; p <= 15; p += 5) {
    const y = -f * Math.tan(rad(p - d.pitch));
    if (Math.abs(y) > H) continue;
    if (!p) { line(c, -W, y, -34, y, G, 2); line(c, 34, y, W, y, G, 2); continue; }
    c.setLineDash(p < 0 ? [12, 8] : []); line(c, -86, y, -36, y, G, 2); line(c, 36, y, 86, y, G, 2); c.setLineDash([]);
    text(c, Math.abs(p), -102, y, 17, G); text(c, Math.abs(p), 102, y, 17, G);
  }
  c.restore();
  // the runway outlined where it really is
  if (d.y < 1800) {
    c.save(); c.translate(bx, by); c.rotate(-rad(d.roll));
    c.strokeStyle = G; c.lineWidth = 2; runwayPoly(eye3d(d, f), c); c.stroke();
    c.restore();
  }
  // nose and flight path markers
  line(c, bx - 16, by, bx - 5, by, G, 2); line(c, bx + 5, by, bx + 16, by, G, 2); line(c, bx, by - 5, bx, by - 14, G, 2);
  const fpa = Math.atan2(d.vs / FPM, Math.max(d.v, 12)), y = by + f * Math.tan(rad(d.pitch) - fpa);
  ring(c, bx, y, 9, G, 2); line(c, bx - 26, y, bx - 9, y, G, 2); line(c, bx + 9, y, bx + 26, y, G, 2); line(c, bx, y - 9, bx, y - 19, G, 2);
  frame(c, 16, by - 15, 62, 30, G, 2); text(c, Math.round(d.ias), 47, by + 1, 22, G, 'center', 700);
  frame(c, W - 96, by - 15, 80, 30, G, 2); text(c, Math.round(d.alt / 10) * 10, W - 56, by + 1, 21, G, 'center', 700);
  text(c, (d.vs >= 0 ? '+' : '-') + pad(Math.round(d.vs / 50) * 50, 1), W - 56, by + 34, 17, G);
  if (d.ra < 2500 && !d.ground) text(c, 'R ' + Math.round(d.ra / 10) * 10, bx, H - 44, 20, G, 'center', 700);
  for (let h = -20; h <= 20; h++) {
    const v = Math.round(d.hdg) + h; if (v % 5) continue;
    const x = bx + (v - d.hdg) * 8; line(c, x, 40, x, v % 10 ? 33 : 28, G, 2);
    if (v % 10 === 0) text(c, pad((v + 360) % 360 / 10, 2), x, 16, 16, G);
  }
  line(c, bx, 44, bx, 56, G, 2);
  text(c, d.athr ? 'SPD' : '', 47, by - 34, 16, G); text(c, d.ap ? (d.loc ? 'APR' : 'AP') : 'FD', W - 56, by - 34, 16, G);
  if (d.stall && blink(d)) text(c, 'STALL', bx, by - 80, 30, G, 'center', 700);
  c.restore();
}

// these three are clockwork and air pressure, so they read with the electrics off
gaugeSpeed.always = gaugeAlt.always = gaugeAttitude.always = true;
