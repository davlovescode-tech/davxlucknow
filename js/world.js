// FlyDav Lucknow - world builder: sky, terrain, real city layout, VILK airport, ground life
import * as THREE from 'three';
import { createSky } from './sky.js';
import { CFG, DATA, S, lerp, clamp, rad, geo, bus } from './g.js';
import { buildAircraft } from './aircraft.js';

const G = geo;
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
    const k = i * 2; idx.push(k, k+2, k+1, k+1, k+2, k+3);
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

  // ---------- SKY (cloud deck is painted by the dome shader, see sky.js) ----------
  const sky = createSky(!hi || /Mobi|Android|iPhone/i.test(navigator.userAgent));
  const sunDir = sky.material.uniforms.sunPosition.value.clone();
  grp.add(sky);
  const clouds = []; // the old sprite puffs are gone
  // ---------- LIGHTS ----------
  const hemi = new THREE.HemisphereLight(0xbcd4ee, 0x8a7f60, 0.5); grp.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe0ba, 3.0);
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
    // base: Ganga-plain farmland all around Lucknow
    c.fillStyle = '#9aa25f'; c.fillRect(0, 0, cw, ch);
    let rng = 12345; const rnd = () => (rng = (rng * 16807) % 2147483647) / 2147483647;
    // irregular field patchwork with field-track borders
    const fieldCols = ['#a8a95c', '#b9ab68', '#8f9c55', '#b3b078', '#9ca56a', '#c4b27e', '#85955a', '#c9b26a', '#7f914e', '#ad9d64'];
    for (let i = 0; i < 1400; i++) {
      const px = rnd() * cw, py = rnd() * ch;
      const w = (90 + rnd() * 320) / TXW * cw, h = (70 + rnd() * 240) / TXH * ch;
      c.save(); c.translate(px, py); c.rotate((rnd() - 0.5) * 0.5);
      c.fillStyle = fieldCols[(rnd() * fieldCols.length) | 0]; c.globalAlpha = 0.5 + rnd() * 0.25;
      c.fillRect(-w / 2, -h / 2, w, h);
      c.strokeStyle = 'rgba(118,108,70,0.3)'; c.lineWidth = 1; c.strokeRect(-w / 2, -h / 2, w, h);
      c.restore();
    }
    c.globalAlpha = 1;
    // scattered villages / hamlets in the fields
    c.fillStyle = 'rgba(158,142,120,0.8)';
    for (let i = 0; i < 120; i++) {
      const px = rnd() * cw, py = rnd() * ch, s = (30 + rnd() * 90) / TXW * cw;
      c.beginPath(); c.arc(px, py, s, 0, 7); c.fill();
    }
    // urban districts - fabric differs between the old city and planned areas
    const oldCity = { Chowk: 1, Aminabad: 1, Charbagh: 1, Aishbagh: 1, Alambagh: 0.8 };
    for (const cl of DATA.clusters) {
      const cx = gx(cl.x), cz = gz(cl.z), rr = cl.r / TXW * cw * 1.35;
      const old = oldCity[cl.n] || 0;
      const grd = c.createRadialGradient(cx, cz, rr * 0.12, cx, cz, rr);
      grd.addColorStop(0, old ? 'rgba(170,150,128,0.97)' : 'rgba(166,160,150,0.95)');
      grd.addColorStop(0.7, old ? 'rgba(166,148,126,0.8)' : 'rgba(160,154,146,0.75)');
      grd.addColorStop(1, 'rgba(160,154,144,0)');
      c.fillStyle = grd; c.beginPath(); c.arc(cx, cz, rr, 0, 7); c.fill();
      const step = (old ? 90 : 150) / TXW * cw;
      const bw = (old ? 62 : 100) / TXW * cw, bh = (old ? 62 : 100) / TXH * ch;
      for (let x = cx - rr; x <= cx + rr; x += step) for (let y = cz - rr; y <= cz + rr; y += step) {
        if (Math.hypot(x - cx, y - cz) > rr) continue;
        const t = rnd();
        c.fillStyle = old ? `rgba(${150 + t * 40 | 0},${112 + t * 30 | 0},${92 + t * 26 | 0},0.75)` : `rgba(${152 + t * 26 | 0},${150 + t * 22 | 0},${142 + t * 18 | 0},0.72)`;
        c.fillRect(x, y, bw * (0.55 + rnd() * 0.4), bh * (0.55 + rnd() * 0.4));
        if (!old && rnd() < 0.2) { c.fillStyle = 'rgba(96,124,72,0.5)'; c.fillRect(x, y, bw * 0.5, bh * 0.5); }
      }
    }
    // big green assets: Kukrail forest, golf, parks, university, gardens
    const greens = [
      [26.8850, 81.0450, 1650, 'rgba(56,88,46,0.95)'],
      [26.8850, 81.0450, 900, 'rgba(66,102,52,0.9)'],
      [26.7830, 80.9450, 1000, 'rgba(72,110,48,0.95)'],
      [26.8680, 80.9350, 520, 'rgba(84,118,56,0.92)'],
      [26.8786, 81.0125, 420, 'rgba(76,112,52,0.92)'],
      [26.8570, 81.0170, 320, 'rgba(90,122,58,0.9)'],
      [26.8533, 80.9345, 260, 'rgba(80,114,54,0.9)'],
      [26.8509, 80.9415, 170, 'rgba(88,120,56,0.9)'],
      [26.8780, 80.9330, 190, 'rgba(88,120,56,0.9)'],
    ];
    for (const [la, lo, rr2, col2] of greens) {
      const p2 = geo(la, lo);
      const grd2 = c.createRadialGradient(gx(p2.x), gz(p2.z), rr2 * 0.1, gx(p2.x), gz(p2.z), rr2 / TXW * cw);
      grd2.addColorStop(0, col2); grd2.addColorStop(1, 'rgba(80,116,52,0)');
      c.fillStyle = grd2; c.beginPath(); c.arc(gx(p2.x), gz(p2.z), rr2 / TXW * cw, 0, 7); c.fill();
    }
    // Gomti green belt + river + lakes
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = 'rgba(94,124,64,0.55)'; c.lineWidth = 260 / TXW * cw;
    c.beginPath(); DATA.river.forEach((p, i) => i ? c.lineTo(gx(p.x), gz(p.z)) : c.moveTo(gx(p.x), gz(p.z))); c.stroke();
    c.strokeStyle = '#4d7f9d'; c.lineWidth = 100 / TXW * cw; c.stroke();
    c.strokeStyle = '#5d8dab'; c.lineWidth = 70 / TXW * cw; c.stroke();
    for (const lk of DATA.lakes) { c.fillStyle = '#4d7f9d'; c.beginPath(); c.ellipse(gx(lk.x), gz(lk.z), lk.rx / TXW * cw, lk.ry / TXH * ch, 0, 0, 7); c.fill(); }
    // industrial bands (Aishbagh / Alambagh sheds)
    for (const ip of [geo(26.8220, 80.9130), geo(26.8050, 80.9000)]) {
      c.save(); c.translate(gx(ip.x), gz(ip.z)); c.rotate(0.4);
      c.fillStyle = 'rgba(132,132,138,0.5)';
      for (let i = 0; i < 24; i++) c.fillRect(-450 / TXW * cw + rnd() * 900 / TXW * cw, -300 / TXH * ch + rnd() * 600 / TXH * ch, (40 + rnd() * 120) / TXW * cw, (26 + rnd() * 60) / TXH * ch);
      c.restore();
    }
    // airport plateau (lighter, kept clear of city fabric)
    c.fillStyle = '#9a998e'; c.fillRect(gx(-2100), gz(-600), 4000 / TXW * cw, 2400 / TXH * ch);
    c.fillStyle = 'rgba(96,96,92,0.5)'; c.fillRect(gx(-1800), gz(-260), 3600 / TXW * cw, 1960 / TXH * ch);
    // railways with ballast band
    c.strokeStyle = 'rgba(118,110,98,0.7)'; c.lineWidth = 16;
    for (const rl of DATA.rail) { c.beginPath(); rl.forEach((p, i) => i ? c.lineTo(gx(p.x), gz(p.z)) : c.moveTo(gx(p.x), gz(p.z))); c.stroke(); }
    c.strokeStyle = '#5c564c'; c.lineWidth = 3;
    for (const rl of DATA.rail) { c.beginPath(); rl.forEach((p, i) => i ? c.lineTo(gx(p.x), gz(p.z)) : c.moveTo(gx(p.x), gz(p.z))); c.stroke(); }
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(TXW, TXH), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.96 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((CFG.TX_X0 + CFG.TX_X1) / 2, 0.06, (CFG.TZ0 + CFG.TZ1) / 2);
  ground.receiveShadow = true; grp.add(ground);

  // Major real roads as crisp ribbons
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x4f5153, roughness: 0.9 });
  const roadMatMaj = new THREE.MeshStandardMaterial({ color: 0x565a5e, roughness: 0.88 });
  const standIns = []; // short pieces, so each can be removed when real roads cover it
  for (const r of DATA.roads) for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 200);
    for (let k = 0; k < n; k++) {
      const at = t => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      const mesh = ribbon([at(k / n), at((k + 1) / n)], r.w, 0.15, r.maj ? roadMatMaj : roadMat);
      mesh.userData.standIn = true; grp.add(mesh); standIns.push({ mesh, ...at((k + 0.5) / n) });
    }
  }

  // Rail embankments
  const railMat = new THREE.MeshStandardMaterial({ color: 0x716a5e, roughness: 1 });
  for (const rl of DATA.rail) { const m = ribbon(rl, 10, 0.12, railMat); m.userData.standIn = true; grp.add(m); }

  // ---------- BRIDGES over the Gomti ----------
  for (const b of DATA.bridges) {
    const a = b.pts[0], c2 = b.pts[1];
    const dx = c2.x - a.x, dz = c2.z - a.z, L = Math.hypot(dx, dz);
    const mx = (a.x + c2.x) / 2, mz = (a.z + c2.z) / 2;
    const ry = Math.atan2(-dz, dx);
    const bg = new THREE.Group(); bg.position.set(mx, 0, mz); bg.rotation.y = ry;
    const deckY = b.rail ? 1.2 : 2.2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(L + 26, 1.0, b.w), new THREE.MeshStandardMaterial({ color: b.rail ? 0x5c5852 : 0x6a6a68, roughness: 0.85 }));
    deck.position.y = deckY; deck.castShadow = true; deck.receiveShadow = true; bg.add(deck);
    if (!b.rail) {
      const rl = new THREE.Mesh(new THREE.BoxGeometry(L + 26, 0.7, 0.4), new THREE.MeshStandardMaterial({ color: 0xcfcfc9, roughness: 0.6 }));
      rl.position.set(0, deckY + 0.8, b.w / 2); bg.add(rl);
      const rr2 = rl.clone(); rr2.position.z = -b.w / 2; bg.add(rr2);
      for (const px of [-L / 3, L / 3]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, deckY, 8), new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 0.9 }));
        pier.position.set(px, deckY / 2, 0); bg.add(pier);
      }
    }
    grp.add(bg);
  }

  // ---------- GOMTI RIVER WATER ----------
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x39698c, roughness: 0.24, metalness: 0.55, envMapIntensity: 0.85 });
  const river = ribbon(DATA.river, 84, 0.24, waterMat); river.userData.standIn = true; grp.add(river);
  for (const lk of DATA.lakes) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(1, 32), waterMat);
    w.userData.standIn = true; w.scale.set(lk.rx, lk.ry, 1); w.rotation.x = -Math.PI / 2; w.position.set(lk.x, 0.24, lk.z); grp.add(w);
  }
  // drifting sun glints on the water (MSFS-style sparkle)
  const glintTex = tex(128, 32, (c) => {
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * 128, y = Math.random() * 32, r2 = 1 + Math.random() * 2.2;
      const gg2 = c.createRadialGradient(x, y, 0.2, x, y, r2 * 2.6);
      gg2.addColorStop(0, 'rgba(255,244,210,0.85)'); gg2.addColorStop(1, 'rgba(255,244,210,0)');
      c.fillStyle = gg2; c.beginPath(); c.arc(x, y, r2 * 2.6, 0, 7); c.fill();
    }
  });
  glintTex.wrapS = glintTex.wrapT = THREE.RepeatWrapping; glintTex.repeat.set(26, 1);
  const glintMat = new THREE.MeshBasicMaterial({ map: glintTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 });
  const glints = ribbon(DATA.river, 58, 0.3, glintMat, 0.012); glints.userData.standIn = true; grp.add(glints);

  // ---------- CITY BUILDINGS ----------
  const bpal = [0xc9c0b0, 0xbfae96, 0xa8a09a, 0xcbb69a, 0xb0a394, 0x9fb0b8, 0xc7b299];
  // facade texture: window grid + floor lines, tinted per instance
  const facadeTex = tex(256, 256, (c) => {
    c.fillStyle = '#c9c9c9'; c.fillRect(0, 0, 256, 256);
    for (let y = 8; y < 256; y += 22) {
      for (let x = 6; x < 256; x += 18) {
        c.fillStyle = Math.random() < 0.82 ? 'rgba(30,42,58,0.72)' : 'rgba(128,146,166,0.6)';
        c.fillRect(x, y, 11, 13);
      }
      c.fillStyle = 'rgba(92,92,94,0.4)'; c.fillRect(0, y + 16, 256, 2);
    }
    // subtle vertical grime streaks
    for (let i = 0; i < 10; i++) {
      const x = Math.random() * 256;
      c.fillStyle = 'rgba(70,72,74,0.08)'; c.fillRect(x, 0, 3 + Math.random() * 5, 256);
    }
  });
  let bcount = 0; for (const cl of DATA.clusters) bcount += cl.cnt;
  const bGeo = new THREE.BoxGeometry(1, 1, 1); bGeo.translate(0, 0.5, 0);
  const bMesh = new THREE.InstancedMesh(bGeo, new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.82, metalness: 0.06, envMapIntensity: 0.4 }), bcount);
  bMesh.castShadow = med; bMesh.receiveShadow = true;
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  let bi = 0; let rng2 = 777; const rnd2 = () => (rng2 = (rng2 * 16807) % 2147483647) / 2147483647;
  const roadPts = [];
  for (const r of DATA.roads) for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i]; const d = Math.hypot(b.x - a.x, b.z - a.z); const nn = Math.max(1, Math.ceil(d / 120));
    for (let k = 0; k <= nn; k++) roadPts.push({ x: a.x + (b.x - a.x) * k / nn, z: a.z + (b.z - a.z) * k / nn, w: r.w });
  }
  const riverS = [];
  for (let i = 1; i < DATA.river.length; i++) {
    const a = DATA.river[i - 1], b = DATA.river[i]; const d = Math.hypot(b.x - a.x, b.z - a.z); const nn = Math.max(1, Math.ceil(d / 120));
    for (let k = 0; k <= nn; k++) riverS.push({ x: a.x + (b.x - a.x) * k / nn, z: a.z + (b.z - a.z) * k / nn });
  }
  const nearRoad = p => { for (const rp of roadPts) { const dx = p.x - rp.x, dz = p.z - rp.z, rr = rp.w * 0.75 + 10; if (dx * dx + dz * dz < rr * rr) return true; } return false; };
  const nearRiver = p => { for (const rp of riverS) { const dx = p.x - rp.x, dz = p.z - rp.z; if (dx * dx + dz * dz < 150 * 150) return true; } return false; };
  const onAirport = (x, z) => x > -1800 && x < 1800 && z > -260 && z < 1800;
  const inner = p => { for (const cl of DATA.clusters) if (Math.hypot(p.x - cl.x, p.z - cl.z) < cl.r * 0.4) return false; return true; };
  const freeSpot = cl => {
    for (let t = 0; t < 7; t++) {
      const a = rnd2() * Math.PI * 2, rr = Math.sqrt(rnd2()) * cl.r;
      const p = { x: cl.x + Math.cos(a) * rr, z: cl.z + Math.sin(a) * rr };
      if (nearRoad(p) || nearRiver(p) || onAirport(p.x, p.z)) continue;
      return p;
    }
    return null;
  };
  for (const cl of DATA.clusters) {
    for (let i = 0; i < cl.cnt && bi < bcount; i++) {
      const p = freeSpot(cl); if (!p) continue;
      const wdt = 12 + rnd2() * 26, dp = 12 + rnd2() * 26;
      const hgt = lerp(cl.h[0], cl.h[1], rnd2() * rnd2());
      m4.makeRotationY(rnd2() * 0.6 - 0.3);
      m4.setPosition(p.x, 0, p.z);
      m4.scale(new V(wdt, hgt, dp));
      bMesh.setMatrixAt(bi, m4);
      col.setHex(bpal[(rnd2() * bpal.length) | 0]).multiplyScalar(0.82 + rnd2() * 0.3);
      bMesh.setColorAt(bi, col); bi++;
      if (rnd2() < 0.22 && bi < bcount && inner(p)) {
        const h2 = hgt * 1.9;
        m4.makeRotationY(rnd2() * 0.6 - 0.3); m4.setPosition(p.x + 40, 0, p.z + 40); m4.scale(new V(wdt * 0.7, h2, dp * 0.7));
        bMesh.setMatrixAt(bi, m4); col.setHex(0x8fa0ac).multiplyScalar(0.85 + rnd2() * 0.25); bMesh.setColorAt(bi, col); bi++;
      }
    }
  }
  let guard = 0;
  while (bi < bcount && guard++ < 30000) {
    const p = { x: -14000 + rnd2() * 33000, z: -15000 + rnd2() * 19000 };
    if (!inner(p) || nearRoad(p) || nearRiver(p) || onAirport(p.x, p.z)) continue;
    m4.makeRotationY(rnd2() * 3.14); m4.setPosition(p.x, 0, p.z); m4.scale(new V(8 + rnd2() * 14, 3.5 + rnd2() * 5, 8 + rnd2() * 14));
    bMesh.setMatrixAt(bi, m4); col.setHex(bpal[(rnd2() * bpal.length) | 0]).multiplyScalar(0.9); bMesh.setColorAt(bi, col); bi++;
  }
  bMesh.userData.standIn = true;
  grp.add(bMesh);
  // per-instance positions, used to suppress filler where real OSM buildings load (findhouse)
  const instN = bi;
  const instXY = new Float32Array(instN * 2);
  {
    const ia = bMesh.instanceMatrix.array;
    for (let i = 0; i < instN; i++) { instXY[i * 2] = ia[i * 16 + 12]; instXY[i * 2 + 1] = ia[i * 16 + 14]; }
  }

  // ---------- TREES ----------
  if (hi) {
    const nT = 2600;
    const trunk = new THREE.CylinderGeometry(0.5, 0.7, 4, 5); trunk.translate(0, 2, 0);
    const crown = new THREE.SphereGeometry(3.6, 6, 5); crown.translate(0, 6.4, 0); crown.scale(1, 1.25, 1);
    const tr = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x6b4f33, roughness: 1 }), nT);
    const cr = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), nT);
    let ti = 0;
    const put = (x, z) => {
      const s = 0.8 + rnd2() * 1.5;
      m4.makeScale(s, s, s); m4.setPosition(x, 0, z);
      tr.setMatrixAt(ti, m4); cr.setMatrixAt(ti, m4);
      col.setHex(0x4a7032).multiplyScalar(0.7 + rnd2() * 0.6); cr.setColorAt(ti, col); ti++;
    };
    for (let i = 0; i < 420 && ti < nT; i++) {
      const p = DATA.river[(rnd2() * DATA.river.length) | 0];
      put(p.x + (rnd2() - 0.5) * 190, p.z + (rnd2() - 0.5) * 190);
    }
    for (let i = 0; i < 340 && ti < nT; i++) {
      const parks = [G(26.8786, 81.0125), G(26.8570, 81.0170), G(26.8850, 81.0450), G(26.8780, 80.9330), G(26.7830, 80.9450), G(26.8680, 80.9350), G(26.8533, 80.9345), G(26.8509, 80.9415)];
      const pk = parks[(rnd2() * parks.length) | 0];
      put(pk.x + (rnd2() - 0.5) * 800, pk.z + (rnd2() - 0.5) * 800);
    }
    // Kukrail forest block
    const kf2 = G(26.8850, 81.0450);
    for (let i = 0; i < 520 && ti < nT; i++) {
      const a = rnd2() * Math.PI * 2, rr = Math.sqrt(rnd2());
      put(kf2.x + Math.cos(a) * rr * 1150, kf2.z + Math.sin(a) * rr * 820);
    }
    // tree rows along the arterial roads
    let rti = 0;
    for (const r of DATA.roads) {
      if (!r.maj || rti > 420) continue;
      for (let i = 1; i < r.pts.length && rti < 420; i++) {
        const a = r.pts[i - 1], b = r.pts[i];
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        const nn = Math.max(1, Math.ceil(d / 150));
        for (let k = 0; k <= nn && rti < 420; k++) {
          const t = k / nn;
          const px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t;
          if (onAirport(px, pz)) continue;
          const side = (k % 2) ? 1 : -1;
          put(px + side * (r.w * 0.5 + 9), pz + side * 9);
          rti++;
        }
      }
    }
    for (let i = 0; i < 300 && ti < nT; i++) {
      const a = rnd2() * Math.PI * 2; put(Math.cos(a) * 2300, Math.sin(a) * 1700 + 300);
    }
    while (ti < nT) { put(-10000 + rnd2() * 26000, -14000 + rnd2() * 18000); }
    tr.userData.standIn = cr.userData.standIn = true;
    grp.add(tr, cr);
  }

  // ---------- LANDMARKS ----------
  const sand = 0xd8c39a, sandD = 0xcbb287;
  const lm = new THREE.Group(); grp.add(lm);
  // Bara Imambara
  {
    const p = G(26.8694, 80.9186); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(-35);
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
    const p = G(26.8685, 80.9160); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(-35);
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
    const p = G(26.8703, 80.9167);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.4, 38, 12), new THREE.MeshStandardMaterial({ color: 0xa5543c, roughness: 0.8 }));
    t.position.set(p.x, 19, p.z); t.castShadow = true; lm.add(t);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(2.6, 20), new THREE.MeshStandardMaterial({ color: 0xf2ead2, emissive: 0x777066, emissiveIntensity: 0.4 }));
    clock.position.set(p.x + 4.35, 32, p.z); clock.rotation.y = Math.PI / 2; lm.add(clock);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(3.6, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc9a24e, metalness: 0.5, roughness: 0.4 }));
    cap.position.set(p.x, 40, p.z); lm.add(cap);
  }
  // Satkhanda (unfinished watch tower)
  {
    const p = G(26.8695, 80.9148); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z);
    const tiers = [[13, 5], [10.5, 5], [8, 5], [5.5, 5]];
    let ty = 0;
    for (const [w2, h2] of tiers) { g2.add(box(w2, h2, w2, sand, 0, ty, 0, { cast: true })); ty += h2; }
    lm.add(g2);
  }
  // Jama Masjid
  {
    const p = G(26.8688, 80.9150); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(-35);
    g2.add(box(34, 9, 16, sand, 0, 0, 0, { cast: true }));
    const dm = new THREE.MeshStandardMaterial({ color: sandD, roughness: 0.8 });
    for (const dx of [-10, 0, 10]) { const d = new THREE.Mesh(new THREE.SphereGeometry(3.4, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), dm); d.position.set(dx, 9, 0); g2.add(d); }
    for (const sx of [-19, 19]) { const mn = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 16, 8), dm); mn.position.set(sx, 8, 6); g2.add(mn); }
    lm.add(g2);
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
  // Chhattar Manzil
  {
    const p = G(26.8527, 80.9310); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(12);
    g2.add(box(44, 13, 24, 0xe0d8c2, 0, 0, 0, { cast: true }));
    const d = new THREE.Mesh(new THREE.SphereGeometry(8.5, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf0ead8, roughness: 0.6 }));
    d.position.set(0, 13, 0); d.castShadow = true; g2.add(d);
    g2.add(box(2, 6, 2, 0xf4efe0, 0, 21, 0));
    lm.add(g2);
  }
  // Safed Baradari
  {
    const p = G(26.8497, 80.9285); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(10);
    g2.add(box(46, 11, 22, 0xf2eee2, 0, 0, 0, { cast: true }));
    for (let i = 0; i < 6; i++) {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(4, 7, 0.5), new THREE.MeshStandardMaterial({ color: 0x2c2620 }));
      arch.position.set(-17.5 + i * 7, 4, -11.2); g2.add(arch);
    }
    lm.add(g2);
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
  // KD Singh Babu Stadium
  {
    const p = G(26.8450, 80.9395); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(15);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(58, 66, 12, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.8, side: THREE.DoubleSide }));
    bowl.position.y = 6; bowl.castShadow = true; g2.add(bowl);
    const field = new THREE.Mesh(new THREE.CircleGeometry(52, 24), new THREE.MeshStandardMaterial({ color: 0x4e7a38, roughness: 1 }));
    field.rotation.x = -Math.PI / 2; field.position.y = 1; g2.add(field);
    lm.add(g2);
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
    const p = G(26.8490, 81.0040); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(18);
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
    for (const dz of [-38, -52]) g2.add(box(220, 7, 10, 0xb7a685, 0, 0, dz, { cast: true }));
    lm.add(g2);
  }
  // Lucknow University campus
  {
    const p = G(26.8680, 80.9350); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z);
    g2.add(box(320, 0.6, 220, 0x6f8f4e, 0, 0, 0));
    g2.add(box(40, 14, 18, 0xd3c8a8, -60, 0.6, -30, { cast: true }));
    g2.add(box(30, 11, 16, 0xc9bfa2, 40, 0.6, 20, { cast: true }));
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.6, 26, 10), new THREE.MeshStandardMaterial({ color: 0xd8cdb0, roughness: 0.8 }));
    tower.position.set(0, 13, -50); tower.castShadow = true; g2.add(tower);
    lm.add(g2);
  }
  // Sushant Golf City clubhouse
  {
    const p = G(26.7830, 80.9450); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z);
    g2.add(box(420, 0.5, 380, 0x5f8a44, 0, 0, 0));
    g2.add(box(34, 10, 18, 0xe6ddc4, 40, 0.5, 0, { cast: true }));
    lm.add(g2);
  }
  // Hussainabad Picture Gallery (beside the Clock Tower pond)
  {
    const p = G(26.8712, 80.9190); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(-30);
    g2.add(box(30, 2, 18, 0xcfc0a2, 0, 0, 0));
    g2.add(box(24, 10, 12, 0xf0e8d4, 0, 2, 0, { cast: true }));
    for (let i = 0; i < 5; i++) g2.add(box(3.2, 6, 0.6, 0x3a3226, -9 + i * 4.5, 3.4, -6.2));
    const d = new THREE.Mesh(new THREE.SphereGeometry(3, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8c39a, roughness: 0.8 }));
    d.position.set(0, 12, 0); d.castShadow = true; g2.add(d);
    lm.add(g2);
  }
  // Begum Hazrat Mahal Park memorial
  {
    const p = G(26.8509, 80.9415); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z);
    g2.add(box(90, 0.6, 70, 0x5d8a42, 0, 0, 0));
    g2.add(box(8, 2, 8, 0xe8e2d2, 0, 0.6, 0));
    const st = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf2ede0, roughness: 0.7 }));
    st.position.set(0, 9, 0); st.castShadow = true; g2.add(st);
    g2.add(box(3.6, 1.6, 3.6, 0xd8d2c2, 0, 16.5, 0));
    lm.add(g2);
  }
  // Sikandar Bagh villa & garden
  {
    const p = G(26.8780, 80.9330); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(8);
    g2.add(box(70, 0.5, 60, 0x6a8c4a, 0, 0, 0));
    g2.add(box(22, 8, 13, 0xe4dcc6, 0, 0.5, 0, { cast: true }));
    g2.add(box(24, 0.8, 14, 0xb5a888, 0, 8.5, 0));
    for (const sx of [-16, 16]) g2.add(box(8, 6, 9, 0xd8d0ba, sx, 0.5, 4, { cast: true }));
    lm.add(g2);
  }
  // Dilkusha palace ruins
  {
    const p = G(26.8712, 80.9478); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(15);
    g2.add(box(26, 7, 12, 0xcabf9f, 0, 0, 0, { cast: true }));
    g2.add(box(10, 4, 9, 0xc4b898, 8, 5.5, 0, { cast: true }));
    g2.add(box(7, 2.6, 6, 0xbfb48f, -10, 6.2, 2, { cast: true }));
    for (let i = 0; i < 5; i++) g2.add(box(1.2, 2 + Math.random() * 1.5, 1.2, 0xb8ad8d, -14 + i * 2.2, 6, -6));
    lm.add(g2);
  }
  // Butler Palace
  {
    const p = G(26.8610, 80.9320); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(10);
    g2.add(box(38, 12, 16, 0xeee6d2, 0, 0, 0, { cast: true }));
    const d = new THREE.Mesh(new THREE.SphereGeometry(5.5, 12, 9), new THREE.MeshStandardMaterial({ color: 0xe8dfc8, roughness: 0.75 }));
    d.position.set(0, 12, 0); d.castShadow = true; g2.add(d);
    for (const sx of [-13, 13]) {
      g2.add(box(9, 9, 12, 0xe2d8c0, sx, 0, 1, { cast: true }));
      const sd = new THREE.Mesh(new THREE.SphereGeometry(3, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd6ccb4, roughness: 0.8 }));
      sd.position.set(sx, 9, 1); g2.add(sd);
    }
    lm.add(g2);
  }
  // King George Medical University campus
  {
    const p = G(26.8455, 80.9250); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(12);
    g2.add(box(150, 0.6, 110, 0x9fae78, 0, 0, 0));
    g2.add(box(52, 16, 18, 0xd9c9a4, 0, 0.6, -20, { cast: true }));
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.6, 26, 10), new THREE.MeshStandardMaterial({ color: 0xcdbd96, roughness: 0.8 }));
    clock.position.set(0, 14, -34); clock.castShadow = true; g2.add(clock);
    g2.add(box(30, 11, 14, 0xd2c29c, -46, 0.6, 10, { cast: true }));
    g2.add(box(34, 12, 15, 0xd2c29c, 44, 0.6, 14, { cast: true }));
    for (const bx of [[-30, 30], [28, 28], [0, 38]]) g2.add(box(20, 9, 12, 0xc9b998, bx[0], 0.6, bx[1], { cast: true }));
    lm.add(g2);
  }
  // Hazratganj arcades (white two-storey Ganj shopping rows)
  {
    for (const [la, lo, ry2] of [[26.8470, 80.9440, rad(95)], [26.8455, 80.9470, rad(0)], [26.8490, 80.9465, rad(85)]]) {
      const q = G(la, lo);
      const g2 = new THREE.Group(); g2.position.set(q.x, 0, q.z); g2.rotation.y = ry2;
      g2.add(box(60, 9, 10, 0xf2eee0, 0, 0, 0, { cast: true }));
      for (let i = 0; i < 12; i++) g2.add(box(2.6, 4.4, 0.5, 0x3a342a, -27 + i * 5, 1.8, -5.3));
      g2.add(box(62, 1, 11, 0xc9c2ae, 0, 9, 0));
      lm.add(g2);
    }
  }
  // Indira Gandhi Pratishthan (semi-circular convention centre)
  {
    const p = G(26.8560, 81.0000); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(-12);
    const arc2 = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 14, 26, 1, true, Math.PI * 0.15, Math.PI * 0.7), new THREE.MeshStandardMaterial({ color: 0xf0eae0, roughness: 0.7, side: THREE.DoubleSide }));
    arc2.position.y = 7; arc2.castShadow = true; g2.add(arc2);
    g2.add(box(80, 10, 22, 0xe6e0d2, 0, 0, 30, { cast: true }));
    lm.add(g2);
  }
  // Lucknow Zoo (fenced gardens, animal houses, pond)
  {
    const p = G(26.8533, 80.9345); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z);
    g2.add(box(180, 0.5, 140, 0x64843e, 0, 0, 0));
    for (const [dx, dz] of [[-60, -40], [10, -45], [55, -20], [-40, 30], [30, 40]]) {
      g2.add(box(12, 3.4, 8, 0xd8d2c4, dx, 0.5, dz, { cast: true }));
      g2.add(box(16, 0.3, 12, 0x4a7032, dx, 3.9, dz));
    }
    const pond = new THREE.Mesh(new THREE.CircleGeometry(16, 16), new THREE.MeshStandardMaterial({ color: 0x39698c, roughness: 0.3, metalness: 0.4 }));
    pond.rotation.x = -Math.PI / 2; pond.position.set(0, 0.6, 0); g2.add(pond);
    lm.add(g2);
  }
  // Pipraghat - stepped river ghats with small temples
  {
    const tgt = G(26.858, 80.9515);
    let bp = DATA.river[0], bd = 1e9;
    for (const rp of DATA.river) { const d = Math.hypot(rp.x - tgt.x, rp.z - tgt.z); if (d < bd) { bd = d; bp = rp; } }
    const g2 = new THREE.Group(); g2.position.set(bp.x, 0, bp.z + 58); g2.rotation.y = rad(78);
    for (let i = 0; i < 5; i++) g2.add(box(96 - i * 14, 0.5, 12, 0xb8b0a0, 0, i * 0.5, -26 + i * 12));
    for (const tx of [-26, 0, 26]) {
      g2.add(box(8, 7, 8, 0xe0b070, tx, 2.5, -32, { cast: true }));
      const sp = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd09040, roughness: 0.8 }));
      sp.position.set(tx, 9.5, -32); g2.add(sp);
    }
    lm.add(g2);
  }
  // Gomti Barrage - gated weir across the river near Pipraghat
  {
    const tgt = G(26.8565, 80.9497);
    let best = null, bd = 1e9;
    for (let i = 1; i < DATA.river.length; i++) {
      const a = DATA.river[i - 1], b = DATA.river[i];
      const L2 = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const t = clamp(((b.x - a.x) * (tgt.x - a.x) + (b.z - a.z) * (tgt.z - a.z)) / (L2 * L2), 0, 1);
      const px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t;
      const d = Math.hypot(px - tgt.x, pz - tgt.z);
      if (d < bd) { bd = d; best = { x: px, z: pz, dx: b.x - a.x, dz: b.z - a.z }; }
    }
    const g2 = new THREE.Group(); g2.position.set(best.x, 0, best.z);
    g2.rotation.y = Math.atan2(best.dz, best.dx);
    g2.add(box(9, 4.2, 100, 0xb0aca2, 0, 0.6, 0, { cast: true }));
    for (let i = 0; i < 9; i++) g2.add(box(10.5, 2.8, 6.5, i % 2 ? 0x6a7076 : 0x7c8288, 0, 4.8, -42 + i * 10.4, { cast: true }));
    g2.add(box(12, 0.7, 104, 0xa8a49a, 0, 8.1, 0));
    g2.add(box(14, 5, 12, 0xd8d4c8, 14, 0, -52, { cast: true }));
    lm.add(g2);
  }
  // Aishbagh rail yard - sidings with parked rakes
  {
    const a = G(26.8200, 80.9150), b = G(26.8000, 80.9100);
    const q = G(26.8210, 80.9110);
    const g2 = new THREE.Group(); g2.position.set(q.x, 0, q.z); g2.rotation.y = Math.atan2(b.z - a.z, b.x - a.x);
    const trkMat = new THREE.MeshStandardMaterial({ color: 0x7a746a, roughness: 1 });
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(560, 0.3, 2.4), trkMat);
      t.position.set(0, 0.15, -24 + i * 16); g2.add(t);
      if (i < 2) for (let k = 0; k < 9; k++) g2.add(box(24, 3.6, 3.2, i ? 0x9c3a34 : 0x35526e, -220 + k * 27, 0.3, -24 + i * 16, { cast: true }));
    }
    for (let i = 0; i < 4; i++) g2.add(box(0.4, 7, 0.4, 0x888888, -260 + i * 170, 0, 8));
    lm.add(g2);
  }
  // Vibhuti Khand - glass office towers (Lucknow's modern skyline)
  {
    const p = G(26.8450, 80.9700);
    for (const [dx, dz, w2, h2] of [[-60, -40, 26, 62], [20, -30, 20, 48], [70, 10, 24, 72], [-20, 40, 18, 40], [50, 80, 22, 56], [-80, 20, 16, 34]]) {
      const g3 = new THREE.Group(); g3.position.set(p.x + dx, 0, p.z + dz);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, w2 * 0.8), new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.35, metalness: 0.45, emissive: 0x1a2630, emissiveIntensity: 0.25 }));
      tower.position.y = h2 / 2; tower.castShadow = true; g3.add(tower);
      g3.add(box(w2 + 8, 1.4, w2 * 0.8 + 8, 0x8b877c, 0, h2, 0));
      lm.add(g3);
    }
  }
  // Wave Mall (Vibhuti Khand)
  {
    const p = G(26.8449, 80.9723); const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z); g2.rotation.y = rad(35);
    g2.add(box(90, 16, 60, 0xe8e4dc, 0, 0, 0, { cast: true }));
    g2.add(box(92, 1.2, 62, 0x8b877c, 0, 16, 0));
    g2.add(box(70, 6, 2, 0x2c3844, 0, 2, 30.4));
    lm.add(g2);
  }

  // ---------- AIRPORT VILK ----------
  const ap = new THREE.Group(); grp.add(ap);
  const R = CFG.RWY;
  // Runway 09/27 - 2744 m x 45 m, full ICAO markings (canvas u = runway length)
  const rw = tex(2048, 256, (c) => {
    c.fillStyle = '#3d3f41'; c.fillRect(0, 0, 2048, 256);
    for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${20 + Math.random() * 40 | 0},${20 + Math.random() * 40 | 0},${22 + Math.random() * 40 | 0},0.22)`; c.fillRect(Math.random() * 2048, Math.random() * 256, 24, 6); }
    for (let i = 0; i < 320; i++) { c.fillStyle = 'rgba(24,24,26,0.5)'; c.fillRect(300 + Math.random() * 260, 70 + Math.random() * 116, 12, 20); c.fillRect(1480 + Math.random() * 260, 70 + Math.random() * 116, 12, 20); }
    c.fillStyle = '#e8e6e0';
    c.fillRect(0, 10, 2048, 5); c.fillRect(0, 241, 2048, 5);
    for (let x = 130; x < 1920; x += 38) c.fillRect(x, 125, 23, 6);
    for (let i = 0; i < 12; i++) { c.fillRect(14, 18 + i * 19, 26, 11); c.fillRect(2008, 18 + i * 19, 26, 11); }
    for (const bx of [214, 1806]) { c.fillRect(bx, 62, 34, 28); c.fillRect(bx, 166, 34, 28); }
    for (const bx of [420, 570, 1478, 1628]) { c.fillRect(bx, 88, 24, 14); c.fillRect(bx, 154, 24, 14); }
    c.font = 'bold 60px Arial'; c.textAlign = 'center';
    c.save(); c.translate(110, 128); c.rotate(Math.PI / 2); c.fillText('09', 0, 0); c.restore();
    c.save(); c.translate(1938, 128); c.rotate(-Math.PI / 2); c.fillText('27', 0, 0); c.restore();
  });
  rw.anisotropy = 8;
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x4a4c4e });
  const rwMesh = new THREE.Mesh(new THREE.BoxGeometry(R.x1 - R.x0 + 120, 0.5, R.w),
    [sideMat, sideMat, new THREE.MeshStandardMaterial({ map: rw, roughness: 0.94 }), sideMat, sideMat, sideMat]);
  rwMesh.position.set((R.x0 + R.x1) / 2, 0.25, 0); rwMesh.receiveShadow = true; ap.add(rwMesh);
  for (const ex of [R.x0 - 90, R.x1 + 90]) {
    const bp = new THREE.Mesh(new THREE.BoxGeometry(140, 0.15, 56), new THREE.MeshStandardMaterial({ color: 0x55554f, roughness: 1 }));
    bp.position.set(ex, 0.08, 0); bp.receiveShadow = true; ap.add(bp);
  }
  const rwLen = R.x1 - R.x0;
  const plainTw = new THREE.MeshStandardMaterial({ color: 0x43454a, roughness: 0.95 });
  const addTw = (x, z, w, l, alongZ = false) => {
    const m = new THREE.Mesh(alongZ ? new THREE.BoxGeometry(w, 0.4, l) : new THREE.BoxGeometry(l, 0.4, w), plainTw);
    m.position.set(x, 0.2, z); m.receiveShadow = true; ap.add(m);
    const ln = new THREE.Mesh(alongZ ? new THREE.PlaneGeometry(1.1, l) : new THREE.PlaneGeometry(l, 1.1), new THREE.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.8 }));
    ln.rotation.x = -Math.PI / 2; ln.position.set(x, 0.42, z); ap.add(ln);
    return m;
  };
  addTw((R.x0 + R.x1) / 2, CFG.TWY_Z, 23, rwLen - 100);
  for (const cx of [R.x0 + 120, -600, 200, 1250]) addTw(cx, 115, 23, 230, true);
  addTw(0, 515, 23, 570, true); addTw(800, 515, 23, 570, true);
  // Apron slab with stand lead-in markings (u = x, v = z; canvas top = north)
  const apTex = tex(1024, 512, (c) => {
    c.fillStyle = '#8d8d88'; c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 200; i++) { c.fillStyle = `rgba(70,70,68,0.3)`; c.fillRect(Math.random() * 1024, Math.random() * 512, 40, 20); }
    c.strokeStyle = '#d8b23a'; c.lineWidth = 5;
    CFG.STANDS.forEach((sx, i) => {
      const px = (sx + 700) / 1800 * 1024;
      c.strokeRect(px - 34, 90, 68, 250);
      c.fillStyle = '#e6e4da'; c.font = 'bold 30px Arial'; c.textAlign = 'center';
      c.fillText('A' + (i + 1), px, 78);
      c.beginPath(); c.moveTo(px, 8); c.lineTo(px, 340); c.setLineDash([16, 12]); c.stroke(); c.setLineDash([]);
      c.strokeStyle = '#c03030'; c.beginPath(); c.moveTo(px - 30, 340); c.lineTo(px + 30, 340); c.stroke();
      c.strokeStyle = '#d8b23a';
    });
    c.strokeStyle = '#e6e4da'; c.lineWidth = 8;
    c.beginPath(); c.moveTo(0, 475); c.lineTo(1024, 475); c.stroke();
  });
  const apronSide = new THREE.MeshStandardMaterial({ color: 0x8d8d88 });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(1800, 0.4, 560),
    [apronSide, apronSide, new THREE.MeshStandardMaterial({ map: apTex, roughness: 0.92 }), apronSide, apronSide, apronSide]);
  apron.position.set(200, 0.2, CFG.APRON_Z); apron.receiveShadow = true; ap.add(apron);
  // Terminal T2 (international, glass front faces the apron) + older T1
  const glassTex = tex(1024, 256, (c) => {
    c.fillStyle = '#5c6e7e'; c.fillRect(0, 0, 1024, 256);
    for (let x = 0; x < 1024; x += 42) { c.fillStyle = 'rgba(30,40,52,0.55)'; c.fillRect(x + 4, 34, 34, 222); }
    c.fillStyle = 'rgba(255,255,255,0.14)';
    for (let x = 0; x < 1024; x += 42) c.fillRect(x + 4, 34, 12, 222);
    c.fillStyle = '#20262c'; c.fillRect(0, 0, 1024, 26);
    c.fillStyle = '#e8e2d2'; c.font = 'bold 26px Arial'; c.textAlign = 'center';
    c.fillText('C H A U D H A R Y   C H A R A N   S I N G H   I N T L   \u00b7   L U C K N O W   \u00b7   V I L K', 512, 20);
  });
  const tSide = new THREE.MeshStandardMaterial({ color: 0xb8b2a4 });
  const term = new THREE.Mesh(new THREE.BoxGeometry(1250, 24, 80),
    [tSide, tSide, tSide, tSide, tSide, new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.3, metalness: 0.5, emissive: 0x223140, emissiveIntensity: 0.5 })]);
  term.position.set(150, 12, 1080); term.castShadow = true; ap.add(term);
  ap.add(box(1290, 1.2, 100, 0x8f897c, 150, 24, 1080));
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(420, 16, 46), [tSide, tSide, tSide, tSide, tSide, new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.35, metalness: 0.4 })]);
  t1.position.set(-620, 8, 1085); t1.castShadow = true; ap.add(t1);
  ap.add(box(450, 1, 62, 0x8f897c, -620, 16, 1085));
  // Control tower + rotating radar + beacon
  const twr = new THREE.Group(); twr.position.set(CFG.TOWER.x, 0, CFG.TOWER.z);
  const t1c = new THREE.Mesh(new THREE.CylinderGeometry(5, 6.5, 34, 12), new THREE.MeshStandardMaterial({ color: 0xcac4b4, roughness: 0.8 }));
  t1c.position.y = 17; t1c.castShadow = true; twr.add(t1c);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(9, 7.5, 8, 12), new THREE.MeshStandardMaterial({ color: 0x37414d, roughness: 0.3, metalness: 0.6, emissive: 0x1c2530, emissiveIntensity: 0.6 }));
  cab.position.y = 38; twr.add(cab);
  twr.add(box(20, 2, 20, 0x8f897c, 0, 42, 0));
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 10, 6), new THREE.MeshStandardMaterial({ color: 0x999999 }));
  ant.position.y = 48; twr.add(ant);
  const radar = new THREE.Group(); radar.position.set(0, 52, 0);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), new THREE.MeshStandardMaterial({ color: 0xdcdcd8, roughness: 0.5, side: THREE.DoubleSide }));
  dish.rotation.x = Math.PI / 2.6; radar.add(dish);
  twr.add(radar);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xffa028, emissiveIntensity: 1.2 }));
  beacon.position.set(0, 57.5, 0); twr.add(beacon);
  ap.add(twr);
  // Jet bridges (corridor runs from terminal toward the apron)
  const bridgeAt = (sx, deployed) => {
    const b = new THREE.Group();
    const corr = box(38, 4.2, 5, 0x9aa2ab, 0, 7.5, 0, { cast: true });
    b.add(corr);
    const rot = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 12, 12), new THREE.MeshStandardMaterial({ color: 0x8f979f, roughness: 0.6 }));
    rot.position.set(-26, 6, 0); b.add(rot);
    const cab2 = box(10, 5, 6, 0x9aa2ab, 20, 5.2, 0, { cast: true });
    b.add(cab2);
    if (deployed) { b.rotation.y = rad(96); b.position.set(sx, 0, 1005); }
    else { b.rotation.y = rad(124); b.position.set(sx, 0, 1032); }
    ap.add(b); return b;
  };
  bridgeAt(CFG.STANDS[0], true); bridgeAt(CFG.STANDS[2], true); bridgeAt(CFG.STANDS[4], true); bridgeAt(CFG.STANDS[1], false);
  // ILS + PAPI + approach lights (RWY 27: localizer west, array east of x1)
  const locArr = new THREE.Group(); locArr.position.set(R.x0 - 150, 0, 0);
  for (let i = 0; i < 14; i++) locArr.add(box(0.6, 12, 0.6, 0x7d7d7d, 0, 0, i * 3 - 20));
  ap.add(locArr);
  ap.add(box(2, 8, 2, 0x8a8a8a, 1150, 0, 160));
  const papiMat = () => new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const papis = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.9), papiMat());
    l.position.set(1020 + i * 5, 1.2, 58); ap.add(l); papis.push(l);
  }
  const papiL = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.9), papiMat());
    l.position.set(-1020 - i * 5, 1.2, -58); ap.add(l); papiL.push(l);
  }
  const alMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8, toneMapped: false });
  for (let i = 1; i <= 14; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 0.6), alMat);
    b.position.set(R.x1 + i * 60, 1, 0); ap.add(b);
    if (i === 5) for (let k = -4; k <= 4; k++) { const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 10), alMat); c2.position.set(R.x1 + i * 60, 1, k * 15); ap.add(c2); }
  }
  const lgGeo = new THREE.SphereGeometry(0.5, 6, 5);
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
  const lGrn = new THREE.InstancedMesh(lgGeo, grnMat, 30);
  let gi = 0;
  for (let k = -21; k <= 21; k += 3) { m4.makeTranslation(R.x1 + 2, 0.7, k); lGrn.setMatrixAt(gi++, m4); }
  const lBlue = new THREE.InstancedMesh(lgGeo, blueMat, 120);
  let biL = 0;
  for (let x = R.x0 + 40; x < R.x1; x += 90) for (const zz of [CFG.TWY_Z - 12, CFG.TWY_Z + 12]) { if (biL < 120) { m4.makeTranslation(x, 0.7, zz); lBlue.setMatrixAt(biL++, m4); } }
  ap.add(lMesh, lGrn, lBlue);
  // windsock
  const sock = new THREE.Group(); sock.position.set(-1200, 0, 90);
  sock.add(box(0.5, 10, 0.5, 0xcccccc, 0, 0, 0));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 6, 8), new THREE.MeshStandardMaterial({ color: 0xe07020, roughness: 0.7 }));
  cone.rotation.z = Math.PI / 2; cone.position.set(3, 9.8, 0); sock.add(cone);
  ap.add(sock);
  // Helipad
  const hpTex = tex(256, 256, (c) => { c.fillStyle = '#3d3f41'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#e8e6e0'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 104, 0, 7); c.stroke(); c.font = 'bold 140px Arial'; c.fillStyle = '#e8e6e0'; c.textAlign = 'center'; c.fillText('H', 128, 180); });
  const hp = new THREE.Mesh(new THREE.BoxGeometry(30, 0.4, 30), new THREE.MeshStandardMaterial({ map: hpTex, roughness: 0.9 }));
  hp.position.set(CFG.HELIPAD.x, 0.3, CFG.HELIPAD.z); ap.add(hp);
  // fuel farm + perimeter fence
  for (let i = 0; i < 3; i++) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 10, 14), new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5, metalness: 0.3 }));
    tank.position.set(840 + i * 44, 5, 1150); tank.castShadow = true; ap.add(tank);
  }
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x9a9a94, roughness: 0.9 });
  const fenceN = new THREE.Mesh(new THREE.BoxGeometry(3560, 2.2, 0.4), fenceMat); fenceN.position.set(0, 1.1, -200); ap.add(fenceN);
  const fenceS = new THREE.Mesh(new THREE.BoxGeometry(3560, 2.2, 0.4), fenceMat); fenceS.position.set(0, 1.1, 1700); ap.add(fenceS);
  const fenceW = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.2, 1900), fenceMat); fenceW.position.set(-1780, 1.1, 750); ap.add(fenceW);
  const fenceE = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.2, 1900), fenceMat); fenceE.position.set(1780, 1.1, 750); ap.add(fenceE);

  // ---------- NAV-AID STATIONS: VOR 'LLK' + ILS glideslope antennas ----------
  {
    const p = CFG.VOR; const g2 = new THREE.Group(); g2.position.set(p.x, 0, p.z);
    const cp = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0xcac6ba, roughness: 0.8 }));
    cp.position.y = 0.4; g2.add(cp);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      g2.add(box(1.2, 3.2, 0.5, 0xd8d4c8, Math.cos(a) * 7.4, 0.5, Math.sin(a) * 7.4));
    }
    const ant = new THREE.Mesh(new THREE.ConeGeometry(1.6, 7, 8), new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.7 }));
    ant.position.y = 4.2; ant.castShadow = true; g2.add(ant);
    for (let a = 0; a < 4; a++) {
      const aa = a * Math.PI / 2;
      g2.add(box(0.5, 4, 0.5, 0xb8b4a8, Math.cos(aa) * 14, 0, Math.sin(aa) * 14));
    }
    ap.add(g2);
    // GP antenna: 3 towers ~300 m east of the RWY 27 threshold
    const gp = new THREE.Group(); gp.position.set(R.x1 + 300, 0, 0);
    for (const dz of [-24, 0, 24]) {
      const tw2 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 12, 6), new THREE.MeshStandardMaterial({ color: 0xd0ccc2, roughness: 0.8 }));
      tw2.position.set(0, 6, dz); gp.add(tw2);
      gp.add(box(2.4, 0.4, 0.4, 0xd0ccc2, 0, 11, dz));
    }
    ap.add(gp);
  }
  // ---------- TERMINAL 3 UNDER CONSTRUCTION (east of T2, steel + cranes) ----------
  const cranes = [];
  {
    const site = new THREE.Group(); site.position.set(1300, 0, 1140);
    site.add(box(460, 1.2, 180, 0x9d9a8e, 0, 0, 0));
    const colMat = new THREE.MeshStandardMaterial({ color: 0xbdb8a8, roughness: 0.9 });
    for (let ix = 0; ix < 9; ix++) for (let iz = 0; iz < 4; iz++) {
      const cmm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 22, 1.6), colMat);
      cmm.position.set(-200 + ix * 50, 11, -66 + iz * 44); site.add(cmm);
    }
    for (const fy of [7, 13.5]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(420, 1.0, 150), colMat);
      slab.position.set(0, fy, 0); site.add(slab);
    }
    const stMat = new THREE.MeshStandardMaterial({ color: 0x5a7a92, roughness: 0.5, metalness: 0.5 });
    for (let i = 0; i < 5; i++) {
      const tr = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 150), stMat);
      tr.position.set(60 + i * 24, 20, 0); tr.rotation.x = rad(i % 2 ? 12 : -6); site.add(tr);
    }
    for (const [cx, cz, h2] of [[-140, 100, 46], [170, -80, 52]]) {
      const cr = new THREE.Group(); cr.position.set(cx, 0, cz);
      const mast = new THREE.Mesh(new THREE.BoxGeometry(2.4, h2, 2.4), new THREE.MeshStandardMaterial({ color: 0xe0a020, roughness: 0.6 }));
      mast.position.y = h2 / 2; mast.castShadow = true; cr.add(mast);
      const jib = new THREE.Group(); jib.position.y = h2;
      const jb = new THREE.Mesh(new THREE.BoxGeometry(38, 1.6, 1.6), new THREE.MeshStandardMaterial({ color: 0xe0a020 }));
      jb.position.x = 13; jib.add(jb);
      const cb = new THREE.Mesh(new THREE.BoxGeometry(10, 1.6, 1.6), new THREE.MeshStandardMaterial({ color: 0xd0d0d0 }));
      cb.position.x = -9; jib.add(cb);
      jib.rotation.y = Math.random() * 3;
      cr.add(jib); site.add(cr); cranes.push(jib);
    }
    for (let i = 0; i < 8; i++) site.add(box(10, 1.8 + Math.random() * 2.4, 8, 0xa8a094, -220 + Math.random() * 440, 0, 90 + Math.random() * 40, { cast: true }));
    const sfMat = new THREE.MeshStandardMaterial({ color: 0x2e7d4f, roughness: 0.9 });
    const sf = new THREE.Mesh(new THREE.BoxGeometry(480, 2.4, 0.5), sfMat); sf.position.set(0, 1.2, 110); site.add(sf);
    const sf2 = sf.clone(); sf2.position.z = -110; site.add(sf2);
    ap.add(site);
  }
  // ---------- FIRE STATION (mid-field, red trucks + watch tower) ----------
  {
    const fs2 = new THREE.Group(); fs2.position.set(-60, 0, 1240);
    fs2.add(box(60, 8, 22, 0xd8d4c8, 0, 0, 0, { cast: true }));
    fs2.add(box(62, 1.2, 24, 0xb03a2e, 0, 8, 0));
    for (let i = 0; i < 4; i++) fs2.add(box(9, 5.4, 0.6, 0x8a2a20, -22 + i * 14, 1, -11.3));
    for (let i = 0; i < 2; i++) fs2.add(box(9, 3, 3, 0xc03028, -14 + i * 18, 0, -20, { cast: true }));
    const wt = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 14, 8), new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.85 }));
    wt.position.set(40, 7, 0); wt.castShadow = true; fs2.add(wt);
    fs2.add(box(5.5, 2.5, 5.5, 0xb03a2e, 40, 14, 0));
    ap.add(fs2);
  }
  // ---------- CARGO COMPLEX ----------
  {
    const cg = new THREE.Group(); cg.position.set(940, 0, 1260);
    for (let i = 0; i < 2; i++) {
      cg.add(box(110, 9, 40, 0x8a94a0, i * 130, 0, 0, { cast: true }));
      cg.add(box(112, 1, 42, 0x5c6672, i * 130, 9, 0));
      for (let k = 0; k < 5; k++) cg.add(box(6, 4, 2.4, 0x33383e, i * 130 - 40 + k * 20, 0, -21.4));
    }
    ap.add(cg);
  }
  // ---------- PUBLIC CAR PARK + ENTRY GATE (south of the terminal) ----------
  {
    const pk = new THREE.Group();
    const pkTex = tex(512, 128, (c2) => {
      c2.fillStyle = '#77756e'; c2.fillRect(0, 0, 512, 128);
      c2.strokeStyle = 'rgba(238,236,226,0.75)'; c2.lineWidth = 2;
      for (let x = 12; x < 500; x += 16) { c2.beginPath(); c2.moveTo(x, 8); c2.lineTo(x, 56); c2.stroke(); c2.beginPath(); c2.moveTo(x, 70); c2.lineTo(x, 120); c2.stroke(); }
    });
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(700, 160), new THREE.MeshStandardMaterial({ map: pkTex, roughness: 0.95 }));
    lot.rotation.x = -Math.PI / 2; lot.position.set(150, 0.3, 1290); lot.receiveShadow = true; pk.add(lot);
    const nPk = 110;
    const carGeo2 = new THREE.BoxGeometry(1.9, 1.4, 4.2); carGeo2.translate(0, 0.7, 0);
    const pkCars = new THREE.InstancedMesh(carGeo2, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.35 }), nPk);
    const pkCols = [0xd8d8d8, 0x22262c, 0xc0c8d0, 0x8a2a2a, 0x2a4a8a, 0xc8b060];
    let pki = 0;
    for (let r = 0; r < 2; r++) for (let k = 0; k < 55 && pki < nPk; k++) {
      if (Math.random() < 0.18) continue;
      m4.makeTranslation(-330 + k * 12 + Math.random() * 3, 0.3, r ? 1268 : 1314);
      pkCars.setMatrixAt(pki, m4);
      col.setHex(pkCols[(Math.random() * pkCols.length) | 0]); pkCars.setColorAt(pki, col); pki++;
    }
    pkCars.count = pki; pk.add(pkCars);
    const gate = new THREE.Group(); gate.position.set(-380, 0, 1375);
    gate.add(box(30, 1.2, 6, 0xc8c4b8, 0, 8, 0, { cast: true }));
    for (const px2 of [-13, 13]) gate.add(box(1.6, 8, 5, 0x9a968c, px2, 0, 0));
    gate.add(box(12, 0.4, 0.4, 0xe04030, 0, 1.1, 3));
    pk.add(gate);
    ap.add(pk);
  }
  // ---------- APRON SERVICE ROAD + TRICOLOUR FLAGPOLES ----------
  {
    const srvMat = new THREE.MeshStandardMaterial({ color: 0x6a6862, roughness: 0.95 });
    ap.add(ribbon([{ x: -720, z: 1120 }, { x: 860, z: 1120 }, { x: 980, z: 1180 }, { x: 1560, z: 1180 }], 14, 0.26, srvMat));
    const flagTex = tex(64, 40, (c2) => {
      c2.fillStyle = '#ff9933'; c2.fillRect(0, 0, 64, 14);
      c2.fillStyle = '#ffffff'; c2.fillRect(0, 14, 64, 13);
      c2.fillStyle = '#138808'; c2.fillRect(0, 27, 64, 13);
      c2.strokeStyle = '#000080'; c2.lineWidth = 1.4;
      c2.beginPath(); c2.arc(32, 20.5, 5, 0, 7); c2.stroke();
    });
    for (const fx of [-120, 150, 420]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 22, 8), new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.6, roughness: 0.4 }));
      pole.position.set(fx, 11, 1140); ap.add(pole);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.6), new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.8 }));
      fl.position.set(fx + 3.2, 19, 1140); ap.add(fl);
    }
  }
  // ---------- HOLD-SHORT MARKINGS, STOP BARS, TAXIWAY SIGNS ----------
  {
    const holdShort = (hx) => {
      const hm = new THREE.Mesh(new THREE.PlaneGeometry(23, 1.4), new THREE.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.8 }));
      hm.rotation.x = -Math.PI / 2; hm.position.set(hx, 0.42, 30); ap.add(hm);
      const hm2 = hm.clone(); hm2.position.z = 35; ap.add(hm2);
      const sb = new THREE.Mesh(new THREE.PlaneGeometry(21, 0.8), new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false }));
      sb.rotation.x = -Math.PI / 2; sb.position.set(hx, 0.44, 42); ap.add(sb);
    };
    for (const cx of [R.x0 + 120, -600, 200, 1250]) holdShort(cx);
    const tSign = (x, z, txt, fg, bg) => {
      const board = tex(128, 48, (c2) => {
        c2.fillStyle = bg; c2.fillRect(0, 0, 128, 48);
        c2.fillStyle = fg; c2.font = 'bold 30px Arial'; c2.textAlign = 'center'; c2.fillText(txt, 64, 36);
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.2), new THREE.MeshBasicMaterial({ map: board }));
      m.position.set(x, 1.6, z); m.rotation.y = rad(15); ap.add(m);
      ap.add(box(0.4, 1.6, 0.4, 0x555555, x, 0, z + 0.4));
    };
    tSign(R.x0 + 120, 66, 'B1  27-09', '#f2d040', '#161616');
    tSign(-600, 66, 'B2  27-09', '#f2d040', '#161616');
    tSign(200, 66, 'B3', '#f2d040', '#161616');
    tSign(1250, 66, 'B4  A', '#f2d040', '#161616');
    tSign(-600, 50, 'RWY 27', '#ffffff', '#b02020');
    tSign(1250, 50, 'RWY 27', '#ffffff', '#b02020');
  }
  // ---------- SEQUENCED APPROACH FLASHERS (the rabbit) ----------
  const rabbit = [];
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.15 }));
    b.position.set(R.x1 + 260 + i * 110, 2, 0); ap.add(b); rabbit.push(b);
  }
  // ---------- STAND / APRON EDGE LIGHTS (blue) ----------
  {
    const aprL = new THREE.InstancedMesh(lgGeo, blueMat, 58);
    let ali = 0;
    for (let x = -680; x <= 980 && ali < 57; x += 60) {
      m4.makeTranslation(x, 0.7, 528); aprL.setMatrixAt(ali++, m4);
      if (ali < 58) { m4.makeTranslation(x, 0.7, 1072); aprL.setMatrixAt(ali++, m4); }
    }
    aprL.count = ali; ap.add(aprL);
  }

  // ---------- STATIC PARKED AIRCRAFT (nose-in facing the terminal) ----------
  const parked = [];
  try {
    const s1 = buildAircraft('a320', { staticP: true, livery: 'chikan' }); s1.group.position.set(CFG.STANDS[0], 0, CFG.APRON_Z - 60); s1.group.rotation.y = Math.PI; grp.add(s1.group); parked.push(s1);
    const s2 = buildAircraft('a380', { staticP: true, livery: 'nawab' }); s2.group.position.set(CFG.STANDS[5], 0, CFG.APRON_Z - 70); s2.group.rotation.y = Math.PI; grp.add(s2.group); parked.push(s2);
    const s3 = buildAircraft('a320', { staticP: true, livery: 'sunset' }); s3.group.position.set(CFG.STANDS[6], 0, CFG.APRON_Z - 60); s3.group.rotation.y = Math.PI; grp.add(s3.group); parked.push(s3);
    const s4 = buildAircraft('g650', { staticP: true, livery: 'neon' }); s4.group.position.set(CFG.STANDS[4], 0, CFG.APRON_Z - 55); s4.group.rotation.y = Math.PI; grp.add(s4.group); parked.push(s4);
    const s5 = buildAircraft('dhruv', { staticP: true, livery: 'chikan' }); s5.group.position.set(CFG.HELIPAD.x, 0, CFG.HELIPAD.z); s5.group.rotation.y = rad(120); grp.add(s5.group); parked.push(s5);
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
    g2.position.set(250, 0, 990); grp.add(g2); veh.tug = { g: g2, mode: 'hidden' };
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
    g2.position.set(240, 0, 1045); grp.add(g2); veh.bus = { g: g2, mode: 'idle' };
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
  // chocks + cones + GPU cart near player stand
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
  const lampGeo = new THREE.BufferGeometry();
  const lampPos = new Float32Array(nCars * 6), lampCol = new Float32Array(nCars * 6);
  for (let i = 0; i < nCars; i++) lampCol.set([1, 0.93, 0.75, 1, 0.12, 0.05], i * 6);
  lampGeo.setAttribute('position', new THREE.BufferAttribute(lampPos, 3));
  lampGeo.setAttribute('color', new THREE.BufferAttribute(lampCol, 3));
  const lamps = new THREE.Points(lampGeo, new THREE.PointsMaterial({ size: 2.6, vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, fog: true }));
  lamps.frustumCulled = false; lamps.visible = false; grp.add(lamps);

  // ---------- EXPORT API ----------
  // hide procedural filler instances inside tiles where real OSM buildings loaded
  const suppressed = new Set();
  const realRoutes = [];
  let routeLen = 0;
  const pick = () => { let d = Math.random() * routeLen; for (const rt of realRoutes) if ((d -= rt.tot) <= 0) return rt; return realRoutes[0]; };
  function realCover(rect, lines) {
    bus.emit('realRoads', lines);
    const inside = (x, z) => x >= rect.x0 && x <= rect.x1 && z >= rect.z0 && z <= rect.z1;
    for (const p of standIns) if (inside(p.x, p.z)) grp.remove(p.mesh);
    // 30 m grid of cells that a real road passes through
    const cells = new Set();
    for (const { pts } of lines) for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 15) || 1;
      for (let k = 0; k <= n; k++) cells.add(Math.floor((a.x + (b.x - a.x) * k / n) / 30) + ',' + Math.floor((a.z + (b.z - a.z) * k / n) / 30));
    }
    const ia = bMesh.instanceMatrix.array;
    let changed = false;
    for (let i = 0; i < instN; i++) {
      if (suppressed.has(i)) continue;
      const x = instXY[i * 2], z = instXY[i * 2 + 1];
      // drop filler where the area has real buildings, or where it would sit on a real road
      if ((rect.rich && inside(x, z)) || cells.has(Math.floor(x / 30) + ',' + Math.floor(z / 30))) {
        ia[i * 16] = 0; ia[i * 16 + 5] = 0; ia[i * 16 + 10] = 0;
        suppressed.add(i); changed = true;
      }
    }
    if (changed) bMesh.instanceMatrix.needsUpdate = true;
    // move traffic onto the real main roads
    let added = false;
    for (const { cls, pts } of lines) {
      if (cls > 4 && cls < 9) continue;
      const seg = []; let tot = 0;
      for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z) || 0.01; seg.push(d); tot += d; }
      if (tot > 300) { realRoutes.push({ pts, seg, tot }); routeLen += tot; added = true; }
    }
    if (added) for (const cd of carData) { cd.rt = pick(); cd.t = Math.random(); }
  }
  // monuments are floodlit at night, and traffic puts its lamps on
  const warm = new THREE.Color(1.0, 0.72, 0.42);
  function setNight(n) {
    lamps.visible = n > 0.45;
    lm.traverse(o => {
      const m = o.material; if (!m || !m.emissive) return;
      if (!m.userData.base) m.userData.base = { e: m.emissive.clone(), i: m.emissiveIntensity };
      if (n > 0.02) { m.emissive.copy(m.color).multiply(warm); m.emissiveIntensity = 0.42 * n; }
      else { m.emissive.copy(m.userData.base.e); m.emissiveIntensity = m.userData.base.i; }
    });
  }
  W = {
    grp, sky, sun, sunTarget, sunDir, clouds, vehicles: veh, papis, papiL,
    realCover, setNight,
    update(dt, acPos) {
      if (med) {
        sun.position.set(acPos.x + sunDir.x * 1400, acPos.y + sunDir.y * 1400, acPos.z + sunDir.z * 1400);
        sunTarget.position.set(acPos.x, acPos.y, acPos.z);
      }
      for (const c2 of clouds) { c2.position.x += 3.2 * dt; if (c2.position.x > 21000) c2.position.x = -21000; }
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
        const cx = a.x + dx * d + px * cd.dir, cz = a.z + dz * d + pz * cd.dir;
        m4.setPosition(cx, 0.2, cz);
        cars.setMatrixAt(i, m4);
        if (lamps.visible) {
          const fx = dx * cd.dir * 2.3, fz = dz * cd.dir * 2.3;
          lampPos.set([cx + fx, 1.1, cz + fz, cx - fx, 1.1, cz - fz], i * 6);
        }
      }
      cars.instanceMatrix.needsUpdate = true;
      if (lamps.visible) lampGeo.attributes.position.needsUpdate = true;
      cone.rotation.x = Math.sin(tt * 2.2) * 0.14 - 0.25;
      radar.rotation.y += dt * 0.7;
      beacon.material.emissiveIntensity = Math.sin(tt * 3.2) > 0 ? 1.3 : 0.1;
      // sequenced approach flashers + construction cranes + water glints
      const ph = (tt * 7) % rabbit.length;
      rabbit.forEach((r2, i) => { r2.material.opacity = Math.abs(i - ph) < 0.5 ? 1 : 0.15; });
      for (const jib of cranes) jib.rotation.y += dt * 0.15;
      glintTex.offset.x = (tt * 0.008) % 1;
      const M = veh.marsh;
      if (M.mode === 'waving') {
        M.t += dt * 3;
        M.armL.rotation.z = 0.9 + Math.sin(M.t) * 0.5;
        M.armR.rotation.z = -0.9 - Math.sin(M.t + 1.4) * 0.5;
        M.armL.rotation.x = M.armR.rotation.x = 0;
      }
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
      updatePapi(acPos);
    },
  };
  function updatePapi(pos) {
    const set = (arr, angle) => {
      const th = [3.5, 3.2, 2.8, 2.5];
      arr.forEach((l, i) => { l.material.color.setHex(angle > th[i] ? 0xffffff : 0xff2a1a); });
    };
    if (pos.x > R.x1 && pos.x < R.x1 + 20000) {
      const d = pos.x - R.x1;
      set(papis, Math.atan2(S.agl, d) * 180 / Math.PI);
    }
    if (pos.x < R.x0 && pos.x > R.x0 - 20000) {
      const d = R.x0 - pos.x;
      set(papiL, Math.atan2(S.agl, d) * 180 / Math.PI);
    }
  }
  return W;
}

export function worldApi() { return W; }
