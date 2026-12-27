// FlyDav Lucknow - lofted airframe parts, and the A320neo built from them.
// Nose points to -z, the fuselage centreline is FY above the ground.
import * as THREE from 'three';
import { rad } from './g.js';
import { LAYOUTS } from './liveries.js';

export const FY = 3.6;

// join rings of equal length into a skin; flips the winding if the solid came out inside-out
export function loft(rings, mat, closedEnds = true) {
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
export const surface = (secs, side, mat) => loft(secs.map((s, i) => section(s, side, i / (secs.length - 1))), mat);

// ---------- parts ----------
// a tube lofted through stations [z, radius, centre height]; u runs nose to tail for the paint
export function fuselageLoft(stations, { y = 0, sy = 1.05, layout }, mat) {
  const L = LAYOUTS[layout], SEG = 56;
  return loft(stations.map(([z, r, cy]) => Array.from({ length: SEG + 1 }, (_, j) => {
    const a = j / SEG * Math.PI * 2; // from the top, towards the right
    return [Math.sin(a) * r, y + cy + Math.cos(a) * r * sy, z, (z - L.nose) / L.len, j / SEG];
  })), mat, false);
}
// upright fin through sections [height, leading edge z, chord]; u along the chord, v up the fin
export function finLoft(secs, mat) {
  const y0 = secs[0][0], h = secs[secs.length - 1][0] - y0;
  return loft(secs.map(([y, z, c]) => {
    const v = (y - y0) / h, pts = [];
    const add = (s, k) => pts.push([thick(s, 0.1) * c * k, y, z + s * c, s, v]);
    for (let i = STEPS; i >= 0; i--) add((i / STEPS) ** 1.7, 1);
    for (let i = 1; i <= STEPS; i++) add((i / STEPS) ** 1.7, -1);
    return pts;
  }), mat);
}

const METAL = {
  chrome: new THREE.MeshStandardMaterial({ color: 0xd5d9de, metalness: 1, roughness: 0.18 }),
  duct: new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide }),
  hot: new THREE.MeshStandardMaterial({ color: 0x6d665e, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide }),
};

// a high-bypass turbofan, about 3.3 m long at scale 1
export function engine(mats, fanTex) {
  const g = new THREE.Group();
  const shell = (profile, mat) => {
    const m = new THREE.Mesh(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), 40), mat);
    m.rotation.x = Math.PI / 2; m.castShadow = true; g.add(m); return m;
  };
  shell([[0.93, -1.86], [1.04, -1.55], [1.11, -0.7], [1.09, 0.2], [0.99, 0.9], [0.84, 1.45]], mats.engine);
  shell([[0.84, 1.45], [0.93, -1.86]], METAL.duct);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.985, 0.085, 10, 40), METAL.chrome);
  lip.position.z = -1.84; g.add(lip);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.108, 1.096, 0.2, 40, 1, true), mats.ring);
  band.rotation.x = -Math.PI / 2; band.position.z = -1.0; g.add(band);
  const fan = new THREE.Mesh(new THREE.CircleGeometry(0.93, 32), new THREE.MeshStandardMaterial({ map: fanTex, roughness: 0.35, metalness: 0.6 }));
  fan.rotation.y = Math.PI; fan.position.z = -1.35; g.add(fan);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.55, 20), METAL.duct);
  spinner.rotation.x = -Math.PI / 2; spinner.position.z = -1.62; g.add(spinner);
  shell([[0.66, 1.2], [0.58, 1.9], [0.46, 2.35]], METAL.hot);
  const plug = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.0, 20), METAL.hot);
  plug.rotation.x = Math.PI / 2; plug.position.z = 2.65; g.add(plug);
  return { g, fan };
}

export function buildA320Airframe(ac, fanTex, mats) {
  const g = ac.group;
  // z, radius, centre height relative to FY
  const st = [[-18.8, 0.03, -0.30], [-18.65, 0.36, -0.29], [-18.3, 0.69, -0.26], [-17.7, 1.05, -0.21], [-16.9, 1.38, -0.14], [-15.9, 1.64, -0.07],
    [-14.6, 1.85, -0.02], [-13.0, 1.95, 0], [-6, 1.975, 0], [2, 1.975, 0], [8.0, 1.975, 0], [10.0, 1.89, 0.07], [12.0, 1.63, 0.27],
    [14.0, 1.27, 0.53], [16.0, 0.85, 0.79], [17.6, 0.49, 0.97], [18.8, 0.16, 1.05]];
  g.add(fuselageLoft(st, { y: FY, layout: 'a320' }, mats.body));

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
    ], side, mats.tip));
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
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 2.9), mats.engine);
    pylon.position.set(side * 5.75, FY - 0.82, -2.7); pylon.rotation.x = -0.08; g.add(pylon);
  }
  g.add(finLoft([[FY + 1.3, 9.6, 7.2], [FY + 2.2, 11.1, 5.8], [FY + 8.2, 16.3, 2.1]], mats.fin));
}
