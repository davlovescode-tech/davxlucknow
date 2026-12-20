// FLYX Lucknow - procedural aircraft: A320, A380, G650 private jet, B-2, ALH Dhruv (helicopter)
import * as THREE from 'three';
import { rad } from './g.js';

export const AC_SPECS = [
  {
    id: 'a320', name: 'Airbus A320neo', sub: 'Air India - VT-EXI', cat: 'AIRLINER',
    mass: 62000, thrust: 240000, S: 122, cl0: 0.25, clS: 5.8, cd0: 0.026,
    vS: 56, vR: 69, vApp: 66, vMax: 205, fuel: 16000, flow: 0.85, pax: 180,
    eng: 2, heli: false, flaps: [0, 1, 2, 3, 4], flapCL: [0, 0.10, 0.22, 0.34, 0.46], flapD: [0, 0.004, 0.011, 0.02, 0.035],
    len: 37.6, span: 35.8, h: 11.8, camDist: 52, camH: 14, doors: ['1L', '2L', 'CARGO'],
  },
  {
    id: 'a380', name: 'Airbus A380-800', sub: 'Air India - VT-EVJ', cat: 'SUPERJUMBO',
    mass: 395000, thrust: 1260000, S: 845, cl0: 0.22, clS: 5.6, cd0: 0.024,
    vS: 62, vR: 77, vApp: 72, vMax: 245, fuel: 240000, flow: 2.6, pax: 520,
    eng: 4, heli: false, flaps: [0, 1, 2, 3, 4], flapCL: [0, 0.11, 0.24, 0.38, 0.5], flapD: [0, 0.004, 0.011, 0.021, 0.036],
    len: 72.7, span: 79.8, h: 24.1, camDist: 95, camH: 26, doors: ['1L', '2L', '3L', '4L', 'CARGO'],
  },
  {
    id: 'g650', name: 'Gulfstream G650', sub: 'Private - VT-DAV', cat: 'BIZJET',
    mass: 34000, thrust: 156000, S: 46, cl0: 0.28, clS: 5.6, cd0: 0.021,
    vS: 48, vR: 60, vApp: 58, vMax: 235, fuel: 13000, flow: 0.55, pax: 12,
    eng: 2, heli: false, flaps: [0, 1, 2], flapCL: [0, 0.12, 0.26], flapD: [0, 0.006, 0.016],
    len: 30.4, span: 30.4, h: 7.8, camDist: 44, camH: 12, doors: ['1L', 'CARGO'],
  },
  {
    id: 'b2', name: 'Northrop B-2 Spirit', sub: 'USAF - Stealth Bomber', cat: 'MILITARY',
    mass: 128000, thrust: 312000, S: 478, cl0: 0.30, clS: 4.8, cd0: 0.019,
    vS: 54, vR: 66, vApp: 64, vMax: 220, fuel: 65000, flow: 1.4, pax: 2,
    eng: 4, heli: false, flaps: [0, 1], flapCL: [0, 0.14], flapD: [0, 0.008],
    len: 21, span: 52.4, h: 5.2, camDist: 62, camH: 16, doors: [],
  },
  {
    id: 'dhruv', name: 'HAL Dhruv Mk-III', sub: 'IAF Advanced Light Helicopter', cat: 'HELICOPTER',
    mass: 5000, thrust: 56000, S: 0, cl0: 0, clS: 0, cd0: 0.09,
    vS: 0, vR: 0, vApp: 30, vMax: 82, fuel: 1600, flow: 0.12, pax: 8,
    eng: 2, heli: true, flaps: [0], flapCL: [0], flapD: [0],
    len: 15.8, span: 13.2, h: 4.5, camDist: 30, camH: 9, doors: ['1L'],
  },
];
export const AC_BY_ID = Object.fromEntries(AC_SPECS.map(s => [s.id, s]));

// ---------- livery textures ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function airIndiaFuselage(titles = 'AIR INDIA') {
  return canvasTex(2048, 256, (c) => {
    c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, 2048, 256);
    c.fillStyle = '#d9d4c8'; c.fillRect(0, 190, 2048, 66); // belly
    // red cheatline
    c.fillStyle = '#c8102e'; c.fillRect(0, 150, 2048, 10);
    c.fillStyle = '#d4a24e'; c.fillRect(0, 160, 2048, 5);
    // windows: two rows
    c.fillStyle = '#1d262e';
    for (let x = 120; x < 1960; x += 26) {
      c.fillRect(x, 92, 14, 16);
      c.fillRect(x, 120, 14, 16);
    }
    // doors
    c.strokeStyle = '#8a8578'; c.lineWidth = 3;
    for (const dx of [170, 620, 1180, 1560]) { c.strokeRect(dx, 70, 34, 92); }
    // titles
    c.font = 'bold 44px Arial'; c.fillStyle = '#c8102e'; c.textAlign = 'center';
    c.fillText(titles, 1050, 62);
    // registration
    c.font = 'bold 30px Arial'; c.fillStyle = '#3a3a3a';
    c.fillText('VT-FLY', 380, 235);
  });
}
function airIndiaTail() {
  return canvasTex(512, 512, (c) => {
    c.fillStyle = '#c8102e'; c.fillRect(0, 0, 512, 512);
    c.strokeStyle = '#d4a24e'; c.lineWidth = 16;
    for (const r of [90, 150, 210]) { c.beginPath(); c.arc(256, 300, r, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); }
    // golden window arch motif
    c.fillStyle = '#d4a24e';
    c.beginPath(); c.arc(256, 330, 46, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#c8102e'; c.beginPath(); c.arc(256, 330, 30, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#f4f1ea'; c.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      c.beginPath(); c.moveTo(256 + Math.cos(a) * 12, 330 + Math.sin(a) * 12);
      c.lineTo(256 + Math.cos(a) * 26, 330 + Math.sin(a) * 26); c.stroke();
    }
  });
}
function privateTail() {
  return canvasTex(512, 512, (c) => {
    c.fillStyle = '#101418'; c.fillRect(0, 0, 512, 512);
    c.strokeStyle = '#d4a24e'; c.lineWidth = 22;
    c.beginPath(); c.arc(256, 280, 150, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    c.font = 'bold 90px Arial'; c.fillStyle = '#d4a24e'; c.textAlign = 'center';
    c.fillText('DV', 256, 300);
  });
}
function iafTail() {
  return canvasTex(256, 256, (c) => {
    c.fillStyle = '#20344a'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#e8b12e'; c.beginPath(); c.arc(128, 128, 70, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#20344a'; c.beginPath(); c.arc(128, 128, 46, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#e8b12e'; c.beginPath(); c.arc(128, 128, 22, 0, Math.PI * 2); c.fill();
  });
}

// ---------- helpers ----------
function lathe(pts, segs, mat) {
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), segs);
  const m = new THREE.Mesh(g, mat); return m;
}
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
// vertical fin: shape x = chord (LE at +x), y = height; extrude = lateral thickness
function fin(span, rootChord, tipChord, sweep, thick, mat) {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.lineTo(rootChord, 0);
  sh.lineTo(rootChord - sweep, span);
  sh.lineTo(rootChord - sweep - tipChord, span);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.3, bevelSize: thick * 0.2, bevelSegments: 1 });
  g.rotateY(Math.PI / 2);
  g.translate(-thick / 2, 0, 0);
  return new THREE.Mesh(g, mat);
}
function wheel(r = 0.55, w = 0.42) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 12), new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.9 }));
  m.rotation.z = Math.PI / 2; return m;
}
function strut(h, r = 0.28, color = 0x9aa0a6) {
  return new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, h, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.6 }));
}
function engineNacelle(r, len, fanTex) {
  const g = new THREE.Group();
  const nac = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, len, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xdcdcd8, roughness: 0.35, metalness: 0.5, side: THREE.DoubleSide }));
  nac.rotation.x = Math.PI / 2; g.add(nac);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.12, 8, 16), new THREE.MeshStandardMaterial({ color: 0x33383d, roughness: 0.4, metalness: 0.7 }));
  lip.position.z = len / 2; g.add(lip);
  const fan = new THREE.Mesh(new THREE.CircleGeometry(r * 0.92, 18), new THREE.MeshBasicMaterial({ map: fanTex, toneMapped: false }));
  fan.position.z = len / 2 - 0.1; g.add(fan);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 0.5, r * 1.3, 12), new THREE.MeshStandardMaterial({ color: 0x585f66, metalness: 0.6, roughness: 0.4 }));
  cone.rotation.x = -Math.PI / 2; cone.position.z = -len / 2 - r * 0.4; g.add(cone);
  return { g, fan };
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
    st.position.set(0.48, -0.5, -0.55); ck.add(st);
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

// fuselage side details: window strips, titles, cheatline, door outlines (UV-safe on lathes)
function titlesTex(text, color = '#c8102e') {
  return canvasTex(1024, 128, (c) => {
    c.clearRect(0, 0, 1024, 128);
    c.font = 'bold 72px Arial'; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, 512, 64);
  });
}
function addFuselageDetails(g, r, zNose, zTail, opts = {}) {
  const len = zTail - zNose, midZ = (zNose + zTail) / 2;
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d262e, roughness: 0.35, metalness: 0.1 });
  for (const s of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.06, opts.winH || 0.34, len * 0.6), dark);
    win.position.set(s * (r * 1.012), opts.winY, midZ + (opts.winZ || 0));
    g.add(win);
    if (opts.row2) {
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, opts.row2H || 0.34, len * 0.6), dark);
      w2.position.set(s * (r * 1.012), opts.row2, midZ + (opts.winZ || 0));
      g.add(w2);
    }
    const cl = new THREE.Mesh(new THREE.BoxGeometry(0.05, opts.clH || 0.09, len * 0.66), new THREE.MeshStandardMaterial({ color: opts.clColor || 0xc8102e, roughness: 0.5 }));
    cl.position.set(s * (r * 1.01), opts.clY, midZ);
    g.add(cl);
    const tt = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.26, len * 0.036), new THREE.MeshBasicMaterial({ map: titlesTex(opts.titles), transparent: true, toneMapped: false }));
    tt.position.set(s * (r * 1.03), opts.tY, opts.tZ || midZ);
    tt.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(tt);
    for (const dz of opts.doors || []) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.0, 0.6), new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 0.6 }));
      d.position.set(s * (r * 1.008), opts.doorY || opts.winY, dz);
      g.add(d);
    }
  }
}

function buildAirliner(spec, opts) {
  const ac = { spec, group: new THREE.Group() };
  const g = ac.group; g.rotation.order = 'YXZ';
  const fusTex = airIndiaFuselage();
  const tailTex = airIndiaTail();
  const fmat = new THREE.MeshPhysicalMaterial({ color: 0xf5f3ee, roughness: 0.38, metalness: 0.2, clearcoat: 0.55, clearcoatRoughness: 0.42, envMapIntensity: 1.0 });
  const wmat = new THREE.MeshPhysicalMaterial({ color: 0xeff0f2, roughness: 0.36, metalness: 0.16, clearcoat: 0.45, clearcoatRoughness: 0.3, envMapIntensity: 1.0 });
  const smat = new THREE.MeshPhysicalMaterial({ color: 0x111c26, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.6 });

  if (spec.id === 'a320') {
    // fuselage
    const pts = [[0.01, -18.8], [1.4, -18.0], [1.85, -16.2], [1.95, -13.0], [1.95, 10.0], [1.5, 15.4], [0.9, 17.6], [0.35, 18.8]];
    const f = lathe(pts, 24, fmat);
    f.rotation.x = -Math.PI / 2; f.position.y = 2.4; f.castShadow = true;
    f.scale.set(1, 1.08, 1); g.add(f);
    addFuselageDetails(g, 1.95, -15.5, 12.0, { winY: 3.05, clY: 2.55, tY: 3.6, tZ: -6.0, titles: 'AIR INDIA', doors: [-12.5, -2.0, 7.5], doorY: 2.6 });
    // wings (swept, slight dihedral)
    const wingL = sweptWing(-16.4, 7.2, 1.9, 4.6, 0.55, wmat);
    wingL.position.set(0.5, 1.35, -1.2); wingL.rotation.z = rad(5); wingL.castShadow = true; g.add(wingL);
    const wingR = sweptWing(16.4, 7.2, 1.9, 4.6, 0.55, wmat);
    wingR.position.set(0.5, 1.35, -1.2); wingR.rotation.z = rad(-5); wingR.castShadow = true; g.add(wingR);
    // sharklets
    for (const s of [-1, 1]) {
      const sk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 1.7), wmat);
      sk.position.set(s * 16.6, 3.0, -3.6); sk.rotation.z = s * rad(12); g.add(sk);
    }
    // tail
    const vt = fin(6.6, 6.0, 2.4, 3.6, 0.4, wmat);
    vt.position.set(0, 4.5, 16.5); vt.castShadow = true; g.add(vt);
    const tailPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tailTex, toneMapped: false, side: THREE.DoubleSide }));
    tailPlane.scale.set(5.2, 6.2, 1); tailPlane.rotation.y = Math.PI / 2; tailPlane.position.set(0, 7.2, 14.6); tailPlane.rotation.z = rad(8);
    tailPlane.rotation.order = 'ZYX';
    g.add(tailPlane);
    const ht = sweptWing(-6.2, 3.4, 1.3, 2.4, 0.3, wmat);
    ht.position.set(0.4, 3.5, 12.0); ht.rotation.z = rad(5); g.add(ht);
    const htR = sweptWing(6.2, 3.4, 1.3, 2.4, 0.3, wmat);
    htR.position.set(0.4, 3.5, 12.0); htR.rotation.z = rad(-5); g.add(htR);
    // engines
    ac.fans = [];
    for (const s of [-1, 1]) {
      const e = engineNacelle(0.95, 3.4, fanTex);
      e.g.position.set(s * 5.6, 1.25, -4.0);
      const pyl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.0, 2.0), wmat);
      pyl.position.set(s * 5.6, 2.0, -4.0); g.add(pyl);
      g.add(e.g); ac.fans.push(e.fan);
    }
    buildGear(ac, [
      { x: 0, y: 1.0, z: -13.5, sr: 0.18, wheels: [{ x: -0.32, z: 0, r: 0.45 }, { x: 0.32, z: 0, r: 0.45 }] },
      { x: -3.8, y: 1.0, z: 2.2, sr: 0.24, wheels: [{ x: -0.4, z: 0, r: 0.62 }, { x: 0.4, z: 0, r: 0.62 }] },
      { x: 3.8, y: 1.0, z: 2.2, sr: 0.24, wheels: [{ x: -0.4, z: 0, r: 0.62 }, { x: 0.4, z: 0, r: 0.62 }] },
    ]);
    buildCockpit(ac, spec, new THREE.Vector3(0, 3.1, -15.4), 2.0, true);
    buildSlides(ac, [
      { id: '1L', x: -1.95, y: 2.0, z: -10.5 }, { id: '2L', x: -1.95, y: 2.0, z: 8.0 },
      { id: '1R', x: 1.95, y: 2.0, z: -10.5 }, { id: '2R', x: 1.95, y: 2.0, z: 8.0 },
    ]);
  } else {
    // A380: double-deck fuselage
    const pts = [[0.01, -35.5], [1.9, -34.0], [3.1, -31.0], [3.6, -26.0], [3.75, -18.0], [3.75, 14.0], [3.2, 24.0], [2.2, 30.0], [1.2, 33.5], [0.35, 35.5]];
    const f = lathe(pts, 28, fmat);
    f.rotation.x = -Math.PI / 2; f.position.y = 5.2; f.castShadow = true;
    f.scale.set(1, 1.18, 1); g.add(f);
    addFuselageDetails(g, 3.75, -30.0, 22.0, { winY: 6.6, row2: 5.5, row2H: 0.4, clY: 4.4, clH: 0.14, tY: 7.6, tZ: -10.0, titles: 'AIR INDIA', doors: [-24, -14, -2, 12, 19], doorY: 5.8 });
    const wingL = sweptWing(-37.5, 14.5, 3.6, 10.5, 1.0, wmat);
    wingL.position.set(0.8, 2.6, -2.5); wingL.rotation.z = rad(5.6); wingL.castShadow = true; g.add(wingL);
    const wingR = sweptWing(37.5, 14.5, 3.6, 10.5, 1.0, wmat);
    wingR.position.set(0.8, 2.6, -2.5); wingR.rotation.z = rad(-5.6); wingR.castShadow = true; g.add(wingR);
    // wingtip fences
    for (const s of [-1, 1]) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.8, 3.2), wmat);
      wf.position.set(s * 38.2, 4.4, -6.0); g.add(wf);
    }
    const vt = fin(8.6, 10.5, 3.8, 5.0, 0.5, wmat);
    vt.position.set(0, 8.4, 30.5); vt.castShadow = true; g.add(vt);
    const tailPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tailTex, toneMapped: false, side: THREE.DoubleSide }));
    tailPlane.scale.set(9.5, 11.0, 1); tailPlane.rotation.y = Math.PI / 2; tailPlane.position.set(0, 13.0, 27.0); tailPlane.rotation.z = rad(7);
    g.add(tailPlane);
    const htL = sweptWing(-11.0, 6.4, 2.4, 3.6, 0.4, wmat);
    htL.position.set(0.5, 6.0, 25.5); htL.rotation.z = rad(6); g.add(htL);
    const htR = sweptWing(11.0, 6.4, 2.4, 3.6, 0.4, wmat);
    htR.position.set(0.5, 6.0, 25.5); htR.rotation.z = rad(-6); g.add(htR);
    ac.fans = [];
    for (const s of [-1, 1]) for (const zz of [0, 1]) {
      const e = engineNacelle(1.5, 5.0, fanTex);
      const wx = s * (zz === 0 ? 14.5 : 27.5), ez = zz === 0 ? -8.5 : -6.8, ey = zz === 0 ? 2.7 : 2.3;
      e.g.position.set(wx, ey, ez);
      const pyl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.6, 3.0), wmat);
      pyl.position.set(wx, ey + 1.5, ez); g.add(pyl);
      g.add(e.g); ac.fans.push(e.fan);
    }
    buildGear(ac, [
      { x: 0, y: 2.4, z: -26.5, sr: 0.3, wheels: [{ x: -0.5, z: 0, r: 0.62 }, { x: 0.5, z: 0, r: 0.62 }] },
      { x: -5.6, y: 2.2, z: 3.8, sr: 0.36, wheels: [{ x: -0.85, z: -0.8, r: 0.7 }, { x: 0.85, z: -0.8, r: 0.7 }] },
      { x: 5.6, y: 2.2, z: 3.8, sr: 0.36, wheels: [{ x: -0.85, z: -0.8, r: 0.7 }, { x: 0.85, z: -0.8, r: 0.7 }] },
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

function buildJet(spec) {
  const ac = { spec, group: new THREE.Group() };
  const g = ac.group; g.rotation.order = 'YXZ';
  const fmat = new THREE.MeshPhysicalMaterial({ color: 0xf2efe8, roughness: 0.32, metalness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.38, envMapIntensity: 1.05 });
  const wmat = new THREE.MeshPhysicalMaterial({ color: 0xf2efe8, roughness: 0.3, metalness: 0.24, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 1.05 });
  const pts = [[0.01, -15.0], [1.1, -14.2], [1.55, -12.4], [1.7, -9.0], [1.7, 7.0], [1.2, 11.5], [0.5, 14.0], [0.2, 15.0]];
  const f = lathe(pts, 22, fmat);
  f.rotation.x = -Math.PI / 2; f.position.y = 2.2; f.castShadow = true; g.add(f);
  addFuselageDetails(g, 1.7, -12.0, 8.0, { winY: 2.7, winH: 0.26, clY: 2.25, clH: 0.08, clColor: 0xd4a24e, tY: 3.2, tZ: -4.0, titles: 'GULFSTREAM', doors: [-8.0, 4.5], doorY: 2.4 });
  // gold window band
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.71, 1.71, 0.16, 22, 1, true), new THREE.MeshStandardMaterial({ color: 0xd4a24e, metalness: 0.6, roughness: 0.3 }));
  band.rotation.x = Math.PI / 2; band.position.set(0, 2.2, 0.2); g.add(band);
  const wingL = sweptWing(-13.6, 5.6, 1.4, 3.8, 0.45, wmat);
  wingL.position.set(0.3, 1.15, -0.8); wingL.rotation.z = rad(6); wingL.castShadow = true; g.add(wingL);
  const wingR = sweptWing(13.6, 5.6, 1.4, 3.8, 0.45, wmat);
  wingR.position.set(0.3, 1.15, -0.8); wingR.rotation.z = rad(-6); wingR.castShadow = true; g.add(wingR);
  // T-tail
  const vt = fin(4.6, 4.6, 1.7, 2.6, 0.3, wmat);
  vt.position.set(0, 3.9, 13.4); vt.castShadow = true; g.add(vt);
  const tailPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: privateTail(), toneMapped: false, side: THREE.DoubleSide }));
  tailPlane.scale.set(4.4, 5.0, 1); tailPlane.rotation.y = Math.PI / 2; tailPlane.position.set(0, 6.0, 11.6); tailPlane.rotation.z = rad(6);
  g.add(tailPlane);
  const htL = sweptWing(-4.4, 2.6, 1.0, 1.8, 0.25, wmat);
  htL.position.set(0.3, 7.6, 11.2); htL.rotation.z = rad(5); g.add(htL);
  const htR = sweptWing(4.4, 2.6, 1.0, 1.8, 0.25, wmat);
  htR.position.set(0.3, 7.6, 11.2); htR.rotation.z = rad(-5); g.add(htR);
  ac.fans = [];
  for (const s of [-1, 1]) {
    const e = engineNacelle(0.72, 2.4, fanTex);
    e.g.position.set(s * 2.1, 3.4, 8.8);
    const pyl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.0, 1.6), wmat);
    pyl.position.set(s * 2.1, 4.2, 8.8); g.add(pyl);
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

function buildB2(spec) {
  const ac = { spec, group: new THREE.Group() };
  const g = ac.group; g.rotation.order = 'YXZ';
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x22262c, roughness: 0.42, metalness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.4, envMapIntensity: 1.0 });
  const sh = new THREE.Shape();
  const W2 = 26.2, L2 = 10.5;
  sh.moveTo(0, -L2);
  sh.lineTo(W2 * 0.42, -L2 * 0.55); sh.lineTo(W2 * 0.5, L2 * 0.28);
  sh.lineTo(W2 * 0.28, L2 * 0.55); sh.lineTo(W2 * 0.2, L2 * 0.8);
  sh.lineTo(-W2 * 0.2, L2 * 0.8); sh.lineTo(-W2 * 0.28, L2 * 0.55);
  sh.lineTo(-W2 * 0.5, L2 * 0.28); sh.lineTo(-W2 * 0.42, -L2 * 0.55);
  sh.closePath();
  const wing = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.5, bevelSegments: 2 }), mat);
  wing.rotation.x = Math.PI / 2; wing.rotation.z = Math.PI;
  wing.position.y = 1.6; wing.castShadow = true; g.add(wing);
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

function buildHeli(spec) {
  const ac = { spec, group: new THREE.Group() };
  const g = ac.group; g.rotation.order = 'YXZ';
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xdcd9d2, roughness: 0.34, metalness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.3, envMapIntensity: 1.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.7 });
  // cabin
  const cab = new THREE.Mesh(new THREE.SphereGeometry(1.55, 16, 12), bodyMat);
  cab.scale.set(1.0, 0.92, 2.0); cab.position.set(0, 2.0, 0.6); cab.castShadow = true; g.add(cab);
  for (const s of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 2.6), new THREE.MeshStandardMaterial({ color: 0x1d262e, roughness: 0.35 }));
    win.position.set(s * 1.48, 2.35, 0.2); g.add(win);
    const bd = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 1.9), new THREE.MeshStandardMaterial({ color: 0x1d3a5f, roughness: 0.5 }));
    bd.position.set(s * 1.5, 1.75, 0.6); g.add(bd);
    const tt = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.5), new THREE.MeshBasicMaterial({ map: titlesTex('IAF', '#e8b12e'), transparent: true, toneMapped: false }));
    tt.position.set(s * 1.52, 2.8, 1.2); tt.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(tt);
  }
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 10, 0, Math.PI * 2, 0, 1.1), new THREE.MeshPhysicalMaterial({ color: 0x18202a, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.5 }));
  glass.scale.set(0.95, 0.75, 1.5); glass.position.set(0, 2.15, -1.15); g.add(glass);
  // tail boom
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, 6.4, 10), bodyMat);
  boom.rotation.x = Math.PI / 2 - 0.06; boom.position.set(0, 2.3, 4.8); g.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.7, 1.0), bodyMat);
  fin.position.set(0, 3.0, 7.6); g.add(fin);
  const tailPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.1), new THREE.MeshBasicMaterial({ map: iafTail(), toneMapped: false, side: THREE.DoubleSide }));
  tailPlane.position.set(0.36, 3.0, 7.6); tailPlane.rotation.y = Math.PI / 2; g.add(tailPlane);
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
  let ac;
  if (id === 'a320' || id === 'a380') ac = buildAirliner(spec, opts);
  else if (id === 'g650') ac = buildJet(spec);
  else if (id === 'b2') ac = buildB2(spec);
  else ac = buildHeli(spec);
  ac.heli = spec.heli;
  ac.doors = [];
  const defs = (spec.id === 'a320') ? [[-1.95, 1.7, -10.5], [1.95, 1.7, -10.5], [-1.95, 1.7, 8.0]]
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
  const heli = !!sp2.heli;
  const half = Math.max(2, sp2.span * 0.5 - 0.8), topY = sp2.h * 0.52, midZ = sp2.len * 0.05, tailZ = sp2.len * 0.44;
  const mk = (color, x, y, z, s) => {
    const m = new THREE.SpriteMaterial({ map: glowTex(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const sp3 = new THREE.Sprite(m); sp3.scale.setScalar(s); sp3.position.set(x, y, z); g.add(sp3); return sp3;
  };
  ac.lights = {
    navL: mk('#ff2418', heli ? -1.9 : -half, heli ? 1.6 : 1.5, midZ, 2.4),
    navR: mk('#28e05f', heli ? 1.9 : half, heli ? 1.6 : 1.5, midZ, 2.4),
    tail: mk('#ffffff', 0, heli ? 2.2 : topY, tailZ, 2.0),
    bcn: mk('#ff2a1e', 0, heli ? 3.4 : topY + 0.5, 0, 2.8),
    strL: mk('#e8f4ff', heli ? -1.9 : -half, heli ? 1.6 : 1.5, midZ + 1.2, 3.6),
    strR: mk('#e8f4ff', heli ? 1.9 : half, heli ? 1.6 : 1.5, midZ + 1.2, 3.6),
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
