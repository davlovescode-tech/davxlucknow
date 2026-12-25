// FLYX Lucknow - A320neo built from lofted sections, in the FLYX blue-and-white house paint.
// Nose points to -z, the fuselage centreline is FY above the ground.
import * as THREE from 'three';
import { rad } from './g.js';

export const FY = 3.6;
const NOSE = -18.8, LEN = 37.6;

function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// join rings of equal length into a skin; flips the winding if the solid came out inside-out
function loft(rings, mat, closedEnds = true) {
  const n = rings[0].length, pos = [], uv = [], idx = [];
  for (const r of rings) for (const p of r) { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  if (closedEnds) for (const i of [0, rings.length - 1]) {
    const base = i * n;
    for (let j = 1; j < n - 1; j++) i === 0 ? idx.push(base, base + j + 1, base + j) : idx.push(base, base + j, base + j + 1);
  }
  let vol = 0;
  const v = k => new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
  for (let i = 0; i < idx.length; i += 3) vol += v(idx[i]).dot(v(idx[i + 1]).cross(v(idx[i + 2])));
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true; m.receiveShadow = false;
  return m;
}

// ---------- airfoil surfaces ----------
const STEPS = 14;
const thick = (s, t) => 5 * t * (0.2969 * Math.sqrt(s) - 0.126 * s - 0.3516 * s * s + 0.2843 * s ** 3 - 0.1015 * s ** 4);
// section: leading edge (x, y, z), chord, thickness ratio, cant (degrees from flat towards upright)
function section({ x, y, z, c, t, cant = 0 }, side, v) {
  const nx = -Math.sin(rad(cant)) * side, ny = Math.cos(rad(cant));
  const pts = [];
  const add = (s, k) => {
    const h = thick(s, t) * c * k;
    pts.push([x * side + nx * h, y + ny * h, z + s * c, s, v]);
  };
  for (let i = STEPS; i >= 0; i--) add((i / STEPS) ** 1.7, 1);
  for (let i = 1; i <= STEPS; i++) add((i / STEPS) ** 1.7, -0.7);
  return pts;
}
const surface = (secs, side, mat) => loft(secs.map((s, i) => section(s, side, i / (secs.length - 1))), mat);

// ---------- paint ----------
function fuselagePaint() {
  return tex(2048, 1024, (c, W, H) => {
    const X = z => (z - NOSE) / LEN * W;
    // canvas y for an angle measured from the top, on the left or right side
    const Y = (deg, left) => (left ? deg / 360 : 1 - deg / 360) * H;
    c.fillStyle = '#f3f4f6'; c.fillRect(0, 0, W, H);
    // belly
    c.fillStyle = '#c3c8cf'; c.fillRect(0, H * 0.39, W, H * 0.22);
    for (const left of [true, false]) {
      // the blue sweep climbing into the tail
      const band = (z0, colour) => {
        c.fillStyle = colour; c.beginPath();
        c.moveTo(X(z0), Y(180, left));
        c.bezierCurveTo(X(z0 + 3.2), Y(150, left), X(z0 + 3.6), Y(60, left), X(z0 + 8.5), Y(0, left));
        c.lineTo(W, Y(0, left)); c.lineTo(W, Y(180, left)); c.closePath(); c.fill();
      };
      band(4.6, '#4fb3e8'); band(6.0, '#1668b5'); band(7.6, '#0a2c5e');
      // text: left side reads normally, right side has to be turned round
      const write = (str, z, deg, size, colour) => {
        c.save(); c.translate(X(z), Y(deg, left)); if (!left) c.rotate(Math.PI);
        c.scale(1, 1.5); c.fillStyle = colour; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `italic bold ${size}px "Segoe UI", Arial, sans-serif`; c.fillText(str, 0, 0); c.restore();
      };
      write('FLYX A320neo', -5.6, 55, 62, '#0a2c5e');
      write('VT-FLY', 13.1, 92, 30, '#ffffff');
      // cabin windows
      for (let z = -11.8; z < 9.4; z += 0.54) {
        c.fillStyle = '#9aa3ad'; c.beginPath(); c.roundRect(X(z) - 8, Y(78, left) - 17, 16, 34, 7); c.fill();
        c.fillStyle = '#17212c'; c.beginPath(); c.roundRect(X(z) - 6, Y(78, left) - 14, 12, 28, 6); c.fill();
      }
      // doors
      c.strokeStyle = '#7d858f'; c.lineWidth = 3;
      for (const z of [-13.4, -0.9, 0.3, 11.0]) {
        const h = Math.abs(z) < 1 ? 74 : 138, w = Math.abs(z) < 1 ? 34 : 48;
        c.beginPath(); c.roundRect(X(z) - w / 2, Y(86, left) - h / 2, w, h, 10); c.stroke();
      }
      // flight deck windows
      const pane = pts => {
        c.beginPath(); pts.forEach(([z, d], i) => i ? c.lineTo(X(z), Y(d, left)) : c.moveTo(X(z), Y(d, left))); c.closePath();
        c.fillStyle = '#0e1620'; c.fill(); c.strokeStyle = '#2b2f35'; c.lineWidth = 5; c.stroke();
      };
      pane([[-17.25, 1], [-16.35, 1], [-15.95, 36], [-16.95, 44]]);
      pane([[-16.85, 49], [-15.9, 41], [-15.35, 55], [-16.25, 66]]);
      pane([[-15.75, 40], [-15.05, 45], [-14.85, 55], [-15.2, 56]]);
    }
  });
}
function finPaint() {
  return tex(512, 512, (c) => {
    c.fillStyle = '#0a2c5e'; c.fillRect(0, 0, 512, 512);
    const swoosh = (y, w, colour) => {
      c.strokeStyle = colour; c.lineWidth = w; c.beginPath();
      c.moveTo(-40, y + 130); c.bezierCurveTo(160, y + 120, 290, y - 30, 560, y - 210); c.stroke();
    };
    swoosh(420, 90, '#1668b5'); swoosh(330, 54, '#4fb3e8'); swoosh(272, 16, '#ffffff');
  });
}

// ---------- parts ----------
function fuselage(mat) {
  // z, radius, centre height relative to FY
  const st = [[-18.8, 0.03, -0.30], [-18.65, 0.36, -0.29], [-18.3, 0.69, -0.26], [-17.7, 1.05, -0.21], [-16.9, 1.38, -0.14], [-15.9, 1.64, -0.07],
    [-14.6, 1.85, -0.02], [-13.0, 1.95, 0], [-6, 1.975, 0], [2, 1.975, 0], [8.0, 1.975, 0], [10.0, 1.89, 0.07], [12.0, 1.63, 0.27],
    [14.0, 1.27, 0.53], [16.0, 0.85, 0.79], [17.6, 0.49, 0.97], [18.8, 0.16, 1.05]];
  const SEG = 56;
  return loft(st.map(([z, r, cy]) => Array.from({ length: SEG + 1 }, (_, j) => {
    const a = j / SEG * Math.PI * 2; // from the top, towards the right
    return [Math.sin(a) * r, FY + cy + Math.cos(a) * r * 1.05, z, (z - NOSE) / LEN, j / SEG];
  })), mat, false);
}

function engine(mats, fanTex) {
  const g = new THREE.Group();
  const shell = (profile, mat) => {
    const m = new THREE.Mesh(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), 40), mat);
    m.rotation.x = Math.PI / 2; m.castShadow = true; g.add(m); return m;
  };
  shell([[0.93, -1.86], [1.04, -1.55], [1.11, -0.7], [1.09, 0.2], [0.99, 0.9], [0.84, 1.45]], mats.white);
  shell([[0.84, 1.45], [0.93, -1.86]], mats.duct);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.985, 0.085, 10, 40), mats.chrome);
  lip.position.z = -1.84; g.add(lip);
  const fan = new THREE.Mesh(new THREE.CircleGeometry(0.93, 32), new THREE.MeshStandardMaterial({ map: fanTex, roughness: 0.35, metalness: 0.6 }));
  fan.rotation.y = Math.PI; fan.position.z = -1.35; g.add(fan);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.55, 20), mats.duct);
  spinner.rotation.x = -Math.PI / 2; spinner.position.z = -1.62; g.add(spinner);
  shell([[0.66, 1.2], [0.58, 1.9], [0.46, 2.35]], mats.hot);
  const plug = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.0, 20), mats.hot);
  plug.rotation.x = Math.PI / 2; plug.position.z = 2.65; g.add(plug);
  return { g, fan };
}

export function buildA320Airframe(ac, fanTex) {
  const g = ac.group;
  const paint = o => new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0.08, clearcoat: 0.7, clearcoatRoughness: 0.22, envMapIntensity: 0.9, ...o });
  const mats = {
    body: paint({ map: fuselagePaint() }),
    fin: paint({ map: finPaint() }),
    white: paint({ color: 0xeceef1 }),
    wing: paint({ color: 0xb9bfc7, roughness: 0.38, metalness: 0.25 }),
    blue: paint({ color: 0x0f4a8f }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd5d9de, metalness: 1, roughness: 0.18 }),
    duct: new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide }),
    hot: new THREE.MeshStandardMaterial({ color: 0x6d665e, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide }),
  };
  g.add(fuselage(mats.body));

  ac.fans = [];
  for (const side of [-1, 1]) {
    // wing: root, fuselage side, kink, tip
    g.add(surface([
      { x: 0.6, y: FY - 1.20, z: -5.7, c: 7.9, t: 0.14 },
      { x: 1.9, y: FY - 1.12, z: -5.0, c: 7.1, t: 0.135 },
      { x: 6.4, y: FY - 0.76, z: -2.7, c: 4.55, t: 0.115 },
      { x: 17.0, y: FY + 0.14, z: 2.75, c: 1.7, t: 0.10 },
    ], side, mats.wing));
    // sharklet
    g.add(surface([
      { x: 17.0, y: FY + 0.14, z: 2.75, c: 1.7, t: 0.10 },
      { x: 17.55, y: FY + 0.38, z: 3.15, c: 1.45, t: 0.09, cant: 35 },
      { x: 17.85, y: FY + 0.95, z: 3.65, c: 1.15, t: 0.08, cant: 68 },
      { x: 18.0, y: FY + 2.45, z: 4.95, c: 0.55, t: 0.08, cant: 84 },
    ], side, mats.blue));
    // tailplane
    g.add(surface([
      { x: 0.4, y: FY + 0.55, z: 12.6, c: 3.9, t: 0.10 },
      { x: 6.2, y: FY + 1.12, z: 15.9, c: 1.35, t: 0.09 },
    ], side, mats.wing));
    // flap track fairings
    for (const [x, y, z] of [[3.6, FY - 1.3, 1.6], [8.4, FY - 0.9, 2.4], [11.9, FY - 0.6, 3.6]]) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mats.wing);
      f.scale.set(0.2, 0.26, 1.55); f.position.set(side * x, y, z); g.add(f);
    }
    const e = engine(mats, fanTex);
    e.g.position.set(side * 5.75, FY - 1.85, -3.9);
    g.add(e.g); ac.fans.push(e.fan);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 2.9), mats.white);
    pylon.position.set(side * 5.75, FY - 0.82, -2.7); pylon.rotation.x = -0.08; g.add(pylon);
  }
  // fin: upright, so the sections are built here (u runs along the chord, v up the fin)
  const finSec = (y, z, c, v) => {
    const pts = [];
    const add = (s, k) => pts.push([thick(s, 0.1) * c * k, y, z + s * c, s, v]);
    for (let i = STEPS; i >= 0; i--) add((i / STEPS) ** 1.7, 1);
    for (let i = 1; i <= STEPS; i++) add((i / STEPS) ** 1.7, -1);
    return pts;
  };
  g.add(loft([finSec(FY + 1.3, 9.6, 7.2, 0), finSec(FY + 2.2, 11.1, 5.8, 0.14), finSec(FY + 8.2, 16.3, 2.1, 1)], mats.fin));
}
