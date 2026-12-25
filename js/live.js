// FLYX Lucknow - live layers: satellite ground, building footprints, real time of day and weather.
// Each layer is optional: if its server cannot be reached the procedural world stays.
import * as THREE from 'three';
import { PMTiles, VectorTile, Pbf } from './vendor/tiles.js';
import { CFG, S, geo, bus, clamp, lerp, rad } from './g.js';
import { worldApi } from './world.js';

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
  bus.emit('toast', 'Satellite imagery: Esri, Maxar, Earthstar Geographics');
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
      if (!buildingsOn) { buildingsOn = true; bus.emit('toast', 'Buildings: Google, Microsoft, OpenStreetMap via VIDA'); }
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

// ---------- real time of day ----------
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
let cloudCover = 40, visibility = 8000;
// 'photo': a fixed late-afternoon sky. 'live': Lucknow's clock and weather.
let skyMode = 'photo';
try { skyMode = localStorage.getItem('flyx-sky') || 'photo'; } catch (e) { /* storage blocked */ }
export const getSkyMode = () => skyMode;
export function setSkyMode(m) {
  skyMode = m; skyTick = 99;
  try { localStorage.setItem('flyx-sky', m); } catch (e) { /* storage blocked */ }
}
function updateSky() {
  const W = worldApi(); if (!W) return;
  const photo = skyMode === 'photo';
  // photo: sun a little north of west, 17 degrees up, just off the left of the opening view
  const s = photo ? xyz.set(-0.94, 0.30, -0.16).normalize() : sunAt(window.FLYX_TIME ? new Date(window.FLYX_TIME) : new Date());
  const day = photo ? 1 : clamp((s.y + 0.08) / 0.3, 0, 1);
  const cover = photo ? 0.68 : cloudCover / 100, overcast = photo ? 0.25 : cover;
  const horizon = new THREE.Color(0.012, 0.016, 0.03).lerp(photo ? new THREE.Color(0.66, 0.62, 0.56) : new THREE.Color(0.66, 0.68, 0.69), day);
  W.sunDir.copy(s);
  W.grp.traverse(o => {
    const u = o.material?.uniforms;
    if (u?.sunPosition && u.uCover) { u.sunPosition.value.copy(s); u.uCover.value = cover; u.uDay.value = day; u.uHorizon.value.copy(horizon); }
    if (o.isHemisphereLight) o.intensity = lerp(0.45, 0.6, day);
    if (o.isDirectionalLight) o.intensity = 3.0 * day * (1 - overcast * 0.45);
  });
  const lit = photo ? 0.68 : 1 - overcast * 0.2; // the low sun leaves the land darker than the sky
  tint.setRGB(lerp(0.22, lit, day), lerp(0.27, lit, day), lerp(0.42, lit, day)); // moonlit blue at night
  for (const m of facade()) m.envMapIntensity = lerp(0.03, 0.3, day);
  scene.fog.color.copy(horizon);
  scene.fog.density = photo ? 0.00006 : clamp(0.45 / visibility, 0.00003, 0.0006);
  facade()[0].emissiveIntensity = (1 - day) * 0.9;
}

// ---------- live weather (Open-Meteo, no key) ----------
async function updateWeather() {
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${CFG.ORIGIN.lat}&longitude=${CFG.ORIGIN.lon}&current=temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m,pressure_msl,visibility&wind_speed_unit=ms`;
    const r = await fetch(u); if (!r.ok) throw new Error(r.status);
    const c = (await r.json()).current;
    cloudCover = c.cloud_cover; visibility = c.visibility || visibility;
    CFG.QNH = Math.round(c.pressure_msl);
    CFG.WIND.dir = c.wind_direction_10m; CFG.WIND.spd = c.wind_speed_10m;
    CFG.ATIS = `D-ATIS LKO live - Wind ${String(Math.round(c.wind_direction_10m)).padStart(3, '0')}/${Math.round(c.wind_speed_10m * 1.944)}kt, Temp ${Math.round(c.temperature_2m)}C, QNH ${Math.round(c.pressure_msl)}, Visibility ${Math.round(visibility / 100) / 10}km`;
    bus.emit('toast', CFG.ATIS);
  } catch (e) { console.warn('weather', e.message); }
}

// ---------- entry ----------
let tick = 0, skyTick = 99;
export function initLive(sc, low) {
  scene = sc; lowq = low;
  texLoader = new THREE.TextureLoader().setCrossOrigin('anonymous');
  const source = new PMTiles(window.FLYX_BUILDINGS_URL || BUILDINGS);
  source.getHeader().then(h => { bz = Math.min(h.maxZoom, 14); pm = source; }).catch(e => console.warn('buildings unavailable', e.message));
  updateWeather(); setInterval(updateWeather, 600000);
}
export function updateLive(dt, camera, acPos) {
  const sky = worldApi()?.sky;
  if (sky) sky.material.uniforms.uTime.value += dt;
  skyTick += dt; if (skyTick > 5) { skyTick = 0; updateSky(); }
  pumpBuildings();
  tick += dt; if (tick < 0.25) return; tick = 0;
  updateImagery(camera.position);
  updateBuildings(acPos || camera.position);
}
export function liveStatus() {
  return { imagery: [...nodes.values()].filter(n => n.mesh).length, buildingTiles: [...tiles.values()].filter(t => t.mesh).length, verts: [...tiles.values()].reduce((a, t) => a + (t.mesh ? t.mesh.geometry.attributes.position.count : 0), 0) };
}
