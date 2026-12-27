// FLYX Lucknow - aircraft systems: electrical, engines, fuel, doors/evac, ground ops, ATC
import * as THREE from 'three';
import { CFG, S, WAYPTS, clamp, lerp, rad, deg, wrap180, bus, fmtT, fwd } from './g.js';
import { worldApi } from './world.js';
import { CFG as _ } from './g.js';

export function initSystems(mode) {
  const spec = S.spec;
  const flying = mode === 'approach' || mode === 'cruise';
  S.sys = {
    bat: { on: false, lvl: mode === 'cold' ? 84 : 92, v: 0 },
    gpu: { on: false, avail: true, bleed: false },
    apu: { on: false, running: false, rpm: 0, seq: 0, gen: false },
    bleed: false,
    pumps: [false, false],
    eng: { running: Array(spec.eng).fill(mode === 'ready' || flying), n1: Array(spec.eng).fill(mode === 'cold' ? 0 : 19), n2: Array(spec.eng).fill(mode === 'cold' ? 0 : 60), egt: Array(spec.eng).fill(mode === 'cold' ? 18 : 420), seq: Array(spec.eng).fill(0) },
    lights: { nav: mode !== 'cold', bcn: mode !== 'cold', ldg: false, strobe: mode === 'ready', taxi: false },
    sbelt: true, pbrk: mode === 'cold', chocks: mode === 'cold', evacArmed: false,
    fuel: { kg: mode === 'cold' ? spec.fuel * 0.42 : spec.fuel },
    doors: (spec.doors || []).map(id => ({ id, open: false, slide: false })),
    pax: mode === 'cold' ? 0 : spec.pax,
    power: false, dc: 0,
  };
  if (mode === 'ready') { S.sys.bat.on = true; S.sys.pumps = [true, true]; S.ctl.thr = 0; }
  if (flying) { S.sys.bat.on = true; S.sys.pumps = [true, true]; S.sys.apu.running = true; S.sys.apu.on = true; S.nav.athr = !spec.heli; S.ctl.thr = spec.heli ? 0.5 : mode === 'cruise' ? 0.62 : 0.4; }
  S.gnd = {
    phase: flying ? 'departure' : (mode === 'ready' ? 'taxi' : 'atstand'), pushPhase: null, pushT: 0, pushFrom: null,
    fuelTruck: 'depot', refuel: false, refuelP: 0,
    bag: 'depot', bagging: false, bagP: 0,
    boarding: false, boardP: 0, bus: 'idle',
    evac: null, evacT: 0,
  };
  S.checklist = [];
  if (!flying) {
    bus.emit('atc', { who: 'ATIS', text: CFG.ATIS });
    if (mode === 'cold') bus.emit('atc', { who: 'RAMP', text: `Welcome to Lucknow CCS Intl. Stand A2. Ground power and crew available - start your systems.` });
    if (mode === 'ready') bus.emit('atc', { who: 'GND', text: `${CFG.CALLSIGN}, holding runway 27. Call when ready for departure.` });
  }
  positionGroundStuff();
}

function positionGroundStuff() {
  const w = worldApi(); if (!w) return;
  const st = CFG.STANDS[CFG.PLAYER_STAND], az = CFG.APRON_Z - 60;
  const v = w.vehicles;
  if (S.gnd.phase === 'atstand') {
    v.chocks.position.set(st, 0, az + S.spec.len * 0.30);
    v.chocks.visible = S.sys.chocks;
    v.cones.position.set(st, 0, az + S.spec.len * 0.12);
    v.gpu.position.set(st + 12, 0, az + S.spec.len * 0.24);
    v.gpu.visible = true;
    v.marsh.g.position.set(st - 8, 0, az + S.spec.len * 0.36);
    v.marsh.mode = 'waving';
  } else {
    v.chocks.visible = false; v.gpu.visible = false;
    v.marsh.mode = 'hidden'; v.marsh.g.position.set(0, 0, -100000);
  }
}

// ---------- electrical ----------
function elecPower() {
  const s = S.sys;
  return s.gpu.on || s.apu.gen || s.bat.on && s.bat.lvl > 3 || s.eng.running.some(Boolean);
}
function hasBleed() {
  const s = S.sys;
  return s.apu.running || (s.gpu.on && s.gpu.bleed) || s.eng.running.some(Boolean);
}

// ---------- engine start ----------
function startEngine(i) {
  const s = S.sys;
  if (i === 'all') { for (let k = 0; k < S.spec.eng; k++) startEngine(k); return; }
  if (i >= S.spec.eng) return;
  if (s.eng.running[i]) return;
  if (!s.bat.on && !s.gpu.on && !s.apu.gen) { bus.emit('toast', 'NO ELECTRICAL POWER - turn on Battery or GPU'); return; }
  if (!hasBleed()) { bus.emit('toast', 'NO BLEED AIR - start APU or request GPU bleed'); return; }
  if (!s.pumps.some(Boolean)) { bus.emit('toast', 'NO FUEL PRESSURE - turn on fuel pumps'); return; }
  if (s.eng.seq[i]) return;
  s.eng.seq[i] = 0.0001;
  bus.emit('atc', { who: 'SYS', text: `Engine ${i + 1} start sequence initiated` });
}

function stopEngine(i) {
  const s = S.sys;
  if (i === 'all') { for (let k = 0; k < S.spec.eng; k++) stopEngine(k); return; }
  s.eng.running[i] = false; s.eng.seq[i] = 0;
  bus.emit('atc', { who: 'SYS', text: `Engine ${i + 1} shut down` });
}

// ---------- ATC flow actions ----------
const act = {
  toggle(key) {
    const s = S.sys;
    switch (key) {
      case 'bat': s.bat.on = !s.bat.on; if (!s.bat.on && !elecPower()) bus.emit('toast', 'ELECTRICAL POWER LOST'); break;
      case 'gpu': {
        if (s.gpu.on) { s.gpu.on = false; s.gpu.bleed = false; }
        else if (S.gnd.phase === 'atstand' && !s.apu.running) { s.gpu.on = true; bus.emit('toast', 'GPU connected - 28V DC + bleed air'); }
        else bus.emit('toast', 'GPU unavailable (pushed back or APU running)');
        break;
      }
      case 'apu': {
        if (s.apu.on) { s.apu.on = false; s.apu.seq = 0; if (s.apu.running) bus.emit('atc', { who: 'SYS', text: 'APU shut down' }); }
        else {
          if (s.bat.lvl < 12 && !s.gpu.on) { bus.emit('toast', 'BATTERY TOO LOW FOR APU START'); return; }
          s.apu.on = true; s.apu.seq = 0.001;
        }
        break;
      }
      case 'pumpL': s.pumps[0] = !s.pumps[0]; break;
      case 'pumpR': s.pumps[1] = !s.pumps[1]; break;
      case 'nav': s.lights.nav = !s.lights.nav; break;
      case 'bcn': s.lights.bcn = !s.lights.bcn; break;
      case 'ldg': s.lights.ldg = !s.lights.ldg; break;
      case 'strobe': s.lights.strobe = !s.lights.strobe; break;
      case 'taxi': s.lights.taxi = !s.lights.taxi; break;
      case 'sbelt': s.sbelt = !s.sbelt; bus.emit('toast', 'Seatbelt signs ' + (s.sbelt ? 'ON' : 'OFF')); break;
      case 'pbrk': {
        if (!S.onGround && s.eng.running.some(Boolean)) { bus.emit('toast', 'Cannot set park brake in flight'); return; }
        s.pbrk = !s.pbrk; break;
      }
      case 'evac': s.evacArmed = !s.evacArmed; bus.emit('atc', { who: 'CABIN', text: s.evacArmed ? 'Evacuation slides ARMED' : 'Slides DISARMED' }); break;
    }
    bus.emit('sysChanged', null);
  },
  startEng: startEngine, stopEngine,
  door(id) {
    const s = S.sys, d = s.doors.find(x => x.id === id);
    if (!d) return;
    if (!S.onGround) { bus.emit('toast', 'Doors are locked in flight'); return; }
    if (Math.hypot(S.v, 0) > 2) { bus.emit('toast', 'Aircraft must be stationary'); return; }
    d.open = !d.open;
    const ac = S.ac;
    if (d.open) {
      const sl = ac.slides && ac.slides.find(x => x.id === d.id);
      if (sl) {
        if (s.evacArmed) { sl.deployed = true; bus.emit('atc', { who: 'CABIN', text: `Slide at ${d.id} deployed!` }); }
        else bus.emit('toast', `Door ${d.id} opened (slide unarmed)`);
      }
      if (d.id.startsWith('CARGO')) bus.emit('toast', `Cargo door ${d.id} open`);
    } else {
      const sl = ac.slides && ac.slides.find(x => x.id === d.id);
      if (sl) { sl.deployed = false; sl.t = 0; sl.mesh.visible = false; }
    }
    bus.emit('sysChanged', null);
  },
  evac() {
    const s = S.sys;
    if (!S.onGround) { bus.emit('toast', 'EVACUATION only on ground'); return; }
    s.evacArmed = true;
    for (const d of s.doors) {
      if (!d.id.startsWith('CARGO')) {
        d.open = true;
        const sl = S.ac.slides && S.ac.slides.find(x => x.id === d.id);
        if (sl) sl.deployed = true;
      }
    }
    S.gnd.evac = 'running'; S.gnd.evacT = 0;
    s.pbrk = true;
    bus.emit('atc', { who: 'CAPT', text: 'EVACUATE! EVACUATE! Passengers and crew out now!' });
    bus.emit('evacStart', null);
    bus.emit('sysChanged', null);
  },
  // ground ops
  request(what) {
    const s = S.sys, g = S.gnd, w = worldApi();
    if (!S.onGround) { bus.emit('toast', 'Not available in flight'); return; }
    if (what === 'fuel') {
      if (g.fuelTruck !== 'depot') { bus.emit('toast', 'Refueler already engaged'); return; }
      if (s.fuel.kg >= S.spec.fuel * 0.999) { bus.emit('toast', 'Tanks already full'); return; }
      g.fuelTruck = 'going'; g.refuel = false;
      const st = CFG.STANDS[CFG.PLAYER_STAND];
      w.vehicles.fuelTruck.mode = 'move';
      w.vehicles.fuelTruck.speed = 11;
      w.vehicles.fuelTruck.path = [
        { x: 850, z: 1040 }, { x: st - 26, z: 1040 }, { x: st - 26, z: CFG.APRON_Z - 40 },
      ];
      bus.emit('atc', { who: 'RAMP', text: 'Fuel truck dispatched to your stand' });
    }
    if (what === 'bag') {
      if (g.bag !== 'depot') return;
      g.bag = 'going'; g.bagging = false;
      const st = CFG.STANDS[CFG.PLAYER_STAND];
      w.vehicles.bag.mode = 'move'; w.vehicles.bag.speed = 8;
      w.vehicles.bag.path = [{ x: 400, z: 1040 }, { x: st - S.spec.len * 0.3, z: 1040 }, { x: st - S.spec.len * 0.3, z: CFG.APRON_Z - 15 }];
      bus.emit('atc', { who: 'RAMP', text: 'Baggage crew heading to aft cargo hold' });
    }
    if (what === 'board') {
      if (g.boarding) { bus.emit('toast', 'Boarding already in progress'); return; }
      if (s.pax >= S.spec.pax) { bus.emit('toast', 'All passengers already on board'); return; }
      const doorsClosed = s.doors.filter(d => d.id === '1L').every(d => !d.open);
      if (!doorsClosed) { bus.emit('toast', 'Close door 1L before boarding'); return; }
      g.boarding = true; g.boardP = s.pax / S.spec.pax;
      bus.emit('atc', { who: 'GATE', text: `Boarding ${S.spec.pax} passengers via jet bridge` });
    }
    if (what === 'chocks') {
      if (g.phase !== 'atstand') { bus.emit('toast', 'Only at stand'); return; }
      s.chocks = !s.chocks;
      positionGroundStuff();
      bus.emit('toast', 'Chocks ' + (s.chocks ? 'PLACED' : 'REMOVED by ground crew'));
    }
    if (what === 'gpu') { act.toggle('gpu'); }
  },
  pushback() {
    const s = S.sys, g = S.gnd;
    if (g.phase !== 'atstand' || g.pushPhase) { bus.emit('toast', 'Pushback not available now'); return; }
    if (s.chocks) { bus.emit('toast', 'Ground crew must remove chocks first (GND > CHOCKS)'); return; }
    if (!s.doors.every(d => !d.open)) { bus.emit('toast', 'Close all doors before pushback'); return; }
    if (s.pax < S.spec.pax) { bus.emit('toast', 'Boarding not complete'); return; }
    if (!s.pbrk) { bus.emit('toast', 'Set parking brake for pushback'); return; }
    g.pushPhase = 'tug-in'; g.pushT = 0;
    s.gpu.on = false;
    bus.emit('atc', { who: 'GND', text: `${CFG.CALLSIGN}, pushback approved, face east. Good flight!` });
  },
  taxi() {
    const g = S.gnd, s = S.sys;
    if (g.phase !== 'pushed') { bus.emit('toast', g.phase === 'atstand' ? 'You still need pushback first' : 'Taxi clearance already given'); return; }
    g.phase = 'taxi';
    bus.emit('atc', { who: 'GND', text: `${CFG.CALLSIGN}, taxi to holding point runway 27 via A and B4` });
  },
  takeoff() {
    const g = S.gnd, s = S.sys;
    if (g.phase !== 'taxi' && g.phase !== 'pushed' && g.phase !== 'approach') { bus.emit('toast', 'Request taxi first'); return; }
    const onRwy = Math.abs(S.p.z) < 40 && S.p.x > CFG.RWY.x0 - 60 && S.p.x < CFG.RWY.x1 + 60;
    if (!onRwy && g.phase !== 'approach' && g.phase !== 'ready') { bus.emit('toast', 'You are not on the runway'); return; }
    if (s.chocks) { bus.emit('toast', 'Chocks still in place'); return; }
    if (s.pbrk) { bus.emit('toast', 'Release parking brake'); return; }
    if (S.ctl.flaps === 0 && !S.spec.heli) bus.emit('toast', 'Caution: no takeoff flaps');
    g.phase = 'departure';
    bus.emit('atc', { who: 'TWR', text: `${CFG.CALLSIGN}, wind 260/8, runway 27, cleared for takeoff. Traffic on final is 15 NM out.` });
  },
  approach() {
    const n = S.nav;
    if (S.onGround) { bus.emit('toast', 'Not on ground'); return; }
    n.appArmed = true;
    n.locMode = false;
    bus.emit('atc', { who: 'APP', text: `${CFG.CALLSIGN}, cleared ILS approach runway 27, report established` });
  },
  land() {
    bus.emit('atc', { who: 'TWR', text: `${CFG.CALLSIGN}, runway 27, cleared to land. Wind 260/8.` });
  },
  parked() {
    const g = S.gnd, s = S.sys;
    if (g.phase !== 'inbound' && g.phase !== 'landed') { bus.emit('toast', 'Taxi to stand A2 first'); return; }
    const st = CFG.STANDS[CFG.PLAYER_STAND], az = CFG.APRON_Z - 60;
    if (Math.hypot(S.p.x - st, S.p.z - az) > 25 || Math.abs(wrap180(S.hdg - 180)) > 15) {
      if (Math.hypot(S.p.x - st, S.p.z - az) > 25) { bus.emit('toast', 'Park nose-in on stand A2 first'); return; }
    }
    g.phase = 'atstand'; g.pushPhase = null;
    s.chocks = true; s.pbrk = true;
    positionGroundStuff();
    bus.emit('atc', { who: 'RAMP', text: 'On blocks. Chocks in, ground power available. Flight complete!' });
    bus.emit('flightComplete', {
      time: S.t - S.stats.t0, dist: S.stats.dist, maxAlt: S.stats.maxAlt,
      maxSpd: S.stats.maxSpd, landFpm: S.stats.landFpm,
    });
  },
};

export function sysAct() { return act; }

// ---------- per-frame ----------
export function updateSystems(dt) {
  const s = S.sys; if (!s) return;
  const g = S.gnd, w = worldApi();

  // battery & power
  s.power = elecPower();
  s.bat.v = s.bat.on ? (s.power && (s.gpu.on || s.apu.gen || s.eng.running.some(Boolean)) ? 28.4 : clamp(26.5 - (100 - s.bat.lvl) * 0.05, 22, 26.5)) : 0;
  const loads = s.power && (s.lights.nav || s.lights.bcn || s.lights.ldg || s.lights.strobe || s.lights.taxi);
  if (s.bat.on && !s.gpu.on && !s.apu.gen && !s.eng.running.some(Boolean)) {
    s.bat.lvl -= (0.14 + (loads ? 0.12 : 0)) * dt;
    if (s.bat.lvl <= 0) { s.bat.lvl = 0; bus.emit('toast', 'BATTERY DEPLETED - all electrical systems down'); }
  }
  if (s.eng.running.some(Boolean) || s.apu.gen) s.bat.lvl = Math.min(100, s.bat.lvl + dt * 0.8);

  // APU sequence
  if (s.apu.on && !s.apu.running) {
    s.apu.seq += dt / 9;
    s.apu.rpm = Math.min(100, s.apu.seq * 100);
    if (s.bat.on && !s.gpu.on) s.bat.lvl -= dt * 0.9;
    if (s.apu.seq >= 1) { s.apu.running = true; s.apu.gen = true; bus.emit('atc', { who: 'SYS', text: 'APU running - generator and bleed air available' }); }
  } else if (s.apu.on && s.apu.running) s.apu.rpm = 100;
  else { s.apu.rpm = Math.max(0, s.apu.rpm - dt * 30); if (s.apu.rpm === 0) { s.apu.running = false; s.apu.gen = false; } }

  // engine start sequences
  for (let i = 0; i < S.spec.eng; i++) {
    const sq = s.eng.seq[i];
    if (sq > 0 && !s.eng.running[i]) {
      s.eng.seq[i] += dt / 16;
      const p = s.eng.seq[i];
      s.eng.n2[i] = p < 0.45 ? lerp(0, 26, p / 0.45) : lerp(26, 60, (p - 0.45) / 0.55);
      s.eng.n1[i] = p < 0.45 ? lerp(0, 6, p / 0.45) : lerp(6, 19, (p - 0.45) / 0.55);
      s.eng.egt[i] = p < 0.45 ? lerp(18, 520, p / 0.45) : lerp(520, 400, (p - 0.45) / 0.55);
      if (p >= 1) {
        s.eng.running[i] = true; s.eng.seq[i] = 0;
        bus.emit('atc', { who: 'SYS', text: `Engine ${i + 1} started - parameters normal` });
      }
    } else if (s.eng.running[i]) {
      s.eng.egt[i] = lerp(s.eng.egt[i], 360 + S.ctl.thr * 380, Math.min(1, dt));
    } else if (s.eng.seq[i] === 0) {
      s.eng.n2[i] = Math.max(0, s.eng.n2[i] - dt * 12);
      s.eng.n1[i] = Math.max(0, s.eng.n1[i] - dt * 12);
      s.eng.egt[i] = Math.max(18, s.eng.egt[i] - dt * 40);
    }
  }

  // fuel burn
  const burning = s.eng.running.filter(Boolean).length;
  if (burning && !S.crashed) {
    const thr = Math.max(...s.eng.n1.slice(0, S.spec.eng)) / 100;
    s.fuel.kg = Math.max(0, s.fuel.kg - burning * S.spec.flow * (0.25 + thr * thr * 1.1) * dt);
    if (s.fuel.kg <= 0) {
      for (let i = 0; i < S.spec.eng; i++) stopEngine(i);
      bus.emit('atc', { who: 'CAPT', text: 'FUEL EXHAUSTED - engines flamed out!' });
    }
  }

  // doors -> slides retract if closed & unarmed... handled in act.door

  // evacuation progress
  if (g.evac === 'running') {
    g.evacT += dt;
    s.pax = Math.max(0, s.pax - dt * (S.spec.pax / 30));
    if (g.evacT > 32) { g.evac = 'done'; bus.emit('atc', { who: 'CABIN', text: 'EVACUATION COMPLETE. All souls accounted for.' }); }
  }

  // pushback animation
  if (g.pushPhase) {
    const st = CFG.STANDS[CFG.PLAYER_STAND], az = CFG.APRON_Z - 60;
    const v = w.vehicles;
    if (g.pushPhase === 'tug-in') {
      const nx = st, nz = az + S.spec.len * 0.42;
      v.tug.g.position.lerp(new THREE.Vector3(nx, 0, nz), Math.min(1, dt * 0.8));
      if (v.tug.g.position.distanceTo(new THREE.Vector3(nx, 0, nz)) < 1.5) {
        g.pushPhase = 'push'; g.pushT = 0;
        v.marsh.mode = 'waving';
        bus.emit('toast', 'Ground crew pushing back - stand by');
      }
    } else if (g.pushPhase === 'push') {
      g.pushT += dt;
      if (g.pushT < 18) {
        const f = fwd(S.hdg);
        S.p.x -= f.x * 2.4 * dt; S.p.z -= f.z * 2.4 * dt;
      } else if (g.pushT < 32) {
        S.hdg = (S.hdg - (90 / 14) * dt + 360) % 360;
        const f = fwd(S.hdg);
        S.p.x -= f.x * 0.4 * dt; S.p.z -= f.z * 0.4 * dt;
      } else {
        g.pushPhase = 'done';
        g.phase = 'pushed';
        v.tug.g.position.set(0, 0, -100000);
        v.marsh.mode = 'hidden';
        v.marsh.g.position.set(0, 0, -100000);
        v.gpu.visible = false;
        s.gpu.avail = false;
        bus.emit('atc', { who: 'GND', text: 'Pushback complete. Set parking brake OFF when ready and request taxi.' });
      }
    }
  }

  // ground vehicles state
  const ft = w.vehicles.fuelTruck;
  if (g.fuelTruck === 'going' && ft.mode === 'done') { g.fuelTruck = 'pumping'; ft.mode = 'idle'; }
  if (g.fuelTruck === 'pumping') {
    g.refuel = true;
    g.refuelP = clamp(1 - (S.spec.fuel - s.fuel.kg) / (S.spec.fuel * 0.58), 0, 1);
    s.fuel.kg = Math.min(S.spec.fuel, s.fuel.kg + S.spec.fuel * 0.58 * dt / 60);
    if (s.fuel.kg >= S.spec.fuel * 0.999) {
      s.fuel.kg = S.spec.fuel; g.refuel = false;
      g.fuelTruck = 'leave';
      ft.mode = 'move'; ft.speed = 11;
      ft.path = [{ x: 850, z: 1040 }, { x: CFG.FUEL_DEPOT.x, z: CFG.FUEL_DEPOT.z }];
      bus.emit('atc', { who: 'RAMP', text: 'Refuelling complete. Tanks full.' });
    }
  }
  if (g.fuelTruck === 'leave' && ft.mode === 'done') { g.fuelTruck = 'depot'; }

  const bg = w.vehicles.bag;
  if (g.bag === 'going' && bg.mode === 'done') { g.bag = 'loading'; bg.mode = 'idle'; }
  if (g.bag === 'loading') {
    g.bagP = Math.min(1, g.bagP + dt / 22);
    if (g.bagP >= 1) {
      g.bag = 'leave'; bus.emit('atc', { who: 'RAMP', text: 'Baggage loaded and doors secured' });
      bg.mode = 'move'; bg.speed = 8;
      bg.path = [{ x: 400, z: 1040 }, { x: 0, z: -100000 }];
    }
  }
  if (g.bag === 'leave' && bg.mode === 'done') { g.bag = 'depot'; }

  // boarding
  if (g.boarding) {
    g.boardP = Math.min(1, g.boardP + dt / 25);
    s.pax = Math.round(g.boardP * S.spec.pax);
    if (g.boardP >= 1) { g.boarding = false; bus.emit('atc', { who: 'GATE', text: 'Boarding complete - doors closed, bridge retracted' }); }
  }

  // auto taxi-in detection: after landing near stand? phase transitions
  if (g.phase === 'departure' && !S.onGround) g.phase = 'enroute';
  if ((g.phase === 'enroute' || (g.phase === 'taxi' && S.stats.tdCount > 0)) && S.onGround && S.v < 1 && S.p.y === 0) g.phase = 'landed';
  if (g.phase === 'landed') {
    const st = CFG.STANDS[CFG.PLAYER_STAND], az = CFG.APRON_Z - 60;
    if (Math.hypot(S.p.x - st, S.p.z - az) < 22 && Math.abs(wrap180(S.hdg - 180)) < 12) {
      act.parked();
    }
  }
  if (g.phase === 'approach') { g.phase = 'departure'; }

  // checklist compute
  computeChecklist();
}

function computeChecklist() {
  const s = S.sys, g = S.gnd;
  if (!s) return;
  const items = [
    ['Electrical power available', s.bat.on || s.gpu.on || s.apu.gen],
    ['APU running or engines on', s.apu.running || s.eng.running.some(Boolean)],
    ['Fuel pumps ON', s.pumps.some(Boolean)],
    ['Beacon light ON', s.lights.bcn],
    ['Engines started', s.eng.running.some(Boolean)],
    ['Boarding complete', s.pax >= S.spec.pax],
    ['Doors closed', s.doors.every(d => !d.open)],
    ['Chocks removed', !s.chocks],
    ['Park brake released', !s.pbrk],
    ['Flaps set for takeoff', S.spec.heli || S.ctl.flaps >= 1],
    ['Landing + strobe lights ON', s.lights.ldg && s.lights.strobe],
  ];
  S.checklist = items;
}

// warnings each frame
export function warnings() {
  const s = S.sys; if (!s) return [];
  const w = [];
  if (s.bat.on && s.bat.lvl < 20 && !s.eng.running.some(Boolean)) w.push(['WARN', 'BATTERY LOW']);
  if (s.bat.lvl <= 0) w.push(['WARN', 'ELEC POWER LOST']);
  if (S.stall) w.push(['WARN', 'STALL']);
  if (S.overspeed) w.push(['CAUT', 'OVERSPEED']);
  if (!S.onGround && S.agl < 250 && S.vs < -4 && !S.ctl.gear && !S.spec.heli) w.push(['WARN', 'TOO LOW - GEAR']);
  if (s.doors.some(d => d.open) && !S.onGround) w.push(['WARN', 'DOOR OPEN']);
  if (s.fuel.kg < S.spec.fuel * 0.08) w.push(['CAUT', 'FUEL LOW']);
  if (s.pbrk && S.onGround && S.v > 2) w.push(['CAUT', 'PARK BRAKE']);
  if (s.chocks && S.ctl.thr > 0.1) w.push(['CAUT', 'CHOCKS IN']);
  return w;
}
