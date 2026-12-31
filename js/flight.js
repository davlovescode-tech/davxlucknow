// FlyDav Lucknow - flight model, autopilot, NAV/ILS, wind, stats
import * as THREE from 'three';
import { CFG, S, WAYPTS, clamp, lerp, wrap180, rad, deg, NM, FPM, FT, KTS, bearingTo, distTo, bus, fwd, geo } from './g.js';
import { AC_BY_ID } from './aircraft.js';
import { animateAircraft } from './aircraft.js';

const RHO = 1.225, G0 = 9.81;
let windT = 0;

export function initFlight(acId, mode) {
  const spec = AC_BY_ID[acId];
  S.acId = acId; S.spec = spec;
  S.hdg = 180; S.pitch = 0; S.roll = 0; S.v = 0; S.vs = 0; S.onGround = true;
  S.crashed = false; S.crashT = 0;
  Object.assign(S.ctl, { pitch: 0, roll: 0, yaw: 0, thr: 0, rev: false, brake: 0, flaps: 0, spoiler: 0, gear: 1 });
  S.stats = { t0: S.t, dist: 0, maxAlt: 0, maxSpd: 0, landFpm: 0, tdCount: 0 };
  S.heli = { vf: 0, side: 0 };
  S.prevAgl = 0;
  S.nav = { wpt: 1, ap: false, athr: false, appArmed: false, locDev: 0, gsDev: 0, established: false, dist: 0, brg: 0, tgtHdg: null, tgtAlt: null, tgtSpd: null, camYaw: 0 };
  const st = CFG.STANDS[CFG.PLAYER_STAND], az = CFG.APRON_Z - 60;
  if (mode === 'cold') {
    if (spec.heli) { S.p.set(CFG.HELIPAD.x, 0, CFG.HELIPAD.z); S.hdg = 90; }
    else { S.p.set(st, 0, az); S.hdg = 180; } // parked nose-in at stand A2 (terminal on south side)
    S.nav.wpt = 0;
  } else if (mode === 'ready') {
    if (spec.heli) { S.p.set(CFG.HELIPAD.x, 0, CFG.HELIPAD.z); S.hdg = 90; S.nav.wpt = 1; }
    else {
      S.p.set(1240, 0, 0); S.hdg = 270; S.nav.wpt = 1;
      S.nav.ap = false;
      bus.emit('atc', { who: 'TWR', text: `${CFG.CALLSIGN}, wind 260/8, runway 27, cleared for takeoff` });
    }
  } else if (mode === 'cruise') {
    const at = geo(26.842, 80.985);
    S.p.set(at.x, 760, at.z); S.hdg = 270; S.onGround = false; S.pitch = 2;
    S.v = spec.heli ? 45 : 130; S.ctl.gear = spec.heli ? 1 : 0; S.nav.wpt = 2; S.heli.vf = spec.heli ? 45 : 0;
    if (!spec.heli) S.nav.tgtSpd = 130;
    S.nav.tgtAlt = 760;
  } else if (mode === 'approach') {
    if (spec.heli) { S.p.set(CFG.HELIPAD.x + 400, 180, CFG.HELIPAD.z + 400); S.hdg = 315; S.v = 25; S.heli.vf = 25; S.onGround = false; S.nav.wpt = 1; }
    else {
      S.p.set(CFG.RWY.x1 + 16200, 972, 60); S.hdg = 270; S.v = 74; S.pitch = 0; S.onGround = false;
      S.ctl.gear = 1; S.ctl.flaps = Math.min(3, spec.flaps.length - 1);
      S.nav.wpt = WAYPTS.length - 1;
      S.nav.ap = true; S.nav.appArmed = true; S.nav.tgtSpd = 70;
      bus.emit('atc', { who: 'ATC', text: `${CFG.CALLSIGN}, ${Math.round((S.p.x - CFG.RWY.x1) / NM)} NM from touchdown, cleared ILS approach RWY 27` });
    }
  }
  S.agl = S.p.y;
  S.cam.snap = true;
}

export function setFlapsStep(dir) {
  const spec = S.spec;
  const i = S.ctl.flaps;
  S.ctl.flaps = clamp(i + dir, 0, spec.flaps.length - 1);
  return spec.flaps[S.ctl.flaps];
}
export function toggleGear() {
  if (S.spec.heli) return false;
  S.ctl.gear = S.ctl.gear ? 0 : 1;
  return !!S.ctl.gear;
}
export function toggleAP() { S.nav.ap = !S.nav.ap; if (S.nav.ap) { S.nav.tgtHdg = S.hdg; S.nav.tgtAlt = Math.round(S.p.y); } return S.nav.ap; }
export function toggleATHR() { S.nav.athr = !S.nav.athr; if (S.nav.athr) S.nav.tgtSpd = Math.max(S.spec.vApp, Math.min(S.v, S.spec.vMax * 0.8)); return S.nav.athr; }
export function dirToNext() { if (S.nav.wpt < WAYPTS.length) { /* re-capture */ } return S.nav.wpt; }

export function updateFlight(dt) {
  if (!S.ac || S.paused || S.crashed) { if (S.crashed) S.crashT += dt; return; }
  const spec = S.spec, ctl = S.ctl;
  // a firm push on the stick takes over from the autopilot
  if (S.nav.ap && (Math.abs(S.kbd.pitch + S.touch.pitch) > 0.35 || Math.abs(S.kbd.roll + S.touch.roll) > 0.35)) {
    S.nav.ap = false; S.nav.appArmed = false; S.nav.locMode = false; bus.emit('apOff');
  }
  // merge inputs (AP has authority over pitch/roll when engaged)
  if (!S.nav.ap) {
    ctl.pitch = clamp(S.kbd.pitch + S.touch.pitch, -1, 1);
    ctl.roll = clamp(S.kbd.roll + S.touch.roll, -1, 1);
  }
  ctl.yaw = clamp(S.kbd.yaw + S.touch.yaw, -1, 1);
  ctl.brake = Math.max(S.kbd.brake, S.touch.brake);
  if (ctl.thr === undefined) ctl.thr = 0;

  // engines spool
  const eng = S.sys.eng;
  const idleN1 = 19;
  for (let i = 0; i < spec.eng; i++) {
    const running = eng.running[i];
    const tgt = running ? lerp(idleN1, 100, ctl.thr) : 0;
    eng.n1[i] += (tgt - eng.n1[i]) * Math.min(1, dt / 1.6);
  }
  const avgN1 = eng.n1.slice(0, spec.eng).reduce((a, b) => a + b, 0) / spec.eng;
  const thrust = spec.heli
    ? spec.thrust * Math.pow(avgN1 / 100, 1.2)
    : spec.thrust * Math.pow(Math.max(0, (avgN1 - 15)) / 85, 1.7);

  // wind
  windT += dt;
  const windVec = new THREE.Vector3(Math.sin(rad(CFG.WIND.dir + 180)), 0, -Math.cos(rad(CFG.WIND.dir + 180))).multiplyScalar(CFG.WIND.spd);

  if (spec.heli) { heliStep(dt, ctl, windVec); if (S.crashed) return; }
  else { planeStep(dt, spec, ctl, avgN1, thrust, windVec); }

  // touchdown handled inside planeStep; ground clamp below
  S.prevAgl = S.p.y;

  // ground / agl
  S.agl = S.p.y;
  S.onGround = S.agl <= 0;

  // stats
  S.stats.maxAlt = Math.max(S.stats.maxAlt, S.p.y);
  S.stats.maxSpd = Math.max(S.stats.maxSpd, S.v);
  if (!S.onGround) {
    const f = fwd(S.hdg);
    S.stats.dist += S.v * dt;
  }

  // nav computations
  updateNav(dt);

  if (S.onGround) {
    S.p.y = 0; if (S.vs < 0) S.vs = 0;
    S.pitch = clamp(S.pitch, -2, 15); S.roll *= Math.max(0, 1 - dt * 8);
  }
  // stall warning
  S.stall = !spec.heli && !S.onGround && S.v < spec.vS * 1.02 && S.p.y > 3;
  S.overspeed = !spec.heli && S.v > spec.vMax * 1.05;

  // aircraft pose + anims
  const ac = S.ac;
  ac.group.position.copy(S.p);
  ac.group.rotation.x = rad(S.pitch);
  ac.group.rotation.y = -rad(S.hdg);
  ac.group.rotation.z = -rad(S.roll);
  animateAircraft(ac, dt, ctl, S.sys.eng.n1, !!ctl.gear, ctl.spoiler, ctl.flaps);
  // nose wheel steering visual
  if (ac.gearParts && ac.gearParts.legs[0]) ac.gearParts.legs[0].leg.rotation.y = -ctl.yaw * 0.5 * (S.onGround ? 1 : 0);
}

function planeStep(dt, spec, ctl, avgN1, thrust, windVec) {
  const m = spec.mass;
  const q = 0.5 * RHO * S.v * S.v;
  const flapIdx = ctl.flaps;
  const flapCL = spec.flapCL[flapIdx] || 0, flapD = spec.flapD[flapIdx] || 0;
  const alpha = rad(clamp(S.pitch, -12, 16)) + rad(2.0) + flapCL * 0.1;
  let CL = spec.cl0 + spec.clS * alpha + flapCL;
  const stallA = rad(14);
  if (alpha > stallA) CL = Math.max(0.3, CL - (alpha - stallA) * spec.clS);
  let drag = q * spec.S * (spec.cd0 + flapD + (ctl.gear ? 0.012 : 0) + (ctl.spoiler ? 0.05 : 0)) + Math.pow(2, 0) * 0;
  drag += q * spec.S * CL * CL / (Math.PI * 8.5) * 0.35;
  const lift = q * spec.S * CL * Math.cos(rad(S.roll));

  if (S.onGround) {
    // ground roll
    const fric = 0.018 * m * G0;
    const brake = ctl.brake * 0.42 * m * G0 + (ctl.spoiler ? 0.18 * m * G0 : 0);
    const rev = ctl.rev ? thrust * 0.55 : 0;
    const rollDrag = drag + fric + brake;
    const ax = (ctl.rev ? 0 : thrust) - rollDrag - m * G0 * Math.sin(rad(S.pitch)) * 0.35;
    S.v = Math.max(0, S.v + ax / m * dt);
    // move along runway
    const gf = fwd(S.hdg);
    S.p.x += gf.x * S.v * dt; S.p.z += gf.z * S.v * dt;
    // nose wheel steering
    const steer = ctl.yaw * lerp(34, 4.5, clamp(S.v / 60, 0, 1)) * clamp(S.v / 3, 0, 1);
    S.hdg = (S.hdg + steer * dt + 360) % 360;
    // rotation
    const canRot = clamp((S.v - 22) / 40, 0, 1);
    S.pitch += ctl.pitch * 7 * canRot * dt;
    S.pitch = clamp(S.pitch, 0, 14);
    // nose holds itself once the wing carries the weight
    const noseHold = clamp(lift / (m * G0), 0, 1);
    S.pitch -= S.pitch * 1.8 * dt * (1 - canRot * 0.5) * (1 - noseHold);
    if (S.v > spec.vR && S.pitch > 5.5 && S.agl <= 0.06) {
      S.onGround = false;
      S.vs = Math.max(0.5, S.v * Math.sin(rad(S.pitch)) * 0.85);
      S.p.y = 0.1;
    }
    if (S.v < 0.5 && ctl.thr === 0) S.v = 0;
  } else {
    // airborne
    S.v = Math.max(spec.vS * 0.35, S.v + ((ctl.rev ? 0 : thrust) - drag - m * G0 * Math.sin(rad(S.pitch))) / m * dt);
    const flapCL = spec.flapCL[ctl.flaps] || 0;
    const alphaTrim = 2.0 + flapCL * 5.73; // deg of trim alpha from flaps
    const fpa = S.pitch - alphaTrim; // flight path angle
    let vsT = S.v * Math.sin(rad(fpa));
    if (S.v < spec.vS * 0.92) vsT -= (spec.vS * 0.92 - S.v) * 1.1;
    // ground effect cushions the last few metres
    if (S.p.y < 12 && vsT < 0) vsT *= 0.55 + 0.45 * S.p.y / 12;
    S.vs += (vsT - S.vs) * Math.min(1, dt * 2.0);
    S.p.y += S.vs * dt;
    if (S.p.y <= 0) {
      // touchdown
      const fpm = -S.vs * FPM;
      if (fpm > 1300 || S.roll > 25 || S.v < spec.vS * 0.6) {
        crash('Hard impact - aircraft destroyed');
        S.p.y = 0.4; S.vs = 0; return;
      }
      S.stats.landFpm = fpm; S.stats.tdCount++;
      bus.emit('atc', { who: 'TWR', text: fpm < 250 ? `Smooth landing ${CFG.CALLSIGN}, ${Math.round(fpm)} fpm. Well done!` : `Landing ${CFG.CALLSIGN}, ${Math.round(fpm)} fpm. Vacate right at B2` });
      bus.emit('touchdown', { fpm, x: S.p.x, z: S.p.z, hdg: S.hdg, v: S.v, bank: S.roll, gear: !!ctl.gear });
      S.p.y = 0; S.vs = Math.max(S.vs, -0.2); S.onGround = true;
      S.nav.ap = false; S.nav.athr = false; S.nav.locMode = false; S.nav.appArmed = false;
      if (S.ctl.spoiler === 0) setSpoilers(true);
    }
    // pitch / roll dynamics
    const auth = clamp(S.v / spec.vR, 0.15, 1.15);
    S.pitch += ctl.pitch * 5 * auth * dt;
    // fly-by-wire: letting go holds the flight path, settles near level, and drops the nose before a stall
    // (not below 25 m, so a hands-off flare still works)
    if (!S.nav.ap && Math.abs(ctl.pitch) < 0.05 && S.p.y > 25) {
      if (S.v < spec.vS * 1.1) S.pitch -= 2.6 * dt;
      else if (Math.abs(fpa) < 1.2) S.pitch -= (S.pitch - alphaTrim) * 0.9 * dt;
    }
    S.pitch = clamp(S.pitch, -15, 15);
    S.roll += ctl.roll * 42 * auth * dt;
    if (Math.abs(ctl.roll) < 0.05) S.roll -= Math.sign(S.roll) * Math.min(Math.abs(S.roll), 9 * dt);
    S.roll = clamp(S.roll, -66, 66);
    // gusts in a storm
    if (S.turb) {
      S.roll += (Math.sin(S.t * 1.9) + Math.sin(S.t * 3.3 + 1)) * 2.4 * S.turb * dt;
      S.pitch += Math.sin(S.t * 2.6 + 2) * 0.55 * S.turb * dt;
    }
    // turn from bank
    const tr = G0 * Math.tan(rad(clamp(S.roll, -55, 55))) / Math.max(S.v, 35);
    S.hdg = (S.hdg + deg(tr) * dt + 360) % 360;
    // rudder yaw on ground contact not needed; slight air yaw
    S.hdg = (S.hdg + ctl.yaw * 6 * dt + 360) % 360;
    // wind drift
    S.p.x += (fwd(S.hdg).x * S.v + windVec.x * (S.p.y > 20 ? 0.35 : 0)) * dt;
    S.p.z += (fwd(S.hdg).z * S.v + windVec.z * (S.p.y > 20 ? 0.35 : 0)) * dt;
    // autopilot
    if (S.nav.ap) apStep(dt, spec, ctl);
  }
  // AT: hold speed (retard in flare)
  if (S.nav.athr && !S.onGround && S.nav.tgtSpd) {
    if (S.agl < 15) { S.ctl.thr = Math.max(0, S.ctl.thr - dt * 0.6); }
    else {
      // damped by the rate the speed is changing, so the levers settle instead of swinging end to end
      const accel = S.nav.lastV === undefined ? 0 : (S.v - S.nav.lastV) / Math.max(dt, 1e-3);
      S.ctl.thr = clamp(S.ctl.thr + ((S.nav.tgtSpd - S.v) * 0.15 - clamp(accel, -5, 5) * 0.6) * dt, 0, 1);
    }
  }
  S.nav.lastV = S.v;
}

function apStep(dt, spec, ctl) {
  let cmdRoll = null, cmdPitch = null;
  const n = S.nav;
  // APP: capture ILS
  const R = CFG.RWY;
  const distThr = S.p.x - R.x1;
  if (n.appArmed && distThr > 300 && distThr < 26000 && Math.abs(S.p.z) < 2600) {
    const hdgErr = Math.abs(wrap180(270 - S.hdg));
    if (hdgErr < 30) { n.locMode = true; }
  }
  if (n.locMode && distThr > -800 && distThr < 26000) {
    n.established = Math.abs(S.p.z) < 60;
    cmdRoll = clamp(S.p.z / 35, -22, 22);
    const gAlt = distThr * Math.tan(rad(3));
    const gsDev = S.p.y - gAlt;
    n.gsDevN = clamp(gsDev / 40, -1, 1);
    cmdPitch = clamp(1.0 - n.gsDevN * 8, -4, 6);
    if (S.agl < 12) cmdPitch = 3.0; // flare
  } else {
    n.established = false;
    if (S.agl < 30 && !S.onGround) {
      // short final / float: keep wings level, do not turn
      cmdRoll = clamp(S.p.z / 35, -10, 10);
      cmdPitch = 3.0;
    } else {
    // NAV: track waypoint
    const w = WAYPTS[n.wpt];
    if (w) {
      const brg = bearingTo(S.p.x, S.p.z, w.x, w.z);
      const err = wrap180(brg - S.hdg);
      cmdRoll = clamp(err * 2.4, -25, 25);
      if (distTo(S.p.x, S.p.z, w.x, w.z) < 900) { n.wpt = Math.min(n.wpt + 1, WAYPTS.length - 1); bus.emit('wpNext', null); }
    } else {
      cmdRoll = clamp(wrap180((n.tgtHdg || S.hdg) - S.hdg) * 2.4, -25, 25);
    }
    // ALT hold
    const altErr = (n.tgtAlt ?? S.p.y) - S.p.y;
    cmdPitch = clamp(altErr * 0.06, -7, 9) + 1.5;
    if (n.tgtSpd) cmdPitch += clamp((S.nav.tgtSpd - S.v) * 0.3, -2, 3);
    cmdPitch = clamp(cmdPitch, -6, 10);
    }
  }
  // roll/pitch servos
  const rollErr = cmdRoll - S.roll;
  ctl.roll = clamp(rollErr * 0.12, -0.7, 0.7);
  const pitchErr = cmdPitch - S.pitch;
  ctl.pitch = clamp(pitchErr * 0.22, -0.6, 0.6);
}

// forward stick flies forward, the throttle is the collective (hover at half)
function heliStep(dt, ctl, windVec) {
  const H = S.heli, running = S.sys.eng.running.some(Boolean);
  const ease = k => Math.min(1, dt * k);
  S.pitch = lerp(S.pitch, ctl.pitch * 9, ease(2.5));
  S.roll = lerp(S.roll, ctl.roll * 16, ease(2.5));
  if (S.onGround) {
    S.hdg = (S.hdg + (ctl.yaw + ctl.roll) * 18 * dt + 360) % 360;
    H.vf += (-ctl.pitch * 8 - H.vf) * ease(1.2); H.side = 0; S.vs = 0;
    if (running && ctl.thr > 0.56) { S.onGround = false; S.vs = 0.6; S.p.y = 0.08; }
  } else {
    if (Math.abs(ctl.pitch) > 0.05) H.vf += (-ctl.pitch * 66 - H.vf) * ease(0.45 * Math.abs(ctl.pitch));
    else H.vf *= 1 - dt * 0.035;
    // at a hover the stick slides sideways; at speed it banks into a turn
    const fast = clamp(Math.abs(H.vf) / 28, 0, 1);
    H.side += (ctl.roll * 20 * (1 - fast) - H.side) * ease(1.1);
    S.vs += ((running ? (ctl.thr - 0.5) * 18 : -11) - S.vs) * ease(1.4);
    S.hdg = (S.hdg + (ctl.yaw * 40 + ctl.roll * 17 * fast) * dt + 360) % 360;
    S.p.y = Math.max(0, S.p.y + S.vs * dt);
    if (S.p.y <= 0.02 && S.vs < 0) {
      const fpm = -S.vs * FPM;
      if (fpm > 900) { crash('Hard landing'); S.p.y = 0.4; S.vs = 0; return; }
      S.stats.landFpm = fpm; S.stats.tdCount++;
      S.p.y = 0; S.onGround = true; S.vs = 0; H.vf *= 0.3; H.side = 0;
      bus.emit('touchdown', { fpm, x: S.p.x, z: S.p.z, hdg: S.hdg, v: Math.abs(H.vf), bank: 0, gear: true });
    }
  }
  const f = fwd(S.hdg), wind = S.p.y > 20 ? 0.1 : 0;
  S.p.x += (f.x * H.vf - f.z * H.side + windVec.x * wind) * dt;
  S.p.z += (f.z * H.vf + f.x * H.side + windVec.z * wind) * dt;
  S.v = Math.hypot(H.vf, H.side);
}

function updateNav(dt) {
  const n = S.nav, w = WAYPTS[n.wpt];
  if (w) {
    n.brg = bearingTo(S.p.x, S.p.z, w.x, w.z);
    n.dist = distTo(S.p.x, S.p.z, w.x, w.z) / NM;
  }
  // ILS
  const R = CFG.RWY;
  const dThr = S.p.x - R.x1;
  if (dThr > -100 && dThr < 26000) {
    n.locDev = clamp(S.p.z / 120, -1, 1);
    const gAlt = Math.max(0, dThr * Math.tan(rad(3)));
    n.gsDev = clamp((S.p.y - gAlt) / 40, -1, 1);
    n.dme = Math.max(0, dThr) / NM;
  } else { n.locDev = 0; n.gsDev = 0; n.dme = null; }
}

export function setSpoilers(on) { S.ctl.spoiler = on ? 1 : 0; }
export function toggleSpoilers() { S.ctl.spoiler = S.ctl.spoiler ? 0 : 1; return !!S.ctl.spoiler; }
export function toggleReverse() { S.ctl.rev = !S.ctl.rev; return S.ctl.rev; }
export function setThrottle(v) { if (S.nav) S.nav.athr = false; S.ctl.thr = clamp(v, 0, 1); }

export function crash(reason) {
  S.crashed = true; S.crashT = 0;
  S.stats.landFpm = -S.vs * FPM;
  bus.emit('crash', reason);
}
