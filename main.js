// FlyDav Lucknow - main: loading, the home screen, flights, cameras, input and the frame loop
// Made by Daviccino (@chocosdealer)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createSky, lensShader } from './js/sky.js';
import { createCockpit, CockpitPass } from './js/cockpit.js';
import { CFG, S, geo, clamp, lerp, rad, deg, bus, fwd, bearingTo } from './js/g.js';
import { buildWorld, worldApi } from './js/world.js';
import { buildAircraft, animateAircraft, AC_BY_ID } from './js/aircraft.js';
import { initFlight, updateFlight, setFlapsStep, toggleGear, toggleAP, toggleATHR, toggleSpoilers, toggleReverse } from './js/flight.js';
import { initSystems, updateSystems, sysAct } from './js/systems.js';
import { initUI, uiShowFlight, uiHideFlight, uiUpdate, tool, toggleOps, opsOpen, togglePause, toast, toggleMap, mapIsOpen } from './js/ui.js';
import { initMenu, showMenu, hideMenu, refreshMenu, heroArea } from './js/menu.js';
import { initPhoto, openPhoto, closePhoto, photo, photoCamera } from './js/photo.js';
import { initHud, updateHud } from './js/hud.js';
import { initFinder, updateFinder, openFinder, closeFinder, finderOpen, doFind, status as finderStatus } from './js/findhouse.js';
import { initLive, updateLive, liveStatus, setEnvOverride, envState } from './js/live.js';
import { initFx, updateFx } from './js/fx.js';
import { initMissions, beginMission, endMission, updateMission, activeMission, MISSIONS } from './js/missions.js';
import { gameFlightStart, updateGame, savePilot, pilot } from './js/game.js';
import { initBoard } from './js/board.js';
import { opt, setOpt, onOpt, liveryFor } from './js/settings.js';
import { initAudio, updateAudio, stallWarn, gearWarn, setMuted, setVolume, suspendAudio } from './js/audio.js';
import { hush } from './js/voice.js';

const $ = q => document.querySelector(q);
const coarse = matchMedia('(pointer: coarse)').matches;
const LOWQ = /Mobi|Android|iPhone/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(innerWidth, innerHeight) < 760);
const VIEWS = ['chase', 'cockpit', 'wing', 'cinematic', 'tower', 'free'];
const VIEW_NAMES = { chase: 'Chase view', cockpit: 'Cockpit', wing: 'Wing view', cinematic: 'Cinematic', tower: 'Airport tower', free: 'Free camera' };

let renderer, scene, camera, composer = null, bloom = null, lens = null;
let pmrem = null, envScene = null, envSky = null, envTarget = null, envDirty = false;
let booting = true, flight = null, busy = false;
const clock = new THREE.Clock();

// ---------- loading ----------
async function boot() {
  const note = (pct, msg) => {
    $('#bootBar').style.transform = `scaleX(${pct / 100})`;
    if (msg) $('#bootMsg').textContent = msg;
    return new Promise(r => setTimeout(r, 40)); // let the screen repaint
  };
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
  } catch (e) {
    $('#bootMsg').textContent = 'This device cannot run 3D graphics. Try another browser, or turn on hardware acceleration.';
    return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  await note(10, 'Warming up the engines');
  await fonts(); // the liveries are lettered on canvases, so the typefaces have to be here first
  await note(28, 'Laying out the city');
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xd9dee5, 0.000056);
  camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 80000);
  buildWorld(scene, 'high');
  // keep world materials from washing out under the environment map
  scene.traverse(o => {
    const m = o.material;
    if (m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && m.envMapIntensity === 1) m.envMapIntensity = 0.35;
  });

  await note(66, 'Lighting the sky');
  setupEnvironment();
  setupComposer();

  await note(80, 'Opening the hangar');
  initUI({
    restart: () => startFlight(flight.acId, flight.mode, flight.mission),
    exit: exitToMenu,
    mission: m => startFlight(m.aircraft, 'cruise', m),
    view: () => setView(VIEWS[(VIEWS.indexOf(S.view) + 1) % VIEWS.length]),
    photo: () => { toggleMap(false); toggleOps(false); openPhoto(); },
    house: () => openFinder(),
  });
  initMenu({
    fly: () => startFlight(opt.aircraft, opt.start),
    mission: m => startFlight(m.aircraft, 'cruise', m),
    preview: () => setAircraft(opt.aircraft),
    finder: () => openFinder(),
    tilt: () => enableTilt(),
  });
  initFx(scene, LOWQ); // before the map tiles load, so the street lamps hear about the roads
  initHud();
  initLive(scene, LOWQ, renderer);
  initMissions(scene);
  initBoard();
  initPhoto({ canvas: renderer.domElement, camera, render: () => render(0) });
  initFinder(scene);
  listen();
  applyQuality();

  S.mode = 'menu';
  setAircraft(opt.aircraft);
  showMenu('fly');
  await note(100, 'Ready for departure');
  booting = false;
  frame();
  $('#boot').classList.add('done');
  setTimeout(() => $('#boot').remove(), 800);
}

function fonts() {
  const wanted = ['32px "Rozha One"', '700 32px "Barlow Condensed"', 'italic 700 32px "Barlow Condensed"', '600 32px "Barlow Condensed"', '400 16px Barlow', '600 16px Barlow'];
  const load = Promise.all(wanted.map(f => document.fonts.load(f, 'FlyDavलखनऊ0123'))).catch(() => {});
  return Promise.race([load, new Promise(r => setTimeout(r, 4000))]);
}

// ---------- renderer ----------
// reflections on paint, glass and water come from a copy of the current sky
function setupEnvironment() {
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    envScene = new THREE.Scene(); envSky = createSky(true); envScene.add(envSky);
    refreshEnvironment();
  } catch (e) { pmrem = null; }
}
function refreshEnvironment() {
  envDirty = false;
  if (!pmrem) return;
  const now = worldApi().sky.material.uniforms, copy = envSky.material.uniforms;
  for (const k in copy) {
    const v = now[k]?.value;
    if (v === undefined) continue;
    if (v?.copy) copy[k].value.copy(v); else copy[k].value = v;
  }
  const next = pmrem.fromScene(envScene, 0.03);
  scene.environment = next.texture;
  envTarget?.dispose(); envTarget = next;
}
function setupComposer() {
  try {
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: LOWQ ? 2 : 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new CockpitPass(activeDeck));
    if (!LOWQ) { bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.2, 0.45, 0.92); composer.addPass(bloom); }
    composer.addPass(new OutputPass());
    lens = new ShaderPass(lensShader());
    composer.addPass(lens);
  } catch (e) { composer = null; }
}
function applyQuality() {
  const q = opt.quality;
  const dpr = q === 'low' ? 1 : Math.min(devicePixelRatio || 1, q === 'med' || LOWQ ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  if (renderer.shadowMap.enabled !== (q !== 'low')) {
    renderer.shadowMap.enabled = q !== 'low';
    scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  }
  if (bloom) bloom.enabled = q === 'high';
  composer?.setPixelRatio(dpr);
  if (S.ac?.deck) { S.ac.deck.dispose(); S.ac.deck = null; }   // rebuilt at the new detail
  resize();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  composer?.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  document.body.classList.toggle('touch', coarse || innerWidth < 760);
  area = null;
}
function render(dt) {
  if (lens) lens.uniforms.uTime.value = (lens.uniforms.uTime.value + dt) % 10;
  if (composer) composer.render(); else { renderer.render(scene, camera); activeDeck()?.draw(renderer, null); }
}

// ---------- inside the flight deck ----------
const insideView = () => S.mode === 'fly' && !photo.active && S.view === 'cockpit';
const activeDeck = () => insideView() ? S.ac?.deck : null;
const headLook = new THREE.Quaternion(), headAngles = new THREE.Euler();
// about 88 degrees across, held between limits so tall and very wide screens both look natural
const cockpitFov = aspect => clamp(clamp(deg(2 * Math.atan(0.95 / aspect)), 54, 84) / (S.mouseLook.zoom || 1), 22, 92);

// ---------- the aircraft ----------
function dropAircraft() {
  if (!S.ac) return;
  S.ac.deck?.dispose();
  scene.remove(S.ac.group);
  // free the graphics memory; anything shared is uploaded again the next time it is drawn
  S.ac.group.traverse(o => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); }
  });
  S.ac = null;
}
function setAircraft(id) {
  dropAircraft();
  S.ac = buildAircraft(id, { livery: liveryFor(id) });
  scene.add(S.ac.group);
  S.spec = AC_BY_ID[id];
  if (S.mode === 'menu') {
    S.ac._gearAnim = 1; // wheels already up
    showcase(0);
  }
}
function poseAircraft() {
  const g = S.ac.group;
  g.position.copy(S.p);
  g.rotation.set(rad(S.pitch), -rad(S.hdg), -rad(S.roll));
}

// ---------- home screen: the chosen aircraft circling the city ----------
const orbitCentre = geo(26.852, 80.952);
let showTime = 0, area = null, areaAge = 0;
const idle = { pitch: 0, roll: 0, yaw: 0, thr: 0.6 };
function showcase(dt) {
  const heli = S.spec.heli, radius = heli ? 520 : 1900, speed = heli ? 28 : 72;
  showTime += dt;
  const a = showTime * speed / radius + 2.2;
  S.p.set(orbitCentre.x + Math.cos(a) * radius, heli ? 190 : 430, orbitCentre.z + Math.sin(a) * radius);
  S.hdg = (deg(a) + 540) % 360;
  S.roll = deg(Math.atan(speed * speed / (radius * 9.81))) * (heli ? 0.5 : 1);
  S.pitch = heli ? -3 : 2.5;
  S.v = speed; S.vs = 0; S.agl = S.p.y; S.onGround = false;
  poseAircraft();
  animateAircraft(S.ac, dt, idle, [62], heli, 0, 0);
}
function showcaseCamera(dt) {
  const spec = S.spec, W = innerWidth, H = innerHeight, fov = 38;
  areaAge += dt;
  if (!area || areaAge > 0.3) { area = heroArea(); areaAge = 0; }
  const w = Math.max(area.x1 - area.x0, 200), h = Math.max(area.y1 - area.y0, 160);
  // stand back far enough for the whole aircraft to fit the space the menu leaves free
  const half = Math.max(spec.len, spec.span) / 2, f = H / 2 / Math.tan(rad(fov / 2));
  const dist = Math.max(2 * half * f / (w * 0.8), half * f / (h * 0.75), half * 2.1);
  const az = S.hdg + 68 + Math.sin(showTime * 0.085) * 44, el = rad(7 + Math.sin(showTime * 0.06) * 3);
  const dir = fwd(az).multiplyScalar(Math.cos(el));
  camera.position.set(S.p.x + dir.x * dist, S.p.y + Math.sin(el) * dist + spec.camH * 0.15, S.p.z + dir.z * dist);
  camera.fov = fov;
  camera.lookAt(S.p.x, S.p.y + spec.camH * 0.18, S.p.z);
  camera.setViewOffset(W, H, W / 2 - (area.x0 + area.x1) / 2, H / 2 - (area.y0 + area.y1) / 2, W, H);
}

// ---------- flights ----------
function curtain(work) {
  if (busy) return;
  busy = true;
  const c = $('#curtain');
  c.classList.add('on');
  setTimeout(() => {
    try { work(); } finally { busy = false; setTimeout(() => c.classList.remove('on'), 90); }
  }, 240);
}
function goFullscreen() {
  const root = document.documentElement;
  if (!coarse || !opt.fullscreen || document.fullscreenElement || !root.requestFullscreen) return;
  root.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
}
function startFlight(acId, mode, mission = null, then) {
  initAudio();
  goFullscreen();
  if (opt.tilt) enableTilt();
  curtain(() => {
    flight = { acId, mode, mission };
    closePhoto(); closeFinder(); hideMenu(); hush();
    camera.clearViewOffset();
    uiShowFlight(); // clear the old radio log before the new flight starts talking
    endMission();
    setEnvOverride(mission ? { time: mission.time, weather: mission.weather } : null);
    S.mode = 'fly'; S.paused = false; S.view = document.body.dataset.view = 'chase';
    setAircraft(acId);
    initFlight(acId, mode);
    initSystems(mode);
    S.ac._gearAnim = S.ctl.gear ? 0 : 1; // airborne starts have the wheels already away
    if (mission) beginMission(mission);
    S.cam.yaw = rad(mission || mode === 'approach' ? 0 : mode === 'ready' ? 28 : 65);
    S.cam.pitch = mission ? 0.12 : 0.06;
    S.cam.dist = S.spec.camDist;
    S.cam.snap = true;
    S.mouseLook.yaw = S.mouseLook.pitch = 0; S.mouseLook.zoom = 1;
    S.turb = envState.storm;
    poseAircraft();
    gameFlightStart();
    if (mission) missionRadio(mission);
    neutral = null;
    then?.();
  });
}
function missionRadio(m) {
  const wind = `wind ${String(Math.round(CFG.WIND.dir)).padStart(3, '0')} at ${Math.round(CFG.WIND.spd * 1.944)}`;
  const text = m.kind === 'land' ? `${CFG.CALLSIGN}, ${wind}, runway 27, cleared to land.`
    : m.kind === 'pad' ? `${CFG.CALLSIGN}, cleared direct to Janeshwar Mishra Park. Set it down on the H.`
      : `${CFG.CALLSIGN}, sightseeing flight approved. Fly the gold rings in order.`;
  bus.emit('atc', { who: m.kind === 'land' ? 'TWR' : 'ATC', text });
}
function exitToMenu() {
  curtain(() => {
    closePhoto(); closeFinder(); uiHideFlight(); endMission(); setEnvOverride(null);
    S.mode = 'menu'; S.paused = false; S.crashed = false;
    setAircraft(opt.aircraft);
    showMenu();
    savePilot();
    screen.orientation?.unlock?.();
  });
}

// move straight to a spot in the air with everything running (map and Find my house)
function putAirborne(x, z, alt, hdg) {
  const spec = S.spec, s = S.sys;
  s.bat.on = true; s.pumps = [true, true]; s.eng.running.fill(true); s.pbrk = false; s.chocks = false;
  S.gnd.phase = 'departure'; S.gnd.pushPhase = null;
  S.p.set(x, alt, z); if (hdg !== undefined) S.hdg = (hdg + 360) % 360;
  S.vs = 0; S.roll = 0; S.pitch = spec.heli ? 0 : 2; S.onGround = false; S.agl = alt;
  S.v = spec.heli ? 30 : Math.max(spec.vApp * 1.45, Math.min(S.v, spec.vApp * 1.9));
  S.heli.vf = spec.heli ? 30 : 0; S.heli.side = 0;
  Object.assign(S.ctl, { thr: spec.heli ? 0.5 : 0.62, flaps: 0, gear: spec.heli ? 1 : 0, spoiler: 0, rev: false, brake: 0 });
  Object.assign(S.nav, { ap: false, appArmed: false, locMode: false, tgtAlt: alt, athr: !spec.heli, tgtSpd: spec.heli ? null : S.v });
  S.cam.snap = true;
  poseAircraft();
}

// ---------- cameras ----------
const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), tmpV = new THREE.Vector3(), camOff = new THREE.Vector3();
const shot = { at: new THREE.Vector3(), left: 0, side: 1, orbit: 0 };
function setView(v) {
  S.view = document.body.dataset.view = v; S.cam.snap = true; shot.left = 0;
  S.mouseLook.yaw = S.mouseLook.pitch = 0; S.mouseLook.zoom = 1;
  toast(v === 'cockpit' ? 'Cockpit: drag to look, pinch or scroll to zoom' : VIEW_NAMES[v]);
}
function updateCamera(dt) {
  const ac = S.ac; if (!ac) return;
  const p = S.p;
  const fovT = S.view === 'chase' ? 50 + clamp(S.v / 25, 0, 6) : S.view === 'cinematic' ? 36 : S.view === 'cockpit' ? cockpitFov(camera.aspect) : 62 + clamp(S.v / 4, 0, 10);
  camera.fov = lerp(camera.fov, fovT, Math.min(1, dt * (S.view === 'cockpit' ? 10 : 2)));
  camera.updateProjectionMatrix();
  if (S.view === 'chase') {
    // tall screens need more distance to fit the whole aircraft
    const dist = (S.cam.dist || S.spec.camDist) * clamp(1.2 / camera.aspect, 1, 2.2);
    const back = fwd(S.hdg + deg(S.cam.yaw)).negate();
    const off = back.multiplyScalar(dist);
    // in the air, wide screens sit the aircraft low under the sky; tall ones keep it clear of the
    // instruments; on the ground it is centred
    const [eye, aim] = S.onGround ? [0.85, 0.3] : camera.aspect >= 1 ? [0.92, 0.87] : [0.75, 0.85];
    camPos.set(p.x + off.x, p.y + S.spec.camH * eye + Math.sin(S.cam.pitch) * dist, p.z + off.z);
    if (S.onGround) camPos.y = Math.max(camPos.y, 2.5);
    // follow without lagging behind at speed: smooth the offset, not the position
    tmpV.copy(camPos).sub(p);
    if (S.cam.snap) { camOff.copy(tmpV); S.cam.snap = false; }
    camOff.lerp(tmpV, Math.min(1, dt * 5));
    camera.position.copy(p).add(camOff);
    // aim a little ahead of and above the aircraft, so it sits low and to one side with the horizon above
    camTgt.copy(fwd(S.hdg)).multiplyScalar(S.spec.len * 0.1).add(p);
    camTgt.y = p.y + S.spec.camH * aim;
    camera.lookAt(camTgt);
  } else if (S.view === 'cockpit') {
    // the pilot's head is fixed in the aircraft: it banks and pitches with it, and turns where you drag
    ac.group.updateMatrixWorld();
    tmpV.copy(ac.cockpit.camPos);
    if (ac.deck) tmpV.add(ac.deck.eye);
    camera.position.copy(tmpV.applyMatrix4(ac.group.matrixWorld));
    headLook.setFromEuler(headAngles.set(S.mouseLook.pitch + (ac.deck?.tilt ?? -0.23), -S.mouseLook.yaw, 0, 'YXZ'));
    camera.quaternion.copy(ac.group.quaternion).multiply(headLook);
  } else if (S.view === 'wing') {
    ac.group.updateMatrixWorld();
    tmpV.set(S.spec.span * 0.36, S.spec.camH * 0.5, S.spec.len * 0.15).applyMatrix4(ac.group.matrixWorld);
    camera.position.copy(tmpV);
    camera.lookAt(p.x, p.y + 1, p.z);
  } else if (S.view === 'cinematic') {
    cinematicCamera(dt);
  } else if (S.view === 'tower') {
    const T = CFG.TOWER;
    camera.position.set(T.x, T.h + 2, T.z);
    camera.lookAt(p.x, p.y + 2, p.z);
  } else {
    const d = S.cam.dist;
    camera.position.set(
      p.x + Math.sin(S.cam.yaw) * Math.cos(S.cam.pitch) * d,
      Math.max(1.5, p.y + Math.sin(S.cam.pitch) * d + 2),
      p.z + Math.cos(S.cam.yaw) * Math.cos(S.cam.pitch) * d);
    camera.lookAt(p.x, p.y + 2, p.z);
  }
}
// slow orbit near the ground, a string of fly-by shots in the air
function cinematicCamera(dt) {
  const p = S.p, spec = S.spec;
  if (S.v < 28) {
    shot.orbit += dt * 0.14;
    const d = spec.len * 2.1;
    camera.position.set(p.x + Math.sin(shot.orbit) * d, p.y + spec.camH * 0.9, p.z + Math.cos(shot.orbit) * d);
    shot.left = 0;
  } else {
    shot.left -= dt;
    if (shot.left <= 0 || camera.position.distanceTo(p) > S.v * 5 + spec.len * 6) {
      shot.left = 7; shot.side = -shot.side;
      const f = fwd(S.hdg), reach = spec.len * (0.9 + Math.random() * 1.1);
      shot.at.copy(p).addScaledVector(f, S.v * 3.1);
      shot.at.x += -f.z * shot.side * reach; shot.at.z += f.x * shot.side * reach;
      shot.at.y = Math.max(2, p.y + (Math.random() - 0.35) * spec.len * 0.8);
    }
    camera.position.copy(shot.at);
  }
  camera.lookAt(p.x, p.y + spec.camH * 0.2, p.z);
}

// ---------- keyboard, mouse, touch and tilt ----------
const keys = new Set();
function escape() {
  if (finderOpen()) closeFinder();
  else if (photo.active) closePhoto();
  else if (mapIsOpen()) toggleMap(false);
  else if (opsOpen()) toggleOps(false);
  else togglePause();
}
function onKey(e) {
  if (e.target.closest?.('input[type="text"], input:not([type]), textarea')) return;
  const k = e.key.toLowerCase();
  if (S.mode !== 'fly') { if (k === 'escape') closeFinder(); return; }
  if (e.ctrlKey && k !== 'control' || e.metaKey) return; // leave browser shortcuts alone
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  if (e.repeat) return;
  if (k === 'escape') { escape(); return; }
  if (finderOpen() || photo.active) return;
  if (k === 'p') { togglePause(); return; }
  if (S.paused || S.crashed) return;
  switch (k) {
    case 'f': setFlapsStep(e.shiftKey ? -1 : 1); break;
    case 'g': toggleGear(); break;
    case ' ': toggleSpoilers(); break;
    case 'r': toggleReverse(); break;
    case 'y': toggleAP(); break;
    case 't': toggleATHR(); break;
    case 'v': setView(VIEWS[(VIEWS.indexOf(S.view) + 1) % VIEWS.length]); break;
    case 'c': setView('cockpit'); break;
    case '1': case '2': case '3': case '4': case '5': case '6': setView(VIEWS[+k - 1]); break;
    case 'm': tool('map'); break;
    case 'o': tool('photo'); break;
    case 'i': tool('ops'); break;
    case 'h': tool('house'); break;
    case 'n': tool('sound'); break;
  }
}
function input(dt) {
  const down = (...k) => k.some(x => keys.has(x)) ? 1 : 0;
  const flip = opt.invert ? -1 : 1, sens = opt.sensitivity;
  S.kbd.pitch = clamp((down('arrowdown', 's') - down('arrowup', 'w')) * flip * sens + tilt.pitch, -1, 1);
  S.kbd.roll = clamp((down('arrowright') - down('arrowleft')) * sens + tilt.roll, -1, 1);
  S.kbd.yaw = down('d') - down('a');
  S.kbd.brake = down('b');
  const push = down('shift', '+', '=') - down('control', '-');
  // shift is also how flaps are retracted, so only a bare press moves the throttle
  if (push && !keys.has('f')) { if (S.nav) S.nav.athr = false; S.ctl.thr = clamp(S.ctl.thr + push * dt * 0.28, 0, 1); }
}

const tilt = { pitch: 0, roll: 0 };
let neutral = null, tiltOn = false;
function onTilt(e) {
  if (e.beta === null || e.gamma === null) return;
  const b = rad(e.beta), g = rad(e.gamma);
  const up = [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)]; // "up" in the phone's own axes
  const angle = screen.orientation?.angle ?? window.orientation ?? 0;
  const [rx, ry] = angle === 90 ? [0, -1] : angle === 270 || angle === -90 ? [0, 1] : angle === 180 ? [-1, 0] : [1, 0];
  const roll = deg(Math.asin(clamp(-(up[0] * rx + up[1] * ry), -1, 1)));
  const lean = deg(Math.atan2(-up[0] * ry + up[1] * rx, up[2]));
  if (neutral === null) neutral = lean; // however the phone is held when the flight starts is level
  const shape = (v, full) => Math.sign(v) * clamp((Math.abs(v) - 2) / (full - 2), 0, 1) * opt.sensitivity;
  tilt.roll = clamp(shape(roll, 30), -1, 1);
  tilt.pitch = clamp(shape(lean - neutral, 22) * (opt.invert ? -1 : 1), -1, 1);
}
async function enableTilt() {
  if (tiltOn) return;
  try {
    const ask = window.DeviceOrientationEvent?.requestPermission;
    if (ask && await ask.call(DeviceOrientationEvent) !== 'granted') throw new Error('refused');
  } catch (e) { setOpt('tilt', false); refreshMenu(); return; }
  tiltOn = true; neutral = null;
  addEventListener('deviceorientation', onTilt);
}
function disableTilt() {
  removeEventListener('deviceorientation', onTilt);
  tiltOn = false; tilt.pitch = tilt.roll = 0;
}

function listen() {
  addEventListener('resize', resize);
  addEventListener('keydown', onKey);
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => initAudio(), { passive: true });
  setMuted(!opt.sound); setVolume(opt.volume);

  // drag to look around, pinch or scroll to zoom
  const gl = $('#gl'), points = new Map();
  let gap = 0;
  gl.addEventListener('pointerdown', e => { points.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
  const lift = e => { points.delete(e.pointerId); gap = 0; };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  const zoom = k => {
    if (S.view === 'cockpit') S.mouseLook.zoom = clamp((S.mouseLook.zoom || 1) / k, 0.75, 2.6);
    else S.cam.dist = clamp(S.cam.dist * k, 12, 3000);
  };
  addEventListener('pointermove', e => {
    if (!points.has(e.pointerId)) return;
    const [px, py] = points.get(e.pointerId); points.set(e.pointerId, [e.clientX, e.clientY]);
    if (S.mode !== 'fly' || photo.active) return;
    if (points.size > 1) {
      const [a, b] = [...points.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) zoom(gap / Math.max(d, 1));
      gap = d;
      return;
    }
    const dx = e.clientX - px, dy = e.clientY - py;
    if (S.view === 'free') { S.cam.yaw -= dx * 0.005; S.cam.pitch = clamp(S.cam.pitch + dy * 0.005, -0.2, 1.3); }
    else if (S.view === 'chase') { S.cam.yaw -= dx * 0.004; S.cam.pitch = clamp(S.cam.pitch + dy * 0.004, -0.1, 1.2); }
    else if (S.view === 'cockpit') {
      const k = 0.004 / (S.mouseLook.zoom || 1);
      S.mouseLook.yaw = clamp(S.mouseLook.yaw - dx * k, -2.4, 2.4);
      S.mouseLook.pitch = clamp(S.mouseLook.pitch - dy * k, -0.85, 1.1);
    }
  });
  gl.addEventListener('dblclick', () => { S.mouseLook.yaw = 0; S.mouseLook.pitch = 0; S.mouseLook.zoom = 1; });
  gl.addEventListener('wheel', e => { if (S.mode === 'fly' && !photo.active) zoom(e.deltaY > 0 ? 1.15 : 0.87); }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    const away = document.hidden;
    if (away) {
      keys.clear(); hush(); savePilot();
      if (S.mode === 'fly' && !S.crashed && !photo.active) togglePause(true);
    } else clock.getDelta();
    suspendAudio(away);
  });
  addEventListener('pagehide', savePilot);

  bus.on('skyChanged', () => { envDirty = true; });
  bus.on('liveReport', () => refreshMenu());
  bus.on('jump', ({ x, z }) => {
    if (S.mode !== 'fly' || S.crashed || activeMission()) return;
    putAirborne(x, z, Math.max(S.p.y, 450));
    toast('You have control');
  });
  bus.on('gotoHouse', t => {
    const go = () => {
      const x = t.x + 420, z = t.z + 420;
      putAirborne(x, z, 320, bearingTo(x, z, t.x, t.z));
      S.view = 'chase'; S.cam.yaw = 0; S.cam.pitch = 0.3; S.cam.dist = S.spec.camDist * 1.6;
      toast('Your house is under the beacon');
    };
    if (S.mode !== 'fly' || S.crashed || activeMission()) startFlight(opt.aircraft, 'cruise', null, go);
    else go();
  });
  onOpt(k => {
    if (k === 'sound') { setMuted(!opt.sound); if (!opt.sound) hush(); }
    if (k === 'volume') setVolume(opt.volume);
    if (k === 'voice' && !opt.voice) hush();
    if (k === 'quality') applyQuality();
    if (k === 'tilt' && !opt.tilt) disableTilt();
  });
}

// ---------- loop ----------
let wasPaused = false;
function step(dt) {
  S.t += dt;
  input(dt);
  updateSystems(dt);
  updateFlight(dt);
  updateMission(dt);
  updateGame(dt);
}
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const inFlight = S.mode === 'fly';
  S.turb = envState.storm;
  // the flight waits while the address search or the full map covers it
  const held = S.paused || finderOpen() || mapIsOpen();
  if (!inFlight) { S.t += dt; showcase(dt); showcaseCamera(dt); }
  else {
    if (!held) step(dt);
    // the flight deck is built the first time you sit in it
    if (insideView() && S.ac && !S.ac.deck) S.ac.deck = createCockpit(S.spec, opt.quality);
    if (photo.active) photoCamera(camera); else updateCamera(dt);
  }
  const inside = insideView();
  S.ac?.exterior?.forEach(o => { o.visible = !inside; });
  if (wasPaused && !S.paused) neutral = null;
  wasPaused = S.paused;
  camera.updateMatrixWorld();
  worldApi().update(dt, S.p);
  updateFinder(dt, S.p);
  updateLive(dt, camera, S.p, !inFlight || held);
  updateFx(dt, camera);
  if (envDirty) refreshEnvironment();
  const deck = activeDeck();
  if (deck) {
    deck.scene.environment = scene.environment;
    deck.light(worldApi(), S.ac.group.quaternion, envState);
    deck.update(held ? 0 : dt);
    deck.aim(camera, headLook);
  }

  const live = inFlight && !held && !S.crashed && !!S.sys;
  updateAudio(dt, live ? Math.max(0, ...S.sys.eng.n1) : 0, live ? S.v : 0, live && S.spec.heli, live && !S.onGround);
  if (live) {
    if (S.stall && Math.sin(S.t * 10) > 0.8) stallWarn();
    if (!S.onGround && S.agl < 150 && S.vs < -3.5 && !S.ctl.gear && !S.spec.heli && Math.sin(S.t * 6) > 0.6) gearWarn();
  }
  uiUpdate(dt, camera);
  updateHud(dt, camera);
  render(dt);
}

addEventListener('error', e => { if (booting) { const m = $('#bootMsg'); if (m) m.textContent = `Could not start: ${e.message}`; } });
boot().catch(e => { console.error(e); const m = $('#bootMsg'); if (m) m.textContent = `Could not start: ${e.message}`; });

// handles for testing from the console
window.FLYX = {
  S, CFG, THREE, opt, pilot, live: liveStatus, act: sysAct(), world: worldApi,
  get scene() { return scene; }, get camera() { return camera; }, renderer: () => renderer, composer: () => composer,
  findHouse: { open: openFinder, status: async () => finderStatus(), find: q => { const i = $('#fhIn'); if (i) i.value = q; return doFind(); } },
  start: (acId, mode) => startFlight(acId, mode),
  mission: id => { const m = MISSIONS.find(x => x.id === id); startFlight(m.aircraft, 'cruise', m); },
  exit: exitToMenu,
  step(n, dt = 0.05) { for (let i = 0; i < n; i++) if (S.mode === 'fly' && !S.paused) step(dt); },
};
