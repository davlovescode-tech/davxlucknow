// FLYX Lucknow - UI: menu, HUD, ATC, instruments (PFD/ND/ECAM), systems panel, map, touch
import { getSkyMode, setSkyMode } from './live.js';
import * as THREE from 'three';
import { CFG, S, DATA, WAYPTS, clamp, lerp, wrap180, rad, deg, KTS, FT, FPM, NM, bus, fmtT } from './g.js';
import { AC_SPECS } from './aircraft.js';
import { sysAct } from './systems.js';
import { setFlapsStep, toggleGear, toggleAP, toggleATHR, toggleSpoilers, toggleReverse, setThrottle, setSpoilers } from './flight.js';
import { initAudio, setMuted, click, chime } from './audio.js';

let el = {}, mapOpen = false, mapZoom = 8, mapCX = 0, mapCZ = 0, panelOpen = false, tab = 'sys';
let instT = 0, sysT = 0, onCrash = null, onMenu = null, onRestart = null, onExit = null;

const $ = q => document.querySelector(q);
function h(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

export function uiInit(cb) {
  onMenu = cb;
  buildMenu();
  buildFlightUI();
  bus.on('atc', d => atcMsg(d.who, d.text));
  bus.on('toast', t => toast(t));
  bus.on('sysChanged', () => refreshSysButtons());
  bus.on('wpNext', () => toast('Next waypoint: ' + WAYPTS[S.nav.wpt].n));
  bus.on('crash', r => showCrash(r));
  bus.on('flightComplete', st => showComplete(st));
  document.addEventListener('keydown', e => { if (e.key === 'm' || e.key === 'M') toggleMap(); });
}

// ================= MENU =================
function buildMenu() {
  const m = h(`<div id="menu">
    <div class="mTitle">FLYX <span>LUCKNOW</span></div>
    <div class="mSub">Real Flight Experience - Chaudhary Charan Singh Intl (VILK / LKO) to the heart of Lucknow</div>
    <div class="acList"></div>
    <div class="mRow">
      <div class="mCol"><div class="lbl">START STATE</div>
        <div class="seg" id="segMode">
          <button data-v="cruise" class="on">IN FLIGHT</button>
          <button data-v="cold">COLD &amp; DARK</button>
          <button data-v="ready">LINED UP RWY 27</button>
          <button data-v="approach">ON ILS APPROACH</button>
        </div></div>
      <div class="mCol"><div class="lbl">SKY</div>
        <div class="seg" id="segSky">
          <button data-v="photo">BRIGHT DAY</button>
          <button data-v="live">LIVE LUCKNOW</button>
        </div></div>
      <div class="mCol"><div class="lbl">GRAPHICS</div>
        <div class="seg" id="segQ">
          <button data-v="low">LOW</button>
          <button data-v="med">MEDIUM</button>
          <button data-v="high" class="on">HIGH</button>
        </div></div>
    </div>
    <button id="startBtn">START FLIGHT</button>
    <div class="mFoot">
      <button id="helpBtn" class="mini">CONTROLS / HELP</button>
      <div>by <b>Daviccino</b> &middot; Instagram: <b>chocosdealer</b></div>
    </div>
  </div>`);
  document.body.appendChild(m);
  el.menu = m;
  let sel = 'a320';
  const list = m.querySelector('.acList');
  const icons = {
    a320: 'M2 12 L14 12 L20 4 L22 5 L18 12 L28 12 L30 14 L28 16 L18 16 L22 23 L20 24 L14 16 L2 16 Z',
    a380: 'M2 11 L12 11 L17 2 L20 3 L16 11 L30 11 L32 13 L30 15 L16 15 L20 23 L17 24 L12 15 L2 15 Z M8 7 L12 7 L14 9 L8 9 Z M8 17 L14 17 L12 19 L8 19 Z',
    g650: 'M2 12 L16 12 L22 5 L24 6 L20 12 L28 12 L29 14 L28 16 L20 16 L24 22 L22 23 L16 16 L2 16 Z',
    b2: 'M16 4 L30 14 L24 14 L26 17 L20 17 L22 19 L16 19 L10 19 L12 17 L6 17 L8 14 L2 14 Z',
    dhruv: 'M14 3 L18 3 M16 3 L16 9 M10 10 L22 10 L26 14 L22 14 L20 18 L12 18 L10 14 L6 13 Z M20 15 L26 15 L26 13 L30 13 L30 15 L28 15 L28 17 L24 17',
  };
  AC_SPECS.forEach(sp => {
    const c = h(`<div class="acCard ${sp.id === 'a320' ? 'sel' : ''}" data-id="${sp.id}">
      <svg viewBox="0 0 32 28" class="acIco"><path d="${icons[sp.id]}" fill="currentColor"/></svg>
      <div class="acName">${sp.name}</div>
      <div class="acSub">${sp.sub}</div>
      <div class="acStats">
        <span>${sp.cat}</span><span>MTOW ${(sp.mass / 1000).toFixed(0)}t</span><span>Vr ${Math.round(sp.vR * KTS)}kt</span><span>PAX ${sp.pax}</span>
      </div></div>`);
    c.onclick = () => { list.querySelectorAll('.acCard').forEach(x => x.classList.remove('sel')); c.classList.add('sel'); sel = sp.id; click(); };
    list.appendChild(c);
  });
  m.querySelector(`#segSky [data-v="${getSkyMode()}"]`).classList.add('on');
  m.querySelectorAll('.seg button').forEach(b => b.onclick = () => {
    b.parentElement.querySelectorAll('button').forEach(x => x.classList.remove('on'));
    b.classList.add('on'); click();
  });
  m.querySelector('#startBtn').onclick = () => {
    const mode = m.querySelector('#segMode .on').dataset.v;
    const q = m.querySelector('#segQ .on').dataset.v;
    S.quality = q;
    setSkyMode(m.querySelector('#segSky .on').dataset.v);
    m.style.display = 'none';
    onMenu(sel, mode, q);
    initAudio();
    chime();
  };
  m.querySelector('#helpBtn').onclick = () => { el.help.style.display = 'flex'; };
}

function buildFlightUI() {
  // HUD strip
  el.hud = h(`<div id="hud">
    <div class="hItem"><span class="hLbl">IAS</span><span id="hSpd">0</span><span class="hUnit">kt</span></div>
    <div class="hItem"><span class="hLbl">ALT</span><span id="hAlt">0</span><span class="hUnit">ft</span></div>
    <div class="hItem"><span class="hLbl">VS</span><span id="hVs">0</span><span class="hUnit">fpm</span></div>
    <div class="hItem"><span class="hLbl">HDG</span><span id="hHdg">000</span><span class="hUnit">&deg;</span></div>
    <div class="hItem"><span class="hLbl">AGL</span><span id="hAgl">0</span><span class="hUnit">ft</span></div>
    <div id="hAp">AP</div><div id="hAt">AT</div>
  </div>`);
  document.body.appendChild(el.hud);
  // warnings
  el.warn = h('<div id="warnStrip"></div>');
  document.body.appendChild(el.warn);
  // ATC
  el.atc = h('<div id="atcBox"></div>');
  document.body.appendChild(el.atc);
  el.toasts = h('<div id="toasts"></div>');
  document.body.appendChild(el.toasts);
  // dock
  el.dock = h(`<div id="dock">
    <div class="thrWrap"><div class="lbl">THR</div><input type="range" id="thrS" min="0" max="100" value="0"/><div id="thrV">0%</div></div>
    <div class="dockBtns">
      <button id="dFlap" class="dbtn">FLAP <b id="flapV">0</b></button>
      <button id="dGear" class="dbtn">GEAR <b id="gearV">DN</b></button>
      <button id="dSpoil" class="dbtn">SPLR</button>
      <button id="dRev" class="dbtn">REV</button>
      <button id="dBrake" class="dbtn">BRK</button>
      <button id="dAP" class="dbtn">AP</button>
      <button id="dAT" class="dbtn">A/THR</button>
      <button id="dCam" class="dbtn">CAM</button>
      <button id="dMap" class="dbtn">MAP</button>
      <button id="dCock" class="dbtn">PANEL</button>
      <button id="dPause" class="dbtn">MENU</button>
    </div>
  </div>`);
  document.body.appendChild(el.dock);
  el.dock.style.display = 'none';
  bindDock();
  // systems side panel
  el.panel = h(`<div id="sysPanel"><div class="tabs">
      <button data-t="sys" class="on">SYSTEMS</button><button data-t="gnd">GROUND</button>
      <button data-t="door">DOORS</button><button data-t="ckl">CHECKLIST</button></div>
    <div class="pBody" id="pBody"></div></div>`);
  document.body.appendChild(el.panel);
  el.panel.style.display = 'none';
  el.panel.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    el.panel.querySelectorAll('.tabs button').forEach(x => x.classList.remove('on'));
    b.classList.add('on'); tab = b.dataset.t; renderTab(); click();
  });
  // desktop instruments
  el.inst = h(`<div id="instWrap">
    <canvas id="pfdC" width="300" height="300"></canvas>
    <canvas id="ndC" width="300" height="300"></canvas>
    <button id="instHide">HIDE</button></div>`);
  document.body.appendChild(el.inst);
  el.inst.style.display = 'none';
  el.inst.querySelector('#instHide').onclick = () => { el.inst.style.display = 'none'; el.dock.querySelector('#dCock').classList.remove('on'); };
  // map overlay
  el.map = h(`<div id="mapWrap"><canvas id="mapC"></canvas>
    <div class="mapBar"><span>LUCKNOW CHART - real city layout</span>
    <span id="mapScale">1px = 8m</span>
    <button id="mapCls">CLOSE (M)</button></div></div>`);
  document.body.appendChild(el.map);
  el.map.style.display = 'none';
  el.map.querySelector('#mapCls').onclick = toggleMap;
  el.map.addEventListener('wheel', e => {
    e.preventDefault();
    mapZoom = clamp(mapZoom * (e.deltaY > 0 ? 1.25 : 0.8), 1.5, 60);
  }, { passive: false });
  let dragging = false, lx = 0, ly = 0;
  el.map.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; });
  window.addEventListener('pointermove', e => {
    if (!dragging || !mapOpen) return;
    mapCX -= (e.clientX - lx) * mapZoom; mapCZ -= (e.clientY - ly) * mapZoom;
    lx = e.clientX; ly = e.clientY;
  });
  window.addEventListener('pointerup', () => dragging = false);
  // pause menu
  el.pause = h(`<div id="pauseWrap"><div class="pCard">
    <div class="pT">PAUSED</div>
    <div id="pStats" class="pStats"></div>
    <button id="pResume">RESUME</button>
    <button id="pRestart">RESTART FLIGHT</button>
    <button id="pExit">EXIT TO HANGAR</button>
    <div class="pFoot">FLYX LUCKNOW by Daviccino - Instagram: chocosdealer</div>
  </div></div>`);
  document.body.appendChild(el.pause);
  el.pause.style.display = 'none';
  el.pause.querySelector('#pResume').onclick = () => { S.paused = false; el.pause.style.display = 'none'; };
  el.pause.querySelector('#pRestart').onclick = () => { el.pause.style.display = 'none'; onRestart && onRestart(); };
  el.pause.querySelector('#pExit').onclick = () => { el.pause.style.display = 'none'; onExit && onExit(); };
  // crash overlay
  el.crash = h(`<div id="crashWrap"><div class="cCard">
    <div class="cT">AIRCRAFT DESTROYED</div>
    <div id="cReason" class="cR"></div>
    <button id="cReset">RESET FLIGHT</button>
    <button id="cExit">BACK TO HANGAR</button></div></div>`);
  document.body.appendChild(el.crash);
  el.crash.style.display = 'none';
  el.crash.querySelector('#cReset').onclick = () => { el.crash.style.display = 'none'; onRestart && onRestart(); };
  el.crash.querySelector('#cExit').onclick = () => { el.crash.style.display = 'none'; onExit && onExit(); };
  // complete overlay
  el.done = h(`<div id="doneWrap"><div class="cCard">
    <div class="cT good">FLIGHT COMPLETE</div>
    <div id="dStats" class="pStats"></div>
    <button id="dAgain">FLY AGAIN</button>
    <button id="dExit">BACK TO HANGAR</button></div></div>`);
  document.body.appendChild(el.done);
  el.done.style.display = 'none';
  el.done.querySelector('#dAgain').onclick = () => { el.done.style.display = 'none'; onRestart && onRestart(); };
  el.done.querySelector('#dExit').onclick = () => { el.done.style.display = 'none'; onExit && onExit(); };
  // help
  el.help = h(`<div id="helpWrap"><div class="cCard help">
    <div class="cT">CONTROLS</div>
    <div class="hGrid">
      <div><b>Keyboard</b><br>Arrows / W-S: pitch &amp; roll<br>A-D: rudder (steer)<br>Shift/Ctrl or +/-. : throttle<br>F / Shift+F: flaps &middot; G: gear<br>Space: spoilers &middot; B: brakes<br>R: reverse &middot; V: camera &middot; C: cockpit<br>M: chart &middot; P: pause</div>
      <div><b>Touch</b><br>Left stick: pitch &amp; roll<br>L/R pedals: steering<br>Right slider: throttle<br>Buttons: flaps gear brakes cam</div>
      <div><b>Ground ops (SYSTEMS/GROUND tabs)</b><br>GPU, APU, battery, engine starts,<br>refuel, baggage, boarding,<br>pushback, doors &amp; EVACUATION.</div>
    </div>
    <button id="helpCls">CLOSE</button></div></div>`);
  document.body.appendChild(el.help);
  el.help.style.display = 'none';
  el.help.querySelector('#helpCls').onclick = () => el.help.style.display = 'none';
  // touch UI
  buildTouch();
  onExit = () => showMenuAgain();
}

function showMenuAgain() {
  S.mode = 'menu'; S.paused = false;
  el.menu.style.display = 'flex';
  el.hud.style.display = el.dock.style.display = el.atc.style.display = 'none';
  el.panel.style.display = el.inst.style.display = 'none';
  hideTouch();
}

function bindDock() {
  const q = s => el.dock.querySelector(s);
  q('#thrS').addEventListener('input', e => { setThrottle(e.target.value / 100); });
  q('#dFlap').onclick = () => { const v = setFlapsStep(1); click(); };
  q('#dFlap').oncontextmenu = e => { e.preventDefault(); setFlapsStep(-1); };
  q('#dGear').onclick = () => { const dn = toggleGear(); click(); };
  q('#dSpoil').onclick = () => { const on = toggleSpoilers(); q('#dSpoil').classList.toggle('on', on); click(); };
  q('#dRev').onclick = () => { const on = toggleReverse(); q('#dRev').classList.toggle('on', on); click(); };
  q('#dBrake').onclick = () => { S.touch.brake = S.touch.brake ? 0 : 1; q('#dBrake').classList.toggle('on', !!S.touch.brake); };
  q('#dAP').onclick = () => { const on = toggleAP(); q('#dAP').classList.toggle('on', on); click(); };
  q('#dAT').onclick = () => { const on = toggleATHR(); q('#dAT').classList.toggle('on', on); click(); };
  q('#dCam').onclick = () => cycleCam();
  q('#dMap').onclick = () => toggleMap();
  q('#dCock').onclick = () => {
    panelOpen = !panelOpen;
    el.panel.style.display = panelOpen ? 'flex' : 'none';
    q('#dCock').classList.toggle('on', panelOpen);
    renderTab(); click();
  };
  q('#dPause').onclick = () => { S.paused = true; el.pause.style.display = 'flex'; refreshStats(); };
}

function buildTouch() {
  if (!('ontouchstart' in window) && innerWidth > 900) { el.touch = null; return; }
  el.touch = h(`<div id="touchUI">
    <div id="stickL"><div id="stickKnob"></div></div>
    <div id="rudL" class="tBtn small">RUD<br>L</div>
    <div id="rudR" class="tBtn small">RUD<br>R</div>
    <div id="thrT"><div id="thrKnob"></div></div>
    <div id="tBtns">
      <div id="tFlap" class="tBtn">FLAP</div>
      <div id="tGear" class="tBtn">GEAR</div>
      <div id="tBrk" class="tBtn">BRK</div>
      <div id="tSpoil" class="tBtn">SPL</div>
      <div id="tCam" class="tBtn">CAM</div>
      <div id="tMap" class="tBtn">MAP</div>
      <div id="tSys" class="tBtn">SYS</div>
    </div></div>`);
  document.body.appendChild(el.touch);
  el.touch.style.display = 'none';
  const stick = el.touch.querySelector('#stickL'), knob = el.touch.querySelector('#stickKnob');
  let sid = null, sc = { x: 0, y: 0 };
  stick.addEventListener('pointerdown', e => { sid = e.pointerId; const r = stick.getBoundingClientRect(); sc = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; stick.setPointerCapture(sid); });
  stick.addEventListener('pointermove', e => {
    if (e.pointerId !== sid) return;
    const R = stick.getBoundingClientRect().width / 2;
    let dx = e.clientX - sc.x, dy = e.clientY - sc.y;
    const d = Math.hypot(dx, dy); if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    S.touch.roll = dx / R; S.touch.pitch = dy / R;
  });
  const up = e => {
    if (e.pointerId !== sid) return;
    sid = null; knob.style.transform = 'translate(0,0)';
    S.touch.roll = 0; S.touch.pitch = 0;
  };
  stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
  // rudder hold buttons
  const hold = (id, on, off) => {
    const b = el.touch.querySelector(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); on(); });
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
  };
  hold('#rudL', () => S.touch.yaw = 1, () => S.touch.yaw = 0);
  hold('#rudR', () => S.touch.yaw = -1, () => S.touch.yaw = 0);
  hold('#tBrk', () => { S.touch.brake = 1; el.touch.querySelector('#tBrk').classList.add('on'); },
    () => { S.touch.brake = 0; el.touch.querySelector('#tBrk').classList.remove('on'); });
  // throttle slider
  const tt = el.touch.querySelector('#thrT'), tk = el.touch.querySelector('#thrKnob');
  let tid = null;
  const setT = (clientY) => {
    const r = tt.getBoundingClientRect();
    const v = clamp(1 - (clientY - r.top) / r.height, 0, 1);
    setThrottle(v);
    tk.style.bottom = (v * (r.height - 30)) + 'px';
  };
  tt.addEventListener('pointerdown', e => { tid = e.pointerId; tt.setPointerCapture(tid); setT(e.clientY); });
  tt.addEventListener('pointermove', e => { if (e.pointerId === tid) setT(e.clientY); });
  tt.addEventListener('pointerup', () => tid = null);
  el.touch.querySelector('#tFlap').onclick = () => { setFlapsStep(1); click(); };
  el.touch.querySelector('#tGear').onclick = () => { toggleGear(); click(); };
  el.touch.querySelector('#tSpoil').onclick = () => { toggleSpoilers(); el.touch.querySelector('#tSpoil').classList.toggle('on'); };
  el.touch.querySelector('#tCam').onclick = () => cycleCam();
  el.touch.querySelector('#tMap').onclick = () => toggleMap();
  el.touch.querySelector('#tSys').onclick = () => {
    panelOpen = !panelOpen;
    el.panel.style.display = panelOpen ? 'flex' : 'none';
    el.touch.querySelector('#tSys').classList.toggle('on', panelOpen);
    renderTab();
  };
}
export function hideTouch() { if (el.touch) el.touch.style.display = 'none'; }
export function showTouch() { if (el.touch) el.touch.style.display = 'flex'; }

function cycleCam() {
  const views = ['chase', 'cockpit', 'wing', 'tower', 'free'];
  S.view = views[(views.indexOf(S.view) + 1) % views.length];
  click();
}

export function toggleMap() {
  if (S.mode !== 'fly') return;
  mapOpen = !mapOpen;
  el.map.style.display = mapOpen ? 'flex' : 'none';
  if (mapOpen) { mapCX = S.p.x; mapCZ = S.p.z; drawMap(); }
}

// ================= SYSTEMS PANEL =================
function renderTab() {
  const b = el.panel.querySelector('#pBody');
  const s = S.sys; if (!s) { b.innerHTML = ''; return; }
  if (tab === 'sys') {
    b.innerHTML = `
    <div class="grid3">
      <button data-k="bat" class="sbtn ${s.bat.on ? 'on' : ''}">BATTERY<br><small>${Math.round(s.bat.lvl)}% ${s.bat.v ? s.bat.v.toFixed(1) + 'V' : ''}</small></button>
      <button data-k="gpu" class="sbtn ${s.gpu.on ? 'on' : ''}">GPU<br><small>${s.gpu.on ? 'CONNECTED' : 'press at stand'}</small></button>
      <button data-k="apu" class="sbtn ${s.apu.on ? 'on' : ''}">APU<br><small>${s.apu.running ? 'RUNNING' : s.apu.on ? 'STARTING ' + Math.round(s.apu.rpm) + '%' : 'OFF'}</small></button>
      <button data-k="pumpL" class="sbtn ${s.pumps[0] ? 'on' : ''}">FUEL PUMP L</button>
      <button data-k="pumpR" class="sbtn ${s.pumps[1] ? 'on' : ''}">FUEL PUMP R</button>
      <button data-k="sbelt" class="sbtn ${s.sbelt ? 'on' : ''}">SEATBELTS</button>
      <button data-k="nav" class="sbtn ${s.lights.nav ? 'on' : ''}">NAV LT</button>
      <button data-k="bcn" class="sbtn ${s.lights.bcn ? 'on' : ''}">BEACON</button>
      <button data-k="ldg" class="sbtn ${s.lights.ldg ? 'on' : ''}">LANDING LT</button>
      <button data-k="strobe" class="sbtn ${s.lights.strobe ? 'on' : ''}">STROBE</button>
      <button data-k="taxi" class="sbtn ${s.lights.taxi ? 'on' : ''}">TAXI LT</button>
      <button data-k="pbrk" class="sbtn ${s.pbrk ? 'on' : ''}">PARK BRK</button>
    </div>
    <div class="engRow"><div class="lbl">ENGINES</div>
      ${Array.from({ length: S.spec.eng }, (_, i) => `
        <div class="engCol"><div>ENG ${i + 1}</div>
        <div>N1 ${Math.round(s.eng.n1[i])}%</div>
        <button data-se="${i}" class="sbtn ${s.eng.running[i] ? 'on' : ''}">${s.eng.running[i] ? 'RUNNING' : 'START'}</button>
        <button data-ss="${i}" class="sbtn red">STOP</button></div>`).join('')}
    </div>
    <div class="fuelLine">FUEL <b>${(s.fuel.kg / 1000).toFixed(1)} t</b> / ${(S.spec.fuel / 1000).toFixed(0)} t &middot; PAX ${s.pax}/${S.spec.pax} &middot; DOORS ${s.doors.filter(d => d.open).length ? 'OPEN' : 'CLOSED'}</div>`;
    b.querySelectorAll('[data-k]').forEach(btn => btn.onclick = () => { sysAct().toggle(btn.dataset.k); renderTab(); });
    b.querySelectorAll('[data-se]').forEach(btn => btn.onclick = () => { sysAct().startEng(+btn.dataset.se); renderTab(); });
    b.querySelectorAll('[data-ss]').forEach(btn => btn.onclick = () => { sysAct().stopEngine(+btn.dataset.ss); renderTab(); });
  }
  if (tab === 'gnd') {
    const g = S.gnd;
    b.innerHTML = `
    <div class="gList">
      <div class="gRow"><div>Pushback &amp; tug<br><small>${g.phase === 'atstand' ? 'available at stand A2' : g.phase}</small></div><button id="gPush" class="sbtn ${g.phase === 'atstand' ? '' : ''}">REQUEST</button></div>
      <div class="gRow"><div>Refuel to full<br><small>${g.refuel ? 'PUMPING ' + Math.round(s.fuel.kg / 1000) + ' t' : (s.fuel.kg / 1000).toFixed(1) + ' t on board'}</small></div><button id="gFuel" class="sbtn">REQUEST</button></div>
      <div class="gRow"><div>Boarding<br><small>${g.boarding ? Math.round(g.boardP * 100) + '%' : s.pax + '/' + S.spec.pax + ' aboard'}</small></div><button id="gBoard" class="sbtn">START</button></div>
      <div class="gRow"><div>Baggage loading<br><small>${g.bagging ? Math.round(g.bagP * 100) + '%' : g.bag}</small></div><button id="gBag" class="sbtn">REQUEST</button></div>
      <div class="gRow"><div>Chocks<br><small>${s.chocks ? 'in place' : 'removed'}</small></div><button id="gChock" class="sbtn">${s.chocks ? 'REMOVE' : 'PLACE'}</button></div>
      <div class="gRow"><div>GPU<br><small>${s.gpu.on ? 'connected' : 'ground power'}</small></div><button id="gGpu" class="sbtn">${s.gpu.on ? 'OFF' : 'CONNECT'}</button></div>
    </div>
    <div class="atcBtns">
      <button id="aTaxi" class="abtn">REQUEST TAXI</button>
      <button id="aTkof" class="abtn">REQUEST TAKEOFF</button>
      <button id="aAppr" class="abtn">ILS APPROACH RWY 27</button>
      <button id="aPark" class="abtn">ON BLOCKS / PARKED</button>
    </div>`;
    b.querySelector('#gPush').onclick = () => { sysAct().pushback(); renderTab(); };
    b.querySelector('#gFuel').onclick = () => { sysAct().request('fuel'); renderTab(); };
    b.querySelector('#gBoard').onclick = () => { sysAct().request('board'); renderTab(); };
    b.querySelector('#gBag').onclick = () => { sysAct().request('bag'); renderTab(); };
    b.querySelector('#gChock').onclick = () => { sysAct().request('chocks'); renderTab(); };
    b.querySelector('#gGpu').onclick = () => { sysAct().toggle('gpu'); renderTab(); };
    b.querySelector('#aTaxi').onclick = () => sysAct().taxi();
    b.querySelector('#aTkof').onclick = () => sysAct().takeoff();
    b.querySelector('#aAppr').onclick = () => sysAct().approach();
    b.querySelector('#aPark').onclick = () => sysAct().parked();
  }
  if (tab === 'door') {
    b.innerHTML = `
    <button id="evacBtn" class="sbtn evac ${s.evacArmed ? 'on' : ''}">${s.evacArmed ? 'EVACUATION ARMED' : 'ARM EVACUATION'}</button>
    <div class="gList">
      ${s.doors.map(d => `<div class="gRow"><div>Door ${d.id}</div>
        <button data-door="${d.id}" class="sbtn ${d.open ? 'red' : ''}">${d.open ? 'OPEN' : 'CLOSED'}</button></div>`).join('')}
      ${S.ac.slides && S.ac.slides.length ? `<div class="gRow"><div>Slides</div><div>${S.ac.slides.map(x => x.deployed ? 'DEPLOYED' : 'STOWED').join(' / ') || 'none'}</div></div>` : ''}
      <div class="gRow"><div>Passengers</div><div>${Math.round(s.pax)} aboard</div></div>
    </div>`;
    b.querySelectorAll('[data-door]').forEach(btn => btn.onclick = () => { sysAct().door(btn.dataset.door); renderTab(); });
    b.querySelector('#evacBtn').onclick = () => { sysAct().toggle('evac'); renderTab(); };
  }
  if (tab === 'ckl') {
    const items = S.checklist || [];
    const done = items.filter(i => i[1]).length;
    b.innerHTML = `<div class="cklHead">PRE-FLIGHT &nbsp;<b>${done}/${items.length}</b></div>` +
      items.map(i => `<div class="cklItem ${i[1] ? 'ok' : ''}"><span>${i[1] ? '\u2713' : '\u2022'}</span>${i[0]}</div>`).join('');
  }
}
function refreshSysButtons() { if (panelOpen && S.mode === 'fly') renderTab(); }

export function uiShowFlight(acId, mode) {
  el.hud.style.display = 'flex';
  el.dock.style.display = 'flex';
  el.atc.style.display = 'block';
  if (el.touch) el.touch.style.display = 'flex';
  if (innerWidth > 900) { el.inst.style.display = 'flex'; panelOpen = false; }
  else { panelOpen = false; }
  refreshSysButtons();
}

// ================= HUD / ATC / TOASTS =================
function atcMsg(who, text) {
  const d = h(`<div class="atcLine"><b>${who}</b> ${text}</div>`);
  el.atc.appendChild(d);
  while (el.atc.children.length > 4) el.atc.removeChild(el.atc.firstChild);
  setTimeout(() => { d.classList.add('fade'); setTimeout(() => d.remove(), 1200); }, 11000);
}
function toast(t) {
  const d = h(`<div class="toast">${t}</div>`);
  el.toasts.appendChild(d);
  setTimeout(() => { d.classList.add('fade'); setTimeout(() => d.remove(), 900); }, 3400);
}
function showCrash(r) {
  S.paused = false;
  el.crash.style.display = 'flex';
  el.crash.querySelector('#cReason').textContent = r;
}
function showComplete(st) {
  S.paused = false;
  el.done.style.display = 'flex';
  el.done.querySelector('#dStats').innerHTML = statsHtml(st);
}
function statsHtml(st) {
  return `<div><span>FLIGHT TIME</span><b>${fmtT(st.time)}</b></div>
  <div><span>DISTANCE</span><b>${(st.dist / 1000).toFixed(1)} km</b></div>
  <div><span>MAX ALTITUDE</span><b>${Math.round(st.maxAlt * FT)} ft</b></div>
  <div><span>MAX SPEED</span><b>${Math.round(st.maxSpd * KTS)} kt</b></div>
  <div><span>TOUCHDOWN RATE</span><b>${st.landFpm ? Math.round(st.landFpm) + ' fpm' : '-'}</b></div>`;
}
function refreshStats() {
  el.pause.querySelector('#pStats').innerHTML = statsHtml({
    time: S.t - S.stats.t0, dist: S.stats.dist, maxAlt: S.stats.maxAlt, maxSpd: S.stats.maxSpd, landFpm: S.stats.landFpm,
  });
}

// ================= PER-FRAME UI =================
export function uiUpdate(dt) {
  if (S.mode !== 'fly') return;
  const s = S.sys;
  if (!s) return;
  el.hud.querySelector('#hSpd').textContent = Math.round(S.v * KTS);
  el.hud.querySelector('#hAlt').textContent = Math.round(S.p.y * FT);
  el.hud.querySelector('#hVs').textContent = Math.round(S.vs * FPM);
  el.hud.querySelector('#hHdg').textContent = String(Math.round(S.hdg) % 360).padStart(3, '0');
  el.hud.querySelector('#hAgl').textContent = Math.round(S.agl * FT);
  el.hud.querySelector('#hAp').style.display = S.nav.ap ? 'block' : 'none';
  el.hud.querySelector('#hAt').style.display = S.nav.athr ? 'block' : 'none';
  // throttle display
  el.dock.querySelector('#thrV').textContent = Math.round(S.ctl.thr * 100) + '%';
  el.dock.querySelector('#thrS').value = Math.round(S.ctl.thr * 100);
  if (el.touch) el.touch.querySelector('#thrKnob').style.bottom = (S.ctl.thr * 118) + 'px';
  el.dock.querySelector('#flapV').textContent = S.spec.heli ? '-' : S.ctl.flaps;
  el.dock.querySelector('#gearV').textContent = S.spec.heli ? 'FIX' : (S.ctl.gear ? 'DN' : 'UP');
  // warnings
  const ws = [];
  if (s.bat.on && s.bat.lvl < 20) ws.push(['WARN', 'BATTERY ' + Math.round(s.bat.lvl) + '%']);
  if (S.stall) ws.push(['WARN', 'STALL']);
  if (S.overspeed) ws.push(['CAUT', 'OVERSPEED']);
  if (!S.onGround && S.agl < 250 && S.vs < -4 && !S.ctl.gear && !S.spec.heli) ws.push(['WARN', 'LOW - GEAR UP']);
  if (s.fuel.kg < S.spec.fuel * 0.08) ws.push(['CAUT', 'FUEL LOW']);
  if (s.pbrk && S.onGround && S.v > 2) ws.push(['CAUT', 'PARK BRAKE']);
  el.warn.innerHTML = ws.map(w => `<span class="${w[0].toLowerCase()}">${w[1]}</span>`).join('');
  if (S.stall) stallBeepT = (stallBeepT || 0) + dt; else stallBeepT = 0;
  // instruments throttled
  instT += dt;
  if (instT > 0.1) { instT = 0; drawAll(); }
  sysT += dt;
  if (sysT > 2 && panelOpen) { sysT = 0; renderTab(); }
  if (mapOpen) drawMap();
}
let stallBeepT = 0;

function drawAll() {
  const pfd = $('#pfdC'), nd = $('#ndC');
  if (pfd && el.inst.style.display !== 'none') { drawPFD(pfd.getContext('2d'), 0, 0, 300); drawND(nd.getContext('2d'), 0, 0, 300); }
  if (S.ac && S.ac.panel && S.view === 'cockpit') drawPanel(S.ac.panel);
}

// ================= INSTRUMENTS =================
function drawPFD(c, x0, y0, size) {
  const s = S.sys, cx = x0 + size / 2, cy = y0 + size / 2;
  const ppd = size / 110;
  c.save();
  // background
  c.fillStyle = '#0b0e12'; c.fillRect(x0, y0, size, size);
  // attitude
  c.save();
  c.beginPath(); c.arc(cx, cy, size * 0.42, 0, 7); c.clip();
  c.translate(cx, cy); c.rotate(rad(-S.roll)); c.translate(0, S.pitch * ppd);
  c.fillStyle = '#2e6fbd'; c.fillRect(-size, -size * 1.5, size * 2, size * 1.5);
  c.fillStyle = '#6d4a26'; c.fillRect(-size, 0, size * 2, size * 1.5);
  c.strokeStyle = '#f2f2f2'; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(-size * 0.7, 0); c.lineTo(size * 0.7, 0); c.stroke();
  c.lineWidth = 1.6; c.font = `${Math.round(size / 22)}px Arial`; c.fillStyle = '#eee'; c.textAlign = 'center';
  for (let p = -20; p <= 20; p += 5) {
    if (!p) continue;
    const y = -p * ppd, w = p % 10 === 0 ? size * 0.16 : size * 0.09;
    c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y); c.stroke();
    if (p % 10 === 0) { c.fillText(Math.abs(p), w + 12, y + 4); c.fillText(Math.abs(p), -w - 12, y + 4); }
  }
  c.restore();
  // fixed symbol
  c.strokeStyle = '#ffd23f'; c.lineWidth = 3;
  c.beginPath();
  c.moveTo(cx - size * 0.22, cy); c.lineTo(cx - size * 0.08, cy); c.lineTo(cx - size * 0.04, cy + size * 0.035);
  c.moveTo(cx + size * 0.22, cy); c.lineTo(cx + size * 0.08, cy); c.lineTo(cx + size * 0.04, cy + size * 0.035);
  c.stroke();
  c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(cx, cy, 2.5, 0, 7); c.fill();
  // roll scale
  c.strokeStyle = '#dfe3e8'; c.lineWidth = 1.4;
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const r1 = size * 0.42, r2 = a % 30 === 0 ? size * 0.46 : size * 0.44;
    c.save(); c.translate(cx, cy); c.rotate(rad(a));
    c.beginPath(); c.moveTo(0, -r1); c.lineTo(0, -r2); c.stroke(); c.restore();
  }
  // FMA
  c.fillStyle = '#10141a'; c.fillRect(x0, y0, size, size * 0.09);
  c.font = `bold ${Math.round(size / 26)}px Arial`; c.textAlign = 'center';
  const n = S.nav;
  c.fillStyle = n.ap ? '#39e07a' : '#8a919b';
  c.fillText(n.ap ? (n.locMode ? 'APP' : 'NAV') : 'AP OFF', x0 + size * 0.18, y0 + size * 0.065);
  c.fillStyle = n.athr ? '#39e07a' : '#8a919b';
  c.fillText(n.athr ? 'SPEED' : 'THR MAN', x0 + size * 0.5, y0 + size * 0.065);
  c.fillStyle = n.appArmed ? '#f7d040' : '#8a919b';
  c.fillText(n.locMode ? 'LOC+GS' : n.appArmed ? 'APP ARM' : 'RWY 27', x0 + size * 0.82, y0 + size * 0.065);
  // speed tape
  c.fillStyle = '#10141a'; c.fillRect(x0, y0 + size * 0.11, size * 0.17, size * 0.75);
  c.strokeStyle = '#2a323c'; c.strokeRect(x0, y0 + size * 0.11, size * 0.17, size * 0.75);
  c.font = `${Math.round(size / 26)}px Arial`; c.textAlign = 'right'; c.fillStyle = '#cfd6de';
  const spd = S.v * KTS;
  for (let v = Math.floor((spd - 40) / 10) * 10; v <= spd + 40; v += 10) {
    if (v < 0) continue;
    const y = y0 + size * 0.485 - (v - spd) * size * 0.009;
    c.fillText(v, x0 + size * 0.15, y + 4);
    c.fillRect(x0 + size * 0.155, y - 1, 6, 2);
  }
  c.fillStyle = '#0d1117'; c.fillRect(x0, cy - size * 0.04, size * 0.2, size * 0.08);
  c.strokeStyle = '#ffd23f'; c.strokeRect(x0, cy - size * 0.04, size * 0.2, size * 0.08);
  c.fillStyle = '#ffd23f'; c.font = `bold ${Math.round(size / 22)}px Arial`; c.textAlign = 'right';
  c.fillText(Math.round(spd), x0 + size * 0.185, cy + size * 0.02);
  // alt tape
  const altF = S.p.y * FT;
  c.fillStyle = '#10141a'; c.fillRect(x0 + size * 0.83, y0 + size * 0.11, size * 0.17, size * 0.75);
  c.strokeStyle = '#2a323c'; c.strokeRect(x0 + size * 0.83, y0 + size * 0.11, size * 0.17, size * 0.75);
  c.textAlign = 'left'; c.fillStyle = '#cfd6de'; c.font = `${Math.round(size / 26)}px Arial`;
  for (let a = Math.floor((altF - 400) / 100) * 100; a <= altF + 400; a += 100) {
    const y = y0 + size * 0.485 - (a - altF) * size * 0.0011;
    c.fillText(a / 100 * 100, x0 + size * 0.85, y + 4);
    c.fillRect(x0 + size * 0.835, y - 1, 6, 2);
  }
  c.fillStyle = '#0d1117'; c.fillRect(x0 + size * 0.8, cy - size * 0.04, size * 0.2, size * 0.08);
  c.strokeStyle = '#ffd23f'; c.strokeRect(x0 + size * 0.8, cy - size * 0.04, size * 0.2, size * 0.08);
  c.fillStyle = '#ffd23f'; c.font = `bold ${Math.round(size / 24)}px Arial`;
  c.fillText(Math.round(altF), x0 + size * 0.82, cy + size * 0.02);
  // VSI
  c.fillStyle = '#39e07a'; c.font = `${Math.round(size / 28)}px Arial`;
  c.fillText((S.vs * FPM > 0 ? '+' : '') + Math.round(S.vs * FPM / 10) * 10, x0 + size * 0.62, y0 + size * 0.14);
  // ILS diamonds
  if (S.nav.locMode || S.nav.appArmed) {
    c.fillStyle = '#f7418f';
    const dx = cx + S.nav.locDev * size * 0.38;
    c.save(); c.translate(dx, cy + size * 0.36); c.rotate(Math.PI / 4); c.fillRect(-5, -5, 10, 10); c.restore();
    const dy = cy - S.nav.gsDev * size * 0.36;
    c.save(); c.translate(cx + size * 0.36, dy); c.rotate(Math.PI / 4); c.fillRect(-5, -5, 10, 10); c.restore();
  }
  // heading strip
  c.fillStyle = '#10141a'; c.fillRect(x0 + size * 0.3, y0 + size * 0.87, size * 0.4, size * 0.11);
  c.textAlign = 'center'; c.fillStyle = '#cfd6de'; c.font = `${Math.round(size / 30)}px Arial`;
  for (let h = -40; h <= 40; h += 10) {
    const hd = (Math.round(S.hdg / 10) * 10 + h + 360) % 360;
    const off = wrap180(hd - S.hdg) * size * 0.0045;
    const px2 = cx + off;
    const lbl = hd === 0 ? 'N' : hd === 90 ? 'E' : hd === 180 ? 'S' : hd === 270 ? 'W' : String(Math.round(hd / 10)).padStart(2, '0');
    c.fillText(lbl, px2, y0 + size * 0.955);
    c.fillRect(px2 - 1, y0 + size * 0.88, 2, 5);
  }
  c.fillStyle = '#ffd23f'; c.font = `bold ${Math.round(size / 24)}px Arial`;
  c.fillText(Math.round(S.hdg) % 360, cx, y0 + size * 0.985);
  // stall flash
  if (S.stall && Math.sin(S.t * 12) > 0) {
    c.fillStyle = '#ff3b30'; c.font = `bold ${Math.round(size / 14)}px Arial`;
    c.fillText('STALL', cx, y0 + size * 0.3);
  }
  c.restore();
}

function drawND(c, x0, y0, size) {
  c.save();
  c.fillStyle = '#0b0e12'; c.fillRect(x0, y0, size, size);
  const cx = x0 + size / 2, cy = y0 + size / 2;
  const rangeM = 9000; // 9000 m half-range
  const ppm = size * 0.42 / rangeM;
  // compass ring
  c.strokeStyle = '#242c36'; c.lineWidth = 1;
  c.beginPath(); c.arc(cx, cy, size * 0.44, 0, 7); c.stroke();
  c.fillStyle = '#8a919b'; c.font = `${Math.round(size / 32)}px Arial`; c.textAlign = 'center';
  for (let a = 0; a < 360; a += 30) {
    const r = rad(a), px = cx + Math.sin(r) * size * 0.44, py = cy - Math.cos(r) * size * 0.44;
    c.fillText(String(a / 10).padStart(2, '0'), px, py + 3);
  }
  // route
  c.strokeStyle = '#39e0ff'; c.lineWidth = 2;
  c.beginPath();
  WAYPTS.forEach((w, i) => {
    const dx = cx + (w.x - S.p.x) * ppm, dy = cy + (w.z - S.p.z) * ppm;
    i ? c.lineTo(dx, dy) : c.moveTo(dx, dy);
  });
  c.stroke();
  // waypoints
  WAYPTS.forEach((w, i) => {
    const dx = cx + (w.x - S.p.x) * ppm, dy = cy + (w.z - S.p.z) * ppm;
    if (dx < x0 || dx > x0 + size || dy < y0 || dy > y0 + size) return;
    c.fillStyle = i === S.nav.wpt ? '#39e07a' : '#39e0ff';
    c.beginPath(); c.arc(dx, dy, 3, 0, 7); c.fill();
    c.fillStyle = '#cfd6de'; c.font = `${Math.round(size / 34)}px Arial`;
    c.fillText(w.n.split(' ')[0], dx, dy - 6);
  });
  // runway 27
  const rx = cx + (CFG.RWY.x1 - S.p.x) * ppm, rz = cy + (0 - S.p.z) * ppm;
  c.strokeStyle = '#f2f2f2'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(rx, rz); c.lineTo(rx - (CFG.RWY.x1 - CFG.RWY.x0) * ppm, rz); c.stroke();
  c.fillStyle = '#f2f2f2'; c.fillText('27', rx, rz - 6);
  // VOR
  const vx = cx + (CFG.VOR.x - S.p.x) * ppm, vz = cy + (CFG.VOR.z - S.p.z) * ppm;
  if (vx > x0 && vx < x0 + size && vz > y0 && vz < y0 + size) {
    c.fillStyle = '#c07bff'; c.beginPath();
    c.moveTo(vx, vz - 5); c.lineTo(vx + 4.5, vz + 3.5); c.lineTo(vx - 4.5, vz + 3.5); c.closePath(); c.fill();
    c.fillStyle = '#c07bff'; c.fillText(CFG.VOR.name, vx, vz - 8);
  }
  // aircraft symbol
  c.save(); c.translate(cx, cy); c.rotate(rad(S.hdg));
  c.strokeStyle = '#ffd23f'; c.fillStyle = '#ffd23f'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, -8); c.lineTo(5, 8); c.lineTo(0, 4); c.lineTo(-5, 8); c.closePath();
  c.fill(); c.restore();
  // data block
  const w = WAYPTS[S.nav.wpt];
  c.textAlign = 'left'; c.fillStyle = '#39e07a'; c.font = `bold ${Math.round(size / 26)}px Arial`;
  if (w) c.fillText(`${w.n.split(' ')[0]}  ${S.nav.dist.toFixed(1)}NM`, x0 + 10, y0 + size - 30);
  c.fillStyle = '#8a919b'; c.font = `${Math.round(size / 32)}px Arial`;
  c.fillText(`GS ${Math.round(S.v * KTS)}kt  ${CFG.VOR.name} ${CFG.VOR.freq}`, x0 + 10, y0 + size - 12);
  c.restore();
}

// cockpit panel canvas (1024x512)
export function drawPanel(panel) {
  const c = panel.ctx, W2 = panel.canvas.width, H2 = panel.canvas.height;
  // static bezel
  c.fillStyle = '#101215'; c.fillRect(0, 0, W2, H2);
  c.fillStyle = '#1a1e24';
  const bez = (x, y, w, hh) => { c.fillRect(x - 6, y - 6, w + 12, hh + 12); c.fillStyle = '#0a0c0f'; c.fillRect(x, y, w, hh); c.fillStyle = '#1a1e24'; };
  const power = S.sys && (S.sys.power);
  if (!power) {
    bez(20, 60, 300, 300); bez(340, 60, 300, 300); bez(660, 40, 340, 420);
    c.fillStyle = '#15181c'; c.fillRect(0, 400, W2, 100);
    c.fillStyle = '#39424e'; c.font = 'bold 26px Arial'; c.textAlign = 'center';
    c.fillText('NO ELECTRICAL POWER', W2 / 2, 250);
    panel.tex.needsUpdate = true;
    return;
  }
  // PFD
  bez(20, 40, 320, 320);
  drawPFD(c, 22, 42, 316);
  // ND
  bez(360, 40, 320, 320);
  drawND(c, 362, 42, 316);
  // ECAM
  bez(700, 30, 304, 340);
  drawECAM(c, 704, 34, 296, 332);
  // annunciators row
  c.fillStyle = '#15181c'; c.fillRect(20, 386, W2 - 40, 106);
  const s = S.sys;
  const ann = [];
  if (s.bat.lvl < 20) ann.push(['BATT LOW', '#e04030']);
  if (s.apu.running) ann.push(['APU ON', '#39e07a']);
  if (s.chocks) ann.push(['CHOCKS', '#f7d040']);
  if (s.pbrk) ann.push(['PARK BRK', '#f7d040']);
  if (s.doors.some(d => d.open)) ann.push(['DOORS OPEN', '#e04030']);
  if (s.evacArmed) ann.push(['SLIDES ARMED', '#f7d040']);
  if (S.gnd.phase === 'atstand') ann.push(['ON STAND A2', '#39e0ff']);
  c.textAlign = 'left'; c.font = 'bold 22px monospace';
  ann.forEach((a, i) => { c.fillStyle = a[1]; c.fillText(a[0], 36 + (i % 4) * 250, 416 + Math.floor(i / 4) * 34); });
  c.fillStyle = '#5a6470'; c.font = '16px monospace';
  c.fillText('FLYX CCS INTL (VILK)  RWY 09/27  ILS 27 ' + CFG.ILS27.freq + '  VOR ' + CFG.VOR.freq + '  QNH 1013', 36, 480);
  panel.tex.needsUpdate = true;
}

function drawECAM(c, x0, y0, w, h) {
  const s = S.sys;
  c.save();
  c.fillStyle = '#0b0e12'; c.fillRect(x0, y0, w, h);
  const nEng = S.spec.eng;
  c.textAlign = 'center';
  for (let i = 0; i < nEng; i++) {
    const ex = x0 + w * (i + 0.5) / nEng;
    // N1 arc
    const n1 = s.eng.n1[i];
    c.strokeStyle = '#242c36'; c.lineWidth = 10;
    c.beginPath(); c.arc(ex, y0 + 70, 34, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
    c.strokeStyle = '#39e07a';
    c.beginPath(); c.arc(ex, y0 + 70, 34, Math.PI * 0.75, Math.PI * 0.75 + (Math.PI * 1.5) * n1 / 100); c.stroke();
    c.fillStyle = '#e6ebf0'; c.font = 'bold 20px Arial';
    c.fillText(Math.round(n1), ex, y0 + 76);
    c.fillStyle = '#8a919b'; c.font = '12px Arial';
    c.fillText('N1 ENG' + (i + 1), ex, y0 + 112);
    // EGT bar
    const egt = s.eng.egt[i];
    c.fillStyle = '#242c36'; c.fillRect(ex - 12, y0 + 124, 24, 60);
    const eh = clamp((egt - 20) / 760, 0, 1) * 60;
    c.fillStyle = egt > 700 ? '#e04030' : '#f7d040';
    c.fillRect(ex - 12, y0 + 184 - eh, 24, eh);
    c.fillStyle = '#8a919b'; c.font = '11px Arial';
    c.fillText('EGT ' + Math.round(egt), ex, y0 + 200);
    c.fillStyle = s.eng.running[i] ? '#39e07a' : '#5a6470';
    c.font = 'bold 13px Arial';
    c.fillText(s.eng.running[i] ? 'RUN' : 'OFF', ex, y0 + 218);
  }
  // left column: fuel/apu/bat
  c.textAlign = 'left'; c.font = '14px monospace';
  c.fillStyle = '#8a919b';
  c.fillText('FUEL ' + (s.fuel.kg / 1000).toFixed(2) + ' t', x0 + 14, y0 + 250);
  c.fillText('APU ' + (s.apu.running ? 'RUN ' + s.apu.rpm.toFixed(0) + '%' : s.apu.on ? 'START' : 'OFF'), x0 + 14, y0 + 272);
  c.fillText('BAT  ' + Math.round(s.bat.lvl) + '%  ' + (s.bat.v ? s.bat.v.toFixed(1) + 'V' : ''), x0 + 14, y0 + 294);
  c.fillText('GEAR ' + (S.spec.heli ? 'FIXED' : S.ctl.gear ? 'DOWN' : 'UP'), x0 + 14, y0 + 316);
  c.fillText('FLAP ' + S.ctl.flaps + '  SPLR ' + (S.ctl.spoiler ? 'OUT' : 'IN'), x0 + 14, y0 + 338 - 14);
  // right column: doors
  c.textAlign = 'right';
  const doorsOpen = s.doors.filter(d => d.open);
  c.fillStyle = doorsOpen.length ? '#e04030' : '#39e07a';
  c.fillText('DOORS ' + (doorsOpen.length ? 'OPEN' : 'CLOSED'), x0 + w - 14, y0 + 250);
  c.fillStyle = '#8a919b';
  c.fillText('PAX ' + Math.round(s.pax) + '/' + S.spec.pax, x0 + w - 14, y0 + 272);
  c.fillText('SLIDES ' + (s.evacArmed ? 'ARMED' : 'DISARM'), x0 + w - 14, y0 + 294);
  c.fillStyle = S.nav.ap ? '#39e07a' : '#5a6470';
  c.fillText(S.nav.ap ? (S.nav.locMode ? 'AP ILS' : 'AP NAV') : 'AP OFF', x0 + w - 14, y0 + 316);
  c.restore();
}

// ================= REAL LUCKNOW 2D CHART =================
function drawMap() {
  const cv = $('#mapC');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = el.map.clientWidth, h2 = el.map.clientHeight - 44;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h2 * dpr; }
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  // paper
  c.fillStyle = '#f0e9d2'; c.fillRect(0, 0, w, h2);
  const cx = w / 2, cy = h2 / 2;
  const X = x => cx + (x - mapCX) / mapZoom;
  const Y = z => cy + (z - mapCZ) / mapZoom;
  // farmland grid
  c.strokeStyle = 'rgba(150,140,90,0.16)'; c.lineWidth = 1;
  const step = 1000 / mapZoom;
  if (step > 14) for (let x = ((mapCX - cx * mapZoom) / 1000 | 0) * 1000; x < mapCX + cx * mapZoom; x += 1000) {
    c.beginPath(); c.moveTo(X(x), 0); c.lineTo(X(x), h2); c.stroke();
  }
  if (step > 14) for (let z = ((mapCZ - cy * mapZoom) / 1000 | 0) * 1000; z < mapCZ + cy * mapZoom; z += 1000) {
    c.beginPath(); c.moveTo(0, Y(z)); c.lineTo(w, Y(z)); c.stroke();
  }
  // river
  c.strokeStyle = '#7aa7c7'; c.lineWidth = Math.max(2, 80 / mapZoom); c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); DATA.river.forEach((p, i) => i ? c.lineTo(X(p.x), Y(p.z)) : c.moveTo(X(p.x), Y(p.z))); c.stroke();
  c.strokeStyle = '#9cc3de'; c.lineWidth = Math.max(1, 46 / mapZoom); c.stroke();
  // lakes
  c.fillStyle = '#7aa7c7';
  for (const lk of DATA.lakes) { c.beginPath(); c.ellipse(X(lk.x), Y(lk.z), lk.rx / mapZoom, lk.ry / mapZoom, 0, 0, 7); c.fill(); }
  // rail
  c.setLineDash([8, 5]); c.strokeStyle = '#5a5248'; c.lineWidth = 2;
  for (const rl of DATA.rail) { c.beginPath(); rl.forEach((p, i) => i ? c.lineTo(X(p.x), Y(p.z)) : c.moveTo(X(p.x), Y(p.z))); c.stroke(); }
  c.setLineDash([]);
  // roads
  for (const r of DATA.roads) {
    c.strokeStyle = r.maj ? '#a2543a' : '#b98d5e';
    c.lineWidth = Math.max(1, r.w / 1.6 / mapZoom * 3);
    c.beginPath(); r.pts.forEach((p, i) => i ? c.lineTo(X(p.x), Y(p.z)) : c.moveTo(X(p.x), Y(p.z))); c.stroke();
  }
  // airport
  c.fillStyle = '#c8c2ad';
  c.fillRect(X(-2100), Y(-600), 4200 / mapZoom, 2400 / mapZoom);
  c.fillStyle = '#3d3f41';
  c.fillRect(X(CFG.RWY.x0), Y(0), (CFG.RWY.x1 - CFG.RWY.x0) / mapZoom, Math.max(2, 45 / mapZoom));
  c.fillStyle = '#8d8d88';
  c.fillRect(X(-700), Y(560), 1800 / mapZoom, 520 / mapZoom);
  if (mapZoom < 20) {
    c.fillStyle = '#3a3630'; c.font = 'bold 12px Arial'; c.textAlign = 'center';
    c.fillText('CCS INTL VILK', X(0), Y(1250));
  }
  // POIs
  c.textAlign = 'left';
  for (const p of DATA.pois) {
    const px = X(p.x), py = Y(p.z);
    if (px < 0 || px > w || py < 0 || py > h2) continue;
    if (p.t === 'lm') { c.fillStyle = '#7c4a2d'; c.beginPath(); c.arc(px, py, 4, 0, 7); c.fill(); }
    else if (p.t === 'pk') { c.fillStyle = '#3f6f34'; c.beginPath(); c.arc(px, py, 4, 0, 7); c.fill(); }
    else if (p.t === 'ap') { c.fillStyle = '#26343f'; c.beginPath(); c.arc(px, py, 5, 0, 7); c.fill(); }
    else { c.fillStyle = '#3a3630'; c.fillRect(px - 2, py - 2, 4, 4); }
    c.fillStyle = '#3a3630'; c.font = (p.t === 'lm' ? 'bold ' : '') + '11px Arial';
    c.fillText(p.n, px + 7, py + 4);
  }
  // cluster names
  c.fillStyle = 'rgba(90,80,60,0.55)'; c.font = 'bold 13px Arial'; c.textAlign = 'center';
  for (const cl of DATA.clusters) {
    const px = X(cl.x), py = Y(cl.z);
    if (px < 0 || px > w || py < 0 || py > h2) continue;
    c.fillText(cl.n.toUpperCase(), px, py - cl.r / mapZoom - 6);
  }
  // flight route
  c.setLineDash([10, 7]); c.strokeStyle = '#b02fa8'; c.lineWidth = 2;
  c.beginPath(); WAYPTS.forEach((wp, i) => i ? c.lineTo(X(wp.x), Y(wp.z)) : c.moveTo(X(wp.x), Y(wp.z))); c.stroke();
  c.setLineDash([]);
  // ILS final course
  c.strokeStyle = 'rgba(176,47,168,0.6)'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(X(CFG.RWY.x1), Y(0)); c.lineTo(X(CFG.RWY.x1 + 20000), Y(0)); c.stroke();
  // aircraft
  const ax = X(S.p.x), ay = Y(S.p.z);
  c.save(); c.translate(ax, ay); c.rotate(rad(S.hdg));
  c.fillStyle = '#b02fa8'; c.strokeStyle = '#fff'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(0, -10); c.lineTo(6.5, 10); c.lineTo(0, 5); c.lineTo(-6.5, 10); c.closePath();
  c.fill(); c.stroke(); c.restore();
  // compass + scale
  c.fillStyle = '#3a3630'; c.font = 'bold 15px Arial'; c.textAlign = 'center';
  c.fillText('N', w - 30, 26);
  c.beginPath(); c.arc(w - 30, 44, 14, 0, 7); c.stroke();
  c.beginPath(); c.moveTo(w - 30, 30); c.lineTo(w - 30, 58); c.stroke();
  const sb = 1000 / mapZoom;
  c.strokeStyle = '#3a3630'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(20, h2 - 20); c.lineTo(20 + sb, h2 - 20); c.stroke();
  c.fillStyle = '#3a3630'; c.font = '11px Arial'; c.textAlign = 'left';
  c.fillText('1 km', 20, h2 - 26);
  $('#mapScale').textContent = '1px = ' + mapZoom.toFixed(1) + 'm';
}
