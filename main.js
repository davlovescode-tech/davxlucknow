// FLYX Lucknow - main: renderer, views, input, loop
import * as THREE from 'three';
import { CFG, S, clamp, lerp, rad, deg, KTS, FT, FPM, bus, fwd } from './js/g.js';
import { buildWorld, worldApi } from './js/world.js';
import { buildAircraft } from './js/aircraft.js';
import { initFlight, updateFlight, setFlapsStep, toggleGear, toggleAP, toggleSpoilers, toggleReverse } from './js/flight.js';
import { initSystems, updateSystems, sysAct } from './js/systems.js';
import { uiInit, uiUpdate, uiShowFlight, toggleMap, drawPanel, showTouch, hideTouch } from './js/ui.js';
import { updateAudio, initAudio, stallWarn, gearWarn, click } from './js/audio.js';

const $ = q => document.querySelector(q);

let renderer, scene, camera, clock = new THREE.Clock();
let booting = true;
const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), tmpV = new THREE.Vector3();

function boot() {
  const gl = $('#gl');
  try {
    renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
  } catch (e) {
    document.getElementById('bootMsg').textContent = 'WebGL not available on this device';
    return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xdfe0e6, 0.000062);
  camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 80000);
  buildWorld(scene, 'high');
  resize();
  window.addEventListener('resize', resize);
  bindKeys();
  bindMouse();
  uiInit((acId, mode, quality) => {
    applyQuality(quality);
    startFlight(acId, mode);
  });
  bus.on('atc', () => {});
  document.getElementById('boot').style.display = 'none';
  booting = false;
  animate();
}

function applyQuality(q) {
  S.quality = q;
  const dpr = q === 'low' ? 1 : q === 'med' ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = q !== 'low';
}

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}

let lastMode = 'cold';
function startFlight(acId, mode) {
  lastMode = mode;
  S.mode = 'fly';
  // build aircraft
  if (S.ac) scene.remove(S.ac.group);
  S.ac = buildAircraft(acId);
  scene.add(S.ac.group);
  initFlight(acId, mode);
  initSystems(mode);
  uiShowFlight(acId, mode);
  // initial camera
  S.cam.yaw = rad(S.hdg + 130);
  S.cam.dist = S.spec.camDist;
}

function restart() {
  startFlight(S.acId, lastMode);
}
function exitToMenu() {
  S.mode = 'menu';
  if (S.ac) { scene.remove(S.ac.group); S.ac = null; }
}

// ---------- keyboard ----------
function bindKeys() {
  const keys = {};
  window.addEventListener('keydown', e => {
    if (S.mode !== 'fly') return;
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    switch (k) {
      case 'f': setFlapsStep(e.shiftKey ? -1 : 1); break;
      case 'g': toggleGear(); break;
      case ' ': toggleSpoilers(); break;
      case 'b': S.kbd.brake = 1; break;
      case 'r': toggleReverse(); break;
      case 'v': case '1': case '2': case '3': case '4': case '5': {
        const views = ['chase', 'cockpit', 'wing', 'tower', 'free'];
        if (k === 'v') S.view = views[(views.indexOf(S.view) + 1) % views.length];
        else S.view = views[+k - 1];
        break;
      }
      case 'c': S.view = 'cockpit'; break;
      case 'p': case 'escape': S.paused = !S.paused; break;
      case 'y': toggleAP(); break;
    }
  });
  window.addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    keys[k] = false;
    if (k === 'b') S.kbd.brake = 0;
  });
  setInterval(() => {
    if (S.mode !== 'fly' || S.paused) return;
    S.kbd.pitch = (keys['arrowup'] || keys['w'] ? -1 : 0) + (keys['arrowdown'] || keys['s'] ? 1 : 0);
    S.kbd.roll = (keys['arrowleft'] ? -1 : 0) + (keys['arrowright'] ? 1 : 0);
    S.kbd.yaw = (keys['a'] ? 1 : 0) + (keys['d'] ? -1 : 0);
    if (keys['shift']) S.ctl.thr = clamp(S.ctl.thr + 0.004, 0, 1);
    if (keys['control']) S.ctl.thr = clamp(S.ctl.thr - 0.004, 0, 1);
    if (keys['+'] || keys['=']) S.ctl.thr = clamp(S.ctl.thr + 0.004, 0, 1);
    if (keys['-']) S.ctl.thr = clamp(S.ctl.thr - 0.004, 0, 1);
  }, 16);
}

// ---------- mouse ----------
function bindMouse() {
  let dragging = false, lx = 0, ly = 0;
  const gl = $('#gl');
  gl.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; });
  window.addEventListener('pointermove', e => {
    if (!dragging || S.mode !== 'fly') return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    if (S.view === 'free') {
      S.cam.yaw -= dx * 0.005; S.cam.pitch = clamp(S.cam.pitch - dy * 0.005, -0.2, 1.3);
    } else if (S.view === 'chase') {
      S.cam.yaw -= dx * 0.004; S.cam.pitch = clamp(S.cam.pitch + dy * 0.004, -0.1, 1.2);
    } else if (S.view === 'cockpit') {
      S.mouseLook.yaw = clamp(S.mouseLook.yaw - dx * 0.004, -2.4, 2.4);
      S.mouseLook.pitch = clamp(S.mouseLook.pitch - dy * 0.004, -0.6, 0.6);
    }
  });
  window.addEventListener('pointerup', () => dragging = false);
  gl.addEventListener('dblclick', () => { S.mouseLook.yaw = 0; S.mouseLook.pitch = 0; });
  gl.addEventListener('wheel', e => {
    if (S.mode !== 'fly') return;
    S.cam.dist = clamp(S.cam.dist * (e.deltaY > 0 ? 1.15 : 0.87), 8, 3000);
  }, { passive: true });
}

// ---------- cameras ----------
function updateCamera(dt) {
  const ac = S.ac; if (!ac) return;
  const p = S.p;
  const fovT = 62 + clamp(S.v / 4, 0, 10);
  camera.fov = lerp(camera.fov, fovT, Math.min(1, dt * 2));
  camera.updateProjectionMatrix();
  if (S.view === 'chase') {
    const dist = S.cam.dist || S.spec.camDist;
    const back = fwd(S.hdg + deg(S.cam.yaw)).negate();
    const off = back.multiplyScalar(dist);
    camPos.set(p.x + off.x, p.y + S.spec.camH + Math.sin(S.cam.pitch) * dist, p.z + off.z);
    if (S.onGround) camPos.y = Math.max(camPos.y, 2.5);
    camera.position.lerp(camPos, Math.min(1, dt * 5));
    camTgt.set(p.x, p.y + 2, p.z);
    camera.lookAt(camTgt);
  } else if (S.view === 'cockpit') {
    const cp = ac.cockpit.camPos;
    tmpV.copy(cp).applyMatrix4(ac.group.matrixWorld);
    camera.position.copy(tmpV);
    const f = fwd(S.hdg + deg(S.mouseLook.yaw));
    const pitchTotal = rad(S.pitch) + S.mouseLook.pitch;
    camera.lookAt(tmpV.x + f.x * 100, tmpV.y + Math.sin(pitchTotal) * 100, tmpV.z + f.z * 100);
    camera.rotateZ(-rad(S.roll) * 0.5);
  } else if (S.view === 'wing') {
    tmpV.set(S.spec.span * 0.36, S.spec.camH * 0.5, S.spec.len * 0.15).applyMatrix4(ac.group.matrixWorld);
    camera.position.copy(tmpV);
    camTgt.set(p.x, p.y + 1, p.z);
    camera.lookAt(camTgt);
  } else if (S.view === 'tower') {
    const T = CFG.TOWER;
    camera.position.set(T.x, T.h + 2, T.z);
    camera.lookAt(p.x, p.y + 2, p.z);
  } else if (S.view === 'free') {
    const d = S.cam.dist;
    camPos.set(
      p.x + Math.sin(S.cam.yaw) * Math.cos(S.cam.pitch) * d,
      p.y + Math.sin(S.cam.pitch) * d + 2,
      p.z + Math.cos(S.cam.yaw) * Math.cos(S.cam.pitch) * d);
    camera.position.copy(camPos);
    camera.lookAt(p.x, p.y + 2, p.z);
  }
}

// ---------- loop ----------
function animate() {
  requestAnimationFrame(animate);
  let dt = Math.min(clock.getDelta(), 0.05);
  if (S.mode === 'fly' && !S.paused) {
    S.t += dt;
    updateSystems(dt);
    updateFlight(dt);
    if (S.crashed && S.crashT > 4) { restart(); return; }
  }
  if (S.ac) updateCamera(dt);
  if (worldApi()) worldApi().update(dt, S.ac ? S.p : new THREE.Vector3(0, 0, -780));
  // audio
  const n1 = S.sys ? Math.max(0, ...S.sys.eng.n1) : 0;
  updateAudio(dt, n1, S.v, S.spec ? S.spec.heli : false, !S.onGround);
  if (S.stall && Math.sin(S.t * 10) > 0.8) stallWarn();
  if (!S.onGround && S.agl < 150 && S.vs < -3.5 && !S.ctl.gear && !S.spec.heli && Math.sin(S.t * 6) > 0.6) gearWarn();
  uiUpdate(dt);
  renderer.render(scene, camera);
}

window.addEventListener('error', e => {
  const bm = document.getElementById('bootMsg');
  if (booting && bm) bm.textContent = 'Error: ' + e.message;
});
boot();
window.FLYX = { S, CFG, act: sysAct(), step(n, dt = 0.05) { for (let i = 0; i < n; i++) { if (S.mode === 'fly' && !S.paused) { S.t += dt; updateSystems(dt); updateFlight(dt); } } } };
