/* ============================================================
   FLY X DAV · Lucknow Flight Simulator
   Three.js procedural world · 5 aircraft · mobile + desktop
   Crafted by Daviccino · Instagram @chocosdealer
   ============================================================ */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

/* ---------------- helpers ---------------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const DEG = Math.PI / 180;

function M(color, opts = {}) {
  return new THREE.MeshLambertMaterial(Object.assign({ color }, opts));
}
function BM(color) { return new THREE.MeshBasicMaterial({ color }); }

/* livery */
const L = {
  white: 0xf7f2e8, red: 0xd81e2c, orange: 0xff7a1a, gray: 0xb9bec7,
  engine: 0xe9e5db, dark: 0x20242c, glass: 0x18222e, gold: 0xd8a641,
  sand: 0xd3bd93, sandDark: 0xbfa878, stealth: 0x31353c,
};
const matWhite = M(L.white);
const matGray = M(L.gray);
const matEngine = M(L.engine);
const matGlass = M(L.glass);
const matRed = M(L.red);
const matOrange = M(L.orange);
const matDark = M(L.dark);
const wingMat = M(L.gray, { side: THREE.DoubleSide });
const sandMat = M(L.sand);
const sandDarkMat = M(L.sandDark);
const goldMat = M(L.gold);
const stealthMat = M(L.stealth, { side: THREE.DoubleSide });

/* swept-wing geometry: span +X, chord +Z (leading edge at z=0) */
function wingGeom(rootChord, tipChord, span, sweep, thickness) {
  const t = thickness / 2;
  const P = [
    [0, t, 0], [0, -t, 0], [0, t, rootChord], [0, -t, rootChord],
    [span, t, sweep], [span, -t, sweep], [span, t, sweep + tipChord], [span, -t, sweep + tipChord],
  ];
  const quads = [
    [0, 2, 6, 4], // top
    [1, 5, 7, 3], // bottom
    [1, 0, 4, 5], // leading
    [2, 3, 7, 6], // trailing
    [4, 6, 7, 5], // tip
  ];
  const pos = [];
  for (const [a, b, c, d] of quads) {
    pos.push(...P[a], ...P[b], ...P[c], ...P[a], ...P[c], ...P[d]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}
function addWing(parent, geom, x, y, z, mirror) {
  const g = mirror ? geom.clone().scale(-1, 1, 1) : geom;
  const mesh = new THREE.Mesh(g, wingMat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/* ---------------- renderer / scene ---------------- */
const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  document.getElementById('loadingText').textContent = 'WebGL not available on this device/browser.';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdfe9f0, 2500, 15000);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 40000);
camera.position.set(0, 800, 2400);

const hemi = new THREE.HemisphereLight(0xcfe4f5, 0x8a8f76, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d8, 1.15);
sun.position.set(3500, 4500, 1800);
scene.add(sun);

/* sky dome */
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  fog: false,
  uniforms: { topColor: { value: new THREE.Color(0x2e6ec8) }, horizonColor: { value: new THREE.Color(0xdfe9f0) } },
  vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `varying vec3 vPos; uniform vec3 topColor; uniform vec3 horizonColor;
    void main(){ float h = clamp(normalize(vPos).y, 0.0, 1.0);
    vec3 c = mix(horizonColor, topColor, pow(h, 0.6));
    gl_FragColor = vec4(c, 1.0); }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(24000, 24, 12), skyMat);
scene.add(sky);

/* ---------------- ground ---------------- */
const WORLD = 12000;
const RIVER_PTS = [
  [-6000, -1000], [-3000, -800], [-1500, -600], [-200, -380],
  [800, -250], [2000, 100], [4000, 700], [6000, 1200],
];
const riverCurve = new THREE.CatmullRomCurve3(RIVER_PTS.map(p => new THREE.Vector3(p[0], 0, p[1])));
const riverSamples = riverCurve.getPoints(240);

const RWY = { x: 2400, z: 1400, len: 2400, w: 60 };

function makeGroundTexture() {
  const S = 2048;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const toX = wx => (wx + WORLD / 2) / WORLD * S;
  const toY = wz => (WORLD / 2 - wz) / WORLD * S;
  const SC = S / WORLD; // px per meter

  g.fillStyle = '#8f9569';
  g.fillRect(0, 0, S, S);

  // terrain noise patches
  for (let i = 0; i < 700; i++) {
    const r = rand(6, 40);
    g.fillStyle = Math.random() < 0.5 ? 'rgba(120,128,80,0.25)' : 'rgba(150,150,110,0.22)';
    g.beginPath();
    g.arc(rand(0, S), rand(0, S), r, 0, Math.PI * 2);
    g.fill();
  }

  // city area
  g.fillStyle = 'rgba(146,147,138,0.55)';
  g.fillRect(toX(-3600), toY(3600), 7200 * SC, 7200 * SC);

  // parks
  const park = (x, z, w, d, col) => {
    g.fillStyle = col;
    g.fillRect(toX(x - w / 2), toY(z + d / 2), w * SC, d * SC);
  };
  park(400, 900, 700, 420, '#4d7a38');    // Janeshwar Mishra Park
  park(-1500, 300, 520, 420, '#527c3d');  // university green
  park(2500, -500, 420, 320, '#4d7a38');
  park(-900, -1500, 380, 300, '#57813f');

  // main avenues grid
  g.strokeStyle = '#3d3e43';
  for (let wx = -3600; wx <= 3600; wx += 450) {
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(toX(wx), toY(-3600)); g.lineTo(toX(wx), toY(3600)); g.stroke();
    g.beginPath(); g.moveTo(toX(-3600), toY(wx)); g.lineTo(toX(3600), toY(wx)); g.stroke();
  }
  // minor streets
  g.strokeStyle = 'rgba(70,71,76,0.65)';
  g.lineWidth = 1;
  for (let wx = -3600; wx <= 3600; wx += 150) {
    g.beginPath(); g.moveTo(toX(wx), toY(-3600)); g.lineTo(toX(wx), toY(3600)); g.stroke();
    g.beginPath(); g.moveTo(toX(-3600), toY(wx)); g.lineTo(toX(3600), toY(wx)); g.stroke();
  }

  // plaza near Imambara
  g.fillStyle = '#c2b18c';
  g.fillRect(toX(-900), toY(-500), 800 * SC, 800 * SC);
  // riverbank greenery
  g.fillStyle = 'rgba(84,122,60,0.5)';
  riverSamples.forEach((p, i) => {
    if (i % 4) return;
    g.beginPath();
    g.arc(toX(p.x), toY(p.z), rand(8, 22) * SC * 3, 0, Math.PI * 2);
    g.fill();
  });

  // airport apron
  g.fillStyle = '#56575c';
  g.fillRect(toX(RWY.x - RWY.len / 2 - 100), toY(RWY.z + 220), (RWY.len + 200) * SC, 440 * SC);

  // river
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const drawRiver = (width, color) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    riverSamples.forEach((p, i) => {
      const x = toX(p.x), y = toY(p.z);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    });
    g.stroke();
  };
  drawRiver(30 * SC, '#2f5d8f');
  drawRiver(20 * SC, '#3f74ad');

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

const groundTex = makeGroundTexture();
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(WORLD, WORLD),
  new THREE.MeshLambertMaterial({ map: groundTex })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

/* distant horizon plane */
const farGround = new THREE.Mesh(
  new THREE.PlaneGeometry(90000, 90000),
  M(0x6f7a58)
);
farGround.rotation.x = -Math.PI / 2;
farGround.position.y = -3;
scene.add(farGround);

/* ---------------- buildings ---------------- */
const EXCLUDE = [
  { x: -500, z: -900, w: 320, d: 220 },   // Imambara complex
  { x: -330, z: -700, w: 120, d: 120 },   // Rumi Darwaza
  { x: -250, z: -640, w: 60, d: 60 },     // clock tower
  { x: -700, z: -1080, w: 120, d: 100 },  // Asafi mosque
  { x: 2400, z: 1400, w: 3000, d: 560 },  // airport
  { x: 900, z: -1500, w: 320, d: 320 },   // stadium
  { x: -900, z: 600, w: 60, d: 60 },      // TV tower
  { x: 400, z: 900, w: 760, d: 480 },     // big park
  { x: -1500, z: 300, w: 560, d: 460 },
  { x: 2500, z: -500, w: 460, d: 360 },
  { x: -900, z: -1500, w: 420, d: 340 },
];
function excluded(x, z) {
  for (const r of EXCLUDE) {
    if (Math.abs(x - r.x) < r.w / 2 + 40 && Math.abs(z - r.z) < r.d / 2 + 40) return true;
  }
  return false;
}
function nearRiver(x, z, d) {
  for (const p of riverSamples) {
    const dx = p.x - x, dz = p.z - z;
    if (dx * dx + dz * dz < d * d) return true;
  }
  return false;
}

const DISTRICTS = [
  { cx: 400, cz: -200, r: 700, n: 150, hMin: 28, hMax: 92, glassy: 0.5 },   // Hazratganj
  { cx: 1100, cz: 300, r: 850, n: 170, hMin: 22, hMax: 74, glassy: 0.45 },  // Gomti Nagar
  { cx: -700, cz: -1250, r: 620, n: 190, hMin: 7, hMax: 17, glassy: 0 },    // old city
  { cx: -400, cz: 400, r: 900, n: 120, hMin: 12, hMax: 40, glassy: 0.15 },
  { cx: 0, cz: 0, r: 2500, n: 260, hMin: 8, hMax: 30, glassy: 0.1 },
  { cx: 3200, cz: 800, r: 1500, n: 80, hMin: 6, hMax: 16, glassy: 0 },
  { cx: -3200, cz: 1600, r: 1600, n: 80, hMin: 5, hMax: 12, glassy: 0 },
];
const PALETTE = [0xb8b2a6, 0xa8a196, 0xc7b89a, 0x9b9488, 0xb0a898, 0x8e8d86];
const GLASSY = [0x7f9fb5, 0x6d8ca6, 0x54718a, 0x9db4c4];

const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
buildingGeo.translate(0, 0.5, 0);
const buildingMat = new THREE.MeshLambertMaterial();
const totalB = DISTRICTS.reduce((s, d) => s + d.n, 0);
const buildings = new THREE.InstancedMesh(buildingGeo, buildingMat, totalB);
{
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  let i = 0;
  for (const d of DISTRICTS) {
    let placed = 0, guard = 0;
    while (placed < d.n && guard < d.n * 30) {
      guard++;
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * d.r;
      const x = d.cx + Math.cos(a) * rr;
      const z = d.cz + Math.sin(a) * rr;
      if (nearRiver(x, z, 110) || excluded(x, z)) continue;
      const w = rand(26, 64), dep = rand(26, 64);
      const h = rand(d.hMin, d.hMax);
      m4.makeRotationY(rand(-0.2, 0.2));
      m4.scale(new THREE.Vector3(w, h, dep));
      m4.setPosition(x, 0, z);
      buildings.setMatrixAt(i, m4);
      const useGlass = Math.random() < d.glassy;
      col.setHex(useGlass ? GLASSY[(Math.random() * GLASSY.length) | 0] : PALETTE[(Math.random() * PALETTE.length) | 0]);
      col.offsetHSL(0, 0, rand(-0.05, 0.05));
      buildings.setColorAt(i, col);
      i++; placed++;
    }
  }
  buildings.count = i;
  buildings.instanceMatrix.needsUpdate = true;
  if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
}
scene.add(buildings);

/* ---------------- landmarks ---------------- */
function domeMesh(r, mat) {
  const g = new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  return new THREE.Mesh(g, mat);
}
function finial(r, h) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.16, h, 6), goldMat);
  pole.position.y = h / 2;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r * 0.34, 8, 8), goldMat);
  ball.position.y = h + r * 0.34;
  g.add(pole, ball);
  return g;
}

function addFinial(parent, r, h, x, y, z) {
  const f = finial(r, h);
  f.position.set(x, y, z);
  parent.add(f);
}

/* Bara Imambara */
function buildImambara(x, z) {
  const G = new THREE.Group();
  G.position.set(x, 0, z);
  const plat = new THREE.Mesh(new THREE.BoxGeometry(220, 6, 110), sandDarkMat);
  plat.position.y = 3;
  G.add(plat);
  const hall = new THREE.Mesh(new THREE.BoxGeometry(140, 30, 52), sandMat);
  hall.position.set(-10, 21, 0);
  G.add(hall);
  // arched facade (east side, facing +X)
  for (const dz of [-14, 0, 14]) {
    const archR = dz === 0 ? 10 : 7.5;
    const inset = new THREE.Mesh(new THREE.BoxGeometry(5, archR * 1.9, archR * 1.6), M(0x4a3c2c));
    inset.position.set(62, archR * 0.95, dz * 1.3);
    G.add(inset);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(archR, 1.3, 8, 18, Math.PI), sandDarkMat);
    arc.rotation.y = Math.PI / 2;
    arc.position.set(62.5, archR * 1.9, dz * 1.3);
    G.add(arc);
  }
  // domes
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15, 7, 20), sandMat);
  drum.position.set(-10, 39, 0);
  G.add(drum);
  const bigDome = domeMesh(14.5, sandMat);
  bigDome.position.set(-10, 42, 0);
  G.add(bigDome);
  addFinial(G, 3, 6, -10, 56.5, 0);
  for (const dz of [-17, 17]) {
    const d2 = domeMesh(8.5, sandMat);
    d2.position.set(-10, 36, dz);
    G.add(d2);
    addFinial(G, 2, 4.5, -10, 44.5, dz);
  }
  // corner minarets
  for (const [mx, mz] of [[95, 45], [95, -45]]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.5, 24, 8), sandMat);
    t.position.set(mx - 5, 18, mz);
    G.add(t);
    const cap = domeMesh(4.8, sandDarkMat);
    cap.position.set(mx - 5, 30.5, mz);
    G.add(cap);
    addFinial(G, 1.8, 4, mx - 5, 35.5, mz);
  }
  // courtyard walls
  for (const [w, d, ox, oz] of [[240, 3, 0, 52], [240, 3, 0, -52], [3, 100, 115, 0], [3, 100, -115, 0]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 5, d), sandDarkMat);
    wall.position.set(ox, 2.5, oz);
    G.add(wall);
  }
  scene.add(G);
}

/* Rumi Darwaza */
function buildRumiDarwaza(x, z) {
  const G = new THREE.Group();
  G.position.set(x, 0, z);
  const base = new THREE.Mesh(new THREE.BoxGeometry(16, 18, 36), sandMat);
  base.position.y = 9;
  G.add(base);
  // central opening (dark, visible from both sides along X)
  const open = new THREE.Mesh(new THREE.BoxGeometry(17, 11, 12), M(0x3c3125));
  open.position.y = 6.5;
  G.add(open);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(6, 1.5, 8, 18, Math.PI), sandDarkMat);
  arch.rotation.y = Math.PI / 2;
  arch.position.y = 11;
  G.add(arch);
  // top pavilion (octagonal)
  const pav = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7.5, 9, 8), sandMat);
  pav.position.y = 22.5;
  G.add(pav);
  const cap = domeMesh(6.2, sandDarkMat);
  cap.position.y = 27.5;
  G.add(cap);
  addFinial(G, 2, 4.5, 0, 34, 0);
  scene.add(G);
}

/* Husainabad Clock Tower */
function buildClockTower(x, z) {
  const G = new THREE.Group();
  G.position.set(x, 0, z);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.6, 50, 12), M(0xb3543e));
  shaft.position.y = 25;
  G.add(shaft);
  for (const h of [12, 24, 36, 46]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(4.0 - h * 0.012, 4.0 - h * 0.012, 1.4, 12), M(0xe8ded0));
    band.position.y = h;
    G.add(band);
  }
  const clockMat = BM(0xf2ead8);
  for (const rotY of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(2.6, 20), clockMat);
    face.position.set(Math.sin(rotY) * 3.55, 47, Math.cos(rotY) * 3.55);
    face.rotation.y = rotY;
    G.add(face);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2, 0.1), BM(0x20242c));
    hand.position.set(Math.sin(rotY) * 3.62, 47.5, Math.cos(rotY) * 3.62);
    hand.rotation.y = rotY;
    G.add(hand);
  }
  const cap = domeMesh(3.8, M(0x8a3f2e));
  cap.position.y = 50.5;
  G.add(cap);
  addFinial(G, 1.6, 5, 0, 57, 0);
  scene.add(G);
}

/* mosque with minarets */
function buildMosque(x, z) {
  const G = new THREE.Group();
  G.position.set(x, 0, z);
  const hall = new THREE.Mesh(new THREE.BoxGeometry(60, 16, 26), sandMat);
  hall.position.y = 8;
  G.add(hall);
  for (const dx of [-18, 0, 18]) {
    const d = domeMesh(7, sandDarkMat);
    d.position.set(dx, 16, 0);
    G.add(d);
    addFinial(G, 1.6, 4, dx, 23.5, 0);
  }
  for (const dx of [-26, 26]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 30, 8), sandMat);
    t.position.set(dx, 15, 14);
    G.add(t);
    const cap = domeMesh(2.9, sandDarkMat);
    cap.position.set(dx, 30.6, 14);
    G.add(cap);
  }
  scene.add(G);
}

/* Ekana-style stadium */
function buildStadium(x, z) {
  const G = new THREE.Group();
  G.position.set(x, 0, z);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(120, 130, 26, 32, 1, true), M(0xcfc8b8, { side: THREE.DoubleSide }));
  bowl.position.y = 13;
  G.add(bowl);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(122, 4, 8, 32), M(0x9aa7b5));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 27;
  G.add(rim);
  const field = new THREE.Mesh(new THREE.CircleGeometry(100, 28), M(0x3f7c34));
  field.rotation.x = -Math.PI / 2;
  field.position.y = 0.3;
  G.add(field);
  const pitch = new THREE.Mesh(new THREE.BoxGeometry(3, 0.4, 22), M(0xc9b483));
  pitch.position.y = 0.5;
  G.add(pitch);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const tx = Math.cos(a) * 145, tz = Math.sin(a) * 145;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.8, 46, 6), M(0x8b9099));
    mast.position.set(tx, 23, tz);
    G.add(mast);
    const head = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 1.5), BM(0xfdf6d8));
    head.position.set(tx * 0.9, 46, tz * 0.9);
    head.lookAt(0, 46, 0);
    G.add(head);
  }
  scene.add(G);
}

/* TV tower */
function buildTVTower(x, z) {
  const G = new THREE.Group();
  G.position.set(x, 0, z);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 9, 150, 10), M(0x9aa0a8));
  shaft.position.y = 75;
  G.add(shaft);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(11, 9, 14, 12), M(0x8b929c));
  pod.position.y = 152;
  G.add(pod);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 40, 6), M(0xb3463a));
  antenna.position.y = 178;
  G.add(antenna);
  scene.add(G);
}

/* Airport (LKO) */
function buildAirport() {
  const G = new THREE.Group();
  const runway = new THREE.Mesh(new THREE.BoxGeometry(RWY.len, 0.6, RWY.w), M(0x35363b));
  runway.position.set(RWY.x, 0.3, RWY.z);
  G.add(runway);
  const dashMat = BM(0xe8e8e2);
  for (let i = -11; i <= 11; i++) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(26, 0.7, 2.6), dashMat);
    dash.position.set(RWY.x + i * 100, 0.42, RWY.z);
    G.add(dash);
  }
  for (const ex of [RWY.x - RWY.len / 2 + 12, RWY.x + RWY.len / 2 - 12]) {
    for (let i = -2; i <= 2; i++) {
      const th = new THREE.Mesh(new THREE.BoxGeometry(18, 0.7, 2.2), dashMat);
      th.position.set(ex, 0.42, RWY.z + i * 9);
      G.add(th);
    }
  }
  // terminal
  const term = new THREE.Mesh(new THREE.BoxGeometry(340, 20, 70), M(0x9aa5b1));
  term.position.set(RWY.x - 200, 10, RWY.z - 180);
  G.add(term);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(336, 12, 66), M(0x6d8ca6));
  glass.position.set(RWY.x - 200, 9, RWY.z - 178);
  G.add(glass);
  // control tower
  const ct = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 34, 10), M(0xaeb6bf));
  ct.position.set(RWY.x + 120, 17, RWY.z - 150);
  G.add(ct);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(8, 6.4, 7, 10), M(0x54718a));
  cab.position.set(RWY.x + 120, 36, RWY.z - 150);
  G.add(cab);
  scene.add(G);
}

/* bridges over the Gomti */
function buildBridges() {
  for (const t of [0.22, 0.42, 0.62, 0.8]) {
    const p = riverCurve.getPoint(t);
    const tan = riverCurve.getTangent(t);
    const ang = Math.atan2(tan.z, tan.x);
    const b = new THREE.Mesh(new THREE.BoxGeometry(26, 2.4, 130), M(0x777a80));
    b.position.set(p.x, 2.2, p.z);
    b.rotation.y = -ang;
    scene.add(b);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8, 0.5, 132), M(0x54565c));
    deck.position.set(p.x, 3.6, p.z);
    deck.rotation.y = -ang;
    scene.add(deck);
  }
}

buildImambara(-500, -900);
buildRumiDarwaza(-330, -700);
buildClockTower(-250, -640);
buildMosque(-700, -1080);
buildStadium(900, -1500);
buildTVTower(-900, 600);
buildAirport();
buildBridges();

/* ---------------- clouds ---------------- */
function makeCloudTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const cloudTex = makeCloudTexture();
const clouds = [];
for (let i = 0; i < 46; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: cloudTex, transparent: true, opacity: rand(0.45, 0.8), depthWrite: false,
  }));
  const a = Math.random() * Math.PI * 2;
  const r = rand(1500, 5800);
  sp.position.set(Math.cos(a) * r, rand(520, 1500), Math.sin(a) * r);
  const s = rand(280, 720);
  sp.scale.set(s, s * 0.42, 1);
  clouds.push(sp);
  scene.add(sp);
}

/* ============================================================
   AIRCRAFT
   Models face -Z (nose forward). Air India style livery.
   ============================================================ */
function windowStrip(g, len, y, x, zLen) {
  for (const side of [1, -1]) {
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, zLen), matRed);
    red.position.set(side * x, y + 0.28, 0);
    g.add(red);
    const org = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, zLen), matOrange);
    org.position.set(side * x, y - 0.34, 0);
    g.add(org);
  }
}

function buildEngine(r, len) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 14), matEngine);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.16, 8, 16), matRed);
  ring.position.z = -len / 2;
  g.add(ring);
  const fan = new THREE.Mesh(new THREE.CircleGeometry(r * 0.92, 14), BM(0x2a2f38));
  fan.position.z = -len / 2 - 0.05;
  g.add(fan);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 0.3, r * 0.8, 10), matDark);
  cone.rotation.x = -Math.PI / 2;
  cone.position.z = -len / 2 - r * 0.2;
  g.add(cone);
  return g;
}

function buildA380() {
  const g = new THREE.Group();
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 36, 22), matWhite);
  fus.rotation.x = Math.PI / 2;
  fus.scale.y = 1.22;
  g.add(fus);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(3.5, 20, 14), matWhite);
  nose.scale.set(1, 1.22, 1.5);
  nose.position.z = -18;
  g.add(nose);
  const tailC = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 3.5, 13, 18), matWhite);
  tailC.rotation.x = Math.PI / 2;
  tailC.position.z = 24.5;
  g.add(tailC);
  // upper-deck hint
  const hump = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 20, 16), matWhite);
  hump.rotation.x = Math.PI / 2;
  hump.scale.y = 1.1;
  hump.position.set(0, 2.4, -6);
  g.add(hump);
  // cockpit
  const cock = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.5, 1.2), matGlass);
  cock.position.set(0, 2.6, -19.6);
  cock.rotation.x = 0.28;
  g.add(cock);
  windowStrip(g, 36, 1.0, 3.48, 33);
  // wings
  const wingG = wingGeom(12, 4.2, 21, 7.2, 1.5);
  const wr = addWing(g, wingG, 3.2, -0.7, -5.5, false); wr.rotation.z = 0.06;
  const wl = addWing(g, wingG, -3.2, -0.7, -5.5, true); wl.rotation.z = -0.06;
  // 4 engines
  for (const [ex, ez] of [[8.5, -3.4], [16.5, -1.2]]) {
    for (const s of [1, -1]) {
      const e = buildEngine(1.65, 5.5);
      e.position.set(s * ex, -2.6, ez);
      g.add(e);
      const py = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 3), matGray);
      py.position.set(s * ex, -1.6, ez + 1);
      g.add(py);
    }
  }
  // tail
  const finG = wingGeom(10.5, 5.5, 9.5, 4.6, 1.3);
  const fin = new THREE.Mesh(finG.clone().rotateZ(Math.PI / 2), M(L.red, { side: THREE.DoubleSide }));
  fin.position.set(0, 2.2, 23);
  g.add(fin);
  const finTip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 4.6), matOrange);
  finTip.position.set(0, 10.6, 27.2);
  g.add(finTip);
  const stabG = wingGeom(7.5, 3, 10.5, 3.4, 1.1);
  addWing(g, stabG, 2, 2.4, 25.5, false);
  addWing(g, stabG, -2, 2.4, 25.5, true);
  return g;
}

function buildA320() {
  const g = new THREE.Group();
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 26, 20), matWhite);
  fus.rotation.x = Math.PI / 2;
  fus.scale.y = 1.15;
  g.add(fus);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.8, 18, 12), matWhite);
  nose.scale.set(1, 1.15, 1.45);
  nose.position.z = -13;
  g.add(nose);
  const tailC = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 2.8, 9.5, 16), matWhite);
  tailC.rotation.x = Math.PI / 2;
  tailC.position.z = 17.7;
  g.add(tailC);
  const cock = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 1.0), matGlass);
  cock.position.set(0, 1.7, -14.2);
  cock.rotation.x = 0.28;
  g.add(cock);
  windowStrip(g, 26, 0.75, 2.76, 24);
  const wingG = wingGeom(9.5, 3.2, 14.5, 5.6, 1.2);
  const wr = addWing(g, wingG, 2.7, -0.6, -3.8, false); wr.rotation.z = 0.07;
  const wl = addWing(g, wingG, -2.7, -0.6, -3.8, true); wl.rotation.z = -0.07;
  for (const s of [1, -1]) {
    const e = buildEngine(1.35, 4.4);
    e.position.set(s * 5.6, -2.1, -2.4);
    g.add(e);
    const py = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.3, 2.6), matGray);
    py.position.set(s * 5.6, -1.3, -1.6);
    g.add(py);
  }
  const finG = wingGeom(8.5, 4.4, 7.8, 3.8, 1.1);
  const fin = new THREE.Mesh(finG.clone().rotateZ(Math.PI / 2), M(L.red, { side: THREE.DoubleSide }));
  fin.position.set(0, 1.8, 16.5);
  g.add(fin);
  const finTip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.0, 3.8), matOrange);
  finTip.position.set(0, 8.9, 20);
  g.add(finTip);
  const stabG = wingGeom(6, 2.4, 8, 2.6, 0.9);
  addWing(g, stabG, 1.6, 2, 18.6, false);
  addWing(g, stabG, -1.6, 2, 18.6, true);
  return g;
}

function buildPrivateJet() {
  const g = new THREE.Group();
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 13, 18), matWhite);
  fus.rotation.x = Math.PI / 2;
  g.add(fus);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 12), matWhite);
  nose.scale.set(1, 1, 1.4);
  nose.position.z = -6.5;
  g.add(nose);
  const tailC = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.7, 6, 14), matWhite);
  tailC.rotation.x = Math.PI / 2;
  tailC.position.z = 9.5;
  tailC.rotation.x = Math.PI / 2 + 0.06;
  g.add(tailC);
  const cock = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.9), matGlass);
  cock.position.set(0, 1.0, -6.9);
  cock.rotation.x = 0.3;
  g.add(cock);
  for (let i = 0; i < 5; i++) {
    for (const s of [1, -1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.55), matDark);
      w.position.set(s * 1.68, 0.55, -2.5 + i * 1.5);
      g.add(w);
    }
  }
  const orgStripe = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.25, 13), matOrange);
  orgStripe.position.set(0, -0.85, 0);
  g.add(orgStripe);
  const wingG = wingGeom(6.2, 2.0, 8.5, 3.6, 0.8);
  addWing(g, wingG, 1.6, -0.7, -2.2, false);
  addWing(g, wingG, -1.6, -0.7, -2.2, true);
  for (const s of [1, -1]) {
    const e = buildEngine(0.85, 2.8);
    e.position.set(s * 2.1, 0.2, 6.8);
    g.add(e);
  }
  const finG = wingGeom(5.5, 2.6, 5.2, 2.8, 0.8);
  const fin = new THREE.Mesh(finG.clone().rotateZ(Math.PI / 2), M(L.red, { side: THREE.DoubleSide }));
  fin.position.set(0, 0.8, 8.6);
  g.add(fin);
  const finTip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.6, 2.4), matOrange);
  finTip.position.set(0, 5.6, 11.2);
  g.add(finTip);
  // T-tail stabs on top of fin
  const stabG = wingGeom(4.4, 1.8, 6, 2.4, 0.7);
  addWing(g, stabG, 1.2, 5.6, 10.2, false);
  addWing(g, stabG, -1.2, 5.6, 10.2, true);
  return g;
}

function buildB2() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 12);
  shape.quadraticCurveTo(10, 9, 25, -7);
  shape.lineTo(19, -7);
  shape.lineTo(10, -3);
  shape.lineTo(7, -9);
  shape.lineTo(0, -9);
  shape.lineTo(-7, -9);
  shape.lineTo(-10, -3);
  shape.lineTo(-19, -7);
  shape.lineTo(-25, -7);
  shape.quadraticCurveTo(-10, 9, 0, 12);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 1.1, 0);
  const wing = new THREE.Mesh(geo, stealthMat);
  g.add(wing);
  const blister = new THREE.Mesh(new THREE.SphereGeometry(3.2, 14, 10), M(0x272b32));
  blister.scale.set(1.15, 0.75, 1.9);
  blister.position.set(0, 1.8, -2.5);
  g.add(blister);
  const cock = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 8), matGlass);
  cock.scale.set(1, 0.55, 1.6);
  cock.position.set(0, 2.5, -5.4);
  g.add(cock);
  for (const s of [1, -1]) {
    const ex = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.6, 4.2), BM(0x0c0e11));
    ex.position.set(s * 1.7, 1.4, 6.6);
    g.add(ex);
  }
  // IAF-style roundels
  for (const s of [1, -1]) {
    const outer = new THREE.Mesh(new THREE.CircleGeometry(1.7, 18), BM(0x1a3f8f));
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(s * 11, 1.12, -2);
    g.add(outer);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.95, 18), BM(0xff9933));
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(s * 11, 1.14, -2);
    g.add(inner);
  }
  return g;
}

function buildHelicopter() {
  const g = new THREE.Group();
  const tilt = new THREE.Group(); // visual tilt layer (physics tilts this)
  g.add(tilt);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.75, 18, 14), matWhite);
  body.scale.set(1, 0.95, 1.55);
  tilt.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.45, 14, 10), matGlass);
  nose.scale.set(0.92, 0.85, 1.15);
  nose.position.set(0, 0.15, -1.9);
  tilt.add(nose);
  // livery bands
  const band1 = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.14, 8, 22), matRed);
  band1.position.z = -0.5;
  band1.scale.set(1, 0.95, 1);
  tilt.add(band1);
  const band2 = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.12, 8, 22), matOrange);
  band2.position.z = 0.5;
  band2.scale.set(1, 0.95, 1);
  tilt.add(band2);
  // tail boom
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 7.5, 10), matWhite);
  boom.rotation.x = Math.PI / 2 - 0.07;
  boom.position.set(0, 0.55, 4.6);
  tilt.add(boom);
  const finG = wingGeom(2.0, 1.1, 2.3, 1.1, 0.45);
  const fin = new THREE.Mesh(finG.clone().rotateZ(Math.PI / 2), M(L.orange, { side: THREE.DoubleSide }));
  fin.position.set(0, 0.9, 7.6);
  tilt.add(fin);
  // tail rotor
  const tr = new THREE.Group();
  tr.position.set(0.5, 1.4, 7.6);
  const thub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 8), matDark);
  thub.rotation.z = Math.PI / 2;
  tr.add(thub);
  for (const a of [0, Math.PI / 2]) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.0, 0.16), matDark);
    bl.rotation.x = a;
    tr.add(bl);
  }
  tilt.add(tr);
  // main rotor
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 8), matDark);
  mast.position.y = 2.0;
  tilt.add(mast);
  const rotor = new THREE.Group();
  rotor.position.y = 2.5;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.3, 10), matDark);
  rotor.add(hub);
  for (const a of [0, Math.PI / 2]) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.07, 0.55), matDark);
    bl.rotation.y = a;
    rotor.add(bl);
  }
  tilt.add(rotor);
  // skids
  for (const s of [1, -1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 5.2, 8), matDark);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(s * 1.15, -1.85, 0.2);
    tilt.add(skid);
    for (const zz of [-1.2, 1.4]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 6), matDark);
      strut.position.set(s * 0.85, -1.25, zz);
      strut.rotation.z = s * 0.35;
      tilt.add(strut);
    }
  }
  return { group: g, tilt, rotor, tailRotor: tr };
}

/* aircraft catalogue */
const AIRCRAFT = {
  a380: {
    name: 'AIRBUS A380', build: buildA380, heli: false,
    maxSpeed: 250, minSpeed: 78, accel: 16, pitchRate: 0.75, rollRate: 1.15, yawRate: 0.4,
    rest: 4.5, camDist: 74, camHeight: 24, spawn: [150, 340, 3200],
  },
  a320: {
    name: 'AIRBUS A320', build: buildA320, heli: false,
    maxSpeed: 225, minSpeed: 68, accel: 18, pitchRate: 0.95, rollRate: 1.5, yawRate: 0.5,
    rest: 3.5, camDist: 52, camHeight: 18, spawn: [150, 340, 3200],
  },
  pjet: {
    name: 'PRIVATE JET', build: buildPrivateJet, heli: false,
    maxSpeed: 205, minSpeed: 60, accel: 20, pitchRate: 1.15, rollRate: 1.9, yawRate: 0.6,
    rest: 2.0, camDist: 38, camHeight: 13, spawn: [150, 320, 3200],
  },
  b2: {
    name: 'B-2 SPIRIT', build: buildB2, heli: false,
    maxSpeed: 240, minSpeed: 72, accel: 17, pitchRate: 0.85, rollRate: 1.6, yawRate: 0.45,
    rest: 1.3, camDist: 46, camHeight: 16, spawn: [150, 340, 3200],
  },
  heli: {
    name: 'HELICOPTER', build: buildHelicopter, heli: true,
    maxSpeed: 62, climb: 11, pitchRate: 1.0, rollRate: 1.0, yawRate: 1.1,
    rest: 2.0, camDist: 32, camHeight: 12, spawn: [-500, 140, 200],
  },
};

/* ---------------- crash particles ---------------- */
const boomTex = makeCloudTexture();
const particles = [];
function explode(pos) {
  for (let i = 0; i < 26; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: boomTex, color: Math.random() < 0.5 ? 0xff7a1a : 0xd81e2c,
      transparent: true, opacity: 0.9, depthWrite: false,
    }));
    sp.position.copy(pos);
    sp.scale.setScalar(rand(6, 16));
    sp.userData.v = new THREE.Vector3(rand(-22, 22), rand(8, 38), rand(-22, 22));
    sp.userData.life = rand(0.7, 1.6);
    particles.push(sp);
    scene.add(sp);
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.userData.life -= dt;
    if (p.userData.life <= 0) { scene.remove(p); particles.splice(i, 1); continue; }
    p.userData.v.y -= 28 * dt;
    p.position.addScaledVector(p.userData.v, dt);
    p.material.opacity = clamp(p.userData.life, 0, 1);
    p.scale.addScalar(9 * dt);
  }
}

/* ============================================================
   INPUT — keyboard + touch
   ============================================================ */
const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const keys = {};
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyC') cycleCamera();
  if (e.code === 'KeyR' && state.mode === 'flying') resetFlight(false);
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyM') toggleSound();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

/* touch joystick */
const stickEl = document.getElementById('stick');
const knobEl = document.getElementById('stickKnob');
const touch = { stickX: 0, stickY: 0, active: false, pid: null };
function stickUpdate(e) {
  const r = stickEl.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const maxR = r.width / 2 - 10;
  let dx = (e.clientX - cx) / maxR, dy = (e.clientY - cy) / maxR;
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  touch.stickX = dx; touch.stickY = dy;
  knobEl.style.transform = `translate(${dx * maxR}px, ${dy * maxR}px)`;
}
stickEl.addEventListener('pointerdown', e => {
  touch.active = true; touch.pid = e.pointerId;
  stickEl.setPointerCapture(e.pointerId);
  stickUpdate(e); e.preventDefault();
});
stickEl.addEventListener('pointermove', e => { if (touch.active && e.pointerId === touch.pid) stickUpdate(e); });
const stickEnd = e => {
  if (e.pointerId !== touch.pid && touch.pid !== null) return;
  touch.active = false; touch.pid = null;
  touch.stickX = 0; touch.stickY = 0;
  knobEl.style.transform = 'translate(0px, 0px)';
};
stickEl.addEventListener('pointerup', stickEnd);
stickEl.addEventListener('pointercancel', stickEnd);

/* throttle slider */
const thrEl = document.getElementById('throttle');
const thrFill = document.getElementById('throttleFill');
const thrKnob = document.getElementById('throttleKnob');
const thr = { value: 0.65, dragging: false };
function thrUpdate(e) {
  const r = thrEl.getBoundingClientRect();
  const v = clamp(1 - (e.clientY - r.top) / r.height, 0, 1);
  thr.value = v;
  thrFill.style.height = (v * 100) + '%';
  thrKnob.style.bottom = `calc(${v * 100}% - ${v * 22 - 11}px)`;
}
thrEl.addEventListener('pointerdown', e => {
  thr.dragging = true;
  thrEl.setPointerCapture(e.pointerId);
  thrUpdate(e); e.preventDefault();
});
thrEl.addEventListener('pointermove', e => { if (thr.dragging) thrUpdate(e); });
const thrEnd = () => { thr.dragging = false; };
thrEl.addEventListener('pointerup', thrEnd);
thrEl.addEventListener('pointercancel', thrEnd);

/* touch buttons */
let yawBtnL = false, yawBtnR = false;
document.querySelectorAll('.tbtn').forEach(b => {
  const act = b.dataset.act;
  const down = e => {
    e.preventDefault();
    if (act === 'yawL') yawBtnL = true;
    else if (act === 'yawR') yawBtnR = true;
    else if (act === 'cam') cycleCamera();
  };
  const up = () => { if (act === 'yawL') yawBtnL = false; if (act === 'yawR') yawBtnR = false; };
  b.addEventListener('pointerdown', down);
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
  b.addEventListener('pointerleave', up);
});

/* ============================================================
   GAME STATE / FLIGHT
   ============================================================ */
const state = {
  mode: 'loading',          // loading | menu | flying | paused | crashed
  craftId: 'a380',
  craft: null,              // def
  plane: null,              // THREE.Group
  refs: {},
  vel: new THREE.Vector3(),
  vy: 0, prevY: 0,
  throttle: 0.65,
  onGround: false,
  camMode: 0,
  camPos: new THREE.Vector3(),
  menuT: 0,
  dist: 0,
  groundedMsg: false,
};
const control = { pitch: 0, roll: 0, yaw: 0 };

const el = id => document.getElementById(id);
const UI = {
  loading: el('loading'), menu: el('menu'), hud: el('hud'), touchUI: el('touchUI'),
  pause: el('pause'), crash: el('crash'), toast: el('toast'),
  hudSpd: el('hudSpd'), hudAlt: el('hudAlt'), hudThr: el('hudThr'),
  hudHdg: el('hudHdg'), hudCard: el('hudCard'), hudCraft: el('hudCraft'), hudMsg: el('hudMsg'),
  crashInfo: el('crashInfo'),
};

let toastTimer = null;
function toast(msg, ms = 2600) {
  UI.toast.textContent = msg;
  UI.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => UI.toast.classList.remove('show'), ms);
}
let msgTimer = null;
function hudMsg(msg, ms = 4200) {
  UI.hudMsg.textContent = msg;
  UI.hudMsg.classList.add('show');
  clearTimeout(msgTimer);
  if (ms > 0) msgTimer = setTimeout(() => UI.hudMsg.classList.remove('show'), ms);
}

/* aircraft selection */
let selectedCraft = 'a380';
document.querySelectorAll('.craft-card').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.craft-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedCraft = card.dataset.craft;
  });
});

/* audio */
const audio = { ctx: null, osc: null, osc2: null, gain: null, muted: true };
function initAudio() {
  if (audio.ctx) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
    audio.gain = audio.ctx.createGain();
    audio.gain.gain.value = 0;
    const filt = audio.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 520;
    audio.osc = audio.ctx.createOscillator();
    audio.osc.type = 'sawtooth';
    audio.osc.frequency.value = 80;
    audio.osc2 = audio.ctx.createOscillator();
    audio.osc2.type = 'triangle';
    audio.osc2.frequency.value = 42;
    audio.osc.connect(filt);
    audio.osc2.connect(filt);
    filt.connect(audio.gain);
    audio.gain.connect(audio.ctx.destination);
    audio.osc.start();
    audio.osc2.start();
  } catch (e) { audio.ctx = null; }
}
function toggleSound() {
  initAudio();
  audio.muted = !audio.muted;
  el('btnSound').textContent = audio.muted ? 'SND' : 'SND';
  el('btnSound').style.color = audio.muted ? '' : 'var(--accent)';
  toast(audio.muted ? 'Sound off' : 'Sound on', 1200);
}
function updateAudio(dt, speed) {
  if (!audio.ctx || audio.muted) {
    if (audio.gain) audio.gain.gain.value = 0;
    return;
  }
  const c = state.craft;
  if (!c) return;
  const f = c.heli
    ? 55 + state.throttle * 70
    : 55 + state.throttle * 110 + speed * 0.14;
  audio.osc.frequency.value = f;
  audio.osc2.frequency.value = f * 0.5 + (c.heli ? Math.sin(performance.now() * 0.012) * 6 : 0);
  const target = state.mode === 'flying' ? 0.035 + state.throttle * 0.05 : 0;
  audio.gain.gain.value = lerp(audio.gain.gain.value, target, 0.08);
}

/* camera */
function cycleCamera() {
  state.camMode = (state.camMode + 1) % 4;
  const names = ['Chase cam', 'Close cam', 'Cockpit cam', 'Cinematic cam'];
  toast(names[state.camMode], 1100);
}
el('btnCam').addEventListener('click', cycleCamera);
el('btnSound').addEventListener('click', toggleSound);
el('btnPause').addEventListener('click', togglePause);

/* build & place aircraft */
function spawnAircraft(craftId) {
  if (state.plane) {
    scene.remove(state.plane);
    state.plane.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  const def = AIRCRAFT[craftId];
  const built = def.build();
  const group = built.group || built;
  const refs = built.group ? { rotor: built.rotor, tailRotor: built.tailRotor, tilt: built.tilt } : {};
  state.craftId = craftId;
  state.craft = def;
  state.plane = group;
  state.refs = refs;
  scene.add(group);
  resetFlight(true);
  UI.hudCraft.textContent = def.name;
}

function syncThrottleUI() {
  const v = thr.value;
  thrFill.style.height = (v * 100) + '%';
  thrKnob.style.bottom = `calc(${v * 100}% - ${v * 22 - 11}px)`;
}

function resetFlight(silent) {
  const c = state.craft;
  const s = c.spawn;
  state.plane.position.set(s[0], s[1], s[2]);
  state.plane.quaternion.identity();
  if (c.heli) {
    state.throttle = 0.65;
    thr.value = 0.65;
  } else {
    state.throttle = 0.75;
    thr.value = 0.75;
  }
  syncThrottleUI();
  state.vel.set(0, 0, 0);
  state.vy = 0; state.prevY = s[1];
  state.onGround = false;
  state.dist = 0;
  control.pitch = control.roll = control.yaw = 0;
  state.mode = 'flying';
  UI.crash.classList.add('hidden');
  UI.pause.classList.add('hidden');
  if (!silent) toast('Flight reset — good luck!', 1800);
}

function crash(reason) {
  if (state.mode !== 'flying') return;
  state.mode = 'crashed';
  explode(state.plane.position.clone());
  state.plane.visible = false;
  UI.crashInfo.textContent = reason + ' · Daviccino believes in you — fly again!';
  UI.crash.classList.remove('hidden');
}

/* physics */
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const AX_X = new THREE.Vector3(1, 0, 0);
const AX_Y = new THREE.Vector3(0, 1, 0);
const AX_Z = new THREE.Vector3(0, 0, 1);

function readControls(dt) {
  // targets from keyboard / touch
  let pT = 0, rT = 0, yT = 0;
  if (keys['KeyW'] || keys['ArrowUp']) pT += 1;
  if (keys['KeyS'] || keys['ArrowDown']) pT -= 1;
  if (keys['KeyA'] || keys['ArrowLeft']) rT -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) rT += 1;
  if (keys['KeyQ']) yT -= 1;
  if (keys['KeyE']) yT += 1;
  if (yawBtnL) yT -= 1;
  if (yawBtnR) yT += 1;
  if (isTouch) {
    pT += -touch.stickY;
    rT += touch.stickX;
  }
  // keyboard throttle
  const thrUp = keys['ShiftLeft'] || keys['ShiftRight'];
  const thrDn = keys['ControlLeft'] || keys['ControlRight'] || keys['KeyZ'] || keys['KeyX'];
  if (thrUp) state.throttle = clamp(state.throttle + 0.45 * dt, 0, 1);
  if (thrDn) state.throttle = clamp(state.throttle - 0.45 * dt, 0, 1);
  if (isTouch) state.throttle = thr.value;

  control.pitch = lerp(control.pitch, clamp(pT, -1, 1), 1 - Math.pow(0.0001, dt));
  control.roll = lerp(control.roll, clamp(rT, -1, 1), 1 - Math.pow(0.0001, dt));
  control.yaw = lerp(control.yaw, clamp(yT, -1, 1), 1 - Math.pow(0.0002, dt));
}

function planePhysics(dt) {
  const c = state.craft;
  const pos = state.plane.position;
  readControls(dt);

  // speed
  const target = c.minSpeed + state.throttle * (c.maxSpeed - c.minSpeed);
  let speed = state.vel.length();
  speed = lerp(speed, target, clamp(c.accel * dt / 40, 0, 0.35));
  if (state.onGround) {
    speed = state.throttle > 0.1 ? lerp(speed, target * 0.8, 0.5 * dt) : lerp(speed, 0, 1.2 * dt);
  }

  if (state.onGround) {
    // ground roll: steer with yaw, ease pitch up at speed
    tmpQ.setFromAxisAngle(AX_Y, -control.yaw * c.yawRate * 0.9 * dt * clamp(speed / 30, 0.2, 1.4));
    state.plane.quaternion.multiply(tmpQ);
    const lift = clamp((speed - c.minSpeed * 0.75) / (c.minSpeed * 0.5), 0, 1) * control.pitch;
    if (lift > 0.12 && speed > c.minSpeed * 0.7) {
      state.onGround = false;
      state.vel.set(0, 6, 0);
    } else {
      // keep level on ground
      const e = new THREE.Euler().setFromQuaternion(state.plane.quaternion, 'YXZ');
      e.x = lerp(e.x, 0, 4 * dt); e.z = lerp(e.z, 0, 6 * dt);
      state.plane.quaternion.setFromEuler(e);
      pos.y = c.rest;
    }
  } else {
    // rotations
    tmpQ.setFromAxisAngle(AX_X, control.pitch * c.pitchRate * dt);
    state.plane.quaternion.multiply(tmpQ);
    tmpQ.setFromAxisAngle(AX_Z, -control.roll * c.rollRate * dt);
    state.plane.quaternion.multiply(tmpQ);
    tmpQ.setFromAxisAngle(AX_Y, -control.yaw * c.yawRate * dt);
    state.plane.quaternion.multiply(tmpQ);
    // coordinated turn
    const e = new THREE.Euler().setFromQuaternion(state.plane.quaternion, 'YXZ');
    const bank = clamp(e.z, -1.2, 1.2);
    tmpQ.setFromAxisAngle(AX_Y, Math.tan(bank) * 9.81 / Math.max(speed, 40) * dt);
    state.plane.quaternion.multiply(tmpQ);
    // gentle auto-level of bank when no roll input
    if (Math.abs(control.roll) < 0.05) {
      e.z = lerp(e.z, 0, 0.35 * dt);
      tmpQ.setFromEuler(e);
      state.plane.quaternion.slerp(tmpQ, 0.35 * dt);
    }
  }

  const fwd = tmpV.set(0, 0, -1).applyQuaternion(state.plane.quaternion);
  state.vel.copy(fwd).multiplyScalar(speed);

  // stall sink (dt-scaled)
  if (!state.onGround) {
    const stall = Math.max(0, c.minSpeed - speed);
    state.vel.y -= stall * 2.5 * dt;
  }

  pos.addScaledVector(state.vel, dt);
  state.vy = (pos.y - state.prevY) / Math.max(dt, 1e-4);
  state.prevY = pos.y;
  state.dist += speed * dt / 1000;

  // ground contact
  if (pos.y < c.rest) {
    const onRunway = Math.abs(pos.x - RWY.x) < RWY.len / 2 + 40 && Math.abs(pos.z - RWY.z) < RWY.w;
    if (state.vy > -7 && speed < 95 && Math.abs(control.roll) < 0.6) {
      pos.y = c.rest;
      if (!state.onGround) {
        toast(onRunway ? 'Touched down on LKO runway!' : 'Landed safely — throttle up to take off', 3000);
        if (state.dist > 0.5) toast(`Flight distance: ${state.dist.toFixed(1)} km`, 3000);
      }
      state.onGround = true;
      state.vel.y = 0;
    } else {
      crash(state.vy < -12 ? 'Slammed into the ground' : 'Came in too fast');
    }
  } else if (pos.y > c.rest + 2 && state.onGround) {
    state.onGround = false;
  }
}

function heliPhysics(dt) {
  const c = state.craft;
  const pos = state.plane.position;
  readControls(dt);

  // heading
  tmpQ.setFromAxisAngle(AX_Y, -control.yaw * c.yawRate * dt);
  state.plane.quaternion.multiply(tmpQ);

  // horizontal velocity from stick tilt
  const yaw = new THREE.Euler().setFromQuaternion(state.plane.quaternion, 'YXZ').y;
  const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
  const mag = Math.hypot(touch.stickX, touch.stickY);
  const useStick = isTouch && mag > 0.08;
  const tx = fwdX * (-control.pitch) * c.maxSpeed + rightX * control.roll * c.maxSpeed;
  const tz = fwdZ * (-control.pitch) * c.maxSpeed + rightZ * control.roll * c.maxSpeed;

  state.vel.x = lerp(state.vel.x, tx, 1.6 * dt);
  state.vel.z = lerp(state.vel.z, tz, 1.6 * dt);

  // collective
  const vyT = (state.throttle - 0.45) * c.climb * 2.2;
  state.vel.y = lerp(state.vel.y, vyT, 2.5 * dt);

  pos.addScaledVector(state.vel, dt);
  state.vy = (pos.y - state.prevY) / Math.max(dt, 1e-4);
  state.prevY = pos.y;
  state.dist += Math.hypot(state.vel.x, state.vel.z) * dt / 1000;

  // visual tilt
  const tiltX = useStick ? touch.stickY * 0.35 : control.pitch * 0.28;
  const tiltZ = useStick ? -touch.stickX * 0.35 : -control.roll * 0.28;
  if (state.refs.tilt) {
    state.refs.tilt.rotation.x = lerp(state.refs.tilt.rotation.x, tiltX, 5 * dt);
    state.refs.tilt.rotation.z = lerp(state.refs.tilt.rotation.z, tiltZ, 5 * dt);
  }

  // ground
  if (pos.y < c.rest) {
    if (state.vy > -4.5) {
      pos.y = c.rest;
      state.vel.y = 0;
      state.vel.x *= 0.9; state.vel.z *= 0.9;
      if (!state.onGround) toast('Helicopter down — raise collective to lift off', 2600);
      state.onGround = true;
    } else {
      crash('Hard landing');
    }
  } else if (state.onGround && state.vel.y > 0.5) {
    state.onGround = false;
  }
}

/* camera follow */
const camTarget = new THREE.Vector3();
function updateCamera(dt) {
  if (state.mode === 'menu' || !state.plane) {
    state.menuT += dt * 0.05;
    const r = 2300;
    camera.position.set(Math.sin(state.menuT) * r, 760, Math.cos(state.menuT) * r);
    camera.lookAt(0, 80, 0);
    return;
  }
  const c = state.craft;
  const pos = state.plane.position;
  const q = state.plane.quaternion;
  if (state.mode === 'crashed') {
    camera.position.lerp(tmpV.set(pos.x + 60, pos.y + 40, pos.z + 60), 1 - Math.pow(0.001, dt));
    camera.lookAt(pos);
    return;
  }
  let desired, look;
  if (state.camMode === 0) {          // chase
    desired = tmpV.set(0, c.camHeight, c.camDist).applyQuaternion(q).add(pos);
    look = camTarget.copy(pos).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(q), 14);
  } else if (state.camMode === 1) {   // close
    desired = tmpV.set(3.5, c.camHeight * 0.55, c.camDist * 0.55).applyQuaternion(q).add(pos);
    look = camTarget.copy(pos).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(q), 20);
  } else if (state.camMode === 2) {   // cockpit
    desired = tmpV.set(0, c.camHeight * 0.35, -c.camDist * 0.28).applyQuaternion(q).add(pos);
    look = camTarget.copy(pos).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(q), 60);
  } else {                            // cinematic
    const t = performance.now() * 0.00016;
    desired = tmpV.set(Math.sin(t) * c.camDist * 1.3, c.camHeight * 0.8, Math.cos(t) * c.camDist * 1.3).applyQuaternion(q).add(pos);
    look = camTarget.copy(pos);
  }
  const k = state.camMode === 2 ? 1 - Math.pow(1e-7, dt) : 1 - Math.pow(0.0015, dt);
  camera.position.lerp(desired, k);
  camera.lookAt(look);
}

/* HUD */
const CARD = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
let hudAcc = 0;
function updateHUD(dt) {
  hudAcc += dt;
  if (hudAcc < 0.12 || state.mode !== 'flying') return;
  hudAcc = 0;
  const speed = state.vel.length();
  UI.hudSpd.textContent = Math.round(speed * 3.6);
  UI.hudAlt.textContent = Math.max(0, Math.round(state.plane.position.y));
  UI.hudThr.textContent = Math.round(state.throttle * 100);
  const fwd = tmpV.set(0, 0, -1).applyQuaternion(state.plane.quaternion);
  let hdg = Math.round((Math.atan2(fwd.x, -fwd.z) * 180 / Math.PI + 360) % 360);
  UI.hudHdg.textContent = String(hdg).padStart(3, '0');
  UI.hudCard.textContent = CARD[Math.round(hdg / 45) % 8];
}

/* UI wiring */
function show(elx) { elx.classList.remove('hidden'); }
function hide(elx) { elx.classList.add('hidden'); }

function startFlight() {
  initAudio();
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  audio.muted = false;
  el('btnSound').style.color = 'var(--accent)';
  spawnAircraft(selectedCraft);
  hide(UI.menu); show(UI.hud);
  if (isTouch) show(UI.touchUI);
  state.camMode = 0;
  toast(`Welcome to Lucknow skies · ${state.craft.name}`, 3200);
  hudMsg('Find Bara Imambara & land at LKO airport!', 6000);
}
function togglePause() {
  if (state.mode === 'flying') { state.mode = 'paused'; show(UI.pause); }
  else if (state.mode === 'paused') { state.mode = 'flying'; hide(UI.pause); }
}
el('startBtn').addEventListener('click', startFlight);
el('resumeBtn').addEventListener('click', togglePause);
el('restartBtn').addEventListener('click', () => { resetFlight(false); });
el('menuBtn').addEventListener('click', backToMenu);
el('flyAgainBtn').addEventListener('click', () => {
  state.plane.visible = true;
  resetFlight(true);
  toast('Engines relit — fly safe!', 2000);
});
el('crashMenuBtn').addEventListener('click', backToMenu);
function backToMenu() {
  state.mode = 'menu';
  if (state.plane) state.plane.visible = true;
  hide(UI.hud); hide(UI.touchUI); hide(UI.pause); hide(UI.crash);
  show(UI.menu);
}

/* resize */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------------- main loop ---------------- */
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.mode === 'flying') {
    if (state.craft.heli) heliPhysics(dt);
    else planePhysics(dt);
  }

  // rotors + clouds always alive
  if (state.refs.rotor) {
    state.refs.rotor.rotation.y += dt * (state.craft && state.craft.heli ? (6 + state.throttle * 30) : 0);
    state.refs.tailRotor.rotation.x += dt * (state.craft && state.craft.heli ? (8 + state.throttle * 34) : 0);
  }
  for (const cl of clouds) {
    cl.position.x += dt * 4;
    if (cl.position.x > 7000) cl.position.x = -7000;
  }
  updateParticles(dt);
  updateCamera(dt);
  updateHUD(dt);
  updateAudio(dt, state.vel.length());

  renderer.render(scene, camera);
}

/* boot */
state.mode = 'menu';
hide(UI.loading);
show(UI.menu);
animate();
