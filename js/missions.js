// FlyDav Lucknow - the departures board: five flights with rings, landings and a helipad hop
import * as THREE from 'three';
import { CFG, S, geo, bus, fwd, FPM, KTS } from './g.js';
import { pilot, savePilot, award, achieve, gradeFor } from './game.js';
import { ring as ringSound, fanfare } from './audio.js';

export const MISSIONS = [
  { id: 'tour', code: 'FD101', name: 'Nawabi heritage tour', aircraft: 'a320', time: 'golden', weather: 'scattered', xp: 350,
    brief: 'Five gold rings over the sights, from Ambedkar Park to Rumi Darwaza. Fly through each one in order. Faster earns a better grade.',
    kind: 'rings', radius: 130, par: 150, start: { at: [26.8600, 81.0430], alt: 440, hdg: 264, speed: 90 },
    rings: [['Ambedkar Park', 26.848882, 80.977893, 420], ['La Martiniere', 26.8390, 80.9620, 370], ['Hazratganj', 26.8470, 80.9445, 330],
      ['The Residency', 26.8618, 80.9257, 300], ['Rumi Darwaza', 26.87125, 80.91214, 270]] },
  { id: 'gomti', code: 'FD102', name: 'Gomti river run', aircraft: 'g650', time: 'dawn', weather: 'clear', xp: 400,
    brief: 'Chase the river upstream at rooftop height through six rings. Bank early for the bends.',
    kind: 'rings', radius: 95, par: 170, start: { at: [26.8575, 81.0450], alt: 210, hdg: 278, speed: 75 },
    rings: [['Gomti Nagar', 26.8592, 81.0210, 190], ['Vibhuti Khand', 26.8705, 80.9890, 185], ['Nishatganj', 26.8612, 80.9625, 175],
      ['Gomti Barrage', 26.8595, 80.9500, 170], ['University', 26.8685, 80.9355, 170], ['Rumi Darwaza', 26.87125, 80.91214, 170]] },
  { id: 'butter', code: 'FD103', name: 'Butter landing', aircraft: 'a320', time: 'golden', weather: 'clear', xp: 300,
    brief: 'Five kilometres out from runway 27 with gear and flaps set. Raise the nose a little just before the wheels touch.',
    kind: 'land', out: 5200 },
  { id: 'chopper', code: 'FD104', name: 'Park hop', aircraft: 'dhruv', time: 'noon', weather: 'clear', xp: 300,
    brief: 'Take the Dhruv from Gomti Nagar to Janeshwar Mishra Park and set it down on the painted H.',
    kind: 'pad', pad: [26.8752, 81.0108], start: { at: [26.8590, 80.9760], alt: 130, hdg: 63, speed: 0 } },
  { id: 'monsoon', code: 'FD105', name: 'Monsoon approach', aircraft: 'a320', time: 'dusk', weather: 'monsoon', xp: 550,
    brief: 'Rain, gusts and a strong wind from the left. Hold the centreline all the way down to runway 27.',
    kind: 'land', out: 8000 },
];
const RANK = { S: 5, A: 4, B: 3, C: 2, D: 1 };
const SHARE = { S: 1, A: 0.8, B: 0.6, C: 0.45, D: 0.3 };

let run = null, group = null, scene = null;
export const activeMission = () => run?.m || null;
export function initMissions(sc) { scene = sc; }

const gold = 0xf0bd55, pale = 0xf4f1e8;
function ringMesh(radius) {
  const g = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.045, 10, 64), new THREE.MeshBasicMaterial({ color: pale, transparent: true, opacity: 0.28, toneMapped: false, depthWrite: false }));
  g.add(torus); g.userData.torus = torus;
  return g;
}
function beam(x, z, height) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, height, 8, 1, true), new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  m.position.set(x, height / 2, z);
  return m;
}
function padMesh(x, z) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3d4147'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
  g.strokeStyle = '#f0bd55'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 106, 0, 7); g.stroke();
  g.fillStyle = '#f4f1e8'; g.font = '700 150px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.CircleGeometry(20, 40), new THREE.MeshBasicMaterial({ map: t }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.7, z);
  return m;
}

// call after initFlight: moves the aircraft to the mission's start and builds its markers
export function beginMission(m) {
  endMission();
  group = new THREE.Group(); scene.add(group);
  run = { m, time: 0, i: 0, passed: 0, rings: [], done: false, air: 0 };
  const spec = S.spec;
  Object.assign(S.sys, { pbrk: false });
  if (m.kind === 'land') {
    const x = CFG.RWY.x1 + m.out;
    S.p.set(x, m.out * Math.tan(3 * Math.PI / 180), 0); S.hdg = 270; S.v = spec.vApp + 3; S.vs = -S.v * 0.052;
    S.ctl.flaps = spec.flaps.length - 1; S.ctl.gear = 1; S.pitch = 2 + spec.flapCL[S.ctl.flaps] * 5.73 - 3;
    S.nav.athr = true; S.nav.tgtSpd = spec.vApp; S.ctl.thr = 0.42; S.nav.ap = false; S.nav.appArmed = false; S.nav.tgtAlt = null; S.nav.wpt = 8;
    run.target = { x: CFG.RWY.x1 - 300, y: 0, z: 0, name: 'Runway 27' };
  } else {
    const at = geo(m.start.at[0], m.start.at[1]);
    S.p.set(at.x, m.start.alt, at.z); S.hdg = m.start.hdg; S.v = m.start.speed; S.vs = 0; S.roll = 0;
    S.ctl.gear = spec.heli ? 1 : 0; S.ctl.flaps = 0;
    if (spec.heli) { S.heli.vf = m.start.speed; S.heli.side = 0; S.ctl.thr = 0.5; S.pitch = 0; }
    else { S.pitch = 2; S.nav.athr = true; S.nav.tgtSpd = m.start.speed; S.ctl.thr = 0.45; }
    S.nav.ap = false; S.nav.appArmed = false; S.nav.tgtAlt = null;
  }
  if (m.kind === 'rings') {
    let prev = S.p.clone();
    for (const [name, lat, lon, alt] of m.rings) {
      const g = geo(lat, lon), pos = new THREE.Vector3(g.x, alt, g.z);
      const n = pos.clone().sub(prev).setY(0).normalize();
      const mesh = ringMesh(m.radius); mesh.position.copy(pos); mesh.lookAt(pos.clone().add(n));
      group.add(mesh); run.rings.push({ name, pos, n, mesh, along: -1, state: 'ahead' });
      prev = pos;
    }
    focusRing();
  }
  if (m.kind === 'pad') {
    const p = geo(m.pad[0], m.pad[1]);
    group.add(padMesh(p.x, p.z), beam(p.x, p.z, 160));
    run.target = { x: p.x, y: 0, z: p.z, name: 'Landing pad' };
  }
}
function focusRing() {
  const r = run.rings[run.i];
  if (run.beam) { group.remove(run.beam); run.beam = null; }
  if (!r) return;
  r.mesh.userData.torus.material.color.setHex(gold); r.mesh.userData.torus.material.opacity = 0.95;
  run.beam = beam(r.pos.x, r.pos.z, r.pos.y - run.m.radius); group.add(run.beam);
  run.target = { x: r.pos.x, y: r.pos.y, z: r.pos.z, name: r.name };
}
export function endMission() {
  if (group) {
    scene.remove(group);
    group.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    group = null;
  }
  run = null;
}

function finish(ok, grade, lines) {
  if (!run || run.done) return;
  run.done = true;
  const m = run.m, rec = pilot.missions[m.id] || { runs: 0, grade: null, time: null };
  rec.runs++;
  let xp = 0;
  if (ok) {
    xp = Math.round(m.xp * SHARE[grade] * (rec.grade ? 0.5 : 1)); // half for replays
    if (!rec.grade || RANK[grade] > RANK[rec.grade]) rec.grade = grade;
    if (m.kind === 'rings' && run.passed === run.rings.length && (!rec.time || run.time < rec.time)) rec.time = run.time;
  }
  pilot.missions[m.id] = rec; savePilot();
  if (ok) { award(xp); fanfare(); if (MISSIONS.every(x => pilot.missions[x.id]?.grade)) achieve('board'); }
  bus.emit('missionEnd', { m, ok, grade, lines, xp });
}

export function updateMission(dt) {
  if (!run || run.done || S.paused || S.crashed) return;
  run.time += dt;
  if (!S.onGround) run.air += dt;
  if (run.m.kind !== 'rings') return;
  const r = run.rings[run.i];
  if (!r) return;
  const pulse = 1 + Math.sin(run.time * 4) * 0.025;
  r.mesh.scale.setScalar(pulse);
  for (const past of run.rings) if (past.state !== 'ahead' && past.mesh.visible) {
    past.mesh.scale.multiplyScalar(1 + dt * 1.6);
    const mat = past.mesh.userData.torus.material;
    mat.opacity -= dt * 1.8;
    if (mat.opacity <= 0) past.mesh.visible = false;
  }
  // did we cross the plane of the ring?
  const rel = S.p.clone().sub(r.pos), along = rel.dot(r.n);
  const radial = rel.addScaledVector(r.n, -along).length();
  if (r.along < 0 && along >= 0 && radial < 1500) {
    const hit = radial <= run.m.radius * 1.05;
    r.state = hit ? 'hit' : 'miss';
    if (hit) { run.passed++; ringSound(run.passed); bus.emit('flash', 'gold'); }
    else bus.emit('toast', `Missed the ${r.name} ring`);
    r.mesh.userData.torus.material.color.setHex(hit ? 0x46d9c6 : 0xe4572e);
    run.i++;
    if (run.i >= run.rings.length) {
      const n = run.rings.length, ratio = run.passed / n;
      const grade = ratio === 1 ? (run.time <= run.m.par ? 'S' : 'A') : ratio >= 0.8 ? 'B' : 'C';
      const ok = ratio >= 0.6;
      finish(ok, grade, [['Rings', `${run.passed} of ${n}`], ['Time', clock(run.time)], ['Target time', clock(run.m.par)]]);
      if (run.beam) { group.remove(run.beam); run.beam = null; }
    } else focusRing();
    return;
  }
  r.along = along;
}
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

bus.on('touchdown', ({ fpm, x, z }) => {
  if (!run || run.done || run.air < 3) return;
  run.air = 0;
  const m = run.m;
  if (m.kind === 'land') {
    const onRwy = Math.abs(z) <= CFG.RWY.w / 2 + 2 && x > CFG.RWY.x0 && x < CFG.RWY.x1 + 30;
    let grade = gradeFor(fpm).g;
    const off = Math.abs(z);
    if (off > 10) grade = { S: 'A', A: 'B', B: 'C', C: 'D', D: 'D' }[grade];
    finish(onRwy, grade, [['Touchdown', `${Math.round(fpm)} ft/min`], ['From centreline', `${off.toFixed(1)} m`], ['Speed', `${Math.round(S.v * KTS)} kt`], ...(onRwy ? [] : [['Result', 'Missed the runway']])]);
  } else if (m.kind === 'pad') {
    const d = Math.hypot(x - run.target.x, z - run.target.z);
    if (d > 40) { bus.emit('toast', `Not on the pad yet. It is ${Math.round(d)} metres away.`); return; }
    const grade = d < 8 && fpm < 250 ? 'S' : d < 14 ? 'A' : d < 24 ? 'B' : 'C';
    finish(true, grade, [['From the H', `${d.toFixed(1)} m`], ['Touchdown', `${Math.round(fpm)} ft/min`], ['Time', clock(run.time)]]);
  }
});

// what the objective strip and the direction marker show
export function objective() {
  if (!run || run.done) return null;
  const t = run.target;
  const step = run.m.kind === 'rings' ? `Ring ${run.i + 1} of ${run.rings.length}` : run.m.kind === 'land' ? 'Land on runway 27' : 'Land on the H';
  return { title: run.m.name, step, name: t.name, x: t.x, y: t.y, z: t.z, time: clock(run.time), dist: Math.hypot(S.p.x - t.x, S.p.z - t.z) };
}
