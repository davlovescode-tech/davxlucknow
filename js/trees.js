// FlyDav Lucknow - trees planted where the satellite photo shows leaves.
import * as THREE from 'three';

const GRID = 7.5, SIZE = 192; // metres between possible trees; pixels each tile is studied at
let mesh = null, max = 0, reach = 0, canvas, ctx;
const spots = new WeakMap(); // ground tile -> its trees
let last = { x: 1e9, z: 1e9, sig: '' };

const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

// a spray of small leaves; the small solid square in the corner is for the trunk
function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 430; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 56;
    const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r;
    const light = 140 + rnd() * 115;
    g.fillStyle = `rgb(${light * 0.9 | 0},${light | 0},${light * 0.74 | 0})`;
    g.beginPath(); g.ellipse(x, y, 6.5, 3.4, rnd() * Math.PI, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#fff'; g.fillRect(0, 0, 6, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// a crown of leaf sprays facing every way, on a short trunk
function shape(low) {
  const p = [], n = [], uv = [], c = [], count = low ? 13 : 26, half = low ? 0.66 : 0.52;
  const out = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), at = new THREE.Vector3(), nrm = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const y = 1 - (i + 0.5) / count * 1.75, ring = Math.sqrt(1 - y * y), a = i * 2.39996;
    out.set(Math.cos(a) * ring, y, Math.sin(a) * ring);
    const reachOut = 0.5 + hash(i, 3) * 0.34;
    at.set(out.x * reachOut, 1.45 + out.y * reachOut * 0.85, out.z * reachOut);
    side.set(hash(i, 5) - 0.5, hash(i, 7) - 0.5, hash(i, 9) - 0.5).cross(out).normalize();
    up.crossVectors(out, side);
    nrm.copy(out); nrm.y += 0.45; nrm.normalize(); // lit like one round crown, not like flat cards
    const shade = 0.5 + 0.5 * THREE.MathUtils.clamp((at.y - 0.8) / 1.2, 0, 1);
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      p.push(at.x + (side.x * su + up.x * sv) * half, at.y + (side.y * su + up.y * sv) * half, at.z + (side.z * su + up.z * sv) * half);
      n.push(nrm.x, nrm.y, nrm.z); uv.push(0.5 + su * 0.43, 0.5 + sv * 0.43); c.push(shade, shade, shade);
    }
  }
  const trunk = new THREE.CylinderGeometry(0.08, 0.14, 1.2, 5).toNonIndexed(), tp = trunk.attributes.position, tn = trunk.attributes.normal, bark = new THREE.Color(0x8a6248);
  for (let i = 0; i < tp.count; i++) {
    p.push(tp.getX(i), tp.getY(i) + 0.6, tp.getZ(i)); n.push(tn.getX(i), tn.getY(i), tn.getZ(i)); uv.push(0.02, 0.98); c.push(bark.r, bark.g, bark.b);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data, size] of [['position', p, 3], ['normal', n, 3], ['uv', uv, 2], ['color', c, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  return g;
}

function foliage() {
  const m = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.4, vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  // keep the crown's own normals on both faces, or half of every spray turns black
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);'); };
  return m;
}

export function initTrees(scene, low) {
  max = low ? 1400 : 5000; reach = low ? 380 : 800;
  mesh = new THREE.InstancedMesh(shape(low), foliage(), max);
  mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = !low;
  mesh.setColorAt(0, new THREE.Color());
  scene.add(mesh);
  canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
  ctx = canvas.getContext('2d', { willReadFrequently: true });
}

// look through one ground tile for dark, grainy green: fields and water are smooth, leaves are not
function study(n) {
  let list = spots.get(n);
  if (list) return list;
  list = [];
  const image = n.mesh.material.map.image;
  ctx.drawImage(image, 0, 0, SIZE, SIZE);
  const d = ctx.getImageData(0, 0, SIZE, SIZE).data;
  const w = n.x1 - n.x0, h = n.z1 - n.z0;
  for (let gx = Math.ceil(n.x0 / GRID); gx * GRID < n.x1; gx++) for (let gz = Math.ceil(n.z0 / GRID); gz * GRID < n.z1; gz++) {
    const x = (gx + (hash(gx, gz) - 0.5) * 0.8) * GRID, z = (gz + (hash(gz, gx + 9) - 0.5) * 0.8) * GRID;
    const u = Math.floor((x - n.x0) / w * SIZE), v = Math.floor((z - n.z0) / h * SIZE);
    if (u < 2 || v < 2 || u >= SIZE - 2 || v >= SIZE - 2) continue;
    let r = 0, g = 0, b = 0, l = 0, l2 = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const i = ((v + dy) * SIZE + u + dx) * 4, lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      r += d[i]; g += d[i + 1]; b += d[i + 2]; l += lum; l2 += lum * lum;
    }
    r /= 9; g /= 9; b /= 9; l /= 9;
    const grain = Math.sqrt(Math.max(0, l2 / 9 - l * l));
    if (l < 24 || l > 118 || g < r * 1.03 || g < b * 1.01 || g - (r + b) / 2 < 4 || grain < 4.5) continue;
    list.push({ x, z, size: 1.9 + hash(gx + 3, gz - 5) * 2, r: r / 255, g: g / 255, b: b / 255 });
  }
  spots.set(n, list);
  return list;
}

const dummy = new THREE.Object3D(), tone = new THREE.Color(), bright = new THREE.Color(0x6f8f45);

// plant the trees around the plane; blocked() keeps them out of buildings
export function updateTrees(p, height, ground, blocked, version) {
  if (!mesh) return;
  if (height > 1100) { mesh.count = 0; last.sig = ''; return; }
  const near = [];
  for (const n of ground) {
    if (n.z < 16 || !n.mesh) continue;
    if (Math.hypot(Math.max(n.x0 - p.x, 0, p.x - n.x1), Math.max(n.z0 - p.z, 0, p.z - n.z1)) < reach) near.push(n);
  }
  const sig = near.map(n => n.z + '/' + n.x + '/' + n.y).sort().join() + '|' + version;
  if (sig === last.sig && Math.hypot(p.x - last.x, p.z - last.z) < 90) return;
  last = { x: p.x, z: p.z, sig };
  let found = [];
  for (const n of near) for (const s of study(n)) {
    s.d = Math.hypot(s.x - p.x, s.z - p.z);
    if (s.d < reach) found.push(s);
  }
  found.sort((a, b) => a.d - b.d);
  let count = 0;
  for (const s of found) {
    if (count >= max) break;
    if (blocked(s.x, s.z)) continue;
    const size = s.size * Math.min(1, (reach - s.d) / 120 + 0.25); // they grow in rather than pop
    dummy.position.set(s.x, 0, s.z); dummy.rotation.y = s.x * 7.3; dummy.scale.set(size, size * 1.15, size); dummy.updateMatrix();
    mesh.setMatrixAt(count, dummy.matrix);
    // leaf colour follows the photo, lifted so the crown reads in sunlight
    tone.setRGB(s.r, s.g, s.b, THREE.SRGBColorSpace).lerp(bright, 0.5).multiplyScalar(0.8 + hash(s.z, s.x) * 0.45);
    mesh.setColorAt(count++, tone);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
}
export const treeCount = () => mesh?.count || 0;
