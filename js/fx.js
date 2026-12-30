// FlyDav Lucknow - rain, lightning, street lamps and the landing-light pool
import * as THREE from 'three';
import { S, DATA, bus, clamp, fwd } from './g.js';
import { envState } from './live.js';
import { thunder, setRain } from './audio.js';

let scene, lowq = false;

// ---------- street lamps along the roads ----------
let lampMat = null, placeholder = null, lampCount = 0;
function glowDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.85)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function lampsFor(lines) {
  const max = lowq ? 55000 : 150000, pos = [], col = [];
  let n = 0;
  for (const { cls, pts } of lines) {
    const main = cls < 5 || cls > 8;
    const gap = (main ? 38 : 75) * (lowq ? 1.8 : 1), off = main ? 9 : 4;
    let carry = gap / 2;
    for (let i = 1; i < pts.length && lampCount + n < max; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.z - a.z);
      if (!len) continue;
      const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
      for (; carry < len; carry += gap) {
        const side = n % 2 ? 1 : -1;
        pos.push(a.x + ux * carry - uz * off * side, 6, a.z + uz * carry + ux * off * side);
        const k = Math.abs(Math.sin(a.x * 12.9 + carry + a.z * 4.1));
        if (main && k > 0.62) col.push(0.82, 0.9, 1); else col.push(1, 0.66 + k * 0.1, 0.28 + k * 0.12);
        n++;
      }
      carry -= len;
    }
  }
  if (!n) return null;
  lampCount += n;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const p = new THREE.Points(g, lampMat);
  p.visible = lampMat.opacity > 0.01;
  scene.add(p);
  return p;
}
const lamps = [];
function addRoads(lines) {
  // the hand-drawn roads only stand in until the real ones arrive
  if (placeholder) { scene.remove(placeholder); placeholder.geometry.dispose(); lampCount -= placeholder.geometry.attributes.position.count; lamps.splice(lamps.indexOf(placeholder), 1); placeholder = null; }
  const p = lampsFor(lines);
  if (p) lamps.push(p);
}

// ---------- rain ----------
let rain = null, rainPos = null, drops = null;
const R = 45, H = 30;
const last = new THREE.Vector3(), camVel = new THREE.Vector3(), streak = new THREE.Vector3();
function makeRain() {
  const n = lowq ? 900 : 2400;
  drops = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) drops.set([(Math.random() - 0.5) * 2 * R, (Math.random() - 0.5) * 2 * H, (Math.random() - 0.5) * 2 * R], i * 3);
  rainPos = new Float32Array(n * 6);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaebbd0, transparent: true, opacity: 0.32, depthWrite: false, fog: false }));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);
}
const wrap = (v, h) => ((v + h) % (2 * h) + 2 * h) % (2 * h) - h;
function updateRain(dt, cam, amount) {
  if (!rain) return;
  rain.visible = amount > 0.05;
  camVel.copy(cam).sub(last).divideScalar(Math.max(dt, 1e-3)); last.copy(cam);
  if (camVel.length() > 400) camVel.set(0, 0, 0); // a jump, not flight
  if (!rain.visible) return;
  rain.material.opacity = 0.34 * amount * (1 - envState.night * 0.45);
  const vy = -24;
  streak.set(-camVel.x, vy - camVel.y, -camVel.z);
  const len = clamp(streak.length() * 0.022, 0.55, 2.2);
  streak.setLength(len);
  for (let i = 0; i < drops.length; i += 3) {
    drops[i] = wrap(drops[i] - camVel.x * dt, R);
    drops[i + 1] = wrap(drops[i + 1] + (vy - camVel.y) * dt, H);
    drops[i + 2] = wrap(drops[i + 2] - camVel.z * dt, R);
    const x = cam.x + drops[i], y = cam.y + drops[i + 1], z = cam.z + drops[i + 2], j = i * 2;
    rainPos[j] = x; rainPos[j + 1] = y; rainPos[j + 2] = z;
    rainPos[j + 3] = x + streak.x; rainPos[j + 4] = y + streak.y; rainPos[j + 5] = z + streak.z;
  }
  rain.geometry.attributes.position.needsUpdate = true;
}

// ---------- lightning ----------
let next = 6, flash = 0, bolt = null, boltT = 0;
function strike(cam) {
  const a = Math.random() * Math.PI * 2, d = 2500 + Math.random() * 5000;
  let x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d;
  const pts = [];
  let y = 2400, prev = new THREE.Vector3(x, y, z);
  while (y > 0) {
    y = Math.max(0, y - 90 - Math.random() * 120);
    x += (Math.random() - 0.5) * 170; z += (Math.random() - 0.5) * 170;
    const p = new THREE.Vector3(x, y, z);
    pts.push(prev, p); prev = p;
  }
  bolt.geometry.dispose();
  bolt.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  boltT = 0.22; flash = 1;
  setTimeout(() => thunder(clamp(1.1 - d / 8000, 0.25, 1)), d / 3.4);
}
function updateStorm(dt, cam, storm) {
  if (storm > 0.5) {
    next -= dt;
    if (next < 0) { next = 5 + Math.random() * 13; strike(cam); }
  }
  flash = Math.max(0, flash - dt * 3.2);
  const f = flash > 0.55 || (flash > 0.12 && flash < 0.3) ? flash : flash * 0.25; // a double flicker
  if (envState.sky) envState.sky.material.uniforms.uFlash.value = f * 0.7;
  if (envState.hemi) envState.hemi.intensity = envState.hemiBase + f * 2.2;
  boltT -= dt;
  if (bolt) bolt.visible = boltT > 0;
}

// ---------- landing-light pool on the ground ----------
let pool = null;
function makePool() {
  const m = new THREE.MeshBasicMaterial({ map: glowDot(), color: 0xfff1cf, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
  pool.rotation.order = 'YXZ'; pool.rotation.x = -Math.PI / 2;
  pool.visible = false; scene.add(pool);
}
function updatePool() {
  const on = S.mode === 'fly' && S.ac && envState.night > 0.45 && S.agl < 140 && (S.ctl.gear || S.spec.heli);
  pool.visible = !!on;
  if (!on) return;
  const f = fwd(S.hdg), reach = 22 + S.agl * 2.2;
  pool.position.set(S.p.x + f.x * reach, 0.6, S.p.z + f.z * reach);
  pool.rotation.y = -S.hdg * Math.PI / 180;
  pool.scale.set(34 + S.agl * 0.7, 70 + S.agl * 1.8, 1);
  pool.material.opacity = 0.34 * envState.night * (1 - S.agl / 140);
}

export function initFx(sc, low) {
  scene = sc; lowq = low;
  lampMat = new THREE.PointsMaterial({ size: 8, map: glowDot(), vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  // lamps add their light to what is behind them, so distance has to dim them, not tint them with haze;
  // seen almost edge-on from low down they would pile up into one white line along the horizon
  lampMat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        float clear = exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
        float elevation = max( cameraPosition.y - 6.0, 0.0 ) / vFogDepth;
        float seen = mix( 1.0, smoothstep( 0.003, 0.012, elevation ), smoothstep( 900.0, 3000.0, vFogDepth ) );
        gl_FragColor.a *= clear * seen * clamp( 4000.0 / vFogDepth, 0.25, 1.0 );
      #endif`);
  };
  placeholder = lampsFor(DATA.roads.map(r => ({ cls: r.maj ? 2 : 5, pts: r.pts })));
  if (placeholder) lamps.push(placeholder);
  bus.on('realRoads', addRoads);
  makeRain();
  bolt = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xdfe8ff, toneMapped: false, fog: false }));
  bolt.frustumCulled = false; bolt.visible = false; scene.add(bolt);
  makePool();
}

export function updateFx(dt, camera) {
  if (!scene) return;
  const o = clamp((envState.night - 0.3) / 0.5, 0, 1);
  if (Math.abs(o - lampMat.opacity) > 0.01) { lampMat.opacity = o; for (const p of lamps) p.visible = o > 0.01; }
  // no rain above the cloud deck
  const wet = envState.rain * clamp((4400 - camera.position.y) / 600, 0, 1);
  updateRain(dt, camera.position, wet);
  updateStorm(dt, camera.position, envState.storm);
  setRain(wet);
  updatePool();
}
