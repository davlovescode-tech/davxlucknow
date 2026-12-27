// FlyDav Lucknow - live layers: satellite ground, building footprints, real time of day and weather.
// Each layer is optional: if its server cannot be reached the procedural world stays.
import * as THREE from 'three';
import { PMTiles, VectorTile, Pbf } from './vendor/tiles.js';
import { CFG, geo, bus, clamp, lerp, rad } from './g.js';
import { worldApi } from './world.js';
import { opt, onOpt } from './settings.js';
import { nightMats } from './liveries.js';

// Esri asks public apps to use an API key: see README before publishing widely.
const IMAGERY = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
// Google + Microsoft + OSM building footprints combined by VIDA (ODbL), read with HTTP range requests
const BUILDINGS = 'https://data.source.coop/vida/google-microsoft-osm-open-buildings/pmtiles/goog_msft_osm.pmtiles';

let scene, lowq = false;
const xyz = new THREE.Vector3();
const lon2x = (lon, z) => (lon + 180) / 360 * 2 ** z;
const lat2y = (lat, z) => (1 - Math.asinh(Math.tan(rad(lat))) / Math.PI) / 2 * 2 ** z;
const x2lon = (x, z) => x / 2 ** z * 360 - 180;
const y2lat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;
const toLatLon = p => [CFG.ORIGIN.lat - p.z / CFG.MLAT, CFG.ORIGIN.lon + p.x / CFG.MLON];
export const slippy = { url: IMAGERY, lon2x, lat2y, x2lon, y2lat }; // shared with the chart

// ---------- satellite ground (quadtree: sharp near the camera, coarse far away) ----------
const ROOT = 11, MAXZ = 18;
const nodes = new Map();
const tint = new THREE.Color(1, 1, 1);
let loading = 0, imageryOn = false, texLoader;

function node(z, x, y) {
  const key = z + '/' + x + '/' + y;
  let n = nodes.get(key);
  if (!n) {
    const a = geo(y2lat(y, z), x2lon(x, z)), b = geo(y2lat(y + 1, z), x2lon(x + 1, z));
    n = { z, x, y, x0: a.x, x1: b.x, z0: a.z, z1: b.z, mesh: null, state: 0, used: 0 };
    nodes.set(key, n);
  }
  n.used = performance.now();
  return n;
}
function load(n) {
  if (n.state || loading >= 8) return;
  n.state = 1; loading++;
  texLoader.load(IMAGERY(n.z, n.x, n.y), t => {
    loading--; n.state = 2;
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(n.x1 - n.x0, n.z1 - n.z0), new THREE.MeshBasicMaterial({ map: t }));
    m.material.color = tint; // shared, so day/night changes every tile
    m.rotation.x = -Math.PI / 2;
    m.position.set((n.x0 + n.x1) / 2, 0.12, (n.z0 + n.z1) / 2);
    m.visible = false; n.mesh = m; scene.add(m);
    if (!imageryOn) { imageryOn = true; hideStandIns(); }
  }, undefined, () => { loading--; n.state = 3; });
}
function select(n, cam, show) {
  const size = n.x1 - n.x0;
  const dx = Math.max(n.x0 - cam.x, 0, cam.x - n.x1), dz = Math.max(n.z0 - cam.z, 0, cam.z - n.z1);
  if (n.z < (lowq ? MAXZ - 1 : MAXZ) && Math.hypot(dx, dz, cam.y) < size * 1.4) {
    const kids = [0, 1, 2, 3].map(i => node(n.z + 1, n.x * 2 + (i & 1), n.y * 2 + (i >> 1)));
    kids.forEach(load);
    // swap to the sharper tiles only once all four have answered
    if (kids.every(k => k.state >= 2) && kids.every(k => k.mesh)) { kids.forEach(k => select(k, cam, show)); return; }
  }
  if (n.mesh) show.add(n.mesh);
}
function updateImagery(cam) {
  const [lat, lon] = toLatLon(cam);
  const cx = Math.floor(lon2x(lon, ROOT)), cy = Math.floor(lat2y(lat, ROOT)), show = new Set();
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
    const n = node(ROOT, cx + dx, cy + dy); load(n); select(n, cam, show);
  }
  const now = performance.now();
  for (const [key, n] of nodes) {
    if (n.mesh) n.mesh.visible = show.has(n.mesh);
    if (now - n.used > 20000 && n.state !== 1) {
      if (n.mesh) { scene.remove(n.mesh); n.mesh.geometry.dispose(); n.mesh.material.map.dispose(); n.mesh.material.dispose(); }
      nodes.delete(key);
    }
  }
}
// imagery already shows the real river, roads and rooftops: remove the invented ones
function hideStandIns() {
  scene.traverse(o => { if (o.userData.standIn) o.visible = false; });
  bus.emit('attribution', 'imagery');
}

// ---------- building footprints ----------
let pm = null, bz = 14, buildingsOn = false, pmFails = 0;
const tiles = new Map();
let job = null;

const facade = (() => {
  const make = (wall, win, lit) => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = wall; g.fillRect(0, 0, 64, 64);
    for (const x of [8, 40]) { g.fillStyle = lit && x === 8 ? '#000' : win; g.fillRect(x, 16, 16, 28); }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  };
  let mats = null;
  return () => mats || (mats = [
    new THREE.MeshStandardMaterial({ vertexColors: true, map: make('#e8e8e8', '#3a4654'), emissiveMap: make('#000', '#ffcf80', true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
  ]);
})();
const WALLS = [0xe7d9bf, 0xd9c3a5, 0xcfd3d6, 0xe6e1d6, 0xc79e84, 0xd8cfa8, 0xbcc6b8].map(c => new THREE.Color(c));
const ROOFS = [0xa7a39a, 0x8e8a84, 0xb9b2a4, 0x9b7b68, 0x7d8288].map(c => new THREE.Color(c));

// walls and flat roofs into two plain arrays; heights are estimated (the data has outlines only)
function addBuilding(out, pts, seed) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
  if (area < 0) { pts.reverse(); area = -area; }
  if (area < 24) return;
  const r = ((seed * 2654435761) >>> 0) / 4294967296;
  const h = 3.2 * (1 + Math.floor(r * r * (area > 600 ? 5 : 3.4)));
  const wc = WALLS[seed % WALLS.length], rc = ROOFS[(seed >> 3) % ROOFS.length];
  const w = out.wall, t = out.roof;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 0.1) continue;
    const nx = (b.y - a.y) / len, nz = -(b.x - a.x) / len, u = len / 6, v = h / 3.2;
    for (const [p, y, uu, vv] of [[a, 0, 0, 0], [b, h, u, v], [b, 0, u, 0], [a, 0, 0, 0], [a, h, 0, v], [b, h, u, v]]) {
      w.p.push(p.x, y, p.y); w.n.push(nx, 0, nz); w.u.push(uu, vv); w.c.push(wc.r, wc.g, wc.b);
    }
  }
  for (const tri of THREE.ShapeUtils.triangulateShape(pts, [])) {
    const [a, b, c] = tri.map(i => pts[i]);
    const up = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) > 0;
    for (const p of up ? [a, b, c] : [a, c, b]) { t.p.push(p.x, h, p.y); t.n.push(0, 1, 0); t.u.push(0, 0); t.c.push(rc.r, rc.g, rc.b); }
  }
}
function makeMesh(out) {
  const g = new THREE.BufferGeometry();
  for (const [name, k, size] of [['position', 'p', 3], ['normal', 'n', 3], ['uv', 'u', 2], ['color', 'c', 3]])
    g.setAttribute(name, new THREE.Float32BufferAttribute(out.wall[k].concat(out.roof[k]), size));
  g.addGroup(0, out.wall.p.length / 3, 0);
  g.addGroup(out.wall.p.length / 3, out.roof.p.length / 3, 1);
  const m = new THREE.Mesh(g, facade());
  m.receiveShadow = true; m.castShadow = !lowq;
  return m;
}
async function loadBuildingTile(tx, ty, key) {
  tiles.set(key, { mesh: null, loading: true });
  try {
    const res = await pm.getZxy(bz, tx, ty);
    if (tiles.has(key)) tiles.get(key).loading = false;
    if (!res || !tiles.has(key)) return;
    const vt = new VectorTile(new Pbf(new Uint8Array(res.data)));
    const list = [];
    for (const layer of Object.values(vt.layers)) for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i);
      if (f.type === 3) list.push({ f, extent: layer.extent, i });
    }
    tiles.get(key).pending = { tx, ty, list, at: 0, out: { wall: { p: [], n: [], u: [], c: [] }, roof: { p: [], n: [], u: [], c: [] } } };
  } catch (e) { tiles.delete(key); pmFails++; console.warn('building tile', e.message); }
}
// convert a few hundred buildings per frame so flying stays smooth
function pumpBuildings() {
  if (!job) for (const [key, t] of tiles) if (t.pending) { job = { key, ...t.pending }; t.pending = null; break; }
  if (!job) return;
  if (!tiles.has(job.key)) { job = null; return; }
  const end = Math.min(job.list.length, job.at + (lowq ? 250 : 600));
  for (; job.at < end; job.at++) {
    const { f, extent, i } = job.list[job.at];
    const ring = f.loadGeometry()[0];
    if (!ring || ring.length < 4) continue;
    // buildings in the tile buffer belong to the neighbouring tile
    if (ring[0].x < 0 || ring[0].y < 0 || ring[0].x >= extent || ring[0].y >= extent) continue;
    const pts = ring.slice(0, -1).map(q => {
      const g = geo(y2lat(job.ty + q.y / extent, bz), x2lon(job.tx + q.x / extent, bz));
      return new THREE.Vector2(g.x, g.z);
    });
    if (pts.some(p => Math.abs(p.x) < 1800 && p.y > -260 && p.y < 1800)) continue; // sim airport
    addBuilding(job.out, pts, (job.tx * 73 + job.ty * 37 + i) >>> 0);
  }
  if (job.at >= job.list.length) {
    if (job.out.wall.p.length) {
      const m = makeMesh(job.out);
      tiles.get(job.key).mesh = m; scene.add(m);
      if (!buildingsOn) { buildingsOn = true; bus.emit('attribution', 'buildings'); }
    }
    job = null;
  }
}
function updateBuildings(p) {
  if (!pm || pmFails > 8) return;
  const [lat, lon] = toLatLon(p);
  const fx = lon2x(lon, bz), fy = lat2y(lat, bz), R = lowq ? 1 : 2;
  const want = [];
  for (let x = Math.floor(fx) - R; x <= Math.floor(fx) + R; x++) for (let y = Math.floor(fy) - R; y <= Math.floor(fy) + R; y++)
    want.push({ x, y, key: x + '/' + y, d: Math.hypot(x + 0.5 - fx, y + 0.5 - fy) });
  const keep = new Set(want.map(w => w.key));
  for (const [key, t] of tiles) if (!keep.has(key)) {
    if (t.mesh) { scene.remove(t.mesh); t.mesh.geometry.dispose(); }
    tiles.delete(key);
  }
  let busy = [...tiles.values()].filter(t => t.loading).length;
  for (const w of want.sort((a, b) => a.d - b.d)) if (!tiles.has(w.key) && busy < 3) { busy++; loadBuildingTile(w.x, w.y, w.key); }
  // footprints replace the older, sparser baked buildings
  if (buildingsOn) scene.traverse(o => { if (o.userData.bld) o.visible = false; });
}

// ---------- sky: time of day and weather ----------
function sunAt(date) {
  const lat = rad(CFG.ORIGIN.lat);
  const day = (date - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5;
  const decl = rad(-23.44) * Math.cos(2 * Math.PI * (day + 10) / 365);
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + CFG.ORIGIN.lon / 15;
  const ha = rad((hours - 12) * 15);
  const up = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  const east = -Math.cos(decl) * Math.sin(ha);
  const north = Math.cos(lat) * Math.sin(decl) - Math.sin(lat) * Math.cos(decl) * Math.cos(ha);
  return xyz.set(east, up, -north).normalize();
}
// sun direction for each named time (x east, z south)
const SUNS = { dawn: [0.93, 0.055, 0.36], noon: [0.12, 0.80, 0.58], golden: [-0.94, 0.30, -0.16], dusk: [-0.95, 0.028, -0.12], night: [-0.55, -0.45, 0.2] };
export const TIMES = [
  { id: 'dawn', name: 'Dawn', icon: 'sunrise' }, { id: 'noon', name: 'Noon', icon: 'sun' }, { id: 'golden', name: 'Golden hour', icon: 'cloud-sun' },
  { id: 'dusk', name: 'Dusk', icon: 'sunset' }, { id: 'night', name: 'Night', icon: 'moon' }, { id: 'live', name: 'Live', icon: 'radio' },
];
export const WEATHERS = [
  { id: 'clear', name: 'Clear', icon: 'sun' }, { id: 'scattered', name: 'Scattered', icon: 'cloud-sun' }, { id: 'overcast', name: 'Overcast', icon: 'cloud' },
  { id: 'monsoon', name: 'Monsoon', icon: 'cloud-rain' }, { id: 'fog', name: 'Winter fog', icon: 'cloud-fog' }, { id: 'live', name: 'Live', icon: 'radio' },
];
const WX = {
  clear: { cover: 0.16, overcast: 0, fog: 0.000035, haze: 0, rain: 0, storm: 0, wind: [260, 3] },
  scattered: { cover: 0.68, overcast: 0.25, fog: 0.00006, haze: 0, rain: 0, storm: 0, wind: [260, 4] },
  overcast: { cover: 0.93, overcast: 0.75, fog: 0.00009, haze: 0.45, rain: 0, storm: 0, wind: [250, 5] },
  monsoon: { cover: 1, overcast: 0.95, fog: 0.00017, haze: 0.75, rain: 1, storm: 1, wind: [205, 9] },
  fog: { cover: 0.5, overcast: 0.65, fog: 0.00075, haze: 0.95, rain: 0, storm: 0, wind: [270, 1] },
};
let liveWx = { ...WX.scattered }, report = null;
// sky colours by the sun's height, in linear light:
// [height, zenith, middle, horizon, glow, sunlit cloud, shaded cloud]
const KEYS = [
  [-0.20, [0.0015, 0.003, 0.010], [0.004, 0.007, 0.022], [0.016, 0.019, 0.036], [0, 0, 0], [0.022, 0.026, 0.045], [0.007, 0.009, 0.018]],
  [-0.06, [0.006, 0.012, 0.055], [0.045, 0.045, 0.14], [0.30, 0.13, 0.12], [0.55, 0.20, 0.10], [0.35, 0.16, 0.18], [0.040, 0.040, 0.085]],
  [0.05, [0.020, 0.045, 0.17], [0.14, 0.15, 0.34], [0.80, 0.42, 0.24], [1.0, 0.50, 0.22], [1.0, 0.56, 0.36], [0.17, 0.15, 0.28]],
  [0.30, [0.030, 0.090, 0.27], [0.13, 0.28, 0.58], [0.66, 0.62, 0.56], [1.0, 0.82, 0.58], [1.0, 0.94, 0.86], [0.25, 0.32, 0.46]],
  [0.75, [0.040, 0.140, 0.46], [0.20, 0.40, 0.74], [0.62, 0.71, 0.82], [0.85, 0.84, 0.78], [1.0, 0.98, 0.96], [0.40, 0.47, 0.60]],
];
const palette = Array.from({ length: 6 }, () => new THREE.Color());
function colours(y) {
  let i = 1; while (i < KEYS.length - 1 && y > KEYS[i][0]) i++;
  const a = KEYS[i - 1], b = KEYS[i], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  palette.forEach((c, k) => c.setRGB(lerp(a[k + 1][0], b[k + 1][0], t), lerp(a[k + 1][1], b[k + 1][1], t), lerp(a[k + 1][2], b[k + 1][2], t)));
  return palette;
}
const lum = c => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
const greyer = (c, amount, gain = 1) => { const l = lum(c); c.setRGB(lerp(c.r, l, amount) * gain, lerp(c.g, l, amount) * gain, lerp(c.b, l, amount) * gain); };
const sunWhite = new THREE.Color(0xfff4e6), sunGold = new THREE.Color(0xffe0ba), sunLow = new THREE.Color(0xff9a5c), moonBlue = new THREE.Color(0x93a9e8);
const moonDir = new THREE.Vector3(0.35, 0.55, -0.76).normalize();
const hemiDay = new THREE.Color(0xbcd4ee), hemiNight = new THREE.Color(0x45547e);
export const envState = { day: 1, night: 0, rain: 0, storm: 0, fog: 0.00006, sunY: 0.3, hemi: null, hemiBase: 0.5, sky: null };
let skySig = '', hemiLight = null;

function updateSky() {
  const W = worldApi(); if (!W) return;
  const time = chosenTime(), weather = chosenWeather();
  const s = time === 'live' ? sunAt(window.FLYX_TIME ? new Date(window.FLYX_TIME) : new Date()) : xyz.set(...(SUNS[time] || SUNS.golden)).normalize();
  const wx = weather === 'live' ? liveWx : WX[weather] || WX.scattered;
  const o = wx.overcast, day = clamp((s.y + 0.08) / 0.3, 0, 1);
  const [zenith, mid, horizon, warm, lit, dim] = colours(s.y);
  // cloud cover greys and dims the whole dome
  const hl = lum(horizon);
  for (const c of [zenith, mid]) c.lerp(new THREE.Color(hl * 0.55, hl * 0.57, hl * 0.62), o * 0.85);
  greyer(horizon, o * 0.75, 1 - o * 0.2);
  warm.multiplyScalar(1 - o);
  greyer(lit, o * 0.75, 1 - o * 0.45); greyer(dim, o * 0.6, 1 - o * 0.25);

  if (!envState.sky) envState.sky = W.sky;
  const u = W.sky.material.uniforms;
  u.sunPosition.value.copy(s); u.uHorizon.value.copy(horizon); u.uZenith.value.copy(zenith); u.uMid.value.copy(mid);
  u.uWarm.value.copy(warm); u.uLit.value.copy(lit); u.uDim.value.copy(dim);
  u.uCover.value = wx.cover; u.uHaze.value = wx.haze;
  u.uStars.value = clamp((-s.y - 0.02) / 0.12, 0, 1) * (1 - o);

  if (!hemiLight) W.grp.traverse(n => { if (n.isHemisphereLight) hemiLight = n; });
  if (hemiLight) {
    hemiLight.color.copy(hemiNight).lerp(hemiDay, day);
    hemiLight.intensity = lerp(0.5, 0.6, day) + o * 0.2 * day;
    envState.hemi = hemiLight; envState.hemiBase = hemiLight.intensity;
  }
  if (s.y > 0) {
    W.sunDir.copy(s);
    W.sun.color.copy(sunLow).lerp(sunGold, clamp(s.y / 0.25, 0, 1)).lerp(sunWhite, clamp((s.y - 0.35) / 0.35, 0, 1));
    W.sun.intensity = 3.0 * day * (1 - o * 0.6);
  } else {
    W.sunDir.copy(moonDir); W.sun.color.copy(moonBlue);
    W.sun.intensity = 0.45 * (1 - day) * (1 - o * 0.6);
  }

  // satellite photos are unlit, so tint them to match the light
  const bright = lerp(0.64, 0.9, clamp((s.y - 0.2) / 0.55, 0, 1)) * (1 - o * 0.2);
  const dayTint = new THREE.Color(0.66, 0.50, 0.46).lerp(new THREE.Color(bright, bright, bright), clamp(s.y / 0.25, 0, 1));
  tint.setRGB(0.075, 0.095, 0.17).lerp(dayTint, day);
  for (const m of facade()) m.envMapIntensity = lerp(0.05, 0.3, day);
  facade()[0].emissiveIntensity = (1 - day) * 0.95;
  for (const m of nightMats) m.emissiveIntensity = m.userData.glow * (1 - day);
  W.setNight(1 - day);

  scene.fog.color.copy(horizon);
  envState.day = day; envState.night = 1 - day; envState.rain = wx.rain; envState.storm = wx.storm; envState.fog = wx.fog; envState.sunY = s.y;
  scene.fog.density = wx.fog;
  const sig = [time, weather, Math.round(s.y * 12), Math.round(wx.cover * 4)].join();
  if (sig !== skySig) { skySig = sig; bus.emit('skyChanged', envState); }
}

// a mission can borrow the sky without changing what the player picked
let override = null;
export function setEnvOverride(o) { override = o; applyWind(); skyTick = 99; }
const chosenTime = () => override?.time || opt.time;
const chosenWeather = () => override?.weather || opt.weather;

// wind and the airport information broadcast follow the chosen weather
function applyWind() {
  const name = chosenWeather(), wx = name === 'live' ? liveWx : WX[name];
  if (!wx) return;
  CFG.WIND.dir = wx.wind[0]; CFG.WIND.spd = wx.wind[1];
  const knots = Math.round(wx.wind[1] * 1.944), dir = String(Math.round(wx.wind[0])).padStart(3, '0');
  if (name === 'live' && report) CFG.ATIS = `Lucknow information, live. Wind ${dir} at ${knots} knots, temperature ${report.temp}, QNH ${CFG.QNH}.`;
  else {
    const sky = { clear: 'sky clear', scattered: 'scattered cloud', overcast: 'overcast', monsoon: 'heavy rain and thunderstorms', fog: 'dense fog, low visibility' }[name] || 'scattered cloud';
    CFG.ATIS = `Lucknow information Bravo. Wind ${dir} at ${knots} knots, ${sky}, QNH 1013, runway 27 in use.`;
  }
}
onOpt(key => { if (key === 'time' || key === 'weather') { applyWind(); skyTick = 99; } });

// ---------- live weather (Open-Meteo, no key) ----------
const SKY_WORDS = c => c >= 95 ? 'Thunderstorm' : c >= 80 ? 'Rain showers' : c >= 71 ? 'Snow' : c >= 51 ? 'Rain' : c >= 45 ? 'Fog' : c === 3 ? 'Overcast' : c >= 1 ? 'Partly cloudy' : 'Clear';
async function updateWeather() {
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${CFG.ORIGIN.lat}&longitude=${CFG.ORIGIN.lon}&current=temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m,pressure_msl,visibility,weather_code&wind_speed_unit=ms`;
    const r = await fetch(u); if (!r.ok) throw new Error(r.status);
    const c = (await r.json()).current;
    const code = c.weather_code || 0, rain = code >= 51 && code !== 71 ? 1 : 0, vis = c.visibility || 8000, cover = (c.cloud_cover ?? 40) / 100;
    const fog = clamp(0.45 / vis, 0.00003, 0.0008);
    liveWx = { cover, overcast: clamp(cover * 0.8 + rain * 0.2, 0, 1), fog, haze: fog > 0.0003 ? 0.9 : rain ? 0.6 : cover * 0.3, rain, storm: code >= 95 ? 1 : 0, wind: [c.wind_direction_10m ?? 260, c.wind_speed_10m ?? 3] };
    if (c.pressure_msl) CFG.QNH = Math.round(c.pressure_msl);
    report = { temp: Math.round(c.temperature_2m), sky: SKY_WORDS(code), wind: Math.round((c.wind_speed_10m || 0) * 1.944), vis: Math.round(vis / 100) / 10 };
    applyWind(); skyTick = 99;
    bus.emit('liveReport', report);
  } catch (e) { console.warn('weather', e.message); }
}
export const liveReport = () => report;

// ---------- entry ----------
let tick = 0, skyTick = 99;
export function initLive(sc, low) {
  scene = sc; lowq = low;
  applyWind();
  texLoader = new THREE.TextureLoader().setCrossOrigin('anonymous');
  const source = new PMTiles(window.FLYX_BUILDINGS_URL || BUILDINGS);
  source.getHeader().then(h => { bz = Math.min(h.maxZoom, 14); pm = source; }).catch(e => console.warn('buildings unavailable', e.message));
  updateWeather(); setInterval(updateWeather, 600000);
}
export function updateLive(dt, camera, acPos) {
  const sky = worldApi()?.sky;
  if (sky) sky.material.uniforms.uTime.value += dt;
  skyTick += dt; if (skyTick > 5) { skyTick = 0; updateSky(); }
  // fog lies low: climb and it thins out below you
  if (envState.fog > 0.0003) scene.fog.density = envState.fog * clamp(1 - (camera.position.y - 250) / 800, 0.1, 1);
  pumpBuildings();
  tick += dt; if (tick < 0.25) return; tick = 0;
  updateImagery(camera.position);
  updateBuildings(acPos || camera.position);
}
export function liveStatus() {
  return { imagery: [...nodes.values()].filter(n => n.mesh).length, buildingTiles: [...tiles.values()].filter(t => t.mesh).length, verts: [...tiles.values()].reduce((a, t) => a + (t.mesh ? t.mesh.geometry.attributes.position.count : 0), 0) };
}
