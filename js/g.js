// FlyDav Lucknow - shared config, real-world geo data, global state
import * as THREE from 'three';

export const KTS = 1.94384, FT = 3.28084, FPM = 196.85, NM = 1852;
export const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrap180 = a => ((a + 180) % 360 + 360) % 360 - 180;
export const rad = THREE.MathUtils.degToRad, deg = THREE.MathUtils.radToDeg;
export const fmtT = s => { s = Math.max(0, s | 0); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); };

// Chaudhary Charan Singh International Airport (VILK / LKO), Lucknow, India
// Real published data: RWY 09/27 = 2744 m x 45 m, ARP 26.7606N 80.8893E, elev 121 m / 404 ft.
// Like the real airport (and MSFS), the terminal + apron sit on the SOUTH side of runway 09/27.
export const CFG = {
  MLAT: 110946, MLON: 99350,
  ORIGIN: { lat: 26.7606, lon: 80.8893 },
  RWY: { x0: -1372, x1: 1372, w: 45, name09: '09', name27: '27' },
  TWY_Z: 230, APRON_Z: 800,
  STANDS: [-520, -300, -80, 140, 360, 580, 800],
  PLAYER_STAND: 2,
  HELIPAD: { x: 980, z: 960 },
  FUEL_DEPOT: { x: 900, z: 1180 },
  TOWER: { x: -160, z: 1120, h: 44 },
  VOR: { name: 'LLK', freq: '113.40' },
  ILS27: { name: 'ILK', freq: '110.30', crs: 270 },
  ATIS: 'D-ATIS LKO info B - Wind 260/8kt, Temp 24C, QNH 1013, RWY 27 in use, ILS cat I available',
  WIND: { dir: 260, spd: 4 },
  CALLSIGN: 'FlyDav 2-1-3',
  TX_X0: -16000, TX_X1: 20000, TZ0: -21500, TZ1: 8000,
};
export function geo(lat, lon) { return { x: (lon - CFG.ORIGIN.lon) * CFG.MLON, z: -(lat - CFG.ORIGIN.lat) * CFG.MLAT }; }
Object.assign(CFG.VOR, geo(26.7660, 80.8800));

const G = geo, P = a => a.map(p => G(p[0], p[1]));

// Real Lucknow layout - Gomti river course, arterial roads, railways, bridges,
// landmarks and district clusters aligned to the actual city geography.
export const DATA = {
  roads: [
    { n: 'Shaheed Path', w: 30, maj: 1, pts: P([[26.7480, 80.8820], [26.7650, 80.9100], [26.7830, 80.9450], [26.8000, 80.9850], [26.8120, 81.0250], [26.8260, 81.0550]]) },
    { n: 'Kanpur Road NH-27', w: 26, maj: 1, pts: P([[26.7060, 80.8450], [26.7300, 80.8590], [26.7580, 80.8750], [26.7900, 80.8980], [26.8100, 80.9060], [26.8310, 80.9220]]) },
    { n: 'Mahatma Gandhi Rd', w: 22, maj: 1, pts: P([[26.8467, 80.9460], [26.8520, 80.9360], [26.8580, 80.9260], [26.8630, 80.9180], [26.8677, 80.9093]]) },
    { n: 'Sitapur Rd', w: 24, maj: 1, pts: P([[26.9330, 80.8500], [26.9100, 80.8630], [26.8900, 80.8780], [26.8720, 80.8950], [26.8580, 80.9100], [26.8480, 80.9250]]) },
    { n: 'Faizabad Rd', w: 22, maj: 1, pts: P([[26.8500, 80.9560], [26.8560, 80.9800], [26.8620, 81.0060], [26.8650, 81.0340]]) },
    { n: 'Sultanpur Rd', w: 20, maj: 1, pts: P([[26.7820, 80.9720], [26.8060, 81.0000], [26.8280, 81.0320], [26.8420, 81.0600]]) },
    { n: 'Raebareli Rd', w: 20, maj: 1, pts: P([[26.7600, 80.9280], [26.7900, 80.9520], [26.8150, 80.9850]]) },
    { n: 'Lohia Path', w: 24, maj: 1, pts: P([[26.8820, 80.9560], [26.8700, 80.9500], [26.8580, 80.9450], [26.8470, 80.9420]]) },
    { n: 'Station Rd', w: 18, maj: 1, pts: P([[26.8310, 80.9220], [26.8390, 80.9300], [26.8460, 80.9380]]) },
    { n: 'Hardoi Rd', w: 16, pts: P([[26.9080, 80.8300], [26.8950, 80.8480], [26.8820, 80.8660]]) },
    { n: 'Airport Rd', w: 18, pts: P([[26.7900, 80.9050], [26.7800, 80.8990], [26.7680, 80.8940], [26.7610, 80.8900]]) },
    { n: 'Vikas Marg', w: 20, maj: 1, pts: P([[26.8500, 80.9560], [26.8510, 80.9850], [26.8520, 81.0100], [26.8560, 81.0280]]) },
    { n: 'Gomti Nagar Rd', w: 18, maj: 1, pts: P([[26.8440, 80.9650], [26.8520, 80.9750], [26.8580, 80.9880]]) },
    { n: 'Rana Pratap Marg', w: 14, pts: P([[26.8520, 80.9400], [26.8510, 80.9580]]) },
    { n: 'Ashok Marg', w: 14, pts: P([[26.8440, 80.9420], [26.8550, 80.9470]]) },
    { n: 'Vidhan Sabha Marg', w: 14, pts: P([[26.8450, 80.9380], [26.8510, 80.9340]]) },
    { n: 'Kaiserbagh Rd', w: 14, pts: P([[26.8580, 80.9250], [26.8640, 80.9190], [26.8690, 80.9130]]) },
    { n: 'Chowk Rd', w: 14, pts: P([[26.8677, 80.9093], [26.8720, 80.9130], [26.8750, 80.9200]]) },
    { n: 'Madiyaon Rd', w: 14, pts: P([[26.8720, 80.9450], [26.8800, 80.9620], [26.8880, 80.9750]]) },
    { n: 'Outer Ring Rd', w: 20, pts: P([[26.8650, 81.0340], [26.8880, 81.0100], [26.9100, 80.9850], [26.9200, 80.9600]]) },
    { n: 'Kakori Rd', w: 14, pts: P([[26.8820, 80.8660], [26.8900, 80.8400], [26.8950, 80.8200]]) },
    { n: 'VIP Rd', w: 18, maj: 1, pts: P([[26.8550, 80.9600], [26.8545, 80.9750], [26.8530, 80.9880], [26.8560, 81.0000]]) },
    { n: 'Shahnajaf Rd', w: 12, pts: P([[26.8470, 80.9410], [26.8510, 80.9375], [26.8522, 80.9357]]) },
    { n: 'Kursi Rd', w: 16, pts: P([[26.8850, 80.9600], [26.9000, 80.9470], [26.9150, 80.9300], [26.9350, 80.9200]]) },
    { n: 'Mohan Rd', w: 16, pts: P([[26.8900, 80.9550], [26.9100, 80.9680], [26.9320, 80.9800], [26.9450, 80.9900]]) },
    { n: 'Kanshiram Rd', w: 18, maj: 1, pts: P([[26.8350, 80.9700], [26.8420, 81.0000], [26.8480, 81.0280], [26.8520, 81.0500]]) },
    { n: 'Sector Rd 7', w: 12, pts: P([[26.8500, 80.9800], [26.8500, 81.0200]]) },
    { n: 'Sector Rd 9', w: 12, pts: P([[26.8580, 80.9850], [26.8580, 81.0200]]) },
    { n: 'Sector Rd 4', w: 12, pts: P([[26.8420, 80.9800], [26.8420, 81.0100]]) },
    { n: 'Vibhuti Crossing Rd', w: 12, pts: P([[26.8420, 80.9900], [26.8580, 80.9930]]) },
    { n: 'Patrakarpuram Rd', w: 12, pts: P([[26.8440, 81.0100], [26.8600, 81.0120]]) },
    { n: 'Rajajipuram Rd', w: 12, pts: P([[26.8250, 80.8800], [26.8280, 80.9100]]) },
    { n: 'Balaganj Rd', w: 12, pts: P([[26.8320, 80.8850], [26.8340, 80.9120]]) },
    { n: 'Indira Nagar Rd', w: 12, pts: P([[26.8930, 80.9950], [26.8950, 81.0100]]) },
    { n: 'Bhootnath Rd', w: 12, pts: P([[26.8900, 80.9900], [26.9020, 80.9950]]) },
    { n: 'Mahanagar Rd', w: 14, pts: P([[26.8780, 80.9500], [26.8880, 80.9700], [26.8950, 80.9800]]) },
    { n: 'Nishatganj Rd', w: 14, pts: P([[26.8600, 80.9550], [26.8620, 80.9700], [26.8580, 80.9830]]) },
    { n: 'Alambagh Bazaar Rd', w: 12, pts: P([[26.8020, 80.8930], [26.8100, 80.9030], [26.8180, 80.9100]]) },
    { n: 'Pipraghat Rd', w: 10, pts: P([[26.8555, 80.9480], [26.8600, 80.9580], [26.8640, 80.9700]]) },
    { n: 'Kalyanpur Rd', w: 14, pts: P([[26.9000, 80.9050], [26.9100, 80.9300], [26.9180, 80.9450]]) },
    { n: 'Bakshi Ka Talab Rd', w: 12, pts: P([[26.9000, 80.8700], [26.9150, 80.8600], [26.9300, 80.8500]]) },
    { n: 'Butler Rd', w: 10, pts: P([[26.8560, 80.9310], [26.8620, 80.9330]]) },
    { n: 'Nawal Kishore Rd', w: 12, pts: P([[26.8550, 80.9300], [26.8630, 80.9180], [26.8680, 80.9130]]) },
    { n: 'Subhash Marg', w: 12, pts: P([[26.8330, 80.9400], [26.8400, 80.9480], [26.8460, 80.9480]]) },
  ],
  river: P([[26.9460, 80.8420], [26.9330, 80.8500], [26.9210, 80.8630], [26.9070, 80.8720], [26.8960, 80.8830], [26.8870, 80.8950], [26.8780, 80.9060], [26.8720, 80.9180], [26.8740, 80.9280], [26.8680, 80.9360], [26.8610, 80.9430], [26.8580, 80.9520], [26.8610, 80.9620], [26.8680, 80.9700], [26.8720, 80.9800], [26.8700, 80.9900], [26.8620, 81.0000], [26.8570, 81.0100], [26.8600, 81.0220], [26.8680, 81.0320], [26.8760, 81.0420], [26.8720, 81.0560], [26.8580, 81.0660], [26.8400, 81.0740], [26.8180, 81.0800]]),
  rail: [
    P([[26.8290, 80.9215], [26.8200, 80.9150], [26.8000, 80.9100], [26.7800, 80.9080], [26.7500, 80.9050], [26.7100, 80.8990], [26.6700, 80.8900]]),
    P([[26.8290, 80.9330], [26.8460, 80.9440], [26.8660, 80.9580], [26.8880, 80.9720], [26.9100, 80.9850], [26.9350, 80.9980]]),
    P([[26.8290, 80.9330], [26.8150, 80.9550], [26.8000, 80.9780], [26.7900, 81.0020]]),
  ],
  bridges: [
    { n: 'Gandhi Setu', w: 30, pts: P([[26.8635, 80.9400], [26.8615, 80.9450]]) },
    { n: 'Lohia Path Setu', w: 24, pts: P([[26.8670, 80.9465], [26.8645, 80.9500]]) },
    { n: 'Sitapur Rd Bridge', w: 24, pts: P([[26.8860, 80.8750], [26.8930, 80.8810]]) },
    { n: 'Rly Bridge', w: 12, rail: 1, pts: P([[26.8550, 80.9480], [26.8610, 80.9540]]) },
  ],
  lakes: [
    Object.assign(G(26.87459, 80.90733), { rx: 30, ry: 45 }),
    Object.assign(G(26.8786, 81.0125), { rx: 260, ry: 170 }),
    Object.assign(G(26.8522, 80.9550), { rx: 150, ry: 110 }),
  ],
  pois: [
    { n: 'Bara Imambara', t: 'lm', ...G(26.86917, 80.91278) },
    { n: 'Rumi Darwaza', t: 'lm', ...G(26.87125, 80.91214) },
    { n: 'Clock Tower', t: 'lm', ...G(26.874581, 80.906788) },
    { n: 'Chota Imambara', t: 'lm', ...G(26.873784, 80.904409) },
    { n: 'Satkhanda', t: 'lm', ...G(26.874997, 80.905973) },
    { n: 'Jama Masjid', t: 'lm', ...G(26.87259, 80.90101) },
    { n: 'Chhattar Manzil', t: 'lm', ...G(26.8587, 80.9324) },
    { n: 'The Residency', t: 'lm', ...G(26.8618, 80.9257) },
    { n: 'Safed Baradari', t: 'lm', ...G(26.852159, 80.932192) },
    { n: 'La Martiniere', t: 'lm', ...G(26.839, 80.962) },
    { n: 'Vidhan Bhawan', t: 'lm', ...G(26.84375, 80.94403) },
    { n: 'KD Singh Stadium', t: 'lm', ...G(26.8450, 80.9395) },
    { n: 'Ekana Stadium', t: 'lm', ...G(26.8111, 81.0169) },
    { n: 'Ambedkar Park', t: 'lm', ...G(26.848882, 80.977893) },
    { n: 'Charbagh Rly Stn', t: 'ct', ...G(26.832, 80.919) },
    { n: 'Charbagh NE Stn', t: 'ct', ...G(26.8290, 80.9330) },
    { n: 'Lucknow University', t: 'ct', ...G(26.8680, 80.9350) },
    { n: 'Cantonment', t: 'ct', ...G(26.8350, 80.9450) },
    { n: 'Hazratganj', t: 'ct', ...G(26.8467, 80.9460) },
    { n: 'Aminabad', t: 'ct', ...G(26.8520, 80.9370) },
    { n: 'Gomti Nagar', t: 'ct', ...G(26.8500, 81.0050) },
    { n: 'Sikandar Bagh', t: 'pk', ...G(26.8780, 80.9330) },
    { n: 'Janeshwar Mishra Pk', t: 'pk', ...G(26.8786, 81.0125) },
    { n: 'Sushant Golf City', t: 'pk', ...G(26.7830, 80.9450) },
    { n: 'Kukrail Forest', t: 'pk', ...G(26.8850, 81.0450) },
    { n: 'Indira Nagar', t: 'ct', ...G(26.8950, 81.0000) },
    { n: 'Mahanagar', t: 'ct', ...G(26.8850, 80.9650) },
    { n: 'Alambagh', t: 'ct', ...G(26.8050, 80.9000) },
    { n: 'Picture Gallery', t: 'lm', ...G(26.874, 80.9078) },
    { n: 'Hazrat Mahal Pk', t: 'pk', ...G(26.8509, 80.9415) },
    { n: 'Dilkusha', t: 'lm', ...G(26.8712, 80.9478) },
    { n: 'Butler Palace', t: 'lm', ...G(26.8610, 80.9320) },
    { n: 'KGMU', t: 'ct', ...G(26.8455, 80.9250) },
    { n: 'Zoo', t: 'pk', ...G(26.8533, 80.9345) },
    { n: 'Gomti Barrage', t: 'lm', ...G(26.8565, 80.9497) },
    { n: 'IG Pratishthan', t: 'ct', ...G(26.8560, 81.0000) },
    { n: 'Pipraghat', t: 'ct', ...G(26.8578, 80.9475) },
    { n: 'Wave Mall', t: 'ct', ...G(26.8449, 80.9723) },
    { n: 'Rajajipuram', t: 'ct', ...G(26.8290, 80.8950) },
    { n: 'Kalyanpur', t: 'ct', ...G(26.9050, 80.9300) },
    { n: 'Khurram Nagar', t: 'ct', ...G(26.8660, 80.9800) },
    { n: 'Lucknow Airport VILK', t: 'ap', ...G(26.7606, 80.8893) },
  ],
  clusters: [
    { n: 'Hazratganj', ...G(26.8467, 80.9460), r: 950, cnt: 400, h: [8, 26] },
    { n: 'Aminabad', ...G(26.8535, 80.9330), r: 780, cnt: 320, h: [5, 13] },
    { n: 'Chowk', ...G(26.8680, 80.9130), r: 620, cnt: 240, h: [5, 11] },
    { n: 'Gomti Nagar', ...G(26.8500, 81.0050), r: 1400, cnt: 520, h: [8, 32] },
    { n: 'Vikas Khand', ...G(26.8520, 81.0140), r: 750, cnt: 170, h: [8, 20] },
    { n: 'Vibhuti Khand', ...G(26.8450, 80.9700), r: 650, cnt: 180, h: [12, 40] },
    { n: 'Charbagh', ...G(26.8310, 80.9220), r: 850, cnt: 200, h: [6, 14] },
    { n: 'Cantonment', ...G(26.8350, 80.9450), r: 900, cnt: 130, h: [5, 10] },
    { n: 'Alambagh', ...G(26.8050, 80.9000), r: 750, cnt: 150, h: [5, 11] },
    { n: 'Aishbagh', ...G(26.8220, 80.9130), r: 450, cnt: 80, h: [5, 11] },
    { n: 'Indira Nagar', ...G(26.8950, 81.0000), r: 1200, cnt: 240, h: [6, 15] },
    { n: 'Mahanagar', ...G(26.8850, 80.9650), r: 850, cnt: 160, h: [6, 14] },
    { n: 'Aliganj', ...G(26.8930, 80.9180), r: 650, cnt: 110, h: [6, 14] },
    { n: 'Nishatganj', ...G(26.8680, 80.9550), r: 650, cnt: 120, h: [6, 13] },
    { n: 'Jankipuram', ...G(26.9100, 80.9350), r: 850, cnt: 140, h: [6, 13] },
    { n: 'Chinhat', ...G(26.8850, 81.0300), r: 600, cnt: 70, h: [5, 10] },
    { n: 'Telibagh', ...G(26.7750, 80.9250), r: 950, cnt: 110, h: [4, 9] },
    { n: 'Kakori', ...G(26.8950, 80.8350), r: 650, cnt: 80, h: [4, 8] },
    { n: 'Amausi', ...G(26.7680, 80.8930), r: 600, cnt: 80, h: [4, 9] },
    { n: 'Gomti Ngr Ext', ...G(26.8290, 81.0470), r: 750, cnt: 110, h: [6, 14] },
    { n: 'Rajajipuram', ...G(26.8290, 80.8950), r: 700, cnt: 130, h: [5, 11] },
    { n: 'Khurram Nagar', ...G(26.8660, 80.9800), r: 550, cnt: 90, h: [6, 13] },
    { n: 'Kalyanpur', ...G(26.9050, 80.9300), r: 800, cnt: 150, h: [5, 12] },
  ],
};

// Sightseeing flight plan ending on ILS 27
export const WAYPTS = [
  { n: 'VILK', ...G(26.7606, 80.8893) },
  { n: 'LLK VOR', x: CFG.VOR.x, z: CFG.VOR.z },
  { n: 'HZG Hazratganj', ...G(26.8467, 80.9460) },
  { n: 'IMB Imambara', ...G(26.86917, 80.91278) },
  { n: 'RMD Rumi Darwaza', ...G(26.87125, 80.91214) },
  { n: 'SKB Sikandar Bagh', ...G(26.8780, 80.9330) },
  { n: 'GNT Gomti Nagar', ...G(26.8500, 81.0050) },
  { n: 'EKN Ekana Stadium', ...G(26.8111, 81.0169) },
  { n: 'FNL ILS-27', x: CFG.RWY.x1 + 14800, z: 0 },
];

// Global mutable state
export const S = {
  mode: 'boot', paused: false, quality: 'high', sound: true, view: 'chase', t: 0,
  acId: 'a320', ac: null, spec: null,
  p: new THREE.Vector3(-80, 0, 740), hdg: 180, pitch: 0, roll: 0, v: 0, vs: 0,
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
