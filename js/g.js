// FLYX Lucknow - shared config, real-world geo data, global state
import * as THREE from 'three';

export const KTS = 1.94384, FT = 3.28084, FPM = 196.85, NM = 1852;
export const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrap180 = a => ((a + 180) % 360 + 360) % 360 - 180;
export const rad = THREE.MathUtils.degToRad, deg = THREE.MathUtils.radToDeg;
export const fmtT = s => { s = Math.max(0, s | 0); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); };

// Approximate real-world anchor: Chaudhary Charan Singh Intl Airport (VOKN / LKO), Lucknow, India
export const CFG = {
  MLAT: 110946, MLON: 99350,
  ORIGIN: { lat: 26.7606, lon: 80.8893 },
  RWY: { x0: -1600, x1: 1500, w: 45, name09: '09', name27: '27' },
  TWY_Z: -200, APRON_Z: -780,
  STANDS: [-520, -300, -80, 140, 360, 580, 800],
  PLAYER_STAND: 2,
  HELIPAD: { x: 980, z: -900 },
  FUEL_DEPOT: { x: 900, z: -1160 },
  TOWER: { x: -160, z: -1120, h: 44 },
  VOR: { name: 'LKW', freq: '113.50' },
  ILS27: { name: 'ILKW', freq: '110.30', crs: 270 },
  ATIS: 'ATIS LKO info B - Wind 260/8kt, Temp 24C, QNH 1013, RWY 27 in use, ILS cat I available',
  WIND: { dir: 260, spd: 4 },
  CALLSIGN: 'FlyX 2-1-3',
  TX_X0: -16000, TX_X1: 20000, TZ0: -18000, TZ1: 8000,
};
export function geo(lat, lon) { return { x: (lon - CFG.ORIGIN.lon) * CFG.MLON, z: -(lat - CFG.ORIGIN.lat) * CFG.MLAT }; }
Object.assign(CFG.VOR, geo(26.7900, 80.9000));

const G = geo, P = a => a.map(p => G(p[0], p[1]));

// Real Lucknow layout (approximate alignment to actual city geography)
export const DATA = {
  roads: [
    { n: 'Shaheed Path', w: 30, maj: 1, pts: P([[26.7606,80.8740],[26.7648,80.9040],[26.7740,80.9350],[26.7900,80.9720],[26.8120,81.0150],[26.8290,81.0470],[26.8460,81.0680]]) },
    { n: 'Kanpur Road NH-27', w: 26, maj: 1, pts: P([[26.7060,80.8450],[26.7300,80.8590],[26.7580,80.8750],[26.7900,80.8980],[26.8100,80.9060],[26.8310,80.9220]]) },
    { n: 'Mahatma Gandhi Rd', w: 22, maj: 1, pts: P([[26.8467,80.9460],[26.8520,80.9360],[26.8580,80.9260],[26.8630,80.9180],[26.8677,80.9093]]) },
    { n: 'Sitapur Rd', w: 24, maj: 1, pts: P([[26.9330,80.8620],[26.9100,80.8790],[26.8900,80.8970],[26.8720,80.9150],[26.8620,80.9250]]) },
    { n: 'Faizabad Rd', w: 22, maj: 1, pts: P([[26.8500,80.9560],[26.8560,80.9800],[26.8620,81.0060],[26.8650,81.0340]]) },
    { n: 'Sultanpur Rd', w: 20, maj: 1, pts: P([[26.7820,80.9720],[26.8060,81.0000],[26.8280,81.0320],[26.8420,81.0600]]) },
    { n: 'Raebareli Rd', w: 20, maj: 1, pts: P([[26.7600,80.9280],[26.7900,80.9520],[26.8150,80.9850]]) },
    { n: 'Hardoi Rd', w: 16, pts: P([[26.9080,80.8300],[26.8950,80.8480],[26.8820,80.8660]]) },
    { n: 'Airport Rd', w: 18, pts: P([[26.7610,80.8860],[26.7670,80.9120],[26.7740,80.9350]]) },
    { n: 'Vikas Marg', w: 20, maj: 1, pts: P([[26.8500,80.9560],[26.8510,80.9850],[26.8520,81.0100],[26.8560,81.0280]]) },
    { n: 'Rana Pratap Marg', w: 14, pts: P([[26.8520,80.9400],[26.8510,80.9580]]) },
    { n: 'Ashok Marg', w: 14, pts: P([[26.8440,80.9420],[26.8550,80.9470]]) },
    { n: 'Chowk Rd', w: 14, pts: P([[26.8677,80.9093],[26.8720,80.9130],[26.8750,80.9200]]) },
    { n: 'Outer Ring Rd', w: 20, pts: P([[26.8650,81.0340],[26.8880,81.0100],[26.9100,80.9850],[26.9200,80.9600]]) },
    { n: 'Kakori Rd', w: 14, pts: P([[26.8820,80.8660],[26.8900,80.8400],[26.8950,80.8200]]) },
  ],
  river: P([[26.9450,80.8360],[26.9250,80.8530],[26.9080,80.8720],[26.8930,80.9010],[26.8830,80.9180],[26.8670,80.9250],[26.8570,80.9350],[26.8520,80.9510],[26.8470,80.9660],[26.8510,80.9850],[26.8580,81.0000],[26.8560,81.0170],[26.8420,81.0330],[26.8250,81.0470],[26.8000,81.0620],[26.7750,81.0750]]),
  rail: [
    P([[26.8310,80.9220],[26.8400,80.9340],[26.8480,80.9460],[26.8560,80.9600],[26.8640,80.9750]]),
    P([[26.8310,80.9220],[26.8150,80.9100],[26.8000,80.9000]]),
  ],
  lakes: [
    Object.assign(G(26.8707, 80.9090), { rx: 90, ry: 230 }),
    Object.assign(G(26.8786, 81.0125), { rx: 260, ry: 170 }),
  ],
  pois: [
    { n: 'Bara Imambara', t: 'lm', ...G(26.8697, 80.9133) },
    { n: 'Rumi Darwaza', t: 'lm', ...G(26.8677, 80.9093) },
    { n: 'Clock Tower', t: 'lm', ...G(26.8707, 80.9108) },
    { n: 'The Residency', t: 'lm', ...G(26.8539, 80.9250) },
    { n: 'La Martiniere', t: 'lm', ...G(26.8540, 80.9575) },
    { n: 'Hazratganj', t: 'ct', ...G(26.8467, 80.9460) },
    { n: 'Vidhan Bhawan', t: 'lm', ...G(26.8485, 80.9390) },
    { n: 'Charbagh Rly Stn', t: 'ct', ...G(26.8310, 80.9220) },
    { n: 'Ambedkar Park', t: 'lm', ...G(26.8570, 81.0170) },
    { n: 'Gomti Nagar', t: 'ct', ...G(26.8500, 81.0050) },
    { n: 'Janeshwar Mishra Pk', t: 'pk', ...G(26.8786, 81.0125) },
    { n: 'Ekana Stadium', t: 'lm', ...G(26.8753, 81.0064) },
    { n: 'Sikandar Bagh', t: 'pk', ...G(26.8620, 80.9470) },
    { n: 'Kukrail Forest', t: 'pk', ...G(26.8850, 81.0450) },
    { n: 'Aminabad', t: 'ct', ...G(26.8520, 80.9370) },
    { n: 'Indira Nagar', t: 'ct', ...G(26.8950, 81.0000) },
    { n: 'Mahanagar', t: 'ct', ...G(26.8850, 80.9650) },
    { n: 'Alambagh', t: 'ct', ...G(26.8050, 80.9000) },
    { n: 'Lucknow Airport VOKN', t: 'ap', ...G(26.7606, 80.8893) },
  ],
  clusters: [
    { n: 'Hazratganj', ...G(26.8467, 80.9460), r: 950, n: 400, h: [8, 26] },
    { n: 'Aminabad', ...G(26.8535, 80.9330), r: 780, n: 320, h: [5, 13] },
    { n: 'Chowk', ...G(26.8690, 80.9150), r: 620, n: 240, h: [5, 11] },
    { n: 'Gomti Nagar', ...G(26.8500, 81.0050), r: 1400, n: 520, h: [8, 32] },
    { n: 'Vikas Khand', ...G(26.8560, 81.0100), r: 800, n: 170, h: [8, 20] },
    { n: 'Charbagh', ...G(26.8310, 80.9220), r: 850, n: 200, h: [6, 14] },
    { n: 'Alambagh', ...G(26.8050, 80.9000), r: 750, n: 150, h: [5, 11] },
    { n: 'Indira Nagar', ...G(26.8950, 81.0000), r: 1200, n: 240, h: [6, 15] },
    { n: 'Mahanagar', ...G(26.8850, 80.9650), r: 850, n: 160, h: [6, 14] },
    { n: 'Nishatganj', ...G(26.8680, 80.9550), r: 650, n: 120, h: [6, 13] },
    { n: 'Jankipuram', ...G(26.9100, 80.9350), r: 850, n: 140, h: [6, 13] },
    { n: 'Telibagh', ...G(26.7750, 80.9250), r: 950, n: 110, h: [4, 9] },
    { n: 'Kakori', ...G(26.8950, 80.8350), r: 650, n: 80, h: [4, 8] },
    { n: 'Amausi', ...G(26.7680, 80.8930), r: 600, n: 80, h: [4, 9] },
    { n: 'Gomti Ngr Ext', ...G(26.8290, 81.0470), r: 750, n: 110, h: [6, 14] },
  ],
};

// Sightseeing flight plan ending on ILS 27
export const WAYPTS = [
  { n: 'VOKN', ...G(26.7606, 80.8893) },
  { n: 'LKW VOR', ...G(26.7900, 80.9000) },
  { n: 'HZG Hazratganj', ...G(26.8467, 80.9460) },
  { n: 'IMB Imambara', ...G(26.8697, 80.9133) },
  { n: 'RMD Rumi Darwaza', ...G(26.8677, 80.9093) },
  { n: 'SKB Sikandar Bagh', ...G(26.8620, 80.9470) },
  { n: 'GNT Gomti Nagar', ...G(26.8500, 81.0050) },
  { n: 'EKN Ekana Stadium', ...G(26.8753, 81.0064) },
  { n: 'FNL ILS-27', x: CFG.RWY.x1 + 14800, z: 0 },
];

// Global mutable state
export const S = {
  mode: 'boot', paused: false, quality: 'high', sound: true, view: 'chase', t: 0,
  acId: 'a320', ac: null, spec: null,
  p: new THREE.Vector3(-80, 0, -780), hdg: 0, pitch: 0, roll: 0, v: 0, vs: 0,
  agl: 0, onGround: true, crashed: false, crashT: 0,
  ctl: { pitch: 0, roll: 0, yaw: 0, thr: 0, rev: false, brake: 0, flaps: 0, spoiler: 0, gear: 1 },
  sys: null, gnd: null, nav: null, stats: null,
  kbd: { pitch: 0, roll: 0, yaw: 0, brake: 0 },
  touch: { pitch: 0, roll: 0, yaw: 0, brake: 0, thr: null },
  mouseLook: { yaw: 0, pitch: 0 },
  cam: { yaw: 0, pitch: 0.22, dist: 60 },
};

// Tiny event bus (avoids circular imports between modules)
export const bus = {
  m: {},
  on(e, f) { (this.m[e] || (this.m[e] = [])).push(f); },
  emit(e, d) { (this.m[e] || []).forEach(f => f(d)); },
};

export function bearingTo(x, z, tx, tz) { return deg(Math.atan2(tx - x, -(tz - z))); }
export function distTo(x, z, tx, tz) { return Math.hypot(tx - x, tz - z); }
export function fwd(hdg) { const r = rad(hdg); return new THREE.Vector3(Math.sin(r), 0, -Math.cos(r)); }
