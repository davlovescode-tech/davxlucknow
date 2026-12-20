// FLYX Lucknow - FIND MY HOUSE: real OSM buildings + streets around any Lucknow address.
// Baked tiles (js/lko) stream in around the aircraft / target; live Overpass fills gaps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG, S, geo, bus, clamp, distTo, bearingTo } from './g.js';
import { click } from './audio.js';

const G = geo, V = THREE.Vector3;
const TILE_BASE = 'js/lko/';
const Q = 2; // bake quantization step (m)
const CLS_W = [34, 30, 26, 22, 18, 12, 12, 9, 7, 20, 20, 18, 16, 14];
const CLS_COL = [0x454a51, 0x40454b, 0x3c4046, 0x383c41, 0x36393e, 0x313438, 0x303337, 0x2f3134, 0x2c2e31, 0x40454b, 0x40454b, 0x3c4046, 0x383c41, 0x36393e];
// building class palette (index from bake): house hut residential apartments retail commercial industrial school hospital hotel worship public station parking other
const BCOL = [0xd8cdb8, 0xb8a894, 0xcfc3ae, 0xc6b49c, 0xd2b8a0, 0xb8bfc6, 0xa8a49c, 0xd0c0a8, 0xc2c8cc, 0xcabb9e, 0xd8c8a8, 0xb0aab8, 0xc4b4a4, 0x9aa0a6, 0xc4bca8];

let scene = null, man = null, manP = null;
let loaded = new Map(), pending = new Set(), buildQ = [];
let beacon = null, beaconGlow = null, beaconRing = null, labelSpr = null;
let hiMesh = null, hiEdge = null;
let target = null; // {lat, lon, x, z, name}
let streamT = 0, t0 = performance.now();
let liveFetching = false;

// ---------- UI ----------
let ov = null, inp = null, stat = null, btnFind = null, btnTp = null;
function uiOpen() { ov.style.display = 'flex'; inp.focus(); }
function uiClose() { ov.style.display = 'none'; }
function setStatus(s, bad) { stat.textContent = s; stat.style.color = bad ? '#ff9a7a' : '#bfe3ff'; }
function toast(s) { bus.emit('toast', s); }

function injectUI() {
  const st = document.createElement('style');
  st.textContent = `
  .fhOv{position:fixed;inset:0;background:rgba(4,8,14,.55);display:none;align-items:center;justify-content:center;z-index:400;backdrop-filter:blur(3px)}
  .fhBox{width:min(480px,92vw);background:linear-gradient(160deg,#0d1520,#0a1018);border:1px solid #2b3f55;border-radius:14px;padding:22px;box-shadow:0 18px 60px rgba(0,0,0,.6);font-family:'Segoe UI',system-ui,sans-serif;color:#dfeaf5}
  .fhT{font-size:19px;font-weight:700;letter-spacing:.06em;color:#fff;margin-bottom:4px}
  .fhS{font-size:12px;color:#8fa8bf;line-height:1.5;margin-bottom:14px}
  .fhRow{display:flex;gap:8px}
  .fhIn{flex:1;background:#0a1420;border:1px solid #2b3f55;border-radius:8px;color:#fff;padding:11px 13px;font-size:14px;outline:none}
  .fhIn:focus{border-color:#4a90d9}
  .fhBtn{background:#1c56b0;border:none;color:#fff;border-radius:8px;padding:11px 16px;font-weight:600;font-size:13px;cursor:pointer;letter-spacing:.04em}
  .fhBtn:hover{background:#2565c8}.fhBtn:disabled{opacity:.45;cursor:default}
  .fhBtn.ghost{background:#16222f;border:1px solid #2b3f55;color:#b9cadd}
  .fhBtn.go{background:#1e8a4a}.fhBtn.go:hover{background:#25a558}
  .fhStat{margin-top:13px;font-size:13px;min-height:34px;line-height:1.45;color:#bfe3ff}
  .fhEx{margin-top:10px;font-size:11px;color:#5f7890;line-height:1.6}
  .fhX{position:absolute;top:10px;right:14px;background:none;border:none;color:#7f97ad;font-size:22px;cursor:pointer}`;
  document.head.appendChild(st);
  ov = document.createElement('div');
  ov.className = 'fhOv';
  ov.innerHTML = `
  <div class="fhBox" style="position:relative">
    <button class="fhX" title="close">&times;</button>
    <div class="fhT">FIND MY HOUSE</div>
    <div class="fhS">Type your address, colony or landmark anywhere in Lucknow &mdash; the sim loads the
      <b>real buildings and streets</b> from OpenStreetMap at that exact spot and marks it with a beacon.</div>
    <div class="fhRow">
      <input class="fhIn" id="fhIn" placeholder="e.g. Vibhuti Khand, Gomti Nagar" spellcheck="false"/>
      <button class="fhBtn" id="fhGo">FIND</button>
    </div>
    <div class="fhRow" style="margin-top:9px">
      <button class="fhBtn go" id="fhTp" style="flex:1">TELEPORT OVER HOUSE</button>
      <button class="fhBtn ghost" id="fhClr">CLEAR</button>
    </div>
    <div class="fhStat" id="fhStat">Enter a place &mdash; or paste coordinates like <b>26.8500, 81.0080</b></div>
    <div class="fhEx">Tip: street, colony + city works best ("Ratan Khand, Shail Khand, Lucknow"). Older parts of the city may have fewer mapped buildings &mdash; the beacon still marks the exact location.<br/>Buildings &amp; streets &copy; OpenStreetMap contributors (ODbL).</div>
  </div>`;
  document.body.appendChild(ov);
  inp = ov.querySelector('#fhIn');
  stat = ov.querySelector('#fhStat');
  ov.querySelector('.fhX').onclick = () => { clickSfx(); uiClose(); };
  ov.onclick = e => { if (e.target === ov) uiClose(); };
  btnFind = ov.querySelector('#fhGo'); btnTp = ov.querySelector('#fhTp');
  btnFind.onclick = () => { clickSfx(); doFind(); };
  btnTp.onclick = () => { clickSfx(); doTeleport(); };
  ov.querySelector('#fhClr').onclick = () => { clickSfx(); clearTarget(); setStatus('Cleared.'); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') doFind(); });

  // menu + dock entry points
  const mb = document.createElement('button');
  mb.className = 'mini'; mb.textContent = 'FIND MY HOUSE';
  mb.style.cssText = 'display:block;width:100%;margin-top:10px;background:#1c56b0;border:none;color:#fff;padding:12px;border-radius:9px;font-weight:700;font-size:14px;letter-spacing:.05em;cursor:pointer';
  mb.onclick = () => { clickSfx(); uiOpen(); };
  const menu = document.getElementById('menu');
  if (menu) {
    const host = menu.querySelector('#helpBtn');
    if (host) host.parentElement.insertBefore(mb, host.parentElement.lastElementChild ? null : null);
    if (host && host.parentElement) host.parentElement.insertBefore(mb, host.nextSibling);
    else menu.appendChild(mb);
    mb.style.width = 'calc(100% - 0px)';
  }
  const dock = document.getElementById('dock');
  if (dock) {
    const db = document.createElement('button');
    db.className = 'dbtn'; db.textContent = 'HOUSE';
    db.title = 'Find a house / address in Lucknow';
    db.onclick = () => { clickSfx(); uiOpen(); };
    dock.appendChild(db);
  }
}
function clickSfx() { try { import('./audio.js').then(m => m.click && m.click()); } catch (e) {} }

// ---------- manifest & tiles ----------
function loadManifest() {
  if (man) return Promise.resolve(man);
  if (!manP) manP = fetch(TILE_BASE + 'man.json').then(r => r.json()).then(m => { man = m; return m; })
    .catch(() => { man = { lat0: 0, lon0: 0, nr: 0, nc: 0, slat: 1, slon: 1, tiles: [] }; return man; });
  return manP;
}
function tileRC(lat, lon) {
  if (!man || !man.nr) return null;
  const r = Math.floor((lat - man.lat0) / man.slat), c = Math.floor((lon - man.lon0) / man.slon);
  if (r < 0 || c < 0 || r >= man.nr || c >= man.nc) return null;
  return { r, c };
}
function tileInfo(r, c) { return man && man.tiles.find(t => t.r === r && t.c === c); }

// ---------- geometry build ----------
function decode(pts, ox, oz) {
  const out = []; let ax = 0, az = 0;
  for (let i = 0; i < pts.length; i += 2) {
    ax += pts[i] * Q; az += pts[i + 1] * Q;
    out.push(new THREE.Vector2(ox + ax, -(oz + az)));
  }
  return out;
}
function bldGeo(pts, h, color) {
  const sh = new THREE.Shape(pts);
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, steps: 1 });
  g.rotateX(-Math.PI / 2);
  const n = g.attributes.position.count;
  const cols = new Float32Array(n * 3);
  const cWall = new THREE.Color(color), cRoof = cWall.clone().multiplyScalar(0.52).lerp(new THREE.Color(0x6d6d72), 0.5);
  const nor = g.attributes.normal.array, pos = g.attributes.position.array;
  for (let i = 0; i < n; i++) {
    const roof = nor[i * 3 + 1] > 0.55;
    const c = roof ? cRoof : cWall;
    const j = 0.94 + ((i * 2654435761) % 100) / 100 * 0.12;
    cols[i * 3] = c.r * j; cols[i * 3 + 1] = c.g * j; cols[i * 3 + 2] = c.b * j;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}
// road ribbon (x, z world), width w, height y -> BufferGeometry
function roadGeo(pts, w, y) {
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
    const px = -dz / L * w / 2, pz = dx / L * w / 2;
    pos.push(pts[i].x + px, y, pts[i].z + pz);
    pos.push(pts[i].x - px, y, pts[i].z - pz);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function buildTileData(data, tag) {
  const [s, w] = data.o;
  const { x: ox, z: oz } = G(s, w);
  const wallGeos = [], roadGeos = [], roadCols = [];
  const nb = data.b.length;
  for (let i = 0; i < nb; i++) {
    const pts = decode(data.b[i], ox, oz);
    const h = data.h[i];
    const ci = Math.min(data.c[i], BCOL.length - 1);
    const col = new THREE.Color(BCOL[ci]);
    const jit = 0.9 + ((i * 40503) % 50) / 50 * 0.22;
    col.multiplyScalar(jit);
    try { wallGeos.push(bldGeo(pts, h, col)); } catch (e) { /* malformed ring */ }
  }
  let gB = null;
  if (wallGeos.length) {
    gB = mergeGeometries(wallGeos, false);
    wallGeos.forEach(g => g.dispose());
  }
  for (const [ci, enc] of data.r) {
    const pts = decode(enc, ox, oz);
    const p2 = pts.map(p => ({ x: p.x, z: -p.y }));
    roadGeos.push(roadGeo(p2, CLS_W[Math.min(ci, CLS_W.length - 1)], 0.16));
    roadCols.push(new THREE.Color(CLS_COL[Math.min(ci, CLS_COL.length - 1)]));
  }
  let gR = null;
  if (roadGeos.length) {
    const n = roadGeos.reduce((a, g) => a + g.attributes.position.count, 0);
    const cols = new Float32Array(n * 3); let off = 0;
    roadGeos.forEach((g, i) => {
      const c = roadCols[i], cnt = g.attributes.position.count;
      for (let k = 0; k < cnt; k++) { cols[(off + k) * 3] = c.r; cols[(off + k) * 3 + 1] = c.g; cols[(off + k) * 3 + 2] = c.b; }
      off += cnt;
    });
    gR = mergeGeometries(roadGeos, false);
    roadGeos.forEach(g => g.dispose());
    gR.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  const grp = new THREE.Group();
  if (gB) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.05, envMapIntensity: 0.35 });
    const m = new THREE.Mesh(gB, mat);
    m.castShadow = true; m.receiveShadow = true; m.userData.tile = tag; m.userData.bld = true;
    grp.add(m);
  }
  if (gR) {
    const rmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.0 });
    const m = new THREE.Mesh(gR, rmat);
    m.receiveShadow = true; m.userData.tile = tag;
    grp.add(m);
  }
  grp.userData.counts = { b: nb, r: data.r.length };
  return grp;
}

function mountTile(strKey, grp) {
  scene.add(grp);
  loaded.set(strKey, grp);
  const [kr, kc] = strKey.split('_').map(Number);
  const info = tileInfo(kr, kc);
  const s = info.s, w = man.lon0 + kc * man.slon;
  const n = s + man.slat, e = w + man.slon;
  const a = G(s, w), b = G(n, e);
  const rect = { x0: Math.min(a.x, b.x), z0: Math.min(a.z, b.z), x1: Math.max(a.x, b.x), z1: Math.max(a.z, b.z), rich: info.nb >= 40 };
  if (rect.rich) {
    const W = window.FLYX && window.FLYX.world();
    if (W && W.realCover) W.realCover([rect]);
  }
}
// tile files ship gzip-compressed: binary .gz when available, or base64-wrapped .b64 text
function fetchTileJSON(url) {
  const viaGz = () => fetch(url + '.gz').then(rs => {
    if (!rs.ok) throw new Error('tile ' + rs.status);
    return new Response(rs.body.pipeThrough(new DecompressionStream('gzip'))).json();
  });
  const viaB64 = () => fetch(url + '.b64').then(rs => {
    if (!rs.ok) throw new Error('tile ' + rs.status);
    return rs.text();
  }).then(txt => {
    const bin = atob(txt.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  });
  if (window.DecompressionStream) return viaGz().catch(viaB64);
  return viaB64();
}
function ensureTile(r, c) {
  const key = r + '_' + c;
  if (loaded.has(key) || pending.has(key)) return;
  const info = tileInfo(r, c);
  if (!info) return;
  pending.add(key);
  fetchTileJSON(TILE_BASE + 't_' + key + '.json').then(data => {
    pending.delete(key);
    buildQ.push({ key: { r, c }, data });
  }).catch(() => { pending.delete(key); });
}
function ensureAround(lat, lon, ring) {
  const t = tileRC(lat, lon);
  if (!t) return false;
  for (let dr = -ring; dr <= ring; dr++) for (let dc = -ring; dc <= ring; dc++) ensureTile(t.r + dr, t.c + dc);
  return true;
}
function pumpBuildQueue() {
  if (!buildQ.length) return;
  const { key, data } = buildQ.shift();
  const grp = buildTileData(data, key.r + '_' + key.c);
  mountTile(key.r + '_' + key.c, grp);
  return grp;
}

// ---------- live Overpass fallback (browser-side, CORS-enabled) ----------
async function liveFetch(lat, lon) {
  const R = 600;
  const q = `[out:json][timeout:25];(way["building"](around:${R},${lat},${lon});way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)$"](around:${R},${lat},${lon}););out geom qt;`;
  const eps = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass-api.de/api/interpreter'];
  for (const ep of eps) {
    try {
      const r = await fetch(ep, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (!r.ok) continue;
      const d = await r.json();
      const els = d.elements || [];
      const data = { o: [lat, lon], b: [], h: [], c: [], r: [] };
      const { x: ox, z: oz } = G(lat, lon);
      const projp = p => ({ x: (p.lon - CFG.ORIGIN.lon) * CFG.MLON, z: -(p.lat - CFG.ORIGIN.lat) * CFG.MLAT });
      for (const el of els) {
        const geo = el.geometry; if (!geo || geo.length < 2) continue;
        const tags = el.tags || {};
        const pts = geo.map(projp);
        if (tags.building) {
          if (pts.length < 4) continue;
          let h = parseFloat(tags.height) || (parseFloat(tags['building:levels']) * 3.1 + 0.8) ||
            ({ house: 3.4, apartments: 11.5, hut: 2.4, retail: 5.5, commercial: 8.5, office: 13, school: 6.5 }[tags.building] || 5.5);
          h = clamp(h, 2.2, 58);
          // encode like bake: delta of quantized local coords relative to (lat,lon) origin
          let ax = 0, az = 0; const enc = [];
          for (const p of pts) { const qx = Math.round((p.x - ox) / Q), qz = Math.round((p.z - oz) / Q); enc.push(qx - ax, qz - az); ax = qx; az = qz; }
          data.b.push(enc); data.h.push(Math.round(h * 2) / 2); data.c.push(14);
        } else if (tags.highway) {
          if (pts.length < 2) continue;
          let ax = 0, az = 0; const enc = [];
          for (const p of pts) { const qx = Math.round((p.x - ox) / Q), qz = Math.round((p.z - oz) / Q); enc.push(qx - ax, qz - az); ax = qx; az = qz; }
          data.r.push([7, enc]); // residential width
        }
      }
      return els.length ? data : null;
    } catch (e) { /* next endpoint */ }
  }
  return null;
}

// ---------- beacon & highlight ----------
function makeLabel(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(8,16,26,0.82)'; x.beginPath(); x.roundRect(6, 24, 500, 78, 18); x.fill();
  x.strokeStyle = '#4a90d9'; x.lineWidth = 3; x.stroke();
  x.fillStyle = '#fff'; x.font = 'bold 44px Segoe UI, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  sp.scale.set(88, 22, 1); sp.renderOrder = 999;
  return sp;
}
function setBeacon(lat, lon) {
  clearBeacon();
  const { x, z } = G(lat, lon);
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const pil = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, 300, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x66aaff, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  pil.position.y = 150;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xaad8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  tip.position.y = 300;
  beaconGlow = tip;
  const ring = new THREE.Mesh(new THREE.RingGeometry(9, 13, 36),
    new THREE.MeshBasicMaterial({ color: 0x66aaff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.5;
  beaconRing = ring;
  const lab = makeLabel('YOUR HOUSE'); lab.position.set(0, 315, 0); lab.scale.set(52, 13, 1); labelSpr = lab;
  g.add(pil, tip, ring, lab);
  scene.add(g);
  beacon = g;
}
function clearBeacon() {
  if (beacon) { scene.remove(beacon); beacon.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); beacon = null; }
  clearHighlight();
}
function clearTarget() {
  target = null; clearBeacon();
}
function highlightNearest() {
  if (!target || !loaded.size) return;
  let best = null, bd = 300 * 300;
  for (const grp of loaded.values()) {
    const bm = grp.children.find(c => c.userData.bld);
    if (!bm) continue;
    const g = bm.geometry, pos = g.attributes.position, nor = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      if (nor[i * 3 + 1] < 0.55) continue; // roof verts only
      const dx = pos.array[i * 3] - target.x, dz = pos.array[i * 3 + 2] - target.z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = { x: pos.array[i * 3], z: pos.array[i * 3 + 2], y: pos.array[i * 3 + 1] }; }
    }
  }
  if (!best) return;
  clearHighlight();
  hiEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(26, best.y * 2 + 5, 26)),
    new THREE.LineBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.95 }));
  hiEdge.position.set(best.x, best.y, best.z);
  scene.add(hiEdge);
}
function clearHighlight() {
  if (hiEdge) { scene.remove(hiEdge); hiEdge.geometry.dispose(); hiEdge.material.dispose(); hiEdge = null; }
}

// ---------- find flow ----------
async function doFind() {
  const q = inp.value.trim();
  if (!q) { setStatus('Type an address or coordinates first.', true); return; }
  btnFind.disabled = true;
  try {
    await loadManifest();
    let lat = null, lon = null, name = q;    const mC = q.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
    if (mC) {
      lat = parseFloat(mC[1]); lon = parseFloat(mC[2]);
      name = lat.toFixed(4) + ', ' + lon.toFixed(4);
      if (lat < 26.3 || lat > 27.4 || lon < 80.3 || lon > 81.4) { setStatus('Those coordinates are outside Lucknow (26.6-27.1 N, 80.7-81.1 E).', true); return; }
    } else {
      setStatus('Searching address...');
      const vb = '80.50,26.55,81.20,27.20';
      const u = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&viewbox=${vb}&bounded=1&format=jsonv2&limit=1`;
      const r = await fetch(u, { headers: { 'Accept-Language': 'en' } });
      const d = await r.json();
      if (!d.length) { setStatus('Address not found in Lucknow. Try adding ", Lucknow" or paste coordinates (e.g. 26.8500, 81.0080).', true); return; }
      lat = parseFloat(d[0].lat); lon = parseFloat(d[0].lon);
      name = d[0].display_name.split(',').slice(0, 3).join(', ');
    }
    target = { lat, lon, name, ...G(lat, lon) };
    setBeacon(lat, lon);
    setStatus('Loading real buildings around ' + name + ' ...');
    const inGrid = ensureAround(lat, lon, 1);
    // wait for queued builds
    await new Promise(res => { const iv = setInterval(() => { if (!buildQ.length && !pending.size) { clearInterval(iv); res(); } }, 150); setTimeout(res, 9000); });
    let nb = 0;
    for (const grp of loaded.values()) nb += grp.userData.counts.b;
    if (!inGrid || nb === 0) {
      setStatus('Not in baked tiles - fetching live from OpenStreetMap...');
      liveFetching = true;
      const data = await liveFetch(lat, lon);
      liveFetching = false;
      if (data && data.b.length) {
        const grp = buildTileData(data, 'live');
        grp.userData.counts = { b: data.b.length, r: data.r.length };
        scene.add(grp); loaded.set('live_' + lat.toFixed(4) + lon.toFixed(4), grp);
        nb = data.b.length;
      }
    }
    highlightNearest();
    if (nb > 0) {
      setStatus(`Built ${nb}+ real buildings & streets around ${name}. Beacon is up - TELEPORT OVER HOUSE to fly to it.`);
      toast(`House marked: ${name} - look for the blue beacon`);
    } else {
      setStatus(`Beacon placed at the exact location of ${name}. Buildings not mapped here yet - the beacon pillar is 300 m tall, visible from far.`);
    }
    btnTp.disabled = false;
  } catch (e) {
    setStatus('Error: ' + e.message, true);
  } finally { btnFind.disabled = false; }
}
function doTeleport() {
  if (!target) { setStatus('Find a house first.', true); return; }
  if (S.mode !== 'fly' || S.crashed) { setStatus('Start a flight first, then teleport.', true); return; }
  S.p.set(target.x + 220, 300, target.z + 220);
  S.hdg = bearingTo(S.p.x, S.p.z, target.x, target.z);
  S.v = 105; S.vs = 0; S.pitch = 0; S.roll = 0;
  S.ctl.thr = 0.68; S.ctl.roll = 0; S.ctl.pitch = 0; S.onGround = false;
  S.cam.dist = 160; S.cam.pitch = 0.45; S.view = 'chase';
  uiClose();
  toast(`Flying over ${target.name} - your house is under the beacon`);
}

// ---------- per-frame ----------
function updateFinder(dt, pos) {
  if (beacon) {
    const t = (performance.now() - t0) / 1000;
    if (beaconGlow) beaconGlow.scale.setScalar(1 + Math.sin(t * 2.4) * 0.25);
    if (beaconRing) { const s = 1 + Math.sin(t * 2.4) * 0.3; beaconRing.scale.set(s, s, 1); }
  }
  streamT += dt;
  if (streamT > 2 && S.mode === 'fly' && !S.crashed) {
    streamT = 0;
    const lat = 26.7606 - S.p.z / CFG.MLAT, lon = 80.8893 + S.p.x / CFG.MLON;
    ensureAround(lat, lon, 0);
    // preload neighbors when close to a tile edge
    const t = tileRC(lat, lon);
    if (t && man) {
      const a = G(man.lat0 + t.r * man.slat, man.lon0 + t.c * man.slon);
      if (Math.abs(S.p.x - a.x) < 900) ensureTile(t.r, t.c - 1);
      if (Math.abs(S.p.z - a.z) < 900) ensureTile(t.r - 1, t.c);
      if (Math.abs(S.p.x - (a.x + man.slon * CFG.MLON)) < 900) ensureTile(t.r, t.c + 1);
      if (Math.abs(S.p.z - (a.z + man.slat * CFG.MLAT)) < 900) ensureTile(t.r + 1, t.c);
    }
  }
  pumpBuildQueue();
}

export function initFinder(sc) {
  scene = sc;
  injectUI();
  loadManifest();
}
export function status() {
  return {
    tiles: [...loaded.keys()],
    target: target ? { lat: target.lat, lon: target.lon, name: target.name } : null,
    beacon: !!beacon,
    buildings: [...loaded.values()].reduce((a, g) => a + (g.userData.counts ? g.userData.counts.b : 0), 0),
    roads: [...loaded.values()].reduce((a, g) => a + (g.userData.counts ? g.userData.counts.r : 0), 0),
    statText: stat ? stat.textContent : '',
  };
}
export { updateFinder, doFind, doTeleport, uiOpen as openFinder, ensureAround };
