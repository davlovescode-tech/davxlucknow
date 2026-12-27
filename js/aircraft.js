// FlyDav Lucknow - procedural aircraft: A320, A380, G650, B-2, ALH Dhruv (helicopter)
import * as THREE from 'three';
import { rad } from './g.js';
import { buildA320Airframe, fuselageLoft, finLoft, surface, engine, FY } from './a320.js';
import { liveryMats, tailPanelTex, titlePanelTex, LIVERY } from './liveries.js';

export const AC_SPECS = [
  {
    id: 'a320', name: 'Airbus A320neo', sub: 'Single-aisle airliner', cat: 'AIRLINER', stats: { speed: 0.66, agility: 0.56, size: 0.48 },
    mass: 62000, thrust: 240000, S: 122, cl0: 0.25, clS: 5.8, cd0: 0.026,
    vS: 56, vR: 69, vApp: 66, vMax: 205, fuel: 16000, flow: 0.85, pax: 180,
    eng: 2, heli: false, flaps: [0, 1, 2, 3, 4], flapCL: [0, 0.10, 0.22, 0.34, 0.46], flapD: [0, 0.004, 0.011, 0.02, 0.035],
    len: 37.6, span: 35.8, h: 11.8, camDist: 66, camH: 14, doors: ['1L', '2L', 'CARGO'],
  },
  {
    id: 'a380', name: 'Airbus A380-800', sub: 'Double-deck superjumbo', cat: 'SUPERJUMBO', stats: { speed: 0.8, agility: 0.26, size: 1 },
    mass: 395000, thrust: 1260000, S: 845, cl0: 0.22, clS: 5.6, cd0: 0.024,
    vS: 62, vR: 77, vApp: 72, vMax: 245, fuel: 240000, flow: 2.6, pax: 520,
    eng: 4, heli: false, flaps: [0, 1, 2, 3, 4], flapCL: [0, 0.11, 0.24, 0.38, 0.5], flapD: [0, 0.004, 0.011, 0.021, 0.036],
    len: 72.7, span: 79.8, h: 24.1, camDist: 95, camH: 26, doors: ['1L', '2L', '3L', '4L', 'CARGO'],
  },
  {
    id: 'g650', name: 'Gulfstream G650', sub: 'Long-range business jet', cat: 'BIZJET', stats: { speed: 0.9, agility: 0.74, size: 0.34 },
    mass: 34000, thrust: 156000, S: 46, cl0: 0.28, clS: 5.6, cd0: 0.021,
    vS: 48, vR: 60, vApp: 58, vMax: 235, fuel: 13000, flow: 0.55, pax: 12,
    eng: 2, heli: false, flaps: [0, 1, 2], flapCL: [0, 0.12, 0.26], flapD: [0, 0.006, 0.016],
    len: 30.4, span: 30.4, h: 7.8, camDist: 44, camH: 12, doors: ['1L', 'CARGO'],
  },
  {
    id: 'b2', name: 'Northrop B-2 Spirit', sub: 'Flying-wing bomber', cat: 'MILITARY', stats: { speed: 0.74, agility: 0.62, size: 0.64 },
    mass: 128000, thrust: 312000, S: 478, cl0: 0.30, clS: 4.8, cd0: 0.019,
    vS: 54, vR: 66, vApp: 64, vMax: 220, fuel: 65000, flow: 1.4, pax: 2,
    eng: 4, heli: false, flaps: [0, 1], flapCL: [0, 0.14], flapD: [0, 0.008],
    len: 21, span: 52.4, h: 5.2, camDist: 62, camH: 16, doors: [],
  },
  {
    id: 'dhruv', name: 'HAL Dhruv Mk-III', sub: 'Light helicopter', cat: 'HELICOPTER', stats: { speed: 0.26, agility: 0.94, size: 0.14 },
    mass: 5000, thrust: 56000, S: 0, cl0: 0, clS: 0, cd0: 0.09,
    vS: 0, vR: 0, vApp: 30, vMax: 82, fuel: 1600, flow: 0.12, pax: 8,
    eng: 2, heli: true, flaps: [0], flapCL: [0], flapD: [0],
    len: 15.8, span: 13.2, h: 4.5, camDist: 30, camH: 9, doors: ['1L'],
  },
];
export const AC_BY_ID = Object.fromEntries(AC_SPECS.map(s => [s.id, s]));

// ---------- canvas texture ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------- helpers ----------
// span signed: negative = left wing; shape x = lateral span, y = chord (TE at y=0, LE forward)
function sweptWing(span, rootChord, tipChord, sweep, thick, mat) {
  const s = Math.sign(span) || 1, sp = Math.abs(span);
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.lineTo(0, rootChord);
  sh.lineTo(s * sp, rootChord - sweep);
  sh.lineTo(s * sp, rootChord - sweep - tipChord);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.3, bevelSize: thick * 0.22, bevelSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, thick, 0);
  return new THREE.Mesh(g, mat);
}
function wheel(r = 0.55, w = 0.42) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 12), new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.9 }));
  m.rotation.z = Math.PI / 2; return m;
}
function strut(h, r = 0.28, color = 0x9aa0a6) {
  return new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, h, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.6 }));
}
const fanTex = canvasTex(128, 128, (c) => {
  c.fillStyle = '#11141a'; c.beginPath(); c.arc(64, 64, 64, 0, 7); c.fill();
  c.strokeStyle = '#3c4450'; c.lineWidth = 6;
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); c.stroke();
  }
  c.fillStyle = '#2a2f38'; c.beginPath(); c.arc(64, 64, 12, 0, 7); c.fill();
});

// gear: gd.y = attach height above ground; wheels land exactly on ground
function buildGear(ac, cfg) {
  const g = new THREE.Group();
  ac.gearParts = { legs: [], wheels: [] };
  for (const gd of cfg) {
    const leg = new THREE.Group();
    leg.position.set(gd.x, gd.y, gd.z);
    const r0 = (gd.wheels[0] && gd.wheels[0].r) || 0.5;
    const L = Math.max(0.15, gd.y - r0);
    const st = strut(L, gd.sr || 0.24); st.position.y = -L / 2; leg.add(st);
    for (const wp of gd.wheels) {
      const wr = wp.r || r0;
      const w = wheel(wr, wp.w || 0.45);
      w.position.set(wp.x, wr - gd.y, wp.z || 0);
      leg.add(w); ac.gearParts.wheels.push(w);
    }
    g.add(leg); ac.gearParts.legs.push({ leg, gd });
  }
  ac.gear = g; ac.group.add(g);
}

// cockpit interior (shared): shell + glareshield + panel (canvas) + yoke + throttle levers
function buildCockpit(ac, spec, camPos, panelW = 1.9, sideStick = false) {
  const ck = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.85, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.8 });
  // window frame (thin A-pillars + header, kept below/around the view)
  const fL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.85, 0.06), shellMat);
  fL.position.set(-0.58, 0.42, -1.14); fL.rotation.z = 0.34; ck.add(fL);
  const fR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.85, 0.06), shellMat);
  fR.position.set(0.58, 0.42, -1.14); fR.rotation.z = -0.34; ck.add(fR);
  const fM = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.8, 0.06), shellMat);
  fM.position.set(0, 0.42, -1.14); ck.add(fM);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.06), shellMat);
  top.position.set(0, 0.88, -1.14); ck.add(top);
  // glareshield (thin, below eye)
  const glare = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.09, 0.2), new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.9 }));
  glare.position.set(0, -0.16, -1.02); glare.rotation.x = -0.5; ck.add(glare);
  // panel (canvas texture, drawn by ui.drawPanel) - occupies the lower view
  const pc = document.createElement('canvas'); pc.width = 1024; pc.height = 512;
  const ptex = new THREE.CanvasTexture(pc); ptex.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelW * 512 / 1024), new THREE.MeshBasicMaterial({ map: ptex, toneMapped: false }));
  panel.position.set(0, -0.58, -0.94); panel.rotation.x = -0.1;
  ck.add(panel);
  ac.panel = { canvas: pc, ctx: pc.getContext('2d'), tex: ptex };
  // yoke or sidestick
  if (sideStick) {
    const st = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.26), darkMat);
    st.add(base);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.3, 8), darkMat);
    grip.position.y = 0.16; st.add(grip);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }));
    knob.position.y = 0.32; st.add(knob);
    st.position.set(0.7, -0.72, -0.7); ck.add(st);
    ac.stick = st;
  } else {
    const yk = new THREE.Group();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0x33373d }));
    col.rotation.x = 0.25; col.position.set(0, -0.08, 0); yk.add(col);
    const bar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.024, 8, 20, Math.PI * 1.25), darkMat);
    bar.rotation.x = Math.PI / 2; bar.rotation.z = Math.PI * 0.88; bar.position.set(0, 0.12, -0.07); yk.add(bar);
    const hub = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.05), darkMat);
    hub.position.set(0, 0.12, -0.05); yk.add(hub);
    yk.position.set(0, -0.52, -0.6); ck.add(yk);
    ac.yoke = yk;
  }
  // throttle levers on pedestal
  ac.thrLevers = [];
  for (let i = 0; i < Math.min(spec.eng, 2); i++) {
    const tl = new THREE.Group();
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.04), new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.6 }));
    lever.position.y = 0.1; tl.add(lever);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkMat);
    ball.position.y = 0.21; tl.add(ball);
    tl.position.set(-0.26 + i * 0.18, -0.86, -0.62); tl.rotation.x = 0.2;
    ck.add(tl); ac.thrLevers.push(tl);
  }
  // pedestal + floor
  const ped = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.5), shellMat);
  ped.position.set(0, -0.95, -0.72); ck.add(ped);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(panelW + 0.4, 0.05, 1.3), shellMat);
  fl.position.set(0, -1.02, -0.6); ck.add(fl);
  // ceiling strip so the top doesn't look empty
  const cl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 1.2), shellMat);
  cl.position.set(0, 1.12, -0.5); ck.add(cl);
  ck.position.copy(camPos);
  ac.group.add(ck);
  ac.cockpit = { grp: ck, camPos };
}

function buildSlides(ac, doorDefs) {
  ac.slides = [];
  for (const d of doorDefs) {
    if (d.id.startsWith('CARGO')) continue;
    const s = new THREE.Group();
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 6.5), new THREE.MeshStandardMaterial({ color: 0xe8b525, roughness: 0.8 }));
    ramp.rotation.x = Math.PI / 2 - 0.35; ramp.position.set(0, -1.1, 3.1);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.02, 6.6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
    strip.rotation.x = Math.PI / 2 - 0.35; strip.position.set(0, -1.02, 3.1);
    s.add(ramp, strip);
    s.position.set(d.x, d.y, d.z);
    s.scale.set(0.01, 0.01, 0.01); s.visible = false;
    ac.group.add(s);
    ac.slides.push({ id: d.id, mesh: s, deployed: false, t: 0 });
  }
}

function buildAirliner(spec, opts) {
  const ac = { spec, group: new THREE.Group() };
  const g = ac.group; g.rotation.order = 'YXZ';
  const mats = liveryMats(spec.id, opts.livery, opts.staticP ? 0.5 : 1);

  if (spec.id === 'a320') {
    buildA320Airframe(ac, fanTex, mats);
    const Y = FY;
    buildGear(ac, [
      { x: 0, y: Y - 1.3, z: -13.5, sr: 0.16, wheels: [{ x: -0.32, z: 0, r: 0.45 }, { x: 0.32, z: 0, r: 0.45 }] },
      { x: -3.8, y: Y - 0.95, z: 1.2, sr: 0.22, wheels: [{ x: -0.42, z: 0, r: 0.62 }, { x: 0.42, z: 0, r: 0.62 }] },
      { x: 3.8, y: Y - 0.95, z: 1.2, sr: 0.22, wheels: [{ x: -0.42, z: 0, r: 0.62 }, { x: 0.42, z: 0, r: 0.62 }] },
    ]);
    buildCockpit(ac, spec, new THREE.Vector3(0, Y + 0.75, -15.4), 2.0, true);
    buildSlides(ac, [
      { id: '1L', x: -1.97, y: Y - 0.5, z: -13.4 }, { id: '2L', x: -1.97, y: Y - 0.5, z: 11.0 },
      { id: '1R', x: 1.97, y: Y - 0.5, z: -13.4 }, { id: '2R', x: 1.97, y: Y - 0.5, z: 11.0 },
    ]);
  } else {
    // A380: double-deck fuselage
    const st = [[-35.5, 0.05, -0.7], [-35.2, 0.9, -0.66], [-34.4, 1.75, -0.55], [-33.0, 2.55, -0.38], [-31.0, 3.1, -0.22], [-28.5, 3.5, -0.08],
      [-25, 3.7, 0], [-18, 3.75, 0], [14, 3.75, 0], [19, 3.5, 0.2], [24, 2.95, 0.75], [29, 2.05, 1.55], [33, 1.15, 2.3], [35.5, 0.3, 2.8]];
    const body = fuselageLoft(st, { y: 5.2, sy: 1.18, layout: 'a380' }, mats.body); g.add(body);
    const wingL = sweptWing(-37.5, 14.5, 3.6, 10.5, 1.0, mats.wing);
    wingL.position.set(-0.8, 2.6, -2.5); wingL.rotation.z = rad(-5.6); wingL.castShadow = true; g.add(wingL);
    const wingR = sweptWing(37.5, 14.5, 3.6, 10.5, 1.0, mats.wing);
    wingR.position.set(0.8, 2.6, -2.5); wingR.rotation.z = rad(5.6); wingR.castShadow = true; g.add(wingR);
    // wingtip fences
    for (const s of [-1, 1]) {
      const wf = finLoft([[-1.3, 1.9, 0.9], [0, 0, 3.6], [1.9, 2.4, 1.0]], mats.tip); // arrow-shaped fence, above and below
      wf.position.set(s * 38.15, 7.75, -6.4); g.add(wf);
    }
    g.add(finLoft([[8.0, 19.6, 11.0], [9.4, 21.4, 9.2], [17.6, 27.4, 3.6]], mats.fin));
    const htL = sweptWing(-11.0, 6.4, 2.4, 3.6, 0.4, mats.wing);
    htL.position.set(-0.5, 6.0, 25.5); htL.rotation.z = rad(-6); g.add(htL);
    const htR = sweptWing(11.0, 6.4, 2.4, 3.6, 0.4, mats.wing);
    htR.position.set(0.5, 6.0, 25.5); htR.rotation.z = rad(6); g.add(htR);
    ac.fans = [];
    for (const s of [-1, 1]) for (const [x, y, z, under] of [[14.5, 2.7, -13.0, 4.65], [27.5, 3.9, -9.4, 5.9]]) {
      const e = engine(mats, fanTex); e.g.scale.setScalar(1.6);
      e.g.position.set(s * x, y, z);
      const top = y + 1.7, pyl = new THREE.Mesh(new THREE.BoxGeometry(0.35, under - top + 0.6, 4.0), mats.engine);
      pyl.position.set(s * x, (top + under) / 2, z + 2.0); g.add(pyl);
      g.add(e.g); ac.fans.push(e.fan);
    }
    buildGear(ac, [
      { x: 0, y: 2.4, z: -26.5, sr: 0.3, wheels: [{ x: -0.5, z: 0, r: 0.62 }, { x: 0.5, z: 0, r: 0.62 }] },
      { x: -5.6, y: 3.8, z: 3.8, sr: 0.36, wheels: [{ x: -0.85, z: -0.8, r: 0.7 }, { x: 0.85, z: -0.8, r: 0.7 }] },
      { x: 5.6, y: 3.8, z: 3.8, sr: 0.36, wheels: [{ x: -0.85, z: -0.8, r: 0.7 }, { x: 0.85, z: -0.8, r: 0.7 }] },
      { x: 0, y: 2.4, z: 9.5, sr: 0.34, wheels: [{ x: -1.1, z: -1.0, r: 0.7 }, { x: 1.1, z: -1.0, r: 0.7 }, { x: -1.1, z: 1.0, r: 0.7 }, { x: 1.1, z: 1.0, r: 0.7 }] },
    ]);
    buildCockpit(ac, spec, new THREE.Vector3(0, 6.9, -30.0), 2.4, true);
    buildSlides(ac, [
      { id: '1L', x: -3.75, y: 4.6, z: -20.0 }, { id: '2L', x: -3.75, y: 4.6, z: -2.0 },
      { id: '3L', x: -3.75, y: 4.6, z: 10.0 }, { id: '4L', x: -3.75, y: 4.6, z: 22.0 },
      { id: '1R', x: 3.75, y: 4.6, z: -20.0 }, { id: '2R', x: 3.75, y: 4.6, z: -2.0 },
      { id: '3R', x: 3.75, y: 4.6, z: 10.0 }, { id: '4R', x: 3.75, y: 4.6, z: 22.0 },
    ]);
  }
  return ac;
}

function buildJet(spec, opts) {
  const ac = { spec, group: new THREE.Group() };
  const g = ac.group; g.rotation.order = 'YXZ';
  const mats = liveryMats('g650', opts.livery, opts.staticP ? 0.5 : 1);
  const st = [[-15, 0.03, -0.25], [-14.6, 0.42, -0.23], [-13.8, 0.85, -0.2], [-12.6, 1.25, -0.13], [-11, 1.55, -0.06], [-9, 1.7, 0],
    [6, 1.7, 0], [8.5, 1.52, 0.1], [11, 1.15, 0.32], [13, 0.72, 0.55], [14.4, 0.38, 0.72], [15, 0.15, 0.8]];
  g.add(fuselageLoft(st, { y: 2.2, sy: 1.0, layout: 'g650' }, mats.body));
  const wingL = sweptWing(-13.6, 5.6, 1.4, 3.8, 0.45, mats.wing);
  wingL.position.set(-0.3, 1.15, -0.8); wingL.rotation.z = rad(-6); wingL.castShadow = true; g.add(wingL);
  const wingR = sweptWing(13.6, 5.6, 1.4, 3.8, 0.45, mats.wing);
  wingR.position.set(0.3, 1.15, -0.8); wingR.rotation.z = rad(6); wingR.castShadow = true; g.add(wingR);
  for (const side of [-1, 1]) g.add(surface([
    { x: 13.8, y: 3.2, z: -2.6, c: 1.3, t: 0.09, cant: 45 },
    { x: 14.6, y: 4.55, z: -1.9, c: 0.6, t: 0.08, cant: 72 },
  ], side, mats.tip));
  // T-tail
  g.add(finLoft([[3.0, 9.0, 4.8], [4.2, 10.2, 3.9], [7.7, 12.6, 1.9]], mats.fin));
  const htL = sweptWing(-4.4, 2.2, 0.9, 1.8, 0.2, mats.wing);
  htL.position.set(0.1, 7.6, 14.4); htL.rotation.z = rad(3); g.add(htL);
  const htR = sweptWing(4.4, 2.2, 0.9, 1.8, 0.2, mats.wing);
  htR.position.set(0.1, 7.6, 14.4); htR.rotation.z = rad(-3); g.add(htR);
  ac.fans = [];
  for (const s of [-1, 1]) {
    const e = engine(mats, fanTex); e.g.scale.setScalar(0.68);
    e.g.position.set(s * 2.3, 3.15, 8.6);
    const pyl = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 1.7), mats.engine);
    pyl.position.set(s * 1.65, 3.05, 8.8); g.add(pyl);
    g.add(e.g); ac.fans.push(e.fan);
  }
  buildGear(ac, [
    { x: 0, y: 1.0, z: -9.0, sr: 0.16, wheels: [{ x: -0.28, z: 0, r: 0.42 }, { x: 0.28, z: 0, r: 0.42 }] },
    { x: -1.4, y: 1.0, z: 1.6, sr: 0.18, wheels: [{ x: -0.36, z: -0.4, r: 0.5 }, { x: 0.36, z: -0.4, r: 0.5 }] },
    { x: 1.4, y: 1.0, z: 1.6, sr: 0.18, wheels: [{ x: -0.36, z: -0.4, r: 0.5 }, { x: 0.36, z: -0.4, r: 0.5 }] },
  ]);
  buildCockpit(ac, spec, new THREE.Vector3(0, 2.9, -12.2), 1.7, true);
  buildSlides(ac, [{ id: '1L', x: -1.7, y: 1.8, z: -6.0 }, { id: '1R', x: 1.7, y: 1.8, z: -6.0 }]);
  return ac;
}

function buildB2(spec, opts) {
  const ac = { spec, group: new THREE.Group() };
  const g = ac.group; g.rotation.order = 'YXZ';
  const liv = LIVERY[opts.livery] || LIVERY.nawab;
  const mat = new THREE.MeshPhysicalMaterial({ color: liv.base, roughness: 0.4, metalness: liv.id === 'neon' ? 0.55 : 0.25, clearcoat: 0.45, clearcoatRoughness: 0.35, envMapIntensity: 1.0 });
  const trim = new THREE.MeshStandardMaterial({ color: liv.ring, metalness: 0.7, roughness: 0.3 });
  const sh = new THREE.Shape();
  const W2 = 26.2, L2 = 10.5;
  sh.moveTo(0, -L2);
  sh.lineTo(W2 * 0.42, -L2 * 0.55); sh.lineTo(W2 * 0.5, L2 * 0.28);
  sh.lineTo(W2 * 0.28, L2 * 0.55); sh.lineTo(W2 * 0.2, L2 * 0.8);
  sh.lineTo(-W2 * 0.2, L2 * 0.8); sh.lineTo(-W2 * 0.28, L2 * 0.55);
  sh.lineTo(-W2 * 0.5, L2 * 0.28); sh.lineTo(-W2 * 0.42, -L2 * 0.55);
  sh.closePath();
  const wing = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.5, bevelSegments: 2 }), mat);
  wing.rotation.x = Math.PI / 2;
  wing.position.y = 1.6; wing.castShadow = true; g.add(wing);
  // trim along the leading edges and a tail-art crest on the spine
  for (const side of [-1, 1]) for (const [a, b] of [[[0, -L2 - 0.55], [W2 * 0.42 + 0.4, -L2 * 0.55 - 0.35]], [[W2 * 0.42 + 0.4, -L2 * 0.55 - 0.35], [W2 * 0.5 + 0.5, L2 * 0.28]]]) {
    const dx = (b[0] - a[0]) * side, dz = b[1] - a[1];
    const t = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(dx, dz), 0.22, 0.22), trim);
    t.position.set((a[0] + b[0]) / 2 * side, 1.15, (a[1] + b[1]) / 2); t.rotation.y = -Math.atan2(dz, dx); g.add(t);
  }
  const crest = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.6), new THREE.MeshStandardMaterial({ map: tailPanelTex(liv.id), roughness: 0.4 }));
  crest.rotation.x = -Math.PI / 2; crest.position.set(0, 2.42, 3.4); g.add(crest);
  // center spine + cockpit bump
  const spine = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 9), mat);
  spine.position.set(0, 1.9, 1.5); g.add(spine);
  const bump = new THREE.Mesh(new THREE.SphereGeometry(1.0, 14, 10), mat);
  bump.scale.set(1.1, 0.6, 1.8); bump.position.set(0, 2.5, -1.5); g.add(bump);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.82, 12, 8, 0, Math.PI * 2, 0, 1.2), new THREE.MeshPhysicalMaterial({ color: 0x0e1216, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.5 }));
  glass.scale.set(1.0, 0.55, 1.7); glass.position.set(0, 2.72, -1.7); g.add(glass);
  // exhaust slots
  ac.fans = [];
  for (const s of [-1, 1]) for (const z of [3.0, 5.2]) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 2.2), new THREE.MeshStandardMaterial({ color: 0x0c0e10, roughness: 0.9 }));
    slot.position.set(s * 5.0, 2.1, z); g.add(slot);
    ac.fans.push(slot);
  }
  buildGear(ac, [
    { x: 0, y: 0.9, z: -5.5, sr: 0.16, wheels: [{ x: -0.3, z: 0, r: 0.46 }, { x: 0.3, z: 0, r: 0.46 }] },
    { x: -1.8, y: 0.9, z: 3.6, sr: 0.2, wheels: [{ x: -0.5, z: -0.6, r: 0.56 }, { x: 0.5, z: -0.6, r: 0.56 }, { x: -0.5, z: 0.6, r: 0.56 }, { x: 0.5, z: 0.6, r: 0.56 }] },
    { x: 1.8, y: 0.9, z: 3.6, sr: 0.2, wheels: [{ x: -0.5, z: -0.6, r: 0.56 }, { x: 0.5, z: -0.6, r: 0.56 }, { x: -0.5, z: 0.6, r: 0.56 }, { x: 0.5, z: 0.6, r: 0.56 }] },
  ]);
  buildCockpit(ac, spec, new THREE.Vector3(0, 3.0, -2.6), 1.8, true);
  buildSlides(ac, []);
  return ac;
}

function buildHeli(spec, opts) {
  const ac = { spec, group: new THREE.Group() };
  const g = ac.group; g.rotation.order = 'YXZ';
  const liv = LIVERY[opts.livery] || LIVERY.nawab;
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: liv.base, roughness: liv.rough, metalness: 0.15, clearcoat: liv.gloss, clearcoatRoughness: 0.3, envMapIntensity: 1.1 });
  const sideTitle = new THREE.MeshStandardMaterial({ map: titlePanelTex(liv.id), transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
  const finArt = new THREE.MeshPhysicalMaterial({ map: tailPanelTex(liv.id), roughness: liv.rough, clearcoat: liv.gloss });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.7 });
  // cabin
  const cab = new THREE.Mesh(new THREE.SphereGeometry(1.55, 16, 12), bodyMat);
  cab.scale.set(1.0, 0.92, 2.0); cab.position.set(0, 2.0, 0.6); cab.castShadow = true; g.add(cab);
  for (const s of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 2.6), new THREE.MeshStandardMaterial({ color: 0x1d262e, roughness: 0.35 }));
    win.position.set(s * 1.48, 2.35, 0.2); g.add(win);
    const bd = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 3.2), new THREE.MeshStandardMaterial({ color: liv.ring, metalness: 0.6, roughness: 0.35 }));
    bd.position.set(s * 1.54, 1.82, 0.6); g.add(bd);
    const tt = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), sideTitle);
    tt.position.set(s * 1.565, 1.42, 0.55); tt.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(tt);
  }
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 10, 0, Math.PI * 2, 0, 1.1), new THREE.MeshPhysicalMaterial({ color: 0x18202a, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.5 }));
  glass.scale.set(0.95, 0.75, 1.5); glass.position.set(0, 2.15, -1.15); g.add(glass);
  // tail boom
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, 6.4, 10), bodyMat);
  boom.rotation.x = Math.PI / 2 - 0.06; boom.position.set(0, 2.3, 4.8); g.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.7, 1.0), [finArt, finArt, bodyMat, bodyMat, bodyMat, bodyMat]);
  fin.position.set(0, 3.0, 7.6); g.add(fin);
  // skids
  for (const s of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.6, 8), dark);
    skid.rotation.x = Math.PI / 2; skid.position.set(s * 1.15, 0.25, 0.4); g.add(skid);
    for (const z of [-0.8, 1.4]) {
      const legm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), dark);
      legm.rotation.z = s * 0.5; legm.position.set(s * 0.72, 0.75, z); g.add(legm);
    }
  }
  // main rotor
  const rotor = new THREE.Group(); rotor.position.set(0, 3.55, 0.6);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 8), dark);
  rotor.add(mast);
  ac.rotorBlades = [];
  for (let i = 0; i < 4; i++) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 7.2), new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.6 }));
    bl.geometry.translate(0, 0, 3.6);
    bl.rotation.y = i / 4 * Math.PI * 2;
    rotor.add(bl); ac.rotorBlades.push(bl);
  }
  g.add(rotor); ac.rotorMain = rotor;
  // tail rotor
  const tr = new THREE.Group(); tr.position.set(0.3, 3.0, 7.7);
  ac.rotorTailBlades = [];
  for (let i = 0; i < 2; i++) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 0.22), dark);
    bl.geometry.translate(0, 0.85, 0);
    bl.rotation.z = i * Math.PI; tr.add(bl); ac.rotorTailBlades.push(bl);
  }
  g.add(tr); ac.rotorTail = tr;
  ac.fans = [];
  buildCockpit(ac, spec, new THREE.Vector3(0, 2.5, -1.3), 1.5, false);
  buildSlides(ac, []);
  ac.gear = null;
  return ac;
}

export function buildAircraft(id, opts = {}) {
  const spec = AC_BY_ID[id];
  if (!opts.livery) opts = { ...opts, livery: 'nawab' };
  let ac;
  if (id === 'a320' || id === 'a380') ac = buildAirliner(spec, opts);
  else if (id === 'g650') ac = buildJet(spec, opts);
  else if (id === 'b2') ac = buildB2(spec, opts);
  else ac = buildHeli(spec, opts);
  ac.livery = opts.livery;
  ac.heli = spec.heli;
  ac.doors = [];
  const defs = (spec.id === 'a320') ? [[-1.97, 2.9, -13.4], [1.97, 2.9, -13.4], [-1.97, 2.9, 11.0]]
    : (spec.id === 'a380') ? [[-3.75, 4.0, -20.0], [3.75, 4.0, -20.0], [-3.75, 4.0, -2.0], [-3.75, 4.0, 10.0], [-3.75, 4.0, 22.0]]
    : (spec.id === 'g650') ? [[-1.7, 1.5, -6.0], [1.7, 1.5, -6.0]]
    : [];
  const dIds = spec.doors;
  dIds.forEach((did, i) => {
    const d = defs[i] || null;
    ac.doors.push({ id: did, open: false, pos: d });
  });
  if (opts.staticP) {
    ac.group.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  }
  return ac;
}

// nav / beacon / strobe lights (RFS-style)
function glowTex(color) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g2 = c.getContext('2d');
  const gg = g2.createRadialGradient(32, 32, 1, 32, 32, 30);
  gg.addColorStop(0, '#ffffff'); gg.addColorStop(0.3, color); gg.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = gg; g2.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function addNavLights(ac) {
  const g = ac.group, sp2 = ac.spec;
  const mk = (color, x, y, z, s) => {
    const m = new THREE.SpriteMaterial({ map: glowTex(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const sp3 = new THREE.Sprite(m); sp3.scale.setScalar(s); sp3.position.set(x, y, z); g.add(sp3); return sp3;
  };
  // [wingtip x, y, z], tail light, beacon, sprite size
  const [tip, tail, bcn, size] = {
    a320: [[17.7, FY + 0.6, 3.6], [0, FY + 1.05, 19.0], [0, FY + 2.25, -2], 1],
    a380: [[38.3, 7.8, -4.6], [0, 8.0, 35.7], [0, 9.85, -4], 2],
    g650: [[14.0, 3.25, -2.4], [0, 3.0, 15.2], [0, 4.05, -2], 1],
    b2: [[13.5, 1.5, 2.9], [0, 1.6, 8.7], [0, 3.2, 1], 1.6],
    dhruv: [[1.9, 1.6, 0.8], [0, 2.3, 8.1], [0, 3.9, 0.6], 1.6],
  }[sp2.id];
  const [x, y, z] = tip;
  ac.lights = {
    navL: mk('#ff2418', -x, y, z, 0.9 * size),
    navR: mk('#28e05f', x, y, z, 0.9 * size),
    tail: mk('#ffffff', ...tail, 0.8 * size),
    bcn: mk('#ff2a1e', ...bcn, 1.1 * size),
    strL: mk('#e8f4ff', -x - 0.1, y, z + 1, 1.5 * size),
    strR: mk('#e8f4ff', x + 0.1, y, z + 1, 1.5 * size),
  };
}
// per-frame animations: gear, fans, rotors, control surfaces, slides
export function animateAircraft(ac, dt, ctl, engineN1, gearDown, spoiler, flapsVal) {
  const speedN1 = Math.max(...(Array.isArray(engineN1) ? engineN1 : [engineN1]));
  if (ac.fans) for (const f of ac.fans) f.rotation.z += (0.5 + speedN1 / 100 * 90) * dt * (speedN1 > 5 ? 1 : 0.15);
  if (ac.rotorMain) {
    ac.rotorMain.rotation.y += (1 + speedN1 / 100 * 60) * dt;
    if (ac.rotorTail) ac.rotorTail.rotation.x += (2 + speedN1 / 100 * 80) * dt;
  }
  // gear retraction
  if (ac.gearParts) {
    const target = gearDown ? 0 : 1;
    ac._gearAnim = ac._gearAnim === undefined ? 0 : ac._gearAnim;
    const na = ac._gearAnim + Math.sign(target - ac._gearAnim) * dt / 3.2;
    ac._gearAnim = Math.max(0, Math.min(1, na));
    ac.gear.visible = ac._gearAnim < 0.999 || gearDown;
    for (const { leg, gd } of ac.gearParts.legs) {
      leg.rotation.z = ac._gearAnim * (gd.x < 0 ? 1.35 : (gd.x > 0 ? -1.35 : 0));
      if (gd.x === 0) leg.rotation.x = ac._gearAnim * 1.5;
    }
  }
  // control surfaces
  if (ac.yoke) { ac.yoke.rotation.z = -ctl.roll * 0.9; ac.yoke.position.y = -0.52 + ctl.pitch * 0.16; }
  if (ac.stick) { ac.stick.rotation.x = ctl.pitch * 0.5; ac.stick.rotation.z = -ctl.roll * 0.5; }
  if (ac.thrLevers) for (const tl of ac.thrLevers) tl.rotation.x = 0.2 - (ctl.thr || 0) * 0.55;
  // slides
  if (ac.slides) for (const s of ac.slides) {
    if (s.deployed && s.t < 1) {
      s.t = Math.min(1, s.t + dt / 1.3);
      s.mesh.visible = true;
      const e = s.t < 0.5 ? s.t * 2 : 1 - (1 - s.t) * (1 - s.t);
      s.mesh.scale.set(0.2 + e * 0.8, 1, e);
    } else if (!s.deployed) { s.mesh.visible = false; s.t = 0; s.mesh.scale.set(0.01, 0.01, 0.01); }
  }
  // nav / beacon / strobe lights
  if (!ac.lights) addNavLights(ac);
  const tN = performance.now() / 1000, L2 = ac.lights;
  const on = speedN1 > 3;
  L2.navL.material.opacity = on ? 0.85 : 0.1;
  L2.navR.material.opacity = on ? 0.85 : 0.1;
  L2.tail.material.opacity = on ? 0.7 : 0.05;
  L2.bcn.material.opacity = on ? (Math.sin(tN * 4.6) > 0 ? 0.95 : 0.04) : 0.1;
  const ph = tN % 1.25;
  const st = on && (ph < 0.05 || (ph > 0.1 && ph < 0.15)) ? 1 : 0;
  L2.strL.material.opacity = st; L2.strR.material.opacity = st;
}
