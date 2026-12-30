// FlyDav Lucknow - the monuments people know the city by, modelled by hand and stood on
// their real spots. When the real outline of one streams in, the model lines itself up with it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geo, rad, clamp } from './g.js';

const TILE = 6; // metres covered by one copy of a surface texture

// ---------- surfaces ----------
function surface(base, { courses = 0, joint = 0, grain = 1, streaks = 0, veins = 0 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  let seed = 1234 + courses * 7 + joint;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600 * grain; i++) {
    g.fillStyle = rnd() < 0.55 ? `rgba(70,48,30,${0.03 + rnd() * 0.07})` : `rgba(255,250,236,${0.04 + rnd() * 0.07})`;
    g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 4, 1 + rnd() * 3);
  }
  for (let i = 0; i < 40 * streaks; i++) {
    g.fillStyle = `rgba(60,44,30,${0.025 + rnd() * 0.05})`;
    g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 6, 30 + rnd() * 110);
  }
  if (courses) {
    g.fillStyle = 'rgba(62,42,28,0.22)';
    for (let y = 0; y < 256; y += courses) {
      g.fillRect(0, y, 256, 1.5);
      if (joint) for (let x = (y / courses % 2) * joint / 2; x < 256; x += joint) g.fillRect(x, y, 1.5, courses);
    }
  }
  for (let i = 0; i < 26 * veins; i++) {
    g.strokeStyle = `rgba(120,118,128,${0.08 + rnd() * 0.12})`; g.lineWidth = 0.6 + rnd();
    g.beginPath(); let x = rnd() * 256, y = rnd() * 256; g.moveTo(x, y);
    for (let k = 0; k < 6; k++) g.lineTo(x += rnd() * 30 - 8, y += rnd() * 26 - 13);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

let M = null;
function materials() {
  if (M) return M;
  const skin = (tex, rough = 0.9) => new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, roughness: rough });
  const flat = (color, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  M = {
    lime: skin(surface('#c9ab7d', { streaks: 1, courses: 21 })),       // old lime plaster
    cream: skin(surface('#ddc795', { streaks: 0.6 })),
    white: skin(surface('#eeeae0', { streaks: 0.5, grain: 0.7 }), 0.8),
    marble: skin(surface('#f3f1ea', { veins: 1, grain: 0.5 }), 0.45),
    brick: skin(surface('#a65a3e', { courses: 9, joint: 24, streaks: 0.6 })),
    lakhauri: skin(surface('#b98a62', { courses: 8, joint: 20, streaks: 1 })),
    stone: skin(surface('#cbb391', { courses: 32, joint: 64, streaks: 0.4 }), 0.8), // Chunar sandstone
    pink: skin(surface('#c79a86', { courses: 43, joint: 86, grain: 0.7 }), 0.75),
    red: skin(surface('#a4473a', { courses: 12, joint: 30, streaks: 0.5 })),
    trim: flat(0xf1e8d2, 0.8),
    ochre: flat(0xc7a46b),
    void: flat(0x34271c, 1),
    green: flat(0x3f7a63, 0.7),
    wood: flat(0x5b3b28, 0.8),
    gold: flat(0xd7a640, 0.28, 0.85),
    bronze: flat(0x8c6a3c, 0.42, 0.8),
    water: flat(0x2f5f68, 0.12, 0.55),
    lawn: flat(0x55803c, 1),
    seatA: flat(0x2f5fa8, 0.8),
    seatB: flat(0xcf7a34, 0.8),
    concrete: flat(0xb9b5ac, 0.9),
    lamp: new THREE.MeshStandardMaterial({ color: 0xdfe4ea, emissive: 0xfff4de, emissiveIntensity: 0, roughness: 0.4 }),
  };
  M.lamp.userData.lamp = true; // floodlights shine on their own after dark
  return M;
}

// ---------- building kit (front of every model is +z) ----------
const V2 = (x, y) => new THREE.Vector2(x, y);
const DOME = [[0.9, 0], [1.02, 0.16], [1.06, 0.36], [1.0, 0.6], [0.84, 0.84], [0.6, 1.02], [0.34, 1.16], [0.14, 1.3], [0.001, 1.46]];
const FINIAL = [[0.001, 0], [0.1, 0], [0.17, 0.08], [0.05, 0.17], [0.12, 0.25], [0.04, 0.33], [0.08, 0.4], [0.02, 0.48], [0.001, 0.8]];
const SPIKE = [[0.22, 0], [0.12, 0.45], [0.19, 0.6], [0.08, 1.15], [0.14, 1.3], [0.001, 1.78]];

function archPath(cx, y0, w, h) {
  const p = new THREE.Path(), half = w / 2, rise = Math.min(h * 0.45, w * 0.62), spring = y0 + h - rise;
  p.moveTo(cx - half, y0); p.lineTo(cx - half, spring);
  p.quadraticCurveTo(cx - half, spring + rise * 0.72, cx, y0 + h);
  p.quadraticCurveTo(cx + half, spring + rise * 0.72, cx + half, spring);
  p.lineTo(cx + half, y0); p.closePath();
  return p;
}

function kit() {
  const bins = new Map();
  const add = (mat, g) => { let a = bins.get(mat); if (!a) bins.set(mat, a = []); a.push(g); };
  const put = (g, x, y, z, ry = 0) => { if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
  const k = {
    add,
    // a block whose foot is at y
    box(mat, w, h, d, x, y, z, ry) { add(mat, put(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), x, y, z, ry)); },
    cyl(mat, top, bottom, h, x, y, z, seg = 8, open = false, ry = seg === 8 ? Math.PI / 8 : 0) {
      add(mat, put(new THREE.CylinderGeometry(top, bottom, h, seg, 1, open).translate(0, h / 2, 0), x, y, z, ry));
    },
    lathe(mat, pts, x, y, z, r, h = r, seg = 12) { add(mat, put(new THREE.LatheGeometry(pts.map(p => V2(p[0] * r, p[1] * h)), seg), x, y, z)); },
    finial(x, y, z, r, mat = M.gold) { k.lathe(mat, FINIAL, x, y, z, r, r, 8); },
    dome(mat, x, y, z, r, { tall = 1, finial = M.gold, collar = M.trim, seg = 14 } = {}) {
      k.cyl(collar, r * 1.04, r * 0.96, r * 0.14, x, y, z, seg);
      k.lathe(mat, DOME, x, y + r * 0.1, z, r, r * tall, seg);
      k.finial(x, y + r * (0.1 + 1.44 * tall), z, r, finial);
    },
    // the little domed kiosk that crowns most Awadhi roofs
    chhatri(x, y, z, r, h, { post = M.trim, cap = M.cream, finial = M.gold } = {}) {
      k.cyl(post, r * 1.04, r * 1.04, r * 0.14, x, y, z, 8);
      for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) / 8 * Math.PI * 2;
        k.box(post, r * 0.14, h, r * 0.14, x + Math.cos(a) * r * 0.82, y, z + Math.sin(a) * r * 0.82, -a);
      }
      k.cyl(post, r * 0.98, r * 0.98, r * 0.16, x, y + h, z, 8);
      k.cyl(post, r * 1.3, r * 1.02, r * 0.12, x, y + h + r * 0.16, z, 8);
      k.dome(cap, x, y + h + r * 0.28, z, r * 0.9, { finial, collar: post, seg: 10 });
    },
    spike(x, y, z, s, mat = M.trim) { k.lathe(mat, SPIKE, x, y, z, s, s, 5); },
    // a row of small pinnacles from one end to the other
    spikes(x0, z0, x1, z1, y, gap, s, mat) {
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / gap));
      for (let i = 0; i <= n; i++) k.spike(x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * i / n, s, mat);
    },
    // parapet wall and pinnacles round a rectangular roof
    crown(mat, w, d, x, y, z, { gap = 2.2, s = 0.8, h = 0.8 } = {}) {
      for (const [sx, sz, lw, ld] of [[0, d / 2, w, 0.35], [0, -d / 2, w, 0.35], [w / 2, 0, 0.35, d], [-w / 2, 0, 0.35, d]]) k.box(mat, lw, h, ld, x + sx, y, z + sz);
      const a = w / 2, b = d / 2;
      for (const [x0, z0, x1, z1] of [[-a, b, a, b], [-a, -b, a, -b], [a, -b, a, b], [-a, -b, -a, b]]) k.spikes(x + x0, z + z0, x + x1, z + z1, y + h, gap, s);
    },
    // a wall with pointed openings in it, its outer face at z = 0 before turning
    arches(mat, w, h, t, list, x, y, z, ry = 0) {
      const shape = new THREE.Shape([V2(-w / 2, 0), V2(w / 2, 0), V2(w / 2, h), V2(-w / 2, h)]);
      for (const a of list) shape.holes.push(archPath(a.x, (a.y || 0) + 0.06, a.w, a.h));
      add(mat, put(new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -t), x, y, z, ry));
    },
    // evenly spaced openings with shade behind them
    arcade(mat, w, h, bays, x, y, z, ry = 0, { t = 0.7, deep = 1.6, aw = 0.68, ah = 0.78, back = M.void } = {}) {
      const step = w / bays, list = [];
      for (let i = 0; i < bays; i++) list.push({ x: -w / 2 + (i + 0.5) * step, w: step * aw, h: h * ah });
      k.arches(mat, w, h, t, list, x, y, z, ry);
      const s = Math.sin(ry), c = Math.cos(ry);
      k.box(back, w - 0.3, h - 0.3, 0.2, x - s * deep, y, z - c * deep, ry);
    },
    // an arcade on all four sides of a block, with a solid core
    hall(mat, w, h, d, x, y, z, front, sides, opts) {
      const deep = opts?.deep ?? 1.6;
      k.arcade(mat, w, h, front, x, y, z + d / 2, 0, opts);
      k.arcade(mat, w, h, front, x, y, z - d / 2, Math.PI, opts);
      k.arcade(mat, d, h, sides, x + w / 2, y, z, Math.PI / 2, opts);
      k.arcade(mat, d, h, sides, x - w / 2, y, z, -Math.PI / 2, opts);
      k.box(mat, w - deep * 2 - 0.4, h, d - deep * 2 - 0.4, x, y, z);
      k.box(mat, w + 0.5, 0.45, d + 0.5, x, y + h - 0.05, z);
    },
    finish(group) {
      for (const [mat, list] of bins) {
        const parts = list.map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; });
        const g = mergeGeometries(parts, false);
        if (!g) continue;
        const p = g.attributes.position, nr = g.attributes.normal, uv = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) { // textures wrap by the metre, whichever way a face looks
          const up = Math.abs(nr.getY(i)) > 0.7, side = Math.abs(nr.getX(i)) > Math.abs(nr.getZ(i));
          uv[i * 2] = (up || !side ? p.getX(i) : p.getZ(i)) / TILE;
          uv[i * 2 + 1] = (up ? p.getZ(i) : p.getY(i)) / TILE;
        }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        const mesh = new THREE.Mesh(g, mat);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      }
    },
  };
  return k;
}

// ---------- the monuments ----------
function rumiDarwaza(k) {
  const W = 21, H = 12.6, D = 9;
  k.arches(M.cream, W, H, 2.4, [{ x: 0, w: 9.4, h: 11 }], 0, 0, D / 2);
  k.arches(M.lime, W, H, 2.4, [{ x: 0, w: 5.6, h: 9.6 }, { x: -6.4, w: 3, h: 6.6 }, { x: 6.4, w: 3, h: 6.6 }], 0, 0, -D / 2, Math.PI);
  for (const s of [-1, 1]) { k.box(M.lime, 5.6, H, 4.4, s * 7.6, 0, 0); k.box(M.void, 2.6, 6, 0.3, s * 6.4, 0.1, -2.35); }
  k.box(M.lime, 9.6, 1.6, 4.4, 0, 11, 0);
  // frame round the great arch
  for (const s of [-1, 1]) k.box(M.trim, 0.5, H, 0.5, s * 7.4, 0, D / 2 + 0.1);
  k.box(M.trim, 15.4, 0.55, 0.6, 0, H - 0.5, D / 2 + 0.1);
  // the fringe of flower buds that sweeps round the arch
  const cy = 5.4, ring = (rad_, n, len, r, z) => {
    for (let i = 0; i <= n; i++) {
      const a = rad(-8 + i * 196 / n), bud = new THREE.ConeGeometry(r, len, 6);
      bud.translate(0, len / 2, 0); bud.rotateZ(a - Math.PI / 2);
      bud.translate(Math.cos(a) * rad_, cy + Math.sin(a) * rad_ * 1.08, D / 2 + z);
      k.add(M.trim, bud);
    }
  };
  ring(5.7, 26, 1.5, 0.3, 0.35); ring(4.95, 22, 0.75, 0.2, 0.55);
  const rim = new THREE.TorusGeometry(5.6, 0.32, 6, 32, Math.PI);
  rim.scale(1, 1.08, 1); rim.translate(0, cy, D / 2 + 0.25); k.add(M.cream, rim);
  for (let i = -3; i <= 3; i++) k.box(M.void, 0.55, 0.9, 0.2, i * 2.5, H - 1.7, D / 2 + 0.02);
  k.crown(M.cream, W, D, 0, H, 0, { gap: 1.5, s: 0.85, h: 0.7 });
  k.cyl(M.cream, 2.9, 3.1, 0.9, 0, H, 0, 8);
  k.chhatri(0, H + 0.9, 0, 2.3, 2.3, { cap: M.cream });
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) {
    k.cyl(M.lime, 1.15, 1.35, H + 1.4, x, 0, z, 8);
    for (const y of [4.2, 8.4, H]) k.cyl(M.trim, 1.45, 1.45, 0.3, x, y, z, 8);
    k.chhatri(x, H + 1.4, z, 1.05, 1.5);
  }
}

function baraImambara(k) {
  const W = 78, D = 34;
  k.box(M.lakhauri, W + 10, 2.4, D + 8, 0, 0, 0);
  for (let i = 0; i < 4; i++) k.box(M.concrete, 30 - i * 2, 0.6, 1.2, 0, 1.8 - i * 0.6, D / 2 + 4.6 + i * 1.2);
  k.hall(M.cream, W, 10.6, D, 0, 2.4, 0, 9, 4, { deep: 2.6, t: 1, aw: 0.66, ah: 0.82 });
  for (let i = 0; i <= 9; i++) k.box(M.trim, 0.55, 10.6, 0.5, -W / 2 + i * W / 9, 2.4, D / 2 + 0.15);
  k.crown(M.cream, W, D, 0, 13.4, 0, { gap: 2.1, s: 1.55, h: 1 });
  k.hall(M.lime, W - 10, 5.6, D - 10, 0, 13.4, 0, 21, 7, { deep: 1.2, t: 0.6, aw: 0.6, ah: 0.8 });
  k.crown(M.cream, W - 10, D - 10, 0, 19.4, 0, { gap: 1.8, s: 1.35, h: 0.8 });
  for (const x of [-30, -18, 18, 30]) k.chhatri(x, 19.4, (D - 10) / 2, 1.15, 1.6);
  k.box(M.lime, 26, 2.6, 12, 0, 19.4, 0);
  k.crown(M.cream, 26, 12, 0, 22, 0, { gap: 1.5, s: 0.8, h: 0.5 });
  for (const x of [-13, 13]) for (const z of [-6, 6]) k.chhatri(x, 22, z, 1.3, 1.6);
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) for (const z of [-D / 2, D / 2]) {
    const end = Math.abs(x) > W / 3, r = end ? 2.5 : 1.3, top = end ? 19.6 : 15.2;
    k.cyl(M.cream, r * 0.92, r, top - 2.4, x, 2.4, z, 8);
    for (let y = 8; y <= top; y += 5.6) k.cyl(M.trim, r * 1.12, r * 1.12, 0.35, x, y, z, 8);
    k.chhatri(x, top, z, r, r * 1.15);
  }
}

function clockTower(k) {
  k.box(M.stone, 12, 1.2, 12, 0, 0, 0); k.box(M.stone, 9.6, 1.8, 9.6, 0, 1.2, 0);
  k.box(M.brick, 7, 40, 7, 0, 3, 0);
  for (const x of [-3.5, 3.5]) for (const z of [-3.5, 3.5]) { k.cyl(M.brick, 0.95, 1.15, 40, x, 3, z, 8); k.spike(x, 43, z, 2.4, M.stone); }
  for (const y of [11, 20, 29, 37, 43]) k.box(M.trim, 8.4, 0.55, 8.4, 0, y, 0);
  for (let f = 0; f < 4; f++) {
    const a = f * Math.PI / 2, s = Math.sin(a), c = Math.cos(a), face = (mat, w, h, y, out) => k.box(mat, w, h, 0.25, s * out, y, c * out, a);
    for (const y of [5, 13.5, 22.5, 31.5]) {
      k.arches(M.trim, 3.4, 4.6, 0.3, [{ x: -0.7, w: 1, h: 3.6 }, { x: 0.7, w: 1, h: 3.6 }], s * 3.72, y, c * 3.72, a);
      face(M.void, 2.8, 3.8, y, 3.44);
    }
    // clock stage and its dial
    const dial = (mat, r, t, out) => { const g = new THREE.CylinderGeometry(r, r, t, 24); g.rotateX(Math.PI / 2); g.translate(0, 47.6, out); g.rotateY(a); k.add(mat, g); };
    dial(M.gold, 2.9, 0.3, 4.12); dial(M.white, 2.45, 0.3, 4.22);
    for (let h = 0; h < 12; h++) {
      const b = h / 12 * Math.PI * 2, g = new THREE.BoxGeometry(0.16, h % 3 ? 0.28 : 0.55, 0.1);
      g.translate(0, 2.05, 0); g.rotateZ(-b); g.translate(0, 47.6, 4.4); g.rotateY(a); k.add(M.void, g);
    }
    for (const [len, b] of [[1.9, 1.05], [1.35, -1.05]]) {
      const g = new THREE.BoxGeometry(0.17, len, 0.12); g.translate(0, len / 2 - 0.2, 0); g.rotateZ(-b); g.translate(0, 47.6, 4.46); g.rotateY(a); k.add(M.void, g);
    }
    const gable = new THREE.Shape([V2(-4, 0), V2(4, 0), V2(0, 3.6)]);
    const g = new THREE.ExtrudeGeometry(gable, { depth: 0.4, bevelEnabled: false }); g.translate(0, 51.4, 3.7); g.rotateY(a); k.add(M.brick, g);
    k.spike(s * 4.1, 54.8, c * 4.1, 1.2, M.stone);
    k.arches(M.stone, 6.6, 5.4, 0.5, [{ x: -1.6, w: 2, h: 4.2 }, { x: 1.6, w: 2, h: 4.2 }], s * 3.3, 51.8, c * 3.3, a);
  }
  k.box(M.brick, 8, 8.4, 8, 0, 43.4, 0);
  k.box(M.trim, 9, 0.6, 9, 0, 51.6, 0);
  k.box(M.void, 4.4, 5, 4.4, 0, 52, 0);
  k.box(M.trim, 7.6, 0.6, 7.6, 0, 57.2, 0);
  for (const x of [-3.4, 3.4]) for (const z of [-3.4, 3.4]) k.spike(x, 57.6, z, 2.2, M.stone);
  k.cyl(M.void, 0.5, 4.4, 6.4, 0, 57.8, 0, 4, false, Math.PI / 4);
  k.cyl(M.gold, 0.12, 0.5, 2, 0, 64.2, 0, 8); k.finial(0, 64.8, 0, 2.6);
  k.box(M.gold, 1.8, 0.14, 0.14, 0, 66.6, 0);
}

function chotaImambara(k) {
  const W = 40, D = 24;
  k.box(M.concrete, W + 6, 1.4, D + 6, 0, 0, 0);
  k.hall(M.white, W, 9, D, 0, 1.4, 0, 5, 3, { deep: 2.2, t: 0.7, aw: 0.6, ah: 0.84 });
  // the green and black bands of calligraphy
  for (const [y, mat, h] of [[9, M.void, 0.3], [9.45, M.green, 0.5]]) { k.box(mat, W + 0.2, h, 0.2, 0, y, D / 2 + 0.1); k.box(mat, W + 0.2, h, 0.2, 0, y, -D / 2 - 0.1); }
  k.crown(M.white, W, D, 0, 10.4, 0, { gap: 1.25, s: 0.95, h: 1 });
  k.box(M.white, 20, 2.4, 14, 0, 10.4, 0);
  k.crown(M.white, 20, 14, 0, 12.8, 0, { gap: 1.2, s: 0.8, h: 0.6 });
  k.cyl(M.white, 5.6, 5.9, 3, 0, 12.8, 0, 16);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.box(M.void, 1, 1.7, 0.3, Math.sin(a) * 5.75, 13.3, Math.cos(a) * 5.75, a); }
  k.dome(M.gold, 0, 15.8, 0, 6.2, { tall: 1.12, collar: M.gold, seg: 24 });
  for (const x of [-W / 2, -7, 7, W / 2]) for (const z of [-D / 2, D / 2]) {
    const top = Math.abs(x) > 10 ? 15.5 : 13;
    k.cyl(M.white, 0.85, 1.05, top, x, 0, z, 8);
    for (const y of [5.5, 10.4, top - 0.4]) k.cyl(M.green, 1.2, 1.2, 0.35, x, y, z, 8);
    k.chhatri(x, top, z, 0.95, 1.3, { cap: M.gold });
  }
  // the long pool down the middle of the court, and the two small Taj tombs beside it
  const front = D / 2 + 4;
  k.box(M.water, 5.4, 0.22, 44, 0, 0.05, front + 24);
  for (const s of [-1, 1]) k.box(M.white, 0.6, 0.55, 45, s * 3, 0, front + 24);
  for (const z of [front + 1.6, front + 46.4]) k.box(M.white, 6.6, 0.55, 0.6, 0, 0, z);
  for (let z = front + 6; z < front + 45; z += 6) { k.cyl(M.white, 0.35, 0.5, 0.8, 0, 0.2, z, 8); k.finial(0, 0.9, z, 0.9, M.white); }
  for (const x of [-18, 18]) {
    const z = front + 24;
    k.box(M.concrete, 11, 0.9, 11, x, 0, z);
    k.hall(M.marble, 6.4, 4.4, 6.4, x, 0.9, z, 1, 1, { deep: 0.7, t: 0.4, aw: 0.55 });
    k.cyl(M.marble, 1.7, 1.7, 0.9, x, 5.3, z, 16); k.dome(M.marble, x, 6.2, z, 1.95, { tall: 1.15 });
    for (const dx of [-2.3, 2.3]) for (const dz of [-2.3, 2.3]) k.chhatri(x + dx, 5.3, z + dz, 0.65, 0.8, { cap: M.marble });
    for (const dx of [-4.8, 4.8]) for (const dz of [-4.8, 4.8]) { k.cyl(M.marble, 0.24, 0.34, 6.2, x + dx, 0.9, z + dz, 8); k.chhatri(x + dx, 7.1, z + dz, 0.42, 0.55, { cap: M.marble }); }
  }
}

function jamaMasjid(k) {
  const W = 34, D = 17;
  k.box(M.lakhauri, W + 12, 2.6, D + 20, 0, 0, 5);
  for (let i = 0; i < 4; i++) k.box(M.concrete, 14, 0.65, 1, 0, 1.95 - i * 0.65, D / 2 + 15.5 + i);
  k.arcade(M.cream, W, 9, 5, 0, 2.6, D / 2, 0, { deep: 3, t: 0.9, aw: 0.7, ah: 0.82 });
  k.box(M.lakhauri, W, 9, D - 5, 0, 2.6, -2);
  for (const s of [-1, 1]) k.box(M.cream, 0.9, 9, 4.6, s * (W / 2 - 0.45), 2.6, D / 2 - 2.6);
  k.box(M.cream, W + 0.4, 0.6, D + 0.4, 0, 11.5, 0);
  // the tall framed doorway in the middle
  k.arches(M.cream, 10.6, 13.6, 1.4, [{ x: 0, w: 6.4, h: 11 }], 0, 2.6, D / 2 + 1);
  k.crown(M.cream, 10.6, 1.4, 0, 16.2, D / 2 + 0.3, { gap: 1.2, s: 0.8, h: 0.6 });
  k.crown(M.cream, W, D, 0, 12.1, 0, { gap: 1.6, s: 0.8, h: 0.8 });
  for (const [x, r] of [[0, 4.6], [-11.2, 3.7], [11.2, 3.7]]) {
    k.cyl(M.cream, r * 0.98, r * 1.02, 2, x, 12.1, -1, 16);
    k.dome(M.white, x, 14.1, -1, r, { tall: 1.12, seg: 18 });
  }
  for (const x of [-W / 2 - 0.6, W / 2 + 0.6]) {
    k.cyl(M.cream, 1.15, 1.6, 22, x, 2.6, D / 2, 8);
    for (const y of [11.5, 18]) { k.cyl(M.trim, 2.1, 1.3, 0.8, x, y, D / 2, 8); k.cyl(M.cream, 2, 2, 0.5, x, y + 0.8, D / 2, 8, true); }
    k.chhatri(x, 24.6, D / 2, 1.6, 2.4);
  }
}

function satkhanda(k) {
  let y = 0;
  [[5.6, 7.5], [4.7, 6.5], [3.9, 6], [3.1, 5]].forEach(([r, h], n) => {
    k.cyl(M.lakhauri, r * 0.96, r, h, 0, y, 0, 8);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, out = r * 0.9;
      k.arches(M.cream, r * 0.62, h * 0.72, 0.3, [{ x: 0, w: r * 0.42, h: h * 0.6 }], Math.sin(a) * (out + 0.14), y + 0.6, Math.cos(a) * (out + 0.14), a);
      k.box(M.void, r * 0.42, h * 0.55, 0.1, Math.sin(a) * out, y + 0.6, Math.cos(a) * out, a);
    }
    y += h;
    k.cyl(M.trim, r * 1.14, r * 1.02, 0.5, 0, y, 0, 8); y += 0.5;
    if (n === 3) for (let i = 0; i < 5; i++) k.box(M.lakhauri, 0.8, 0.5 + (i % 3) * 0.7, 0.8, Math.cos(i * 2.3) * 1.8, y, Math.sin(i * 2.3) * 1.8, i);
  });
}

function martiniere(k) {
  k.box(M.stone, 62, 1.6, 34, 0, 0, 0);
  k.hall(M.cream, 56, 6, 28, 0, 1.6, 0, 11, 5, { deep: 2 });
  k.hall(M.cream, 46, 5.2, 22, 0, 7.6, 0, 9, 4, { deep: 1.4 });
  k.crown(M.cream, 46, 22, 0, 13.2, 0, { gap: 2.6, s: 0.9 });
  k.hall(M.cream, 24, 6.4, 18, 0, 13.2, 0, 5, 3, { deep: 1.4 });
  k.crown(M.cream, 24, 18, 0, 20, 0, { gap: 2, s: 0.9 });
  k.hall(M.cream, 13, 5.6, 12, 0, 20, 0, 3, 3, { deep: 1.1 });
  k.crown(M.cream, 13, 12, 0, 25.9, 0, { gap: 1.6, s: 0.8 });
  // two great arches cross over the top
  for (const a of [Math.PI / 4, -Math.PI / 4]) { const g = new THREE.TorusGeometry(7.4, 0.55, 6, 28, Math.PI); g.translate(0, 26.4, 0); g.rotateY(a); k.add(M.cream, g); }
  k.cyl(M.cream, 2, 2.4, 2.2, 0, 33, 0, 8); k.chhatri(0, 35.2, 0, 1.7, 2.2);
  // the octagonal towers that rise from the wells
  for (const x of [-20, 20]) for (const z of [-12, 12]) {
    k.cyl(M.cream, 2.4, 2.7, 22, x, 1.6, z, 8);
    for (const y of [7.6, 13.2, 18.4, 23.4]) k.cyl(M.trim, 3, 3, 0.45, x, y, z, 8);
    k.chhatri(x, 23.8, z, 2.3, 2.6);
  }
  // curved wings reaching forward on both sides
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const a = rad(10 + i * 11), cx = s * (30 + Math.sin(a) * 34), cz = (1 - Math.cos(a)) * 34;
    k.hall(M.cream, 7.6, 6.2, 9, cx, 0, cz, 2, 2, { deep: 1 });
    k.crown(M.cream, 7.6, 9, cx, 6.6, cz, { gap: 2.5, s: 0.7, h: 0.6 });
    if (i === 5) { k.hall(M.cream, 9, 5, 9, cx, 6.6, cz, 3, 3, { deep: 1 }); k.dome(M.cream, cx, 11.6, cz, 3.2); }
  }
  // figures along the parapets, and the two lions
  for (let x = -22; x <= 22; x += 4.4) for (const [y, z] of [[14.4, 11], [21.2, 9]]) if (Math.abs(x) < 12 || y < 15) { k.cyl(M.white, 0.16, 0.3, 1.5, x, y, z, 6); k.lathe(M.white, [[0.001, 0], [0.24, 0.24], [0.001, 0.48]], x, y + 1.45, z, 1, 1, 6); }
  for (const x of [-8, 8]) { k.box(M.stone, 2.4, 2.2, 3.4, x, 0, 19); k.box(M.white, 1.4, 1.2, 2.4, x, 2.2, 19); k.box(M.white, 1.1, 1.3, 1, x, 3, 20.3); }
  // the Laat: the tall fluted column out in front
  k.box(M.stone, 7, 2.4, 7, 0, 0, 62);
  k.cyl(M.stone, 1.25, 1.6, 30, 0, 2.4, 62, 20);
  for (const y of [2.4, 12, 22, 32]) k.cyl(M.trim, 2, 2, 0.7, 0, y, 62, 16);
  k.cyl(M.trim, 2.4, 1.4, 1.6, 0, 32.6, 62, 16); k.chhatri(0, 34.2, 62, 1.3, 1.7);
}

function vidhanBhavan(k) {
  const W = 128, D = 30, H = 16;
  k.box(M.stone, W + 6, 1.8, D + 6, 0, 0, 0);
  for (const s of [-1, 1]) {
    const x = s * 40;
    k.arcade(M.stone, 48, 6, 10, x, 1.8, D / 2, 0, { deep: 1.2, t: 0.7 });
    k.box(M.stone, 48, 6, D - 3, x, 1.8, -1.5);
    k.box(M.stone, 48, H - 6, D, x, 7.8, 0);
    k.box(M.trim, 49, 0.6, D + 1, x, 7.5, 0); k.box(M.trim, 49, 0.8, D + 1.4, x, H, 0);
    for (let i = 0; i < 10; i++) for (const y of [9.2, 12.8]) for (const [z, o] of [[D / 2, 0.08], [-D / 2, -0.08]]) {
      const wx = x - 24 + (i + 0.5) * 4.8;
      k.box(M.void, 1.7, 2.4, 0.16, wx, y, z + o); k.box(M.trim, 2.3, 0.3, 0.3, wx, y + 2.5, z + o * 2);
    }
    k.crown(M.stone, 48, D, x, H + 0.8, 0, { gap: 4.8, s: 0.8, h: 0.9 });
    // end pavilions
    const ex = s * (W / 2 - 5);
    k.box(M.stone, 11, H + 3, D + 4, ex, 1.8, 0);
    for (const y of [3, 9.2, 12.8]) for (const dx of [-2.6, 2.6]) k.box(M.void, 1.8, y < 5 ? 3.6 : 2.4, 0.16, ex + dx, y, D / 2 + 2.08);
    k.box(M.trim, 12, 0.8, D + 5, ex, H + 4.8, 0);
    k.cyl(M.stone, 3.4, 3.6, 2.2, ex, H + 5.6, 0, 16); k.dome(M.stone, ex, H + 7.8, 0, 3.5);
  }
  // the curved colonnade at the centre
  k.box(M.stone, 34, H + 4, D + 2, 0, 1.8, 0);
  const R = 17, front = D / 2 + 1;
  for (let i = 0; i <= 12; i++) {
    const a = rad(-78 + i * 13), x = Math.sin(a) * R, z = front - 4 + Math.cos(a) * R * 0.72;
    k.cyl(M.trim, 1.05, 1.2, 0.7, x, 1.8, z, 12); k.cyl(M.stone, 0.72, 0.86, 11, x, 2.5, z, 12); k.cyl(M.trim, 1.2, 0.8, 0.8, x, 13.5, z, 12);
  }
  const porch = (mat, r, h, y) => {
    const s = new THREE.Shape(); s.absellipse(0, 0, r, r * 0.72, Math.PI, Math.PI * 2, false); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 18 }); g.rotateX(-Math.PI / 2); g.translate(0, y, front - 4); k.add(mat, g);
  };
  porch(M.stone, R + 3.4, 0.9, 0.9); porch(M.trim, R + 1.6, 2.2, 14.3); porch(M.stone, R + 0.4, 1.6, 16.5);
  for (let x = -12; x <= 12; x += 6) k.box(M.void, 2.8, 6, 0.2, x, 2, front + 0.06);
  // the dome on its drum
  k.box(M.stone, 26, 2.4, 22, 0, H + 5.8, 0);
  k.cyl(M.stone, 9.4, 9.8, 6.4, 0, H + 8.2, 0, 24);
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2;
    k.cyl(M.trim, 0.34, 0.4, 5, Math.sin(a) * 10.4, H + 8.4, Math.cos(a) * 10.4, 8);
    k.box(M.void, 1.2, 3.4, 0.2, Math.sin(a + 0.157) * 9.75, H + 9.4, Math.cos(a + 0.157) * 9.75, a + 0.157);
  }
  k.cyl(M.trim, 11.2, 11.2, 0.9, 0, H + 13.4, 0, 24);
  k.dome(M.stone, 0, H + 14.3, 0, 9.8, { tall: 0.92, seg: 28 });
  k.chhatri(0, H + 27.2, 0, 1.6, 2);
}

function charbagh(k) {
  const D = 19;
  for (const s of [-1, 1]) {
    const x = s * 49;
    k.arcade(M.red, 66, 7.4, 13, x, 0, D / 2, 0, { deep: 3, t: 0.8, aw: 0.7 });
    k.arcade(M.cream, 66, 6.2, 22, x, 7.4, D / 2, 0, { deep: 1.4, t: 0.6, aw: 0.6 });
    k.box(M.red, 66, 13.6, D - 3.4, x, 0, -1.7);
    k.box(M.white, 67, 0.7, D + 1.4, x, 7.1, 0); k.box(M.white, 67, 0.8, D + 1.8, x, 13.6, 0);
    k.crown(M.white, 66, D, x, 14.4, 0, { gap: 2.6, s: 0.9, h: 0.9 });
    for (let i = 0; i < 7; i++) {
      const cx = x - 28.2 + i * 9.4;
      if (i % 2) { k.cyl(M.cream, 1.9, 2, 1.2, cx, 14.4, 4, 8); k.dome(M.white, cx, 15.6, 4, 2, { seg: 12 }); }
      else k.chhatri(cx, 14.4, 6.6, 1.7, 2.2, { post: M.red, cap: M.white });
    }
    // end pavilions
    const ex = s * 89;
    k.hall(M.red, 15, 8, D + 4, ex, 0, 0, 3, 3, { deep: 1.6 });
    k.hall(M.cream, 15, 7, D + 4, ex, 8, 0, 5, 6, { deep: 1.2 });
    k.crown(M.white, 15, D + 4, ex, 15.4, 0, { gap: 1.7, s: 1, h: 1 });
    k.cyl(M.red, 4.6, 4.8, 3, ex, 15.4, 0, 8); k.dome(M.white, ex, 18.4, 0, 4.8, { seg: 16 });
    for (const dx of [-7.5, 7.5]) for (const dz of [-D / 2 - 2, D / 2 + 2]) { k.cyl(M.red, 1.2, 1.35, 17, ex + dx, 0, dz, 8); k.chhatri(ex + dx, 17, dz, 1.35, 1.8, { post: M.white, cap: M.white }); }
    // towers either side of the great door
    const tx = s * 15;
    k.cyl(M.red, 2.9, 3.3, 24, tx, 0, D / 2 + 1, 8);
    for (const y of [7.1, 13.6, 19, 23.4]) k.cyl(M.white, 3.6, 3.6, 0.6, tx, y, D / 2 + 1, 8);
    k.chhatri(tx, 24, D / 2 + 1, 3, 3.2, { post: M.white, cap: M.white });
  }
  k.arches(M.red, 27, 20, 3, [{ x: 0, w: 12, h: 15.6 }, { x: -10, w: 3.4, h: 7 }, { x: 10, w: 3.4, h: 7 }], 0, 0, D / 2 + 2);
  k.arches(M.white, 15, 17, 0.5, [{ x: 0, w: 11.8, h: 15.4 }], 0, 0, D / 2 + 2.4);
  k.box(M.void, 14, 16, 0.3, 0, 0, D / 2 - 3);
  k.box(M.red, 27, 20, D - 5, 0, 0, -3);
  k.box(M.white, 28, 0.9, D + 3, 0, 20, 0);
  k.crown(M.white, 27, D + 1, 0, 20.9, 0, { gap: 1.8, s: 1.2, h: 1.1 });
  k.cyl(M.cream, 6, 6.4, 3.4, 0, 20.9, -1, 16); k.dome(M.white, 0, 24.3, -1, 6.2, { seg: 20 });
  for (const x of [-10, 10]) for (const z of [-7, 7]) k.chhatri(x, 20.9, z, 2, 2.6, { post: M.red, cap: M.white });
  // the covered porch out front
  k.hall(M.red, 16, 6, 8, 0, 0, D / 2 + 9, 3, 1, { deep: 0.6, t: 0.6, back: M.void });
  k.crown(M.white, 16, 8, 0, 6.4, D / 2 + 9, { gap: 1.6, s: 0.8 });
}

function ambedkarMemorial(k) {
  for (let i = 0; i < 3; i++) k.box(M.pink, 76 - i * 6, 1.1, 76 - i * 6, 0, i * 1.1, 0);
  k.cyl(M.pink, 19, 20, 13, 0, 3.3, 0, 32);
  for (let i = 0; i < 24; i++) {
    const a = (i + 0.5) / 24 * Math.PI * 2;
    k.arches(M.trim, 4.6, 9.4, 0.5, [{ x: 0, w: 2.8, h: 8 }], Math.sin(a) * 20.2, 3.4, Math.cos(a) * 20.2, a);
    k.box(M.void, 2.8, 7.4, 0.2, Math.sin(a) * 19.75, 3.4, Math.cos(a) * 19.75, a);
  }
  k.cyl(M.pink, 22, 21, 1.6, 0, 16.3, 0, 32);
  k.cyl(M.pink, 15.6, 16.4, 4.4, 0, 17.9, 0, 32);
  k.dome(M.stone, 0, 22.3, 0, 16, { tall: 0.86, finial: M.bronze, collar: M.pink, seg: 32 });
  // the four petals, each with a door
  for (let f = 0; f < 4; f++) {
    const a = f * Math.PI / 2, x = Math.sin(a) * 27, z = Math.cos(a) * 27;
    k.hall(M.pink, f % 2 ? 11 : 17, 11, f % 2 ? 17 : 11, x, 3.3, z, f % 2 ? 1 : 3, f % 2 ? 3 : 1, { deep: 1, t: 0.6 });
    k.cyl(M.pink, 4.4, 4.8, 2, x, 14.6, z, 16); k.dome(M.stone, x, 16.6, z, 4.6, { finial: M.bronze });
  }
  // tall columns marking the way in
  for (const x of [-22, 22]) { k.box(M.pink, 5, 3, 5, x, 0, 52); k.cyl(M.pink, 1.1, 1.5, 22, x, 3, 52, 16); k.cyl(M.bronze, 2.2, 1.1, 1.6, x, 25, 52, 16); k.dome(M.bronze, x, 26.6, 52, 1.4, { collar: M.bronze }); }
  // the guard of stone elephants along the approach
  for (const x of [-13, 13]) for (let i = 0; i < 12; i++) elephant(k, x, 48 + i * 7.4, x < 0 ? Math.PI / 2 : -Math.PI / 2);
}

function elephant(k, x, z, turn) {
  k.box(M.pink, 3.2, 1.1, 2.4, x, 0, z, turn);
  const s = Math.sin(turn), c = Math.cos(turn); // the beast faces along its own +z
  const part = (g, lx, ly, lz) => { g.translate(lx, ly, lz); g.rotateY(turn); g.translate(x, 1.1, z); k.add(M.concrete, g); };
  const body = new THREE.SphereGeometry(1, 10, 8); body.scale(0.85, 0.95, 1.3); part(body, 0, 2.05, -0.2);
  const head = new THREE.SphereGeometry(0.68, 9, 7); part(head, 0, 2.55, 1.15);
  for (const dx of [-0.5, 0.5]) for (const dz of [-0.85, 0.5]) part(new THREE.CylinderGeometry(0.24, 0.28, 1.6, 7), dx, 0.8, dz);
  for (const dx of [-0.72, 0.72]) { const ear = new THREE.SphereGeometry(0.55, 8, 6); ear.scale(0.18, 1, 0.8); part(ear, dx, 2.6, 0.95); }
  const trunk = new THREE.CylinderGeometry(0.16, 0.27, 1.5, 7); trunk.rotateX(-0.35); part(trunk, 0, 1.65, 1.85);
}

function ekana(k) {
  const lathe = (mat, pts) => k.add(mat, new THREE.LatheGeometry(pts.map(p => V2(p[0], p[1])), 56));
  const disc = (mat, r, y) => { const g = new THREE.CircleGeometry(r, 56); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); k.add(mat, g); };
  disc(M.lawn, 73, 0.5);
  k.box(M.ochre, 3.6, 0.1, 22, 0, 0.55, 0);
  lathe(M.concrete, [[73, 0], [73.6, 2.4]]);
  lathe(M.seatA, [[73.6, 2.4], [86, 9]]); lathe(M.concrete, [[86, 9], [86, 12]]);
  lathe(M.seatB, [[86, 12], [100, 22]]); lathe(M.concrete, [[100, 22], [108, 22], [110, 0]]);
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; k.box(M.white, 1.4, 23, 1, Math.sin(a) * 110, 0, Math.cos(a) * 110, a); }
  // the white canopy over the upper tiers
  for (const [from, len] of [[-0.9, 1.8], [Math.PI - 0.9, 1.8]]) {
    const g = new THREE.CylinderGeometry(92, 111, 4.6, 30, 1, true, from, len); g.translate(0, 29.5, 0); k.add(M.white, g);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) / 6 * Math.PI * 2, x = Math.sin(a) * 122, z = Math.cos(a) * 122;
    k.cyl(M.concrete, 0.8, 1.5, 54, x, 0, z, 8);
    k.box(M.concrete, 11, 6.4, 0.8, x, 52, z, a + Math.PI); k.box(M.lamp, 10, 5.4, 0.3, x - Math.sin(a) * 0.6, 52.5, z - Math.cos(a) * 0.6, a);
  }
}

function chattarManzil(k) {
  k.box(M.stone, 52, 2, 30, 0, 0, 0);
  k.hall(M.cream, 46, 6.4, 24, 0, 2, 0, 9, 5, { deep: 1.8 });
  k.hall(M.cream, 40, 5.4, 20, 0, 8.4, 0, 11, 5, { deep: 1.2 });
  k.crown(M.cream, 40, 20, 0, 13.8, 0, { gap: 2, s: 0.95 });
  k.cyl(M.cream, 7, 7.4, 4, 0, 13.8, 0, 16);
  k.dome(M.cream, 0, 17.8, 0, 7.2, { seg: 20 });
  // the gilded umbrella the palace is named for
  k.cyl(M.gold, 0.28, 0.28, 6, 0, 27.6, 0, 8);
  k.cyl(M.gold, 0.3, 3.9, 1.9, 0, 32.2, 0, 16, true); k.cyl(M.gold, 3.9, 3.9, 0.3, 0, 31.9, 0, 16, true); k.finial(0, 33.9, 0, 2.4);
  for (const x of [-21, 21]) for (const z of [-11, 11]) {
    k.cyl(M.cream, 2.1, 2.3, 15, x, 2, z, 8); k.chhatri(x, 17, z, 2, 2.2, { cap: M.gold });
  }
}

function baradari(k) {
  k.box(M.concrete, 44, 1.2, 26, 0, 0, 0);
  k.hall(M.marble, 38, 6.4, 21, 0, 1.2, 0, 9, 5, { deep: 2.4, t: 0.6, aw: 0.72, ah: 0.84 });
  k.crown(M.marble, 39, 22, 0, 7.6, 0, { gap: 1.5, s: 0.8, h: 0.8 });
}

function residencyCross(k) {
  for (let i = 0; i < 3; i++) k.box(M.stone, 9 - i * 2, 0.6, 9 - i * 2, 0, i * 0.6, 0);
  k.cyl(M.white, 0.55, 0.95, 9.5, 0, 1.8, 0, 8);
  k.box(M.white, 4, 0.9, 0.6, 0, 9.4, 0);
  const g = new THREE.TorusGeometry(1.25, 0.2, 6, 20); g.translate(0, 9.85, 0); k.add(M.white, g);
  k.box(M.white, 0.75, 2.6, 0.6, 0, 10.2, 0);
}

// ---------- where they stand ----------
// face: compass bearing the front looks towards. size: width and depth of the main building,
// used to fit the real outline. keep: [half width, half depth, forward offset] kept clear of
// plain blocks. court: the front is whichever side of the outline is open ground.
export const SITES = [
  { name: 'Rumi Darwaza', lat: 26.87125, lon: 80.91214, face: 290, keep: [14, 9, 0], build: rumiDarwaza },
  { name: 'Bara Imambara', lat: 26.86917, lon: 80.91278, face: 0, size: [78, 34], tall: 1.25, keep: [47, 24, 0], court: true, build: baraImambara },
  { name: 'Clock Tower', lat: 26.874581, lon: 80.906788, face: 90, keep: [9, 9, 0], build: clockTower },
  { name: 'Satkhanda', lat: 26.874997, lon: 80.905973, face: 180, keep: [9, 9, 0], build: satkhanda },
  { name: 'Chota Imambara', lat: 26.873784, lon: 80.904409, face: 0, size: [40, 24], keep: [28, 44, 28], court: true, build: chotaImambara },
  { name: 'Jama Masjid', lat: 26.87259, lon: 80.90101, face: 90, size: [34, 17], keep: [26, 24, 5], build: jamaMasjid },
  { name: 'La Martiniere', lat: 26.839, lon: 80.962, face: 90, size: [56, 28], keep: [68, 34, 6], court: true, build: martiniere },
  { name: 'Vidhan Bhawan', lat: 26.84375, lon: 80.94403, face: 270, size: [128, 32], keep: [70, 30, 4], build: vidhanBhavan },
  { name: 'Charbagh Rly Stn', lat: 26.832, lon: 80.919, face: 340, size: [194, 22], keep: [102, 20, 4], court: true, build: charbagh },
  { name: 'Ambedkar Park', lat: 26.848882, lon: 80.977893, face: 270, keep: [46, 90, 50], build: ambedkarMemorial },
  { name: 'Ekana Stadium', lat: 26.8111, lon: 81.0169, face: 0, keep: [128, 128, 0], build: ekana },
  { name: 'Chhattar Manzil', lat: 26.8587, lon: 80.9324, face: 30, size: [46, 24], keep: [28, 17, 0], build: chattarManzil },
  { name: 'Safed Baradari', lat: 26.852159, lon: 80.932192, face: 0, size: [38, 21], keep: [23, 14, 0], build: baradari },
  { name: 'Residency memorial', lat: 26.86205, lon: 80.9261, face: 180, keep: [6, 6, 0], build: residencyCross },
];

export function buildMonuments(parent) {
  materials();
  for (const site of SITES) {
    const k = kit(), g = new THREE.Group(), at = geo(site.lat, site.lon);
    site.build(k); k.finish(g);
    g.position.set(at.x, 0, at.z); g.rotation.y = rad(180 - site.face); g.scale.y = site.tall || 1;
    g.name = site.name;
    parent.add(g);
    Object.assign(site, { group: g, x: at.x, z: at.z, seen: [], settled: false });
  }
}

// ---------- lining up with the real outlines ----------
// which monument's ground this point falls on, if any
export function monumentAt(x, z) {
  for (const s of SITES) {
    if (s.x === undefined) continue;
    const dx = x - s.x, dz = z - s.z, t = rad(180 - s.face);
    const lx = dx * Math.cos(t) - dz * Math.sin(t), lz = dx * Math.sin(t) + dz * Math.cos(t);
    if (Math.abs(lx) < s.keep[0] && Math.abs(lz - s.keep[2]) < s.keep[1]) return s;
  }
  return null;
}

// a real outline that was left out because a monument stands there
export function noteOutline(site, p, n) {
  if (site.size && !site.settled) site.seen.push(Float32Array.from(p.subarray(0, n * 2)));
}

// the smallest rectangle round an outline, one side lying along one of its edges
export function smallestBox(p) {
  const n = p.length / 2;
  let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ex = p[j * 2] - p[i * 2], ez = p[j * 2 + 1] - p[i * 2 + 1], len = Math.hypot(ex, ez);
    if (len < 1) continue;
    const ux = ex / len, uz = ez / len;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let k = 0; k < n; k++) {
      const a = p[k * 2] * ux + p[k * 2 + 1] * uz, b = p[k * 2 + 1] * ux - p[k * 2] * uz;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) {
      const a = (a0 + a1) / 2, b = (b0 + b1) / 2;
      best = { area, ux, uz, w: a1 - a0, d: b1 - b0, x: a * ux - b * uz, z: a * uz + b * ux };
    }
  }
  return best;
}

// occupied(x, z) says whether a real building stands there
export function settleMonuments(occupied) {
  for (const s of SITES) {
    if (s.settled || !s.seen || !s.seen.length) continue;
    let pick = null;
    for (const p of s.seen) {
      const box = smallestBox(p);
      // the main building is the biggest outline close to where the monument is mapped
      if (box && Math.hypot(box.x - s.x, box.z - s.z) < 45 && (!pick || box.area > pick.area)) pick = box;
    }
    s.seen = [];
    if (!pick || pick.area < s.size[0] * s.size[1] * 0.35 || pick.area > s.size[0] * s.size[1] * 2.6) continue;
    s.settled = true;
    const bearing = (vx, vz) => (Math.atan2(vx, -vz) * 180 / Math.PI + 360) % 360;
    // fronts are square to the long side; a near-square outline could face four ways
    const long = pick.w >= pick.d, lx = long ? pick.ux : -pick.uz, lz = long ? pick.uz : pick.ux;
    const wide = Math.max(pick.w, pick.d), thin = Math.min(pick.w, pick.d);
    const ways = [[-lz, lx], [lz, -lx]];
    if (wide / thin < 1.25) ways.push([lx, lz], [-lx, -lz]);
    const score = ([vx, vz]) => {
      const off = Math.abs(((bearing(vx, vz) - s.face + 540) % 360) - 180) / 180;
      if (!s.court) return off;
      let full = 0, all = 0;
      for (let out = thin / 2 + 8; out < thin / 2 + 60; out += 8) for (let side = -wide / 3; side <= wide / 3; side += wide / 6) {
        all++; if (occupied(pick.x + vx * out - vz * side, pick.z + vz * out + vx * side)) full++;
      }
      return full / all * 2 + off * 0.35;
    };
    ways.sort((a, b) => score(a) - score(b));
    const [vx, vz] = ways[0];
    s.group.rotation.y = rad(180 - bearing(vx, vz));
    s.group.position.set(pick.x, 0, pick.z);
    s.group.scale.x = clamp(wide / s.size[0], 0.85, 1.2); s.group.scale.z = clamp(thin / s.size[1], 0.85, 1.2);
  }
}
