// FlyDav Lucknow - the city's buildings. Real outlines, and real heights where they are
// mapped, with local walls, photo roofs and rooftop details near the plane.
import * as THREE from 'three';
import { PMTiles, VectorTile, Pbf } from './vendor/tiles.js';
import { CFG, geo, bus, clamp, rad } from './g.js';
import { wallMaterial, roofMaterial, STYLE } from './facades.js';

// Overture Maps joins OpenStreetMap, Microsoft and Google outlines and adds heights (ODbL)
const STAC = 'https://stac.overturemaps.org/catalog.json';
// used if Overture cannot be reached: the same three sources, joined by VIDA
const VIDA = 'https://data.source.coop/vida/google-microsoft-osm-open-buildings/pmtiles/goog_msft_osm.pmtiles';

const CHUNK = 500, CELL = 24, PARAPET = 0.9, FLOOR = 3.2;
let scene, lowq = false, range, detail, mats, shapes;
let source = null, shown = false;
const tiles = new Map();
const stats = { ok: 0, errors: 0 };
let job = null;
export const city = { version: 0 }; // goes up when buildings appear or go, for the trees

// ---------- where real places are ----------
const circle = (lat, lon, r) => { const c = geo(lat, lon); return (x, z) => (x - c.x) ** 2 + (z - c.z) ** 2 < r * r; };
const OLD_CITY = [circle(26.8665, 80.9085, 1300), circle(26.8470, 80.9260, 650), circle(26.8560, 80.9120, 800)];
const GANJ = circle(26.8510, 80.9462, 430);
// ground taken by the hand-built landmarks, so no plain block pokes through them
const KEEP_CLEAR = [
  [26.8694, 80.9186, 85], [26.8685, 80.9160, 24], [26.8703, 80.9167, 12], [26.8695, 80.9148, 12], [26.8688, 80.9150, 26],
  [26.8539, 80.9250, 45], [26.8527, 80.9310, 30], [26.8497, 80.9285, 30], [26.8540, 80.9575, 46], [26.8485, 80.9390, 70],
  [26.8450, 80.9395, 70], [26.8570, 81.0170, 165], [26.8490, 81.0040, 145], [26.8310, 80.9220, 100], [26.8712, 80.9190, 20],
  [26.8509, 80.9415, 30],
].map(([lat, lon, r]) => circle(lat, lon, r));
const underAirport = (x, z) => Math.abs(x) < 1800 && z > -260 && z < 1800;

// ---------- paint ----------
const colours = list => list.map(h => { const c = new THREE.Color(h); return [c.r * 255 | 0, c.g * 255 | 0, c.b * 255 | 0]; });
const PAINT = {
  home: colours([0xe9d9b8, 0xece7dc, 0xe3ad8e, 0xc9795c, 0xdfbd66, 0xaacfc0, 0xb4c8e0, 0xdf9c98, 0xcfb595, 0xaaa294, 0xe6c68a, 0xefe6cf]),
  old: colours([0xd7aa55, 0xe8dcc0, 0xc47a58, 0xbd8d4e, 0xd8c196, 0x9db9a8, 0xc99383, 0xb59d7c]),
  ganj: colours([0xe9c9a8, 0xead7b4, 0xdfb89c]),
  commercial: colours([0xdedcd4, 0xc4c0b6, 0xaebac4, 0xd9c9a4, 0xa3aeb6, 0xc28f74]),
  civic: colours([0xeadfc4, 0xd9bfa0, 0xf0ebe0, 0xc98f76]),
  industrial: colours([0xb9b6ae, 0xa9a7a2, 0xc7c2b4]),
  sacred: colours([0xf6f3ea, 0xf2dfc0, 0xefc9a0, 0xd7e6d8]),
  brick: colours([0xffffff, 0xe8d8d0]),
};
const ROOF = colours([0xa8a49b, 0x8f8b85, 0xb8b1a3, 0x9c7c69, 0x7f848a, 0xc4bdb0]); // without the photo
const COPING = colours([0xd8d3c8])[0], CONCRETE = colours([0x9a968d])[0], DOOR = colours([0x3d5a63])[0];

const rand = (seed, k) => (((Math.imul(seed ^ Math.imul(k + 1, 0x9e3779b1), 2654435761) >>> 0) / 4294967296));

// ---------- reading a tile ----------
const x2lon = (x, z) => x / 2 ** z * 360 - 180;
const y2lat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;
const lon2x = (lon, z) => (lon + 180) / 360 * 2 ** z;
const lat2y = (lat, z) => (1 - Math.asinh(Math.tan(rad(lat))) / Math.PI) / 2 * 2 ** z;

function kindOf(p) {
  const k = `${p.class || ''} ${p.subtype || ''}`;
  if (/mosque|temple|church|chapel|cathedral|shrine|gurdwara|gurudwara|synagogue|religious|monastery/.test(k)) return 'sacred';
  if (/commercial|retail|office|hotel|mall|supermarket|bank/.test(k)) return 'commercial';
  if (/civic|education|school|college|university|hospital|medical|government|station|transportation|entertainment|stadium/.test(k)) return 'civic';
  if (/industrial|warehouse|manufacture|shed|hangar|agricultural|garage|outbuilding/.test(k)) return 'industrial';
  return 'home';
}

// height from the data where it has one, else a fair guess from the size of the plot
function heightOf(p, area, seed, kind, old) {
  const h = +p.height, f = +p.num_floors;
  if (h > 2 && h < 320) return { h, floors: Math.max(1, f >= 1 ? Math.round(f) : Math.round(h / FLOOR)), real: true };
  if (f >= 1 && f < 90) return { h: Math.round(f) * FLOOR, floors: Math.round(f), real: true };
  const r = rand(seed, 1);
  let floors = area < 55 ? 1 + (r < 0.45) : area < 220 ? (r < 0.18 ? 1 : r < 0.72 ? 2 : 3) : area < 800 ? 2 + Math.floor(r * r * 3) : 2 + Math.floor(r * 2.6);
  if (kind === 'industrial') floors = 1 + (r > 0.7);
  if (kind === 'sacred') floors = 1 + (area > 150);
  if (old && area > 40 && r > 0.55 && floors < 4) floors++;
  return { h: floors * FLOOR, floors, real: false };
}

function record(t, f, extent, i) {
  if (f.properties.is_underground) return;
  const ring = f.loadGeometry()[0];
  if (!ring || ring.length < 4) return;
  const n = ring.length - 1;
  let sx = 0, sy = 0;
  for (let k = 0; k < n; k++) { sx += ring[k].x; sy += ring[k].y; }
  if (sx < 0 || sy < 0 || sx >= extent * n || sy >= extent * n) return; // its own tile will draw it
  const p = new Float32Array(n * 2);
  for (let k = 0; k < n; k++) {
    p[k * 2] = (x2lon(t.tx + ring[k].x / extent, t.z) - CFG.ORIGIN.lon) * CFG.MLON;
    p[k * 2 + 1] = -(y2lat(t.ty + ring[k].y / extent, t.z) - CFG.ORIGIN.lat) * CFG.MLAT;
  }
  let area = 0, cx = 0, cz = 0;
  for (let k = 0; k < n; k++) { const j = (k + 1) % n; area += p[k * 2] * p[j * 2 + 1] - p[j * 2] * p[k * 2 + 1]; cx += p[k * 2]; cz += p[k * 2 + 1]; }
  area /= 2; cx /= n; cz /= n;
  if (area < 0) { // keep every outline turning the same way, so walls face out
    for (let a = 0, b = n - 1; a < b; a++, b--) for (let c = 0; c < 2; c++) { const s = p[a * 2 + c]; p[a * 2 + c] = p[b * 2 + c]; p[b * 2 + c] = s; }
    area = -area;
  }
  if (area < 16 || area > 80000 || underAirport(cx, cz) || KEEP_CLEAR.some(inside => inside(cx, cz))) return;
  const seed = (Math.imul(t.tx, 73856093) ^ Math.imul(t.ty, 19349663) ^ Math.imul(i, 83492791)) >>> 0;
  const kind = kindOf(f.properties), old = OLD_CITY.some(inside => inside(cx, cz));
  const rec = { p, n, area, cx, cz, seed, kind, old, ganj: GANJ(cx, cz), ...heightOf(f.properties, area, seed, kind, old) };

  const ci = clamp(Math.floor((cx - t.x0) / t.step), 0, t.split - 1), cj = clamp(Math.floor((cz - t.z0) / t.step), 0, t.split - 1);
  const key = cj * t.split + ci;
  let c = t.chunks.get(key);
  if (!c) { c = { x: t.x0 + (ci + 0.5) * t.step, z: t.z0 + (cj + 0.5) * t.step, recs: [], base: null, trim: null }; t.chunks.set(key, c); }
  c.recs.push(rec);
  // a grid of who stands where, so trees are not planted through a house
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let k = 0; k < n; k++) { x0 = Math.min(x0, p[k * 2]); x1 = Math.max(x1, p[k * 2]); z0 = Math.min(z0, p[k * 2 + 1]); z1 = Math.max(z1, p[k * 2 + 1]); }
  for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++) for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) {
    const cell = gx * 100003 + gz;
    (t.grid.get(cell) || t.grid.set(cell, []).get(cell)).push(rec);
  }
}

function within(p, n, x, z) {
  let yes = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const zi = p[i * 2 + 1], zj = p[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (p[j * 2] - p[i * 2]) * (z - zi) / (zj - zi) + p[i * 2]) yes = !yes;
  }
  return yes;
}
export function blocked(x, z) {
  const cell = Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);
  for (const t of tiles.values()) for (const r of t.grid.get(cell) || []) if (within(r.p, r.n, x, z)) return true;
  return false;
}

// ---------- building the shapes ----------
const buffer = textured => ({ p: [], n: [], c: [], u: textured ? [] : null, f: textured ? [] : null, i: [] });
const nrm = v => Math.round(v * 127);
// four corners going round, as seen from the side the face looks to
function quad(b, v, nx, ny, nz, col, uv, fac) {
  const base = b.p.length / 3;
  b.p.push(...v);
  for (let k = 0; k < 4; k++) { b.n.push(nrm(nx), nrm(ny), nrm(nz)); b.c.push(col[0], col[1], col[2]); }
  if (b.u) { b.u.push(...uv); for (let k = 0; k < 4; k++) b.f.push(fac[0], fac[1], fac[2]); }
  b.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
// an upright face from (ax,az) to (bx,bz); it looks to the right of that direction
function wall(b, ax, az, bx, bz, y0, y1, col, uv, fac) {
  const len = Math.hypot(bx - ax, bz - az) || 1;
  quad(b, [ax, y0, az, ax, y1, az, bx, y1, bz, bx, y0, bz], (bz - az) / len, 0, -(bx - ax) / len, col, uv, fac);
}
const shade = (col, k) => [col[0] * k | 0, col[1] * k | 0, col[2] * k | 0];

// which paint and which front a building gets
function dress(r) {
  const s = r.seed, a = rand(s, 2), b = rand(s, 3);
  const pick = list => list[(rand(s, 4) * list.length) | 0];
  if (r.kind === 'sacred') return { paint: pick(PAINT.sacred), upper: STYLE.OLD, ground: STYLE.OLD };
  if (r.kind === 'industrial') return { paint: pick(PAINT.industrial), upper: STYLE.SIDE, ground: STYLE.SIDE };
  if (r.kind === 'civic') return { paint: pick(PAINT.civic), upper: a < 0.5 ? STYLE.OLD : STYLE.HOME, ground: STYLE.LOBBY };
  const shop = b < 0.5 ? STYLE.GROCER : STYLE.CHEMIST;
  if (r.ganj) return { paint: pick(PAINT.ganj), upper: STYLE.OLD, ground: STYLE.BAZAAR };
  if (r.kind === 'commercial' || (!r.old && r.area > 900)) return { paint: pick(PAINT.commercial), upper: a < 0.45 ? STYLE.GLASS : a < 0.7 ? STYLE.FLATS : STYLE.HOME, ground: a < 0.6 ? STYLE.LOBBY : shop };
  if (r.floors >= 6) return { paint: pick(PAINT.commercial), upper: STYLE.FLATS, ground: STYLE.LOBBY };
  if (r.old) return { paint: pick(PAINT.old), upper: a < 0.58 ? STYLE.OLD : a < 0.8 ? STYLE.HOME : STYLE.BALCONY, ground: b < 0.45 ? STYLE.BAZAAR : STYLE.DOOR };
  if (a < 0.13) return { paint: pick(PAINT.brick), upper: STYLE.BRICK, ground: STYLE.BRICK, bare: true };
  return { paint: pick(PAINT.home), upper: a < 0.57 ? STYLE.HOME : STYLE.BALCONY, ground: b < 0.11 ? STYLE.GROCER : b < 0.2 ? STYLE.CHEMIST : STYLE.DOOR };
}

function addBase(job, r) {
  const { walls, roofs, crowns } = job, d = dress(r), p = r.p, n = r.n;
  const top = r.h, lip = top + PARAPET, tag = r.seed & 255;
  let longest = 0, front = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1]); if (l > longest) { longest = l; front = i; } }
  const shift = (r.seed >> 8 & 1) * 0.5;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
    const len = Math.hypot(bx - ax, bz - az); if (len < 0.2) continue;
    const blank = !d.bare && r.kind === 'home' && (len < 3 || (i !== front && rand(r.seed, 10 + i) < 0.32));
    const u1 = shift + Math.max(1, Math.round(len / 3.2)) / 2;
    const col = blank ? shade(d.paint, 0.9) : d.paint;
    wall(walls, ax, az, bx, bz, 0, top, col, [shift, 0, shift, r.floors, u1, r.floors, u1, 0], [blank ? STYLE.SIDE : d.upper, blank ? STYLE.SIDE : d.ground, tag]);
    wall(walls, ax, az, bx, bz, top, lip, col, [0, 0, 0, 1, u1, 1, u1, 0], [d.bare ? STYLE.BRICK : STYLE.PARAPET, STYLE.NONE, tag]);
  }
  // the roof
  const pts = [];
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(p[i * 2], p[i * 2 + 1]));
  const base = roofs.p.length / 3, rc = ROOF[(r.seed >>> 3) % ROOF.length];
  for (let i = 0; i < n; i++) { roofs.p.push(p[i * 2], top, p[i * 2 + 1]); roofs.n.push(0, 127, 0); roofs.c.push(rc[0], rc[1], rc[2]); }
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) {
    const up = (p[b * 2 + 1] - p[a * 2 + 1]) * (p[c * 2] - p[a * 2]) - (p[b * 2] - p[a * 2]) * (p[c * 2 + 1] - p[a * 2 + 1]) > 0;
    roofs.i.push(base + a, base + (up ? b : c), base + (up ? c : b));
  }
  if (r.kind === 'sacred' && r.area > 30 && within(p, n, r.cx, r.cz)) crowns.push({ x: r.cx, y: top, z: r.cz, r: clamp(Math.sqrt(r.area) * 0.24, 1.4, 7), temple: rand(r.seed, 5) < 0.55 });
}

// what only shows up close: the inside of the parapet, the stair room, tanks and dishes
function addTrim(job, r) {
  const { trim, tanks, dishes } = job, d = dress(r), p = r.p, n = r.n, top = r.h, lip = top + PARAPET;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
    const len = Math.hypot(bx - ax, bz - az); if (len < 0.2) continue;
    wall(trim, bx, bz, ax, az, top, lip, shade(d.paint, 0.82));
    const ix = -(bz - az) / len * 0.24, iz = (bx - ax) / len * 0.24;
    quad(trim, [ax, lip, az, ax + ix, lip, az + iz, bx + ix, lip, bz + iz, bx, lip, bz], 0, 1, 0, COPING);
  }
  if (r.kind === 'industrial' || r.kind === 'sacred') return;
  // a point on the roof, part of the way in from a corner
  const spot = (k, t) => [p[k * 2] + (r.cx - p[k * 2]) * t, p[k * 2 + 1] + (r.cz - p[k * 2 + 1]) * t];
  const corner = (rand(r.seed, 6) * n) | 0;
  let room = null;
  if (r.area > 45 && r.floors < 7 && rand(r.seed, 7) < 0.66) {
    const next = (corner + 1) % n, ex = p[next * 2] - p[corner * 2], ez = p[next * 2 + 1] - p[corner * 2 + 1], len = Math.hypot(ex, ez) || 1;
    const ux = ex / len, uz = ez / len, vx = -uz, vz = ux, hw = 1.3, hd = 1.45;
    for (const t of [0.36, 0.55, 0.75]) {
      const [mx, mz] = spot(corner, t);
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [mx + ux * hw * a + vx * hd * b, mz + uz * hw * a + vz * hd * b]);
      if (!c.every(([x, z]) => within(p, n, x, z))) continue;
      room = { x: mx, z: mz, y: top + 2.5 };
      for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; wall(trim, a[0], a[1], b[0], b[1], top, top + 2.5, shade(d.paint, 0.94)); }
      quad(trim, [c[0][0], top + 2.5, c[0][1], c[3][0], top + 2.5, c[3][1], c[2][0], top + 2.5, c[2][1], c[1][0], top + 2.5, c[1][1]], 0, 1, 0, CONCRETE);
      // the door to the roof, just proud of the wall that faces inwards
      const ox = vx * 0.03, oz = vz * 0.03, dx = ux * 0.45, dz = uz * 0.45, fx = mx + vx * hd + ox, fz = mz + vz * hd + oz;
      wall(trim, fx + dx, fz + dz, fx - dx, fz - dz, top, top + 2, DOOR);
      break;
    }
  }
  if (r.area > 30 && rand(r.seed, 8) < 0.72) {
    const [x, z] = room ? [room.x, room.z] : spot((corner + 2) % n, 0.34);
    if (room || within(p, n, x, z)) tanks.push({ x, y: room ? room.y : top, z, s: 0.82 + rand(r.seed, 9) * 0.35, c: rand(r.seed, 11) });
  }
  if (r.area > 50 && rand(r.seed, 12) < 0.34) {
    const [x, z] = spot((corner + 1) % n, 0.22);
    if (within(p, n, x, z)) dishes.push({ x, y: top + 1.15, z, turn: (rand(r.seed, 13) - 0.5) * 0.7 });
  }
}

function makeMesh(b, material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
  g.setAttribute('normal', new THREE.Int8BufferAttribute(b.n, 3, true));
  g.setAttribute('color', new THREE.Uint8BufferAttribute(b.c, 3, true));
  if (b.u) {
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(b.u, 2));
    g.setAttribute('aFacade', new THREE.Uint8BufferAttribute(b.f, 3));
  }
  g.setIndex(b.i);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true; m.castShadow = !lowq;
  return m;
}

// ---------- shared shapes and paint ----------
function prepare(tint) {
  mats = {
    walls: wallMaterial(),
    roofs: roofMaterial(tint),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }),
    tank: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
    dish: new THREE.MeshStandardMaterial({ color: 0xd9dbd8, roughness: 0.55, side: THREE.DoubleSide }),
    dome: new THREE.MeshStandardMaterial({ color: 0xf1ede2, roughness: 0.55 }),
    saffron: new THREE.MeshStandardMaterial({ color: 0xe2a56a, roughness: 0.7 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9a24e, roughness: 0.35, metalness: 0.8 }),
  };
  const spire = [[1, 0], [0.94, 0.5], [0.8, 1.2], [0.56, 1.9], [0.3, 2.45], [0.34, 2.6], [0.04, 2.85]].map(([x, y]) => new THREE.Vector2(x, y));
  const tank = new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.62, 1.05], [0.5, 1.22], [0.18, 1.28], [0.18, 1.4], [0, 1.4]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
  shapes = {
    tank, dish: new THREE.CircleGeometry(0.42, 10),
    dome: new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2),
    drum: new THREE.CylinderGeometry(1.04, 1.08, 0.5, 14),
    spire: new THREE.LatheGeometry(spire, 10),
    finial: new THREE.ConeGeometry(0.14, 0.7, 8),
  };
}

const TANKS = [0x1d1e20, 0x1d1e20, 0x1d1e20, 0x1d1e20, 0x1d1e20, 0x1d1e20, 0xe6e6e0, 0x2c5aa0, 0xd5c394].map(h => new THREE.Color(h));
const dummy = new THREE.Object3D();
function finishBase(job) {
  const g = new THREE.Group();
  if (job.walls.i.length) g.add(makeMesh(job.walls, mats.walls), makeMesh(job.roofs, mats.roofs));
  for (const c of job.crowns) {
    const add = (geo_, mat, s, sy, y) => { const m = new THREE.Mesh(geo_, mat); m.scale.set(s, sy, s); m.position.set(c.x, c.y + y, c.z); m.castShadow = !lowq; g.add(m); };
    if (c.temple) { add(shapes.spire, mats.saffron, c.r * 0.8, c.r * 0.85, 0); add(shapes.finial, mats.gold, c.r, c.r, c.r * 2.6); }
    else { add(shapes.drum, mats.dome, c.r, c.r, c.r * 0.25); add(shapes.dome, mats.dome, c.r, c.r * 1.12, c.r * 0.5); add(shapes.finial, mats.gold, c.r, c.r, c.r * 1.9); }
  }
  return g;
}
function finishTrim(job) {
  const g = new THREE.Group();
  if (job.trim.i.length) g.add(makeMesh(job.trim, mats.trim));
  const set = (geo_, mat, list, place) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo_, mat, list.length);
    list.forEach((o, i) => { dummy.position.set(o.x, o.y, o.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); place(o, m, i); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.castShadow = !lowq; m.receiveShadow = true;
    m.computeBoundingSphere();
    g.add(m);
  };
  set(shapes.tank, mats.tank, job.tanks, (o, m, i) => { dummy.scale.setScalar(o.s); m.setColorAt(i, TANKS[(o.c * TANKS.length) | 0]); });
  set(shapes.dish, mats.dish, job.dishes, o => { dummy.rotation.set(-0.7, o.turn, 0, 'YXZ'); }); // tipped up to the southern sky
  return g;
}

const drop = g => { if (!g) return; scene.remove(g); for (const m of g.children) { if (m.isInstancedMesh) m.dispose(); else if (!Object.values(shapes).includes(m.geometry)) m.geometry.dispose(); } };
const away = (c, p) => Math.max(0, Math.hypot(c.x - p.x, c.z - p.z) - CHUNK * 0.55);

// nearest unfinished chunk first
function nextJob(p) {
  let best = null, score = Infinity;
  for (const t of tiles.values()) {
    if (t.state !== 'ready') continue;
    for (const c of t.chunks.values()) {
      const d = away(c, p);
      const close = !!c.base && !c.trim && d < detail;
      if (!close && (c.base || d >= range)) continue;
      const s = close ? d * 0.6 : d;
      if (s < score) { score = s; best = { t, c, close }; }
    }
  }
  if (!best) return null;
  return { ...best, i: 0, walls: buffer(true), roofs: buffer(false), trim: buffer(false), crowns: [], tanks: [], dishes: [] };
}

// a few milliseconds of work each frame, so flying stays smooth; more while nothing moves
export function pumpCity(p, idle) {
  if (!source) return;
  const deadline = performance.now() + (idle ? 32 : lowq ? 4 : 7);
  for (const t of tiles.values()) {
    if (t.state !== 'parsing') continue;
    const q = t.queue;
    while (q.at < q.list.length) {
      const { f, extent } = q.list[q.at];
      record(t, f, extent, q.at++);
      if (!(q.at & 31) && performance.now() > deadline) return;
    }
    t.state = 'ready'; t.queue = null;
  }
  while (performance.now() < deadline) {
    if (!job) job = nextJob(p);
    if (!job) return;
    const { t, c } = job;
    if (tiles.get(t.key) !== t || (job.close && !c.base)) { job = null; continue; }
    while (job.i < c.recs.length) {
      (job.close ? addTrim : addBase)(job, c.recs[job.i++]);
      if (!(job.i & 15) && performance.now() > deadline) return;
    }
    const g = job.close ? finishTrim(job) : finishBase(job);
    scene.add(g);
    if (job.close) c.trim = g;
    else {
      c.base = g; city.version++;
      if (!shown) { shown = true; bus.emit('attribution', 'buildings'); }
    }
    job = null;
  }
}

async function load(t) {
  const used = source;
  try {
    const res = await used.pm.getZxy(t.z, t.tx, t.ty);
    if (tiles.get(t.key) !== t) return;
    stats.ok++;
    const list = [];
    if (res) {
      const vt = new VectorTile(new Pbf(new Uint8Array(res.data)));
      // Overture keeps outlines in "building"; its separate parts would only be drawn twice
      for (const layer of vt.layers.building ? [vt.layers.building] : Object.values(vt.layers))
        for (let i = 0; i < layer.length; i++) { const f = layer.feature(i); if (f.type === 3) list.push({ f, extent: layer.extent }); }
    }
    t.queue = { list, at: 0 }; t.state = 'parsing';
  } catch (e) {
    console.warn('building tile', e.message);
    if (tiles.get(t.key) === t) { t.state = 'failed'; t.failedAt = performance.now(); }
    stats.errors++;
    if (used === source && used.backup && stats.errors >= 4 && !stats.ok) fallBack();
  }
}

let hidden = 0;
export function updateCity(p) {
  if (!source) return;
  const z = source.zoom, lat = CFG.ORIGIN.lat - p.z / CFG.MLAT, lon = CFG.ORIGIN.lon + p.x / CFG.MLON;
  const size = 40075016 * Math.cos(rad(lat)) / 2 ** z;
  const fx = Math.floor(lon2x(lon, z)), fy = Math.floor(lat2y(lat, z)), reach = Math.ceil(range / size) + 1;
  const gap = t => Math.hypot(Math.max(t.x0 - p.x, 0, p.x - t.x1), Math.max(t.z0 - p.z, 0, p.z - t.z1));
  const want = [];
  for (let tx = fx - reach; tx <= fx + reach; tx++) for (let ty = fy - reach; ty <= fy + reach; ty++) {
    const key = `${z}/${tx}/${ty}`;
    let t = tiles.get(key);
    if (!t) {
      const a = geo(y2lat(ty, z), x2lon(tx, z)), b = geo(y2lat(ty + 1, z), x2lon(tx + 1, z));
      t = { key, z, tx, ty, x0: a.x, x1: b.x, z0: a.z, z1: b.z, state: 'new', chunks: new Map(), grid: new Map() };
      t.split = Math.max(1, Math.round((t.x1 - t.x0) / CHUNK)); t.step = (t.x1 - t.x0) / t.split;
    }
    if (gap(t) < range) want.push(t);
  }
  for (const [key, t] of tiles) if (gap(t) > range + 900) {
    for (const c of t.chunks.values()) { drop(c.base); drop(c.trim); }
    tiles.delete(key); city.version++;
  }
  let busy = 0;
  for (const t of tiles.values()) if (t.state === 'loading') busy++;
  for (const t of want.sort((a, b) => gap(a) - gap(b))) {
    const retry = t.state === 'failed' && performance.now() - t.failedAt > 20000;
    if ((t.state === 'new' || retry) && busy < 4) { busy++; t.state = 'loading'; tiles.set(t.key, t); load(t); }
  }
  for (const t of tiles.values()) for (const c of t.chunks.values()) {
    const d = away(c, p);
    if (c.base) { c.base.visible = d < range; if (d > range + 700) { drop(c.base); drop(c.trim); c.base = c.trim = null; city.version++; } }
    if (c.trim) { c.trim.visible = d < detail; if (d > detail + 500) { drop(c.trim); c.trim = null; } }
  }
  // these outlines replace the older, sparser buildings that shipped with the game
  if (shown && ++hidden % 8 === 1) scene.traverse(o => { if (o.userData.bld) o.visible = false; });
}

// ---------- choosing where the outlines come from ----------
async function open(name, url, backup) {
  const pm = new PMTiles(url);
  const h = await pm.getHeader();
  return { name, pm, zoom: h.maxZoom, backup };
}
function fallBack() {
  for (const t of tiles.values()) for (const c of t.chunks.values()) { drop(c.base); drop(c.trim); }
  tiles.clear(); job = null; source = null; stats.errors = 0;
  open('VIDA', VIDA).then(s => { source = s; }).catch(e => console.warn('buildings unavailable', e.message));
}
async function choose() {
  if (window.FLYX_BUILDINGS_URL) return open('custom', window.FLYX_BUILDINGS_URL);
  try {
    const r = await fetch(STAC);
    if (!r.ok) throw new Error('catalog ' + r.status);
    const release = (await r.json()).latest; // Overture only keeps its newest releases
    if (!/^\d{4}-\d\d-\d\d\.\d+$/.test(release)) throw new Error('no release listed');
    return await open('Overture ' + release, `https://tiles.overturemaps.org/${release}/buildings.pmtiles`, true);
  } catch (e) {
    console.warn('overture', e.message);
    return open('VIDA', VIDA);
  }
}

export function initCity(sc, low, tint) {
  scene = sc; lowq = low;
  range = low ? 1500 : 3000; detail = low ? 420 : 850;
  prepare(tint);
  choose().then(s => { source = s; }).catch(e => console.warn('buildings unavailable', e.message));
}

export function cityStatus() {
  let count = 0, drawn = 0, pending = 0, known = 0;
  for (const t of tiles.values()) {
    if (t.state === 'loading' || t.state === 'parsing') pending++;
    for (const c of t.chunks.values()) {
      count += c.recs.length;
      if (c.base) drawn += c.recs.length;
      for (const r of c.recs) if (r.real) known++;
    }
  }
  return { source: source?.name || null, tiles: tiles.size, pending, buildings: count, drawn, known, errors: stats.errors };
}
