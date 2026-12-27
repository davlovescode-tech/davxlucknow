// FlyDav Lucknow - the city chart: full-screen map with tap-to-jump, and the heading-up mini map
import { CFG, S, DATA, WAYPTS, clamp, rad, bus, geo } from './g.js';
import { slippy } from './live.js';
import { icon } from './icons.js';
import { activeMission, objective } from './missions.js';
import { click } from './audio.js';

const INK = { land: '#0e1433', water: '#1f4d77', rail: '#5d6288', field: '#1b2250', runway: '#c9ccd8', label: '#c9c6ba', faint: 'rgba(201,198,186,0.45)', zari: '#e8b75a', teal: '#2fb7a8' };
const roads = [];
let real = false;

function addRoads(list) {
  for (const { cls, pts } of list) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const rank = cls > 8 ? 2 : cls;
    roads.push({ rank, pts, x0, z0, x1, z1 });
  }
}
const fallback = () => DATA.roads.map(r => ({ cls: r.maj ? 2 : 4, pts: r.pts }));
bus.on('realRoads', list => {
  if (!real) { real = true; roads.length = 0; atlas = null; }
  addRoads(list);
  if (atlas) drawRoads(atlasCtx, atlasX, atlasZ, list.map(l => ({ rank: l.cls > 8 ? 2 : l.cls, pts: l.pts })), ATLAS.mpp);
  dirty = true;
});

// ---------- shared drawing ----------
const roadStyle = rank => rank <= 1 ? ['#e8b75a', 24] : rank <= 3 ? ['#b8935f', 17] : rank === 4 ? ['#7d7f9e', 12] : ['#4b527a', 8];
function path(c, X, Z, pts) { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(p.x), Z(p.z)) : c.moveTo(X(p.x), Z(p.z))); }
function drawRoads(c, X, Z, list, mpp, thin = 1) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const r of list) {
    const [colour, width] = roadStyle(r.rank);
    c.strokeStyle = colour; c.lineWidth = Math.max(0.7, width / mpp * thin);
    path(c, X, Z, r.pts); c.stroke();
  }
}
function drawLand(c, X, Z, mpp) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.fillStyle = 'rgba(52, 62, 122, 0.22)';
  for (const cl of DATA.clusters) { c.beginPath(); c.arc(X(cl.x), Z(cl.z), cl.r / mpp, 0, 7); c.fill(); }
  c.strokeStyle = INK.water; c.lineWidth = Math.max(2.5, 90 / mpp); path(c, X, Z, DATA.river); c.stroke();
  c.fillStyle = INK.water;
  for (const l of DATA.lakes) { c.beginPath(); c.ellipse(X(l.x), Z(l.z), l.rx / mpp, l.ry / mpp, 0, 0, 7); c.fill(); }
  c.setLineDash([7, 5]); c.strokeStyle = INK.rail; c.lineWidth = 1.6;
  for (const r of DATA.rail) { path(c, X, Z, r); c.stroke(); }
  c.setLineDash([]);
  c.fillStyle = '#232a55'; c.fillRect(X(-1900), Z(-420), 3800 / mpp, 2100 / mpp);
  c.fillStyle = INK.runway; c.fillRect(X(CFG.RWY.x0), Z(-CFG.RWY.w / 2), (CFG.RWY.x1 - CFG.RWY.x0) / mpp, Math.max(2.5, CFG.RWY.w / mpp));
}

// ---------- mini map: drawn from one big pre-rendered sheet ----------
const ATLAS = { x0: -14000, z0: -21000, w: 34000, h: 29000, mpp: 10 };
let atlas = null, atlasCtx = null;
const atlasX = x => (x - ATLAS.x0) / ATLAS.mpp, atlasZ = z => (z - ATLAS.z0) / ATLAS.mpp;
function buildAtlas() {
  atlas = document.createElement('canvas');
  atlas.width = ATLAS.w / ATLAS.mpp; atlas.height = ATLAS.h / ATLAS.mpp;
  atlasCtx = atlas.getContext('2d');
  atlasCtx.fillStyle = INK.land; atlasCtx.fillRect(0, 0, atlas.width, atlas.height);
  drawLand(atlasCtx, atlasX, atlasZ, ATLAS.mpp);
  drawRoads(atlasCtx, atlasX, atlasZ, roads.length ? roads : fallback().map(r => ({ rank: r.cls, pts: r.pts })), ATLAS.mpp);
}
export function drawMini(canvas) {
  if (!atlas) buildAtlas();
  const size = canvas.clientWidth; if (!size) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr);
  const c = canvas.getContext('2d'), mid = size / 2;
  const span = clamp(1800 + S.v * 16 + S.p.y * 1.4, 1800, 6500); // metres from centre to edge
  const k = mid / (span / ATLAS.mpp);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, size, size);
  c.save();
  c.beginPath(); c.arc(mid, mid, mid - 1, 0, 7); c.clip();
  c.fillStyle = INK.land; c.fillRect(0, 0, size, size);
  c.translate(mid, mid); c.rotate(-rad(S.hdg)); c.scale(k, k);
  c.drawImage(atlas, -atlasX(S.p.x), -atlasZ(S.p.z));
  const o = objective();
  if (o) {
    // keep the target on the rim when it is out of range
    let dx = atlasX(o.x) - atlasX(S.p.x), dz = atlasZ(o.z) - atlasZ(S.p.z);
    const max = (mid - 9) / k, d = Math.hypot(dx, dz);
    if (d > max) { dx *= max / d; dz *= max / d; }
    c.fillStyle = INK.zari; c.beginPath(); c.arc(dx, dz, 6 / k, 0, 7); c.fill();
  }
  c.restore();
  // own aircraft points up, north swings round the rim
  c.fillStyle = INK.teal; c.strokeStyle = '#06121a'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(mid, mid - 9); c.lineTo(mid + 6.5, mid + 8); c.lineTo(mid, mid + 4); c.lineTo(mid - 6.5, mid + 8); c.closePath(); c.fill(); c.stroke();
  const n = -rad(S.hdg);
  c.fillStyle = '#f4f1e8'; c.font = '700 13px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('N', mid + Math.sin(n) * (mid - 11), mid - Math.cos(n) * (mid - 11));
}

// ---------- full map ----------
let root = null, base = null, top = null, jumpBtn = null, hint = null;
let open = false, mpp = 9, cx = 0, cz = 0, dirty = true, pick = null;
export const mapIsOpen = () => open;

function build() {
  root = document.createElement('div'); root.id = 'mapWrap'; root.hidden = true;
  root.innerHTML = `
    <canvas class="mapBase"></canvas><canvas class="mapTop"></canvas>
    <div class="mapHead"><div><b>Lucknow</b><span class="mapCredit">Imagery © Esri, Maxar, Earthstar Geographics. Streets © OpenStreetMap contributors</span></div>
      <button class="iconBtn" data-a="close" aria-label="Close map">${icon('x')}</button></div>
    <div class="mapFoot">
      <span class="mapHint">Tap the map to pick a spot.</span>
      <button class="btn primary" data-a="jump" hidden>${icon('navigation')} Fly there</button>
      <div class="mapZoom"><button class="iconBtn" data-a="out" aria-label="Zoom out">${icon('minus')}</button>
        <button class="iconBtn" data-a="in" aria-label="Zoom in">${icon('plus')}</button>
        <button class="iconBtn" data-a="me" aria-label="Centre on my aircraft">${icon('locate-fixed')}</button></div>
    </div>`;
  document.body.appendChild(root);
  base = root.querySelector('.mapBase'); top = root.querySelector('.mapTop');
  jumpBtn = root.querySelector('[data-a="jump"]'); hint = root.querySelector('.mapHint');
  root.querySelector('[data-a="close"]').onclick = () => toggleMap(false);
  root.querySelector('[data-a="in"]').onclick = () => zoom(0.7);
  root.querySelector('[data-a="out"]').onclick = () => zoom(1.43);
  root.querySelector('[data-a="me"]').onclick = () => { cx = S.p.x; cz = S.p.z; dirty = true; };
  jumpBtn.onclick = () => { if (!pick) return; bus.emit('jump', pick); click(); toggleMap(false); };

  const pts = new Map();
  let moved = 0, gap = 0;
  top.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; gap = 0; top.setPointerCapture(e.pointerId); });
  top.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    const [px, py] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) zoom(gap / Math.max(d, 1), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      gap = d; moved = 99;
    } else {
      cx -= (e.clientX - px) * mpp; cz -= (e.clientY - py) * mpp;
      moved += Math.abs(e.clientX - px) + Math.abs(e.clientY - py); dirty = true;
    }
  });
  const up = e => {
    if (!pts.delete(e.pointerId)) return;
    gap = 0;
    if (e.type === 'pointerup' && !pts.size && moved < 7) choose(e.clientX, e.clientY);
  };
  top.addEventListener('pointerup', up); top.addEventListener('pointercancel', up);
  top.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.22 : 0.82, e.clientX, e.clientY); }, { passive: false });
  addEventListener('resize', () => { dirty = true; });
}
function zoom(f, sx = innerWidth / 2, sy = innerHeight / 2) {
  const next = clamp(mpp * f, 1.2, 70), dx = sx - innerWidth / 2, dy = sy - innerHeight / 2;
  cx += dx * (mpp - next); cz += dy * (mpp - next); mpp = next; dirty = true;
}
function choose(sx, sy) {
  if (activeMission()) { hint.textContent = 'Jumping is off during a mission.'; return; }
  pick = { x: cx + (sx - innerWidth / 2) * mpp, z: cz + (sy - innerHeight / 2) * mpp };
  let near = null, bd = 1500;
  for (const p of DATA.pois) { const d = Math.hypot(p.x - pick.x, p.z - pick.z); if (d < bd) { bd = d; near = p.n; } }
  hint.textContent = near ? `Near ${near}` : 'Spot picked';
  jumpBtn.hidden = false; click();
}

export function toggleMap(force) {
  const want = force ?? !open;
  if (want === open || (want && S.mode !== 'fly')) return;
  if (!root) build();
  open = want; root.hidden = !open;
  if (open) { cx = S.p.x; cz = S.p.z; pick = null; jumpBtn.hidden = true; hint.textContent = 'Tap the map to pick a spot.'; dirty = true; }
}

const fit = canvas => {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  return c;
};
// satellite photos under the streets, filled in as they arrive
const photos = new Map();
function drawPhotos(c, X, Z, w, h) {
  const zm = clamp(Math.round(Math.log2(139700 / mpp)), 10, 17); // metres per pixel at Lucknow's latitude
  const tx = sx => Math.floor(slippy.lon2x(CFG.ORIGIN.lon + (cx + (sx - w / 2) * mpp) / CFG.MLON, zm));
  const ty = sy => Math.floor(slippy.lat2y(CFG.ORIGIN.lat - (cz + (sy - h / 2) * mpp) / CFG.MLAT, zm));
  let drawn = false;
  for (let x = tx(0); x <= tx(w); x++) for (let y = ty(0); y <= ty(h); y++) {
    const key = `${zm}/${x}/${y}`;
    let img = photos.get(key);
    if (!img) {
      img = new Image(); img.onload = () => { dirty = true; }; img.src = slippy.url(zm, x, y);
      photos.set(key, img);
      if (photos.size > 400) photos.delete(photos.keys().next().value);
    }
    if (!img.complete || !img.naturalWidth) continue;
    const a = geo(slippy.y2lat(y, zm), slippy.x2lon(x, zm)), b = geo(slippy.y2lat(y + 1, zm), slippy.x2lon(x + 1, zm));
    c.drawImage(img, X(a.x), Z(a.z), (b.x - a.x) / mpp + 0.6, (b.z - a.z) / mpp + 0.6);
    drawn = true;
  }
  if (drawn) { c.fillStyle = 'rgba(11, 16, 38, 0.28)'; c.fillRect(0, 0, w, h); } // calmed so names read
  return drawn;
}
function drawBase() {
  const c = fit(base), w = innerWidth, h = innerHeight;
  const X = x => w / 2 + (x - cx) / mpp, Z = z => h / 2 + (z - cz) / mpp;
  c.fillStyle = INK.land; c.fillRect(0, 0, w, h);
  drawLand(c, X, Z, mpp);
  const photo = drawPhotos(c, X, Z, w, h);
  const vx0 = cx - w / 2 * mpp, vx1 = cx + w / 2 * mpp, vz0 = cz - h / 2 * mpp, vz1 = cz + h / 2 * mpp;
  const limit = mpp > 14 ? 3 : mpp > 6 ? 4 : 20;
  const list = (roads.length ? roads : fallback().map(r => ({ rank: r.cls, pts: r.pts, x0: -1e9, z0: -1e9, x1: 1e9, z1: 1e9 })))
    .filter(r => r.rank <= limit && r.x1 > vx0 && r.x0 < vx1 && r.z1 > vz0 && r.z0 < vz1);
  c.globalAlpha = photo ? 0.6 : 1;
  drawRoads(c, X, Z, list, mpp, photo ? 0.7 : 1);
  c.globalAlpha = 1;
  // names, skipping any that would collide
  const boxes = [];
  const label = (text, x, y, colour, font, dot) => {
    if (x < -40 || x > w + 40 || y < 70 || y > h - 80) return;
    c.font = font;
    const tw = c.measureText(text).width, b = [x - tw / 2 - 4, y + 3, x + tw / 2 + 4, y + 19];
    if (dot) { c.fillStyle = dot; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
    if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return;
    boxes.push(b);
    c.textAlign = 'center'; c.textBaseline = 'top';
    c.strokeStyle = 'rgba(8,11,30,0.85)'; c.lineWidth = 3; c.strokeText(text, x, y + 5);
    c.fillStyle = colour; c.fillText(text, x, y + 5);
  };
  for (const p of DATA.pois) {
    if (p.t === 'ct' && mpp > 30) continue;
    label(p.n, X(p.x), Z(p.z), p.t === 'lm' ? INK.zari : INK.label, `${p.t === 'lm' ? 700 : 500} 13px "Barlow", sans-serif`, p.t === 'lm' ? INK.zari : p.t === 'pk' ? '#57b37a' : INK.label);
  }
  if (mpp > 7) for (const cl of DATA.clusters) label(cl.n, X(cl.x), Z(cl.z) - 14, INK.faint, '600 15px "Barlow Condensed", sans-serif');
  label('Runway 09/27', X(0), Z(120), INK.label, '600 13px "Barlow", sans-serif');
}
function drawTop() {
  const c = fit(top), w = innerWidth, h = innerHeight;
  const X = x => w / 2 + (x - cx) / mpp, Z = z => h / 2 + (z - cz) / mpp;
  c.clearRect(0, 0, w, h);
  const o = objective();
  if (o) {
    c.strokeStyle = INK.zari; c.lineWidth = 2; c.setLineDash([3, 6]);
    c.beginPath(); c.moveTo(X(S.p.x), Z(S.p.z)); c.lineTo(X(o.x), Z(o.z)); c.stroke(); c.setLineDash([]);
    c.lineWidth = 3; c.beginPath(); c.arc(X(o.x), Z(o.z), 9, 0, 7); c.stroke();
  }
  c.save(); c.translate(X(S.p.x), Z(S.p.z)); c.rotate(rad(S.hdg));
  c.fillStyle = INK.teal; c.strokeStyle = '#06121a'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, -14); c.lineTo(10, 12); c.lineTo(0, 6); c.lineTo(-10, 12); c.closePath(); c.fill(); c.stroke();
  c.restore();
  if (pick) {
    const x = X(pick.x), y = Z(pick.z);
    c.strokeStyle = '#f4f1e8'; c.lineWidth = 2;
    c.beginPath(); c.arc(x, y, 11, 0, 7); c.moveTo(x - 18, y); c.lineTo(x - 6, y); c.moveTo(x + 6, y); c.lineTo(x + 18, y);
    c.moveTo(x, y - 18); c.lineTo(x, y - 6); c.moveTo(x, y + 6); c.lineTo(x, y + 18); c.stroke();
  }
  // scale bar
  const metres = mpp > 25 ? 5000 : mpp > 8 ? 1000 : mpp > 3 ? 500 : 200, len = metres / mpp;
  c.strokeStyle = '#f4f1e8'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(20, h - 92); c.lineTo(20, h - 86); c.lineTo(20 + len, h - 86); c.lineTo(20 + len, h - 92); c.stroke();
  c.fillStyle = '#f4f1e8'; c.font = '600 12px "Barlow", sans-serif'; c.textAlign = 'left'; c.textBaseline = 'bottom';
  c.fillText(metres >= 1000 ? `${metres / 1000} km` : `${metres} m`, 20, h - 96);
}
export function updateMap() {
  if (!open) return;
  if (S.mode !== 'fly') { toggleMap(false); return; }
  if (dirty) { dirty = false; drawBase(); }
  drawTop();
}
