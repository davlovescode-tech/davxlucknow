// FLYX Lucknow - world builder: sky, terrain, real city layout, VOKN airport, ground life
import * as THREE from 'three';
import { CFG, DATA, S, clamp, lerp, rad, deg, geo } from './g.js';
const G = geo;
import { buildAircraft } from './aircraft.js';

const V = THREE.Vector3;
let W = null; // world api singleton

function tex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return t;
}

function ribbon(pts, width, y, mat, uvScale = 0.05) {
  const pos = [], uv = [], idx = [];
  let total = 0; const segl = [];
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i-1].x, pts[i].z - pts[i-1].z); segl.push(d); total += d; }
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i-1)], b = pts[Math.min(pts.length-1, i+1)];
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
    const px = -dz / L * width / 2, pz = dx / L * width / 2;
    pos.push(pts[i].x + px, y, pts[i].z + pz, pts[i].x - px, y, pts[i].z - pz);
    uv.push(0, acc * uvScale, 1, acc * uvScale);
    acc += segl[Math.min(i, segl.length-1)] || 0;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const k = i * 2; idx.push(k, k+1, k+2, k+1, k+3, k+2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

function box(w, h, d, color, x, y, z, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.85, metalness: opts.metal ?? 0.05, map: opts.map || null, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 1 }));
  m.position.set(x, y + h / 2, z);
  m.castShadow = !!opts.cast; m.receiveShadow = true;
  if (opts.ry) m.rotation.y = opts.ry;
  return m;
}

export function buildWorld(scene, quality) {
  const grp = new THREE.Group(); scene.add(grp);
  const hi = quality === 'high', med = quality !== 'low';

  // ---------- SKY ----------
  const skyGeo = new THREE.SphereGeometry(28000, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3a76c0) }, mid: { value: new THREE.Color(0x9ec7ea) }, bot: { value: new THREE.Color(0xf6e2bd) }, sunDir: { value: new V(-0.72, 0.42, 0.5).normalize() } },
    vertexShader: 'varying vec3 vp; void main(){ vp=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 vp; uniform vec3 top,mid,bot,sunDir;
      void main(){ float h=normalize(vp).y; vec3 c = h>0.18? mix(mid,top,smoothstep(0.18,0.75,h)) : mix(bot,mid,smoothstep(-0.05,0.18,h));
      float s=max(dot(normalize(vp),sunDir),0.0); c+=vec3(1.0,0.85,0.6)*pow(s,180.0)*1.6 + vec3(1.0,0.8,0.55)*pow(s,6.0)*0.24;
      gl_FragColor=vec4(c,1.0); }`
  });
  const sky = new THREE.Mesh(skyGeo, skyMat); grp.add(sky);
  // clouds
  const cloudTex = tex(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 10, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,252,246,0.95)'); g.addColorStop(0.55, 'rgba(250,246,238,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  });
  const clouds = [];
  const nClouds = hi ? 34 : 16;
  for (let i = 0; i < nClouds; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.75 + Math.random() * 0.2, depthWrite: false }));
    sp.position.set(-15000 + Math.random() * 36000, 1250 + Math.random() * 1400, -16000 + Math.random() * 26000);
    const s = 420 + Math.random() * 900; sp.scale.set(s, s * 0.42, 1);
    grp.add(sp); clouds.push(sp);
  }

  // ---------- LIGHTS ----------
  const hemi = new THREE.HemisphereLight(0xbdd6f2, 0x8a7f60, 0.85); grp.add(hemi);
  const sunDir = new V(-0.72, 0.42, 0.5).normalize();
  const sun = new THREE.DirectionalLight(0xffdcae, 2.7);
  sun.position.copy(sunDir).multiplyScalar(900);
  if (med) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
    const sc = sun.shadow.camera; sc.left = -800; sc.right = 800; sc.top = 800; sc.bottom = -800; sc.near = 100; sc.far = 2600;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.8;
  }
  const sunTarget = new THREE.Object3D(); grp.add(sunTarget); sun.target = sunTarget;
  grp.add(sun);

  // ---------- GROUND ----------
  const base = new THREE.Mesh(new THREE.PlaneGeometry(70000, 70000), new THREE.MeshStandardMaterial({ color: 0x8d9a5e, roughness: 1 }));
  base.rotation.x = -Math.PI / 2; base.receiveShadow = true; grp.add(base);

  // Detailed ground texture over the real city region (canvas top = north)
  const TXW = CFG.TX_X1 - CFG.TX_X0, TXH = CFG.TZ1 - CFG.TZ0;
  const cw = 4096, ch = 3072;
  const gx = x => (x - CFG.TX_X0) / TXW * cw, gz = z => (z - CFG.TZ0) / TXH * ch;
  const groundTex = tex(cw, ch, (c) => {
    // base dry Gangetic plain
    c.fillStyle = '#98a161'; c.fillRect(0, 0, cw, ch);
    // farmland patches
    let rng = 12345; const rnd = () => (rng = (rng * 16807) % 2147483647) / 2147483647;
    const cols = ['#a3a95e', '#b3a86a', '#8e9c55', '#b5b078', '#9aa26a', '#c2b380', '#86965a'];
    for (let i = 0; i < 900; i++) {
      const px = rnd() * cw, py = rnd() * ch, w = (60 + rnd() * 260) / TXW * cw, h = (50 + rnd() * 200) / TXH * ch;
      c.fillStyle = cols[(rnd() * cols.length) | 0]; c.globalAlpha = 0.55;
      c.fillRect(px, py, w, h);
    }
    c.globalAlpha = 1;
    // urban blotches + minor street grids
    for (const cl of DATA.clusters) {
      const cx = gx(cl.x), cz = gz(cl.z), rr = cl.r / TXW * cw * 1.35;
      const grd = c.createRadialGradient(cx, cz, rr * 0.15, cx, cz, rr);
      grd.addColorStop(0, 'rgba(164,158,148,0.95)'); grd.addColorStop(0.75, 'rgba(160,154,144,0.72)'); grd.addColorStop(1, 'rgba(160,154,144,0)');
      c.fillStyle = grd; c.beginPath(); c.arc(cx, cz, rr, 0, 7); c.fill();
      c.strokeStyle = 'rgba(120,118,112,0.5)'; c.lineWidth = 1;
      const step = 170 / TXW * cw;
      for (let x = cx - rr; x <= cx + rr; x += step) { c.beginPath(); c.moveTo(x, cz - rr); c.lineTo(x, cz + rr); c.stroke(); }
      for (let y = cz - rr; y <= cz + rr; y += step) { c.beginPath(); c.moveTo(cx - rr, y); c.lineTo(cx + rr, y); c.stroke(); }
    }
    // Gomti river
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = '#4d7f9d'; c.lineWidth = 100 / TXW * cw;
    c.beginPath(); DATA.river.forEach((p, i) => i ? c.lineTo(gx(p.x), gz(p.z)) : c.moveTo(gx(p.x), gz(p.z))); c.stroke();
    c.strokeStyle = '#5d8dab'; c.lineWidth = 70 / TXW * cw; c.stroke();
    // lakes
    for (const lk of DATA.lakes) { c.fillStyle = '#4d7f9d'; c.beginPath(); c.ellipse(gx(lk.x), gz(lk.z), lk.rx / TXW * cw, lk.ry / TXH * ch, 0, 0, 7); c.fill(); }
    // Kukrail forest
    const kf = geo(26.8850, 81.0450);
    const kg = c.createRadialGradient(gx(kf.x), gz(kf.z), 5, gx(kf.x), gz(kf.z), 1600 / TXW * cw);
    kg.addColorStop(0, 'rgba(58,92,50,0.95)'); kg.addColorStop(1, 'rgba(58,92,50,0)');
    c.fillStyle = kg; c.beginPath(); c.arc(gx(kf.x), gz(kf.z), 1600 / TXW * cw, 0, 7); c.fill();
    // airport zone hint
    c.fillStyle = '#9a998e'; c.fillRect(gx(-2100), gz(-1400), 4000 / TXW * cw, 1900 / TXH * ch);
    // railway
    c.strokeStyle = '#6b655c'; c.lineWidth = 3;
    for (const rl of DATA.rail) { c.beginPath(); rl.forEach((p, i) => i ? c.lineTo(gx(p.x), gz(p.z)) : c.moveTo(gx(p.x), gz(p.z))); c.stroke(); }
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(TXW, TXH), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.96 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((CFG.TX_X0 + CFG.TX_X1) / 2, 0.06, (CFG.TZ0 + CFG.TZ1) / 2);
  ground.receiveShadow = true; grp.add(ground);

  // Major real roads as crisp ribbons
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x4f5153, roughness: 0.9 });
  const roadMatMaj = new THREE.MeshStandardMaterial({ color: 0x565a5e, roughness: 0.88 });
  for (const r of DATA.roads) grp.add(ribbon(r.pts, r.w, 0.15, r.maj ? roadMatMaj : roadMat));

  // Rail embankments
  const railMat = new THREE.MeshStandardMaterial({ color: 0x716a5e, roughness: 1 });
  for (const rl of DATA.rail) grp.add(ribbon(rl, 10, 0.12, railMat));

  // ---------- GOMTI RIVER WATER ----------
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x39698c, roughness: 0.24, metalness: 0.55 });
  grp.add(ribbon(DATA.river, 84, 0.24, waterMat));
  for (const lk of DATA.lakes) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(1, 32), waterMat);
    w.scale.set(lk.rx, lk.ry, 1); w.rotation.x = -Math.PI / 2; w.position.set(lk.x, 0.24, lk.z); grp.add(w);
  }

  // ---------- CITY BUILDINGS ----------
  const bpal = [0xc9c0b0, 0xbfae96, 0xa8a09a, 0xcbb69a, 0xb0a394, 0x9fb0b8, 0xc7b299];
  let bcount = 0; for (const cl of DATA.clusters) bcount += cl.n;
  const bGeo = new THREE.BoxGeometry(1, 1, 1); bGeo.translate(0, 0.5, 0);
  const bMesh = new THREE.InstancedMesh(bGeo, new THREE.MeshStandardMaterial({ roughness: 0.92 }), bcount);
  bMesh.castShadow = med; bMesh.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  let bi = 0; let rng2 = 777; const rnd2 = () => (rng2 = (rng2 * 16807) % 2147483647) / 2147483647;
  const inner = p => {
    for (const cl of DATA.clusters) {
      if (Math.hypot(p.x - cl.x, p.z - cl.z) < cl.r * 0.42) return false;
    }
    return Math.hypot(p.x, p.z + 900) > 2300 || p.x > 1400; // keep airport clear
  };
  for (const cl of DATA.clusters) {
    for (let i = 0; i < cl.n && bi < bcount; i++) {
      const a = rnd2() * Math.PI * 2, r = Math.sqrt(rnd2()) * cl.r;
      const p = { x: cl.x + Math.cos(a) * r, z: cl.z + Math.sin(a) * r };
      const wdt = 12 + rnd2() * 26, dp = 12 + rnd2() * 26;
      const hgt = lerp(cl.h[0], cl.h[1], rnd2() * rnd2());
      m4.makeRotationY(rnd2() * 0.6 - 0.3);
      m4.setPosition(p.x, 0, p.z);
      m4.scale(new V(wdt, hgt, dp));
      bMesh.setMatrixAt(bi, m4);
      col.setHex(bpal[(rnd2() * bpal.length) | 0]).multiplyScalar(0.82 + rnd2() * 0.3);
      bMesh.setColorAt(bi, col); bi++;
      // mid-rise extra blocks near big clusters
      if (rnd2() < 0.25 && bi < bcount && inner(p)) {
        const h2 = hgt * 1.9;
        m4.makeRotationY(rnd2() * 0.6 - 0.3); m4.setPosition(p.x + 40, 0, p.z + 40); m4.scale(new V(wdt * 0.7, h2, dp * 0.7));
        bMesh.setMatrixAt(bi, m4); col.setHex(0x8fa0ac).multiplyScalar(0.85 + rnd2() * 0.25); bMesh.setColorAt(bi, col); bi++;
      }
    }
  }
  // scattered outskirts
  while (bi < bcount) {
    const p = { x: -14000 + rnd2() * 33000, z: -15000 + rnd2() * 21000 };
    if (!inner(p)) continue;
    m4.makeRotationY(rnd2() * 3.14); m4.setPosition(p.x, 0, p.z); m4.scale(new V(8 + rnd2() * 14, 3.5 + rnd2() * 5, 8 + rnd2() * 14));
    bMesh.setMatrixAt(bi, m4); col.setHex(bpal[(rnd2() * bpal.length) | 0]).multiplyScalar(0.9); bMesh.setColorAt(bi, col); bi++;
  }
  grp.add(bMesh);

  // ---------- TREES ----------
  if (hi) {
    const nT = 1400;
    const trunk = new THREE.CylinderGeometry(0.5, 0.7, 4, 5); trunk.translate(0, 2, 0);
    const crown = new THREE.SphereGeometry(3.6, 6, 5); crown.translate(0, 6.4, 0); crown.scale(1, 1.25, 1);
    const tr = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x6b4f33, roughness: 1 }), nT);
    const cr = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: 0x4a7032, roughness: 1 }), nT);
    let ti = 0;
    const put = (x, z) => {
      const s = 0.8 + rnd2() * 1.5;
      m4.makeScale(s, s, s); m4.setPosition(x, 0, z);
      tr.setMatrixAt(ti, m4); cr.setMatrixAt(ti, m4);
      col.setHex(0x4a7032).multiplyScalar(0.7 + rnd2() * 0.6); cr.setColorAt(ti, col); ti++;
    };
    for (let i = 0; i < 420 && ti < nT; i++) { // river banks
      const p = DATA.river[(rnd2() * DATA.river.length) | 0];
      put(p.x + (rnd2() - 0.5) * 190, p.z + (rnd2() - 0.5) * 190);
    }
    for (let i = 0; i < 340 && ti < nT; i++) { // parks
      const parks = [G(26.8786, 81.0125), G(26.8570, 81.0170), G(26.8850, 81.0450), G(26.8620, 80.9470)];
      const pk = parks[(rnd2() * parks.length) | 0];
      put(pk.x + (rnd2() - 0.5) * 800, pk.z + (rnd2() - 0.5) * 800);
    }
    for (let i = 0; i < 300 && ti < nT; i++) { // airport perimeter
      const a = rnd2() * Math.PI * 2; put(Math.cos(a) * 2300, Math.sin(a) * 1600 - 400);
    }
    while (ti < nT) { put(-10000 + rnd2() * 26000, -14000 + rnd2() * 18000); }
    grp.add(tr, cr);
  }

  // ---------- LANDMARKS ----------
  const sand = 0xd8c39a, sandD = 0xcbb287;
  const lm = new THREE.Group(); grp.add(lm);
  // Bara Imambara
  {
    const p = G(26.8697, 80.9133); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(-35);
    g2.add(box(130, 3, 70, 0xcfc0a2, 0, 0, 0));
    g2.add(box(95, 18, 36, sand, 0, 3, 0, { cast: true }));
    const dome = (x, z, r) => { const d = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: sandD, roughness: 0.8 })); d.position.set(x, 21, z); d.castShadow = true; g2.add(d); };
    dome(0, 0, 9); dome(-30, 0, 6.5); dome(30, 0, 6.5);
    for (const sx of [-50, 50]) {
      const min = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3, 30, 10), new THREE.MeshStandardMaterial({ color: sand, roughness: 0.8 }));
      min.position.set(sx, 18, 22); min.castShadow = true; g2.add(min);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(3, 8, 6), new THREE.MeshStandardMaterial({ color: 0xb99e5e, metalness: 0.4, roughness: 0.5 }));
      cap.position.set(sx, 34, 22); g2.add(cap);
    }
    lm.add(g2);
  }
  // Rumi Darwaza
  {
    const p = G(26.8677, 80.9093); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(-35);
    g2.add(box(20, 4, 14, sandD, 0, 0, 0));
    g2.add(box(14, 16, 10, sand, 0, 4, 0, { cast: true }));
    const arch = new THREE.Mesh(new THREE.BoxGeometry(5.5, 10, 11), new THREE.MeshStandardMaterial({ color: 0x2a2015 }));
    arch.position.set(0, 8, 0.2); g2.add(arch);
    g2.add(box(11, 3.5, 9, sandD, 0, 20, 0));
    const d = new THREE.Mesh(new THREE.SphereGeometry(3.4, 10, 8), new THREE.MeshStandardMaterial({ color: sand }));
    d.position.set(0, 23.5, 0); g2.add(d);
    lm.add(g2);
  }
  // Hussainabad Clock Tower
  {
    const p = G(26.8707, 80.9108);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.4, 38, 12), new THREE.MeshStandardMaterial({ color: 0xa5543c, roughness: 0.8 }));
    t.position.set(p.x, 19, p.z); t.castShadow = true; lm.add(t);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(2.6, 20), new THREE.MeshStandardMaterial({ color: 0xf2ead2, emissive: 0x777066, emissiveIntensity: 0.4 }));
    clock.position.set(p.x + 4.35, 32, p.z); clock.rotation.y = Math.PI / 2; lm.add(clock);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(3.6, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc9a24e, metalness: 0.5, roughness: 0.4 }));
    cap.position.set(p.x, 40, p.z); lm.add(cap);
  }
  // The Residency ruins
  {
    const p = G(26.8539, 80.9250); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z);
    g2.add(box(34, 12, 16, 0xcfc5ae, 0, 0, 0, { cast: true }));
    g2.add(box(14, 8, 10, 0xc4b9a0, 28, 0, 14, { cast: true }));
    g2.add(box(12, 6, 9, 0xd3c9b2, -26, 0, 12, { cast: true }));
    const mem = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.6, 22, 10), new THREE.MeshStandardMaterial({ color: 0xe4dcc4 }));
    mem.position.set(0, 11, -30); mem.castShadow = true; g2.add(mem);
    g2.rotation.y = rad(20); lm.add(g2);
  }
  // La Martiniere College (Constantia)
  {
    const p = G(26.8540, 80.9575); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(15);
    g2.add(box(60, 3, 34, 0xc9bd9c, 0, 0, 0));
    g2.add(box(30, 20, 22, 0xdcd2ac, 0, 3, 0, { cast: true }));
    const d = new THREE.Mesh(new THREE.SphereGeometry(7, 12, 8), new THREE.MeshStandardMaterial({ color: 0xd3c69c }));
    d.position.set(0, 23, 0); d.castShadow = true; g2.add(d);
    for (const sx of [-26, 26]) g2.add(box(14, 14, 18, 0xd8cda6, sx, 3, 0, { cast: true }));
    lm.add(g2);
  }
  // Vidhan Bhawan
  {
    const p = G(26.8485, 80.9390);
    const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(10);
    g2.add(box(110, 2, 50, 0xb9b2a4, 0, 0, 0));
    g2.add(box(84, 18, 30, 0xe3ddcc, 0, 2, 0, { cast: true }));
    const d = new THREE.Mesh(new THREE.SphereGeometry(8, 12, 8), new THREE.MeshStandardMaterial({ color: 0xe8e2d2 }));
    d.position.set(0, 20, 0); g2.add(d); lm.add(g2);
  }
  // Ambedkar Memorial Park
  {
    const p = G(26.8570, 81.0170); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z);
    g2.add(box(330, 2.5, 330, 0xd9d2c2, 0, 0, 0));
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(38, 42, 18, 24), new THREE.MeshStandardMaterial({ color: 0xece6d6, roughness: 0.7 }));
    drum.position.y = 20.5; drum.castShadow = true; g2.add(drum);
    const stupa = new THREE.Mesh(new THREE.SphereGeometry(36, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf1ebdc, roughness: 0.6 }));
    stupa.position.y = 29; stupa.castShadow = true; g2.add(stupa);
    for (let i = 0; i < 22; i++) {
      const a = i / 22 * Math.PI * 2;
      g2.add(box(4, 16, 4, 0xa83232, Math.cos(a) * 140, 2.5, Math.sin(a) * 140));
    }
    for (const [dx, dz] of [[-90, -90], [90, -90], [-90, 90], [90, 90]]) {
      const dm = new THREE.Mesh(new THREE.SphereGeometry(14, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe3dccb }));
      dm.position.set(dx, 2.5, dz); g2.add(dm);
    }
    lm.add(g2);
  }
  // Ekana Cricket Stadium
  {
    const p = G(26.8753, 81.0064); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(18);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(120, 132, 26, 36, 1, true), new THREE.MeshStandardMaterial({ color: 0xdcd6c6, roughness: 0.8, side: THREE.DoubleSide }));
    bowl.position.y = 13; bowl.castShadow = true; g2.add(bowl);
    const field = new THREE.Mesh(new THREE.CircleGeometry(108, 30), new THREE.MeshStandardMaterial({ color: 0x4e7a38, roughness: 1 }));
    field.rotation.x = -Math.PI / 2; field.position.y = 1; g2.add(field);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      g2.add(box(4, 55, 4, 0x888888, Math.cos(a) * 138, 0, Math.sin(a) * 138, { cast: true }));
    }
    lm.add(g2);
  }
  // Charbagh Railway Station
  {
    const p = G(26.8310, 80.9220); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(-15);
    g2.add(box(150, 4, 26, 0xc9b48c, 0, 0, 0));
    g2.add(box(140, 17, 18, 0xdcc8a0, 0, 4, 0, { cast: true }));
    const domeM = new THREE.MeshStandardMaterial({ color: 0xe0d0a8, roughness: 0.75 });
    const dm = new THREE.Mesh(new THREE.SphereGeometry(9, 14, 10), domeM); dm.position.set(0, 21, 0); dm.castShadow = true; g2.add(dm);
    for (const dx of [-50, -25, 25, 50]) { const d = new THREE.Mesh(new THREE.SphereGeometry(4.5, 10, 8), domeM); d.position.set(dx, 22.5, 0); g2.add(d); }
    lm.add(g2);
  }

  // ---------- AIRPORT VOKN ----------
  const ap = new THREE.Group(); grp.add(ap);
  const R = CFG.RWY;
  // Runway with full markings
  const rw = tex(1024, 2048, (c) => {
    c.fillStyle = '#3d3f41'; c.fillRect(0, 0, 1024, 2048);
    for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${20 + Math.random() * 40 | 0},${20 + Math.random() * 40 | 0},${22 + Math.random() * 40 | 0},0.25)`; c.fillRect(Math.random() * 1024, Math.random() * 2048, 30, 8); }
    c.fillStyle = '#4a4c4e';
    // rubber near both touchdown zones
    for (let i = 0; i < 400; i++) { c.fillStyle = 'rgba(30,30,32,0.5)'; c.fillRect(240 + Math.random() * 544, 120 + Math.random() * 260, 14, 40); c.fillRect(240 + Math.random() * 544, 1668 + Math.random() * 260, 14, 40); }
    c.strokeStyle = '#e8e6e0'; c.lineWidth = 8;
    c.strokeRect(90, 4, 844, 2040); // edges
    // centerline dashes
    c.fillStyle = '#e8e6e0';
    for (let y = 60; y < 2000; y += 100) c.fillRect(504, y, 16, 60);
    // threshold piano keys both ends
    for (let i = 0; i < 8; i++) { c.fillRect(140 + i * 100, 14, 60, 110); c.fillRect(140 + i * 100, 1924, 60, 110); }
    // aiming point + TDZ marks
    for (const y of [300, 1740]) { c.fillRect(300, y, 90, 46); c.fillRect(634, y, 90, 46); }
    for (let i = 0; i < 3; i++) { c.fillRect(400, 220 + i * 55, 224, 22); c.fillRect(400, 1806 - i * 55, 224, 22); }
    c.font = 'bold 110px Arial'; c.textAlign = 'center';
    c.save(); c.translate(512, 150); c.rotate(Math.PI); c.fillText('27', 0, 0); c.restore();
    c.fillText('09', 512, 1958);
  });
  rw.anisotropy = 8;
  const rwMesh = new THREE.Mesh(new THREE.BoxGeometry(R.x1 - R.x0 + 120, 0.5, R.w), [
    new THREE.MeshStandardMaterial({ color: 0x4a4c4e }), new THREE.MeshStandardMaterial({ color: 0x4a4c4e }),
    new THREE.MeshStandardMaterial({ color: 0x3f4143 }), new THREE.MeshStandardMaterial({ color: 0x3f4143 }),
    new THREE.MeshStandardMaterial({ map: rw, roughness: 0.94 }), new THREE.MeshStandardMaterial({ color: 0x4a4c4e }),
  ]);
  rwMesh.position.set((R.x0 + R.x1) / 2, 0.25, 0); rwMesh.receiveShadow = true; ap.add(rwMesh);
  const rwLen = R.x1 - R.x0;
  // Taxiway A (parallel) + connectors
  const twTex = tex(64, 512, (c) => { c.fillStyle = '#43454a'; c.fillRect(0, 0, 64, 512); c.fillStyle = '#d8b23a'; c.fillRect(30, 0, 4, 512); }, { repeat: [1, 24] });
  const twMat = new THREE.MeshStandardMaterial({ map: twTex, roughness: 0.95 });
  const plainTw = new THREE.MeshStandardMaterial({ color: 0x43454a, roughness: 0.95 });
  const addTw = (x, z, w, l) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(l, 0.4, w), plainTw);
    m.position.set(x, 0.2, z); m.receiveShadow = true; ap.add(m);
    const ln = new THREE.Mesh(new THREE.PlaneGeometry(l, 1.1), new THREE.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.8 }));
    ln.rotation.x = -Math.PI / 2; ln.position.set(x, 0.42, z); ap.add(ln);
    return m;
  };
  addTw((R.x0 + R.x1) / 2, CFG.TWY_Z, 23, rwLen - 100);                       // A
  for (const [cx, cz, w, l] of [[R.x0 + 120, -100, 23, 200], [-600, -100, 23, 200], [400, -100, 23, 200], [1450, -100, 23, 200]])
    addTw(cx, cz, w, l);                                                       // B1 B2 B3 B4
  addTw(0, -490, 23, 300); addTw(800, -490, 23, 300);                          // C1 C2 to apron
  // Apron slab with stand markings
  const apTex = tex(1024, 512, (c) => {
    c.fillStyle = '#8d8d88'; c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 200; i++) { c.fillStyle = `rgba(70,70,68,0.3)`; c.fillRect(Math.random() * 1024, Math.random() * 512, 40, 20); }
    c.strokeStyle = '#d8b23a'; c.lineWidth = 5;
    CFG.STANDS.forEach((sx, i) => {
      const px = (sx + 600) / 1600 * 1024;
      c.strokeRect(px - 60, 60, 120, 380);
      c.fillStyle = '#e6e4da'; c.font = 'bold 44px Arial'; c.textAlign = 'center';
      c.fillText('A' + (i + 1), px, 50);
      c.beginPath(); c.moveTo(px, 60); c.lineTo(px, 440); c.setLineDash([26, 20]); c.stroke(); c.setLineDash([]);
    });
    c.strokeStyle = '#e6e4da'; c.lineWidth = 8;
    c.beginPath(); c.moveTo(0, 470); c.lineTo(1024, 470); c.stroke(); // service road
  });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(1800, 0.4, 560), [new THREE.MeshStandardMaterial({ color: 0x8d8d88 }), new THREE.MeshStandardMaterial({ color: 0x8d8d88 }), new THREE.MeshStandardMaterial({ color: 0x8d8d88 }), new THREE.MeshStandardMaterial({ color: 0x8d8d88 }), new THREE.MeshStandardMaterial({ map: apTex, roughness: 0.92 }), new THREE.MeshStandardMaterial({ color: 0x8d8d88 })]);
  apron.position.set(200, 0.2, CFG.APRON_Z); apron.receiveShadow = true; ap.add(apron);
  // Terminal T (glass front)
  const glassTex = tex(1024, 256, (c) => {
    c.fillStyle = '#5c6e7e'; c.fillRect(0, 0, 1024, 256);
    for (let x = 0; x < 1024; x += 42) { c.fillStyle = 'rgba(30,40,52,0.55)'; c.fillRect(x + 4, 10, 34, 236); }
    c.fillStyle = 'rgba(255,255,255,0.14)';
    for (let x = 0; x < 1024; x += 42) c.fillRect(x + 4, 10, 12, 236);
    c.fillStyle = '#20262c'; c.fillRect(0, 0, 1024, 22);
    c.fillStyle = '#e8e2d2'; c.font = 'bold 34px Arial'; c.textAlign = 'center';
    c.fillText('L U C K N O W   I N T E R N A T I O N A L   A I R P O R T   -   V O K N', 512, 20);
  });
  const term = new THREE.Mesh(new THREE.BoxGeometry(1250, 24, 80), [
    new THREE.MeshStandardMaterial({ color: 0xb8b2a4 }), new THREE.MeshStandardMaterial({ color: 0xb8b2a4 }),
    new THREE.MeshStandardMaterial({ color: 0x9aa0a6 }), new THREE.MeshStandardMaterial({ color: 0x9aa0a6 }),
    new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.3, metalness: 0.5, emissive: 0x223140, emissiveIntensity: 0.5 }),
    new THREE.MeshStandardMaterial({ color: 0xb8b2a4 }),
  ]);
  term.position.set(150, 12, -1080); term.castShadow = true; ap.add(term);
  ap.add(box(1290, 1.2, 100, 0x8f897c, 150, 24, -1080)); // roof cap
  // Control tower
  const twr = new THREE.Group(); twr.position.set(CFG.TOWER.x, 0, CFG.TOWER.z);
  const t1 = new THREE.Mesh(new THREE.CylinderGeometry(5, 6.5, 34, 12), new THREE.MeshStandardMaterial({ color: 0xcac4b4, roughness: 0.8 }));
  t1.position.y = 17; t1.castShadow = true; twr.add(t1);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(9, 7.5, 8, 12), new THREE.MeshStandardMaterial({ color: 0x37414d, roughness: 0.3, metalness: 0.6, emissive: 0x1c2530, emissiveIntensity: 0.6 }));
  cab.position.y = 38; twr.add(cab);
  twr.add(box(20, 2, 20, 0x8f897c, 0, 42, 0));
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 10, 6), new THREE.MeshStandardMaterial({ color: 0x999999 }));
  ant.position.y = 48; twr.add(ant);
  ap.add(twr);
  // Jet bridges (A1, A3, A5) + parked retracted at A2
  const bridgeAt = (sx, deployed) => {
    const b = new THREE.Group();
    const corr = box(38, 4.2, 5, 0x9aa2ab, 0, 7.5, 0, { cast: true });
    b.add(corr);
    const rot = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 12, 12), new THREE.MeshStandardMaterial({ color: 0x8f979f, roughness: 0.6 }));
    rot.position.set(-26, 6, 0); b.add(rot);
    const cab2 = box(10, 5, 6, 0x9aa2ab, 20, 5.2, 0, { cast: true });
    b.add(cab2);
    b.position.set(sx, 0, -1010);
    if (deployed) { b.rotation.y = rad(-8); b.position.z = -990; }
    else { b.rotation.y = rad(24); b.position.z = -1035; }
    ap.add(b); return b;
  };
  bridgeAt(CFG.STANDS[0], true); bridgeAt(CFG.STANDS[2], true); bridgeAt(CFG.STANDS[4], true); bridgeAt(CFG.STANDS[1], false);
  // ILS + PAPI + approach lights
  const locArr = new THREE.Group(); locArr.position.set(R.x0 - 150, 0, 0);
  for (let i = 0; i < 14; i++) locArr.add(box(0.6, 12, 0.6, 0x7d7d7d, 0, 0, i * 3 - 20));
  ap.add(locArr);
  const gs = box(2, 8, 2, 0x8a8a8a, 1050, 0, -120); ap.add(gs);
  // PAPI (updatable)
  const papiMat = () => new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const papis = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.9), papiMat());
    l.position.set(1050 + i * 5, 1.2, 58); ap.add(l); papis.push(l);
  }
  const papiL = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.9), papiMat());
    l.position.set(-1150 - i * 5, 1.2, -58); ap.add(l); papiL.push(l);
  }
  // approach lights runway 27 (east of x1)
  const alMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8, toneMapped: false });
  for (let i = 1; i <= 14; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 0.6), alMat);
    b.position.set(R.x1 + i * 60, 1, 0); ap.add(b);
    if (i === 5) for (let k = -4; k <= 4; k++) { const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 10), alMat); c2.position.set(R.x1 + i * 60, 1, k * 15); ap.add(c2); }
  }
  // runway/taxiway edge lights (instanced)
  const lgGeo = new THREE.SphereGeometry(0.5, 6, 5);
  const lights = { rw: [], twy: [] };
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xfff9e8, toneMapped: false });
  const blueMat = new THREE.MeshBasicMaterial({ color: 0x2a6cff, toneMapped: false });
  const grnMat = new THREE.MeshBasicMaterial({ color: 0x27e06a, toneMapped: false });
  const nL = 240;
  const lMesh = new THREE.InstancedMesh(lgGeo, edgeMat, nL);
  let li = 0;
  for (let x = R.x0; x <= R.x1; x += 60) {
    for (const zz of [-R.w / 2 - 1, R.w / 2 + 1]) {
      if (li < nL) { m4.makeTranslation(x, 0.7, zz); lMesh.setMatrixAt(li++, m4); }
    }
  }
  // threshold lights green (27) / red-ish
  const lGrn = new THREE.InstancedMesh(lgGeo, grnMat, 30);
  let gi = 0;
  for (let k = -21; k <= 21; k += 3) { m4.makeTranslation(R.x1 + 2, 0.7, k); lGrn.setMatrixAt(gi++, m4); }
  const lBlue = new THREE.InstancedMesh(lgGeo, blueMat, 120);
  let biL = 0;
  for (let x = R.x0 + 40; x < R.x1; x += 90) for (const zz of [CFG.TWY_Z - 12, CFG.TWY_Z + 12]) { if (biL < 120) { m4.makeTranslation(x, 0.7, zz); lBlue.setMatrixAt(biL++, m4); } }
  ap.add(lMesh, lGrn, lBlue);
  // windsock
  const sock = new THREE.Group(); sock.position.set(-1200, 0, -90);
  sock.add(box(0.5, 10, 0.5, 0xcccccc, 0, 0, 0));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 6, 8), new THREE.MeshStandardMaterial({ color: 0xe07020, roughness: 0.7 }));
  cone.rotation.z = Math.PI / 2; cone.position.set(3, 9.8, 0); sock.add(cone);
  ap.add(sock);
  // Helipad
  const hpTex = tex(256, 256, (c) => { c.fillStyle = '#3d3f41'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#e8e6e0'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 104, 0, 7); c.stroke(); c.font = 'bold 140px Arial'; c.fillStyle = '#e8e6e0'; c.textAlign = 'center'; c.fillText('H', 128, 180); });
  const hp = new THREE.Mesh(new THREE.BoxGeometry(30, 0.4, 30), new THREE.MeshStandardMaterial({ map: hpTex, roughness: 0.9 }));
  hp.position.set(CFG.HELIPAD.x, 0.3, CFG.HELIPAD.z); ap.add(hp);

  // ---------- STATIC PARKED AIRCRAFT ----------
  const parked = [];
  try {
    const s1 = buildAircraft('a320', { staticP: true }); s1.group.position.set(CFG.STANDS[0], 0, CFG.APRON_Z - 60); s1.group.rotation.y = rad(0); grp.add(s1.group); parked.push(s1);
    const s2 = buildAircraft('a380', { staticP: true }); s2.group.position.set(CFG.STANDS[2], 0, CFG.APRON_Z - 70); grp.add(s2.group); parked.push(s2);
    const s3 = buildAircraft('a320', { staticP: true }); s3.group.position.set(CFG.STANDS[3], 0, CFG.APRON_Z - 60); grp.add(s3.group); parked.push(s3);
    const s4 = buildAircraft('g650', { staticP: true }); s4.group.position.set(CFG.STANDS[4], 0, CFG.APRON_Z - 55); grp.add(s4.group); parked.push(s4);
  } catch (e) { console.warn('static aircraft fail', e); }

  // ---------- GROUND LIFE: vehicles, crew, chocks ----------
  const veh = {};
  // fuel truck
  {
    const g2 = new THREE.Group();
    g2.add(box(7, 3.2, 2.6, 0xd8d8d8, 0, 0.9, 0, { cast: true }));
    g2.add(box(2.2, 2.2, 2.4, 0xc03030, 4.6, 0.9, 0, { cast: true }));
    for (const wx of [-2.6, 0, 2.6, 5]) for (const wz of [-1.35, 1.35]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.4, 10), new THREE.MeshStandardMaterial({ color: 0x1c1c1e }));
      wh.rotation.x = Math.PI / 2; wh.position.set(wx, 0.65, wz); g2.add(wh);
    }
    g2.position.set(CFG.FUEL_DEPOT.x, 0, CFG.FUEL_DEPOT.z); g2.visible = true;
    grp.add(g2); veh.fuelTruck = { g: g2, mode: 'depot', t: 0, path: [], speed: 9 };
  }
  // pushback tug
  {
    const g2 = new THREE.Group();
    g2.add(box(3.6, 1.4, 2.2, 0x2f7d4f, 0, 0.5, 0, { cast: true }));
    g2.add(box(1.4, 1.0, 2.0, 0x286a44, 1.6, 1.4, 0));
    for (const wx of [-1.2, 1.2]) for (const wz of [-1.15, 1.15]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 8), new THREE.MeshStandardMaterial({ color: 0x1c1c1e }));
      wh.rotation.x = Math.PI / 2; wh.position.set(wx, 0.45, wz); g2.add(wh);
    }
    g2.position.set(0, 0, -100000); grp.add(g2); veh.tug = { g: g2, mode: 'hidden' };
  }
  // baggage tug + carts
  {
    const g2 = new THREE.Group();
    g2.add(box(2.8, 1.2, 1.8, 0xd8a020, 0, 0.5, 0, { cast: true }));
    for (const cxx of [-4.6, -7.6]) g2.add(box(2.6, 1.5, 1.9, 0x8f8f8f, cxx, 0.4, 0));
    g2.position.set(0, 0, -100000); grp.add(g2); veh.bag = { g: g2, mode: 'hidden' };
  }
  // coach bus
  {
    const g2 = new THREE.Group();
    g2.add(box(11, 3.4, 2.8, 0xe6e6e2, 0, 0.9, 0, { cast: true }));
    g2.add(box(10.8, 1.4, 2.85, 0x2c3844, 0, 2.2, 0));
    g2.position.set(240, 0, -1045); grp.add(g2); veh.bus = { g: g2, mode: 'idle' };
  }
  // marshaller
  {
    const g2 = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.9, 4, 8), new THREE.MeshStandardMaterial({ color: 0xe07020, roughness: 0.8 }));
    body.position.y = 1.15; g2.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), new THREE.MeshStandardMaterial({ color: 0xc99b76 }));
    head.position.y = 2.0; g2.add(head);
    const armL = new THREE.Group(); const aL = box(0.16, 0.9, 0.16, 0xe07020, 0, -0.45, 0); armL.add(aL); armL.position.set(-0.45, 1.75, 0); g2.add(armL);
    const armR = new THREE.Group(); const aR = box(0.16, 0.9, 0.16, 0xe07020, 0, -0.45, 0); armR.add(aR); armR.position.set(0.45, 1.75, 0); g2.add(armR);
    const wand1 = box(0.06, 0.5, 0.06, 0xff8c1a, 0, -0.95, 0, { emissive: 0xff6a00, ei: 1.4 }); armL.add(wand1);
    const wand2 = box(0.06, 0.5, 0.06, 0xff8c1a, 0, -0.95, 0, { emissive: 0xff6a00, ei: 1.4 }); armR.add(wand2);
    g2.position.set(0, 0, -100000);
    grp.add(g2); veh.marsh = { g: g2, armL, armR, mode: 'hidden', t: 0 };
  }
  // chocks + cones + GPU cart near player stand (repositioned on flight init)
  {
    const ch = new THREE.Group();
    ch.add(box(0.5, 0.5, 1.2, 0xe0b520, -1.2, 0, -1.6));
    ch.add(box(0.5, 0.5, 1.2, 0xe0b520, 1.2, 0, -1.6));
    grp.add(ch); veh.chocks = ch;
    const cones = new THREE.Group();
    for (const [cx, cz] of [[-18, 6], [18, 6]]) {
      const cn = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.4, 8), new THREE.MeshStandardMaterial({ color: 0xe05020 }));
      cn.position.set(cx, 0.7, cz); cones.add(cn);
    }
    grp.add(cones); veh.cones = cones;
    const gpu = new THREE.Group();
    gpu.add(box(3.4, 2.0, 2.0, 0x3a6ea5, 0, 1.1, 0, { cast: true }));
    gpu.add(box(0.3, 0.3, 6, 0x222222, -1.6, 1.8, 4));
    grp.add(gpu); veh.gpu = gpu;
  }

  // ---------- TRAFFIC ----------
  const carGeo = new THREE.BoxGeometry(1.9, 1.4, 4.2); carGeo.translate(0, 0.7, 0);
  const nCars = med ? 220 : 90;
  const cars = new THREE.InstancedMesh(carGeo, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.4 }), nCars);
  const carData = [];
  const carCols = [0xd8d8d8, 0x22262c, 0xc0c8d0, 0x8a2a2a, 0x2a4a8a, 0xc8b060, 0x4a6a4a];
  // precompute road param tables
  const roadTabs = DATA.roads.map(r => {
    const seg = []; let tot = 0;
    for (let i = 1; i < r.pts.length; i++) { const d = Math.hypot(r.pts[i].x - r.pts[i-1].x, r.pts[i].z - r.pts[i-1].z); seg.push(d); tot += d; }
    return { pts: r.pts, seg, tot };
  });
  for (let i = 0; i < nCars; i++) {
    const rt = roadTabs[(Math.random() * roadTabs.length) | 0];
    carData.push({ rt, t: Math.random(), dir: Math.random() < 0.5 ? 1 : -1, spd: 9 + Math.random() * 8, off: (Math.random() - 0.5) * 5 });
    col.setHex(carCols[(Math.random() * carCols.length) | 0]);
    cars.setColorAt(i, col);
  }
  grp.add(cars);

  // ---------- EXPORT API ----------
  W = {
    grp, sun, sunTarget, sunDir, clouds, vehicles: veh, papis, papiL,
    update(dt, acPos) {
      // sun follows player for stable shadows
      if (med) {
        sun.position.set(acPos.x + sunDir.x * 1200, sunDir.y * 1200, acPos.z + sunDir.z * 1200);
        sunTarget.position.set(acPos.x, 0, acPos.z);
      }
      sky.position.set(acPos.x, 0, acPos.z);
      for (const c2 of clouds) { c2.position.x += 3.2 * dt; if (c2.position.x > 21000) c2.position.x = -21000; }
      // traffic
      const tt = S.t;
      for (let i = 0; i < nCars; i++) {
        const cd = carData[i];
        cd.t += (cd.spd * cd.dir * dt) / cd.rt.tot;
        if (cd.t > 1) cd.t -= 1; if (cd.t < 0) cd.t += 1;
        let d = cd.t * cd.rt.tot, si = 0;
        while (si < cd.rt.seg.length && d > cd.rt.seg[si]) { d -= cd.rt.seg[si]; si++; }
        if (si >= cd.rt.seg.length) { si = cd.rt.seg.length - 1; d = cd.rt.seg[si]; }
        const a = cd.rt.pts[si], b = cd.rt.pts[si + 1];
        const dx = (b.x - a.x) / cd.rt.seg[si], dz = (b.z - a.z) / cd.rt.seg[si];
        const px = cd.off * -dz, pz = cd.off * dx;
        m4.makeRotationY(Math.atan2(dx * cd.dir, dz * cd.dir * -1) + (cd.dir > 0 ? Math.PI : 0));
        m4.setPosition(a.x + dx * d + px * cd.dir, 0.2, a.z + dz * d + pz * cd.dir);
        cars.setMatrixAt(i, m4);
      }
      cars.instanceMatrix.needsUpdate = true;
      // windsock wave
      cone.rotation.x = Math.sin(tt * 2.2) * 0.14 - 0.25;
      // marshaller wave
      const M = veh.marsh;
      if (M.mode === 'waving') {
        M.t += dt * 3;
        M.armL.rotation.z = 0.9 + Math.sin(M.t) * 0.5;
        M.armR.rotation.z = -0.9 - Math.sin(M.t + 1.4) * 0.5;
        M.armL.rotation.x = M.armR.rotation.x = 0;
      }
      // vehicles follow scripted paths (set by systems.js)
      for (const key of ['fuelTruck', 'bag', 'tug']) {
        const vv = veh[key];
        if (vv.mode === 'move' && vv.path && vv.path.length) {
          const tgt = vv.path[0];
          const dx = tgt.x - vv.g.position.x, dz = tgt.z - vv.g.position.z, d = Math.hypot(dx, dz);
          if (d < 2) { vv.path.shift(); if (!vv.path.length) { vv.mode = 'done'; bus.emit('vehArrive', key); } }
          else {
            vv.g.position.x += dx / d * vv.speed * dt; vv.g.position.z += dz / d * vv.speed * dt;
            vv.g.rotation.y = Math.atan2(dx, dz);
          }
        }
      }
      // PAPI
      updatePapi(acPos);
    },
  };
  function updatePapi(pos) {
    // runway 27 approach (from east)
    const set = (arr, angle) => {
      const th = [3.5, 3.2, 2.8, 2.5];
      arr.forEach((l, i) => { l.material.color.setHex(angle > th[i] ? 0xffffff : 0xff2a1a); });
    };
    if (pos.x > R.x1 && pos.x < R.x1 + 20000) {
      const d = pos.x - R.x1;
      set(papis, deg(Math.atan2(S.agl, d)));
    }
    if (pos.x < R.x0 && pos.x > R.x0 - 20000) {
      const d = R.x0 - pos.x;
      set(papiL, deg(Math.atan2(S.agl, d)));
    }
  }
  return W;
}

export function worldApi() { return W; }
