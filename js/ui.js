// FlyDav Lucknow - everything on screen while flying: controls, warnings, radio, banners, pause and results
import * as THREE from 'three';
import { CFG, S, WAYPTS, clamp, bus, fmtT, KTS, FT, FPM } from './g.js';
import { sysAct } from './systems.js';
import { setFlapsStep, toggleGear, toggleAP, toggleATHR, toggleSpoilers, toggleReverse, setThrottle } from './flight.js';
import { click, chime, thud, fanfare, discoverSound } from './audio.js';
import { icon } from './icons.js';
import { opt, setOpt, onOpt } from './settings.js';
import { gradeFor } from './game.js';
import { MISSIONS, objective, activeMission } from './missions.js';
import { toggleMap, mapIsOpen, updateMap, drawMini } from './map.js';
import { drawPanel } from './panel.js';
import { epaulette, credit } from './menu.js';
import { sayRadio, updateVoice, hush } from './voice.js';
import { TIMES, WEATHERS, liveStatus } from './live.js';

const $ = (q, el = document) => el.querySelector(q);
const coarse = () => matchMedia('(pointer: coarse)').matches || innerWidth < 760;
let act = null, el = {}, instT = 0, opsT = 0, miniT = 0, tab = 'sys', house = null;

function make(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }
function add(html, parent = document.body) { const n = make(html); parent.appendChild(n); return n; }
const buzz = ms => { if (opt.vibration && navigator.vibrate) navigator.vibrate(ms); };

export function initUI(actions) {
  act = actions;
  document.body.classList.toggle('touch', coarse());
  buildFlight();
  buildTouch();
  buildOps();
  buildScreens();
  wire();
}

// ---------- flight screen ----------
function buildFlight() {
  el.fly = add('<div id="fly" hidden></div>');
  const top = add(`<div id="topbar" role="toolbar" aria-label="Flight tools">${[
    ['camera', 'video', 'Change view (V)'], ['photo', 'aperture', 'Photo mode (O)'], ['map', 'map', 'Map (M)'], ['ops', 'wrench', 'Ground services and systems (I)'],
    ['house', 'house', 'Find my house (H)'], ['sound', 'volume-2', 'Sound (N)'], ['pause', 'pause', 'Pause (P)'],
  ].map(([a, ic, label]) => `<button class="iconBtn" data-a="${a}" title="${label}" aria-label="${label}">${icon(ic)}</button>`).join('')}</div>`, el.fly);
  top.onclick = e => { const b = e.target.closest('button'); if (!b) return; click(); b.blur(); tool(b.dataset.a); };
  el.top = top;
  el.objective = add('<div id="objective" hidden><div><b></b><span></span></div><div class="nums"><em></em><i></i></div></div>', el.fly);
  el.marker = add(`<div id="marker" hidden><div class="arrow">${icon('navigation')}</div><span></span></div>`, el.fly);
  el.warn = add('<div id="warnStrip" role="alert"></div>', el.fly);
  el.atc = add('<div id="atcBox" aria-live="polite"></div>', el.fly);
  el.toasts = add('<div id="toasts" aria-live="polite"></div>', el.fly);
  el.banner = add('<div id="banner" aria-live="polite"></div>', el.fly);
  el.flash = add('<div id="flash"></div>', el.fly);
  el.mini = add('<button id="mini" aria-label="Open the map"><canvas></canvas></button>', el.fly);
  el.mini.onclick = () => toggleMap(true);
  el.credit = add(`<div id="credit"><span>Made by Daviccino</span><span class="src"></span></div>`, el.fly);
  // desktop control strip
  const tile = (c, name, key) => `<button data-c="${c}"><span>${name}</span><b></b><kbd>${key}</kbd></button>`;
  el.bar = add(`<div id="bar">
    <label class="thr"><span>Throttle <output>0%</output></span><input type="range" min="0" max="100" value="0" aria-label="Throttle"></label>
    <div class="flaps"><span>Flaps</span><div><button data-c="flapDn" aria-label="Flaps in">${icon('minus')}</button><b></b><button data-c="flapUp" aria-label="Flaps out">${icon('plus')}</button></div><kbd>Shift F, F</kbd></div>
    ${tile('gear', 'Gear', 'G')}${tile('spoil', 'Spoilers', 'Space')}${tile('brake', 'Brakes', 'B')}${tile('rev', 'Reverse', 'R')}${tile('ap', 'Autopilot', 'Y')}${tile('athr', 'A/THR', 'T')}
  </div>`, el.fly);
  $('input', el.bar).addEventListener('input', e => setThrottle(e.target.value / 100));
  el.bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; control(b.dataset.c); b.blur(); });
}

export function tool(a) {
  if (a === 'camera') act.view();
  if (a === 'photo') act.photo();
  if (a === 'map') toggleMap();
  if (a === 'ops') toggleOps();
  if (a === 'house') act.house();
  if (a === 'sound') { setOpt('sound', !opt.sound); toast(opt.sound ? 'Sound on' : 'Sound off'); }
  if (a === 'pause') togglePause();
}
function control(c) {
  if (c === 'flapUp') setFlapsStep(1);
  if (c === 'flapDn') setFlapsStep(-1);
  if (c === 'gear') toggleGear();
  if (c === 'spoil') toggleSpoilers();
  if (c === 'brake') S.touch.brake = S.touch.brake ? 0 : 1;
  if (c === 'rev') toggleReverse();
  if (c === 'ap') toggleAP();
  if (c === 'athr') toggleATHR();
  click(); buzz(12);
}

// ---------- touch controls ----------
function buildTouch() {
  const t = add(`<div id="touch">
    <div id="stick" aria-label="Flight stick"><i></i></div>
    <div id="rudder"><button data-r="-1" aria-label="Rudder left">${icon('chevron-left')}</button><span>Rudder</span><button data-r="1" aria-label="Rudder right">${icon('chevron-right')}</button></div>
    <div id="lever" aria-label="Throttle"><u></u><i></i><output></output></div>
    <div id="pads">
      <button data-c="flapDn">Flap −</button><button data-c="flapUp">Flap +</button>
      <button data-c="gear">Gear</button><button data-c="spoil">Spoiler</button>
      <button data-c="ap">A/P</button><button data-c="athr">A/THR</button>
      <button data-hold="brake">Brake</button><button data-c="rev">Reverse</button>
    </div></div>`, el.fly);
  el.touch = t;
  const stick = $('#stick', t), knob = $('i', stick);
  let id = null, centre = null;
  const move = e => {
    if (e.pointerId !== id) return;
    const R = stick.clientWidth / 2;
    let dx = e.clientX - centre.x, dy = e.clientY - centre.y;
    const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    const curve = v => Math.sign(v) * Math.pow(Math.abs(v), 1.35); // gentle near the middle
    S.touch.roll = clamp(curve(dx / R) * opt.sensitivity, -1, 1);
    S.touch.pitch = clamp(curve(dy / R) * opt.sensitivity, -1, 1) * (opt.invert ? -1 : 1);
  };
  stick.addEventListener('pointerdown', e => { id = e.pointerId; const r = stick.getBoundingClientRect(); centre = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; stick.setPointerCapture(id); move(e); });
  stick.addEventListener('pointermove', move);
  const release = e => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; S.touch.roll = 0; S.touch.pitch = 0; };
  stick.addEventListener('pointerup', release); stick.addEventListener('pointercancel', release);

  const hold = (b, on, off) => {
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); on(); buzz(10); });
    for (const type of ['pointerup', 'pointercancel']) b.addEventListener(type, () => { b.classList.remove('on'); off(); });
  };
  for (const b of t.querySelectorAll('[data-r]')) hold(b, () => { S.touch.yaw = +b.dataset.r; }, () => { S.touch.yaw = 0; });
  hold($('[data-hold="brake"]', t), () => { S.touch.brake = 1; }, () => { S.touch.brake = 0; });
  $('#pads', t).addEventListener('click', e => { const b = e.target.closest('button[data-c]'); if (b) control(b.dataset.c); });

  const lever = $('#lever', t);
  let lid = null;
  const set = e => { const r = lever.getBoundingClientRect(); setThrottle(clamp((r.bottom - 17 - e.clientY) / (r.height - 34), 0, 1)); };
  lever.addEventListener('pointerdown', e => { lid = e.pointerId; lever.setPointerCapture(lid); set(e); });
  lever.addEventListener('pointermove', e => { if (e.pointerId === lid) set(e); });
  for (const type of ['pointerup', 'pointercancel']) lever.addEventListener(type, () => { lid = null; });
}

// ---------- ground services and systems ----------
function buildOps() {
  el.ops = add(`<aside id="ops" hidden aria-label="Ground services and systems">
    <div class="opsHead"><b>Aircraft</b><button class="iconBtn" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="tabs" role="tablist">${[['sys', 'Systems'], ['gnd', 'Ground'], ['door', 'Doors'], ['ckl', 'Checklist']].map(([v, n]) => `<button role="tab" data-t="${v}" class="${v === 'sys' ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="opsBody"></div></aside>`);
  $('[data-close]', el.ops).onclick = () => toggleOps(false);
  for (const b of el.ops.querySelectorAll('[data-t]')) b.onclick = () => {
    for (const x of el.ops.querySelectorAll('[data-t]')) x.classList.toggle('on', x === b);
    tab = b.dataset.t; renderTab(); click();
  };
  el.ops.querySelector('.opsBody').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset, a = sysAct();
    if (d.k) a.toggle(d.k);
    if (d.se !== undefined) a.startEng(+d.se);
    if (d.ss !== undefined) a.stopEngine(+d.ss);
    if (d.req) d.req === 'push' ? a.pushback() : a.request(d.req);
    if (d.atc) a[d.atc]();
    if (d.door) a.door(d.door);
    if (d.evac !== undefined) a.toggle('evac');
    click(); renderTab();
  });
}
export function toggleOps(force) {
  const want = force ?? el.ops.hidden;
  if (want && S.mode !== 'fly') return;
  el.ops.hidden = !want;
  el.top.querySelector('[data-a="ops"]').classList.toggle('on', want);
  if (want) renderTab();
}
export const opsOpen = () => !el.ops.hidden;
function renderTab() {
  const s = S.sys, body = el.ops.querySelector('.opsBody');
  if (!s || el.ops.hidden) return;
  const keep = body.scrollTop;
  const sw = (k, on, name, sub = '') => `<button data-k="${k}" class="sbtn ${on ? 'on' : ''}" aria-pressed="${!!on}">${name}${sub ? `<small>${sub}</small>` : ''}</button>`;
  if (tab === 'sys') body.innerHTML = `
    <div class="grid3">
      ${sw('bat', s.bat.on, 'Battery', `${Math.round(s.bat.lvl)}%`)}${sw('gpu', s.gpu.on, 'Ground power', s.gpu.on ? 'Connected' : 'At the stand')}
      ${sw('apu', s.apu.on, 'APU', s.apu.running ? 'Running' : s.apu.on ? `Starting ${Math.round(s.apu.rpm)}%` : 'Off')}
      ${sw('pumpL', s.pumps[0], 'Left pump')}${sw('pumpR', s.pumps[1], 'Right pump')}${sw('sbelt', s.sbelt, 'Seatbelts')}
      ${sw('nav', s.lights.nav, 'Nav lights')}${sw('bcn', s.lights.bcn, 'Beacon')}${sw('ldg', s.lights.ldg, 'Landing lights')}
      ${sw('strobe', s.lights.strobe, 'Strobes')}${sw('taxi', s.lights.taxi, 'Taxi light')}${sw('pbrk', s.pbrk, 'Park brake')}
    </div>
    <h4>Engines</h4>
    <div class="engRow">${Array.from({ length: S.spec.eng }, (_, i) => `<div class="engCol"><b>Engine ${i + 1}</b><span>N1 ${Math.round(s.eng.n1[i])}%</span>
      ${s.eng.running[i] ? `<button data-ss="${i}" class="sbtn red">Stop</button>` : `<button data-se="${i}" class="sbtn">Start</button>`}</div>`).join('')}</div>
    <p class="fuelLine">Fuel ${(s.fuel.kg / 1000).toFixed(1)} of ${(S.spec.fuel / 1000).toFixed(0)} t. ${Math.round(s.pax)} of ${S.spec.pax} passengers.</p>`;
  if (tab === 'gnd') {
    const g = S.gnd;
    const row = (name, state, key, label) => `<div class="gRow"><div>${name}<small>${state}</small></div><button data-req="${key}" class="sbtn">${label}</button></div>`;
    body.innerHTML = `<div class="gList">
      ${row('Pushback tug', g.phase === 'atstand' ? 'Ready at stand A2' : 'Only from the stand', 'push', 'Push back')}
      ${row('Fuel truck', g.refuel ? `Pumping, ${Math.round(s.fuel.kg / 1000)} t` : `${(s.fuel.kg / 1000).toFixed(1)} t on board`, 'fuel', 'Refuel')}
      ${row('Passengers', g.boarding ? `Boarding, ${Math.round(g.boardP * 100)}%` : `${Math.round(s.pax)} of ${S.spec.pax} aboard`, 'board', 'Board')}
      ${row('Baggage', g.bagging ? `${Math.round(g.bagP * 100)}%` : g.bag === 'depot' ? 'Waiting' : 'On the way', 'bag', 'Load')}
      ${row('Wheel chocks', s.chocks ? 'In place' : 'Removed', 'chocks', s.chocks ? 'Remove' : 'Place')}
      ${row('Ground power', s.gpu.on ? 'Connected' : 'Off', 'gpu', s.gpu.on ? 'Disconnect' : 'Connect')}
    </div>
    <h4>Radio</h4>
    <div class="atcBtns">
      <button data-atc="taxi" class="sbtn">Request taxi</button><button data-atc="takeoff" class="sbtn">Request takeoff</button>
      <button data-atc="approach" class="sbtn">Request ILS 27</button><button data-atc="parked" class="sbtn">Report parked</button>
    </div>`;
  }
  if (tab === 'door') body.innerHTML = `
    <button data-evac class="sbtn wide ${s.evacArmed ? 'red' : ''}">${s.evacArmed ? 'Evacuation slides armed' : 'Arm evacuation slides'}</button>
    <div class="gList">${s.doors.length ? s.doors.map(d => `<div class="gRow"><div>Door ${d.id}<small>${d.open ? 'Open' : 'Closed'}</small></div><button data-door="${d.id}" class="sbtn">${d.open ? 'Close' : 'Open'}</button></div>`).join('') : '<p class="note">This aircraft has no doors to open.</p>'}</div>`;
  if (tab === 'ckl') {
    const items = S.checklist || [], done = items.filter(i => i[1]).length;
    body.innerHTML = `<p class="cklHead">Before takeoff, ${done} of ${items.length} done</p>` +
      items.map(i => `<div class="cklItem ${i[1] ? 'ok' : ''}">${icon(i[1] ? 'check' : 'crosshair')}<span>${i[0]}</span></div>`).join('');
  }
  body.scrollTop = keep;
}

// ---------- pause, crash and results ----------
function buildScreens() {
  el.pause = add(`<div class="overlay" id="pause" hidden role="dialog" aria-label="Paused"><div class="sheet">
    <h2>Paused</h2>
    <dl class="stats"></dl>
    <div class="chips" data-g="time"></div><div class="chips" data-g="weather"></div>
    <div class="sheetBtns">
      <button class="btn primary" data-a="resume">${icon('play')} Resume</button>
      <button class="btn" data-a="restart">${icon('rotate-ccw')} Restart</button>
      <button class="btn" data-a="photo">${icon('aperture')} Photo mode</button>
      <button class="btn" data-a="exit">${icon('log-out')} Main menu</button>
    </div>
    <p class="mapData"></p>
    <footer class="signature">${credit}</footer></div></div>`);
  el.result = add(`<div class="overlay" id="result" hidden role="dialog" aria-label="Flight result"><div class="sheet">
    <div class="bigGrade"></div><h2></h2><p class="sub"></p><dl class="stats"></dl><p class="xp"></p>
    <div class="sheetBtns"></div><footer class="signature">${credit}</footer></div></div>`);
  el.crash = add(`<div class="overlay" id="crash" hidden role="alertdialog" aria-label="Crashed"><div class="sheet">
    <h2>Crashed</h2><p class="sub"></p>
    <div class="sheetBtns"><button class="btn primary" data-a="restart">${icon('rotate-ccw')} Try again</button><button class="btn" data-a="exit">${icon('log-out')} Main menu</button></div>
    <footer class="signature">${credit}</footer></div></div>`);
  for (const o of [el.pause, el.result, el.crash]) o.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    click();
    if (d.set) { setOpt(d.set, d.value); fillPause(); return; }
    if (d.a === 'resume') togglePause(false);
    if (d.a === 'stay') el.result.hidden = true;
    if (d.a === 'restart') { closeAll(); act.restart(); }
    if (d.a === 'exit') { closeAll(); act.exit(); }
    if (d.a === 'photo') { closeAll(); S.paused = false; act.photo(); }
    if (d.a === 'next') { closeAll(); act.mission(MISSIONS.find(m => m.id === d.id)); }
  });
}
const stat = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
function statRows(st) {
  return stat('Flight time', fmtT(st.time)) + stat('Distance', `${(st.dist / 1000).toFixed(1)} km`) + stat('Highest', `${Math.round(st.maxAlt * FT).toLocaleString('en-IN')} ft`)
    + stat('Fastest', `${Math.round(st.maxSpd * KTS)} kt`) + stat('Touchdown', st.landFpm ? `${Math.round(st.landFpm)} ft/min` : 'Still flying');
}
// what the city around you is made of right now, and who the map data belongs to
function mapData() {
  const s = liveStatus(), n = s.drawn.toLocaleString('en-IN');
  const city = s.drawn ? `${n} real buildings around you, from ${s.source}` : s.pending ? 'Real buildings are still loading' : s.errors ? 'Real buildings could not load' : 'No mapped buildings around you';
  return `${city}. ${s.imagery ? 'Satellite photos are on' : 'Satellite photos have not loaded'}.<small>Imagery © Esri, Maxar, Earthstar Geographics. Map data © OpenStreetMap contributors, Google, Microsoft, Overture Maps.</small>`;
}
function fillPause() {
  $('.mapData', el.pause).innerHTML = mapData();
  $('.stats', el.pause).innerHTML = statRows({ time: S.t - S.stats.t0, dist: S.stats.dist, maxAlt: S.stats.maxAlt, maxSpd: S.stats.maxSpd, landFpm: S.stats.tdCount ? S.stats.landFpm : 0 });
  const mission = activeMission();
  for (const [g, list, value] of [['time', TIMES, opt.time], ['weather', WEATHERS, opt.weather]]) {
    const box = $(`[data-g="${g}"]`, el.pause);
    box.hidden = !!mission;
    box.innerHTML = list.map(x => `<button data-set="${g}" data-value="${x.id}" class="${x.id === value ? 'on' : ''}">${x.name}</button>`).join('');
  }
}
export function togglePause(force) {
  if (S.mode !== 'fly' || S.crashed || !el.result.hidden) return;
  const want = force ?? el.pause.hidden;
  S.paused = want; el.pause.hidden = !want;
  if (want) { hush(); toggleOps(false); toggleMap(false); fillPause(); }
}
function closeAll() { el.pause.hidden = el.result.hidden = el.crash.hidden = true; }

function showResult({ grade, title, sub, lines, xp, buttons }) {
  const g = $('.bigGrade', el.result);
  g.textContent = grade || ''; g.className = `bigGrade g${grade || 'X'}`; g.hidden = !grade;
  $('h2', el.result).textContent = title; $('.sub', el.result).textContent = sub;
  $('.stats', el.result).innerHTML = lines.map(([k, v]) => stat(k, v)).join('');
  $('.xp', el.result).textContent = xp ? `+${xp} XP` : '';
  $('.sheetBtns', el.result).innerHTML = buttons;
  el.result.hidden = false; el.pause.hidden = true; toggleOps(false); toggleMap(false);
}

// ---------- messages ----------
function radio(who, text) {
  const names = { TWR: 'Tower', ATC: 'Control', APP: 'Approach', GND: 'Ground', RAMP: 'Ramp', SYS: 'Aircraft', CABIN: 'Cabin', CAPT: 'Captain', GATE: 'Gate', ATIS: 'Airport info' };
  const d = make('<div class="atcLine"><b></b><span></span></div>');
  d.firstChild.textContent = names[who] || who; d.lastChild.textContent = text;
  el.atc.appendChild(d);
  const max = document.body.classList.contains('touch') ? 2 : 3;
  while (el.atc.children.length > max) el.atc.firstChild.remove();
  setTimeout(() => { d.classList.add('fade'); setTimeout(() => d.remove(), 900); }, 8000);
  sayRadio(who, text);
}
export function toast(text) {
  const d = make('<div class="toast"></div>'); d.textContent = text;
  el.toasts.appendChild(d);
  while (el.toasts.children.length > 3) el.toasts.firstChild.remove();
  setTimeout(() => { d.classList.add('fade'); setTimeout(() => d.remove(), 700); }, 3200);
}
const queue = [];
let showing = false;
function banner(html, cls, sound) {
  queue.push({ html, cls, sound });
  if (!showing) nextBanner();
}
function nextBanner() {
  const b = queue.shift();
  if (!b) { showing = false; return; }
  showing = true;
  el.banner.innerHTML = `<div class="card ${b.cls}">${b.html}</div>`;
  b.sound?.();
  setTimeout(() => { el.banner.firstChild?.classList.add('out'); setTimeout(() => { el.banner.innerHTML = ''; nextBanner(); }, 320); }, 3100);
}

function wire() {
  bus.on('atc', d => radio(d.who, d.text));
  bus.on('toast', t => toast(t));
  bus.on('sysChanged', () => renderTab());
  bus.on('wpNext', () => toast(`Next waypoint: ${WAYPTS[S.nav.wpt].n}`));
  bus.on('apOff', () => { toast('Autopilot off. You have control.'); chime(); });
  bus.on('crash', reason => { closeAll(); toggleOps(false); toggleMap(false); hush(); $('.sub', el.crash).textContent = reason; el.crash.hidden = false; buzz(420); thud(true); });
  bus.on('touchdown', ({ fpm }) => { thud(fpm > 350); buzz(fpm > 350 ? 90 : 35); });
  bus.on('landed', ({ fpm, grade, where }) => banner(`<span class="grade g${grade.g}">${grade.g}</span><div><b>${grade.name}</b><small>${Math.round(fpm)} ft/min ${where}</small></div><em>+${grade.xp} XP</em>`, 'landing'));
  bus.on('discover', l => banner(`<span class="stamp">${icon('map-pin')}</span><div><b>${l.name}</b><small>Stamped in your passport</small></div><em>+40 XP</em>`, 'found', discoverSound));
  bus.on('achievement', a => banner(`<span class="stamp">${icon('trophy')}</span><div><b>${a.name}</b><small>${a.desc}</small></div><em>+${a.xp} XP</em>`, 'award', discoverSound));
  bus.on('rankUp', r => banner(`${epaulette(r, 30)}<div><b>Promoted to ${r.name}</b><small>New rank in your logbook</small></div>`, 'rank', fanfare));
  bus.on('flash', () => { el.flash.classList.remove('go'); void el.flash.offsetWidth; el.flash.classList.add('go'); buzz(25); });
  bus.on('houseFound', t => { house = t; });
  bus.on('attribution', what => {
    const s = $('.src', el.credit), add = what === 'imagery' ? 'Imagery © Esri, Maxar, Earthstar Geographics' : 'Buildings © Google, Microsoft, OpenStreetMap';
    if (!s.textContent.includes(add)) s.textContent += `${s.textContent ? '. ' : ''}${add}`;
  });
  bus.on('flightComplete', st => {
    const grade = st.landFpm ? gradeFor(st.landFpm).g : null;
    showResult({ grade, title: 'Flight complete', sub: 'Parked on stand A2 with the chocks in.', lines: [['Flight time', fmtT(st.time)], ['Distance', `${(st.dist / 1000).toFixed(1)} km`], ['Highest', `${Math.round(st.maxAlt * FT)} ft`], ['Touchdown', st.landFpm ? `${Math.round(st.landFpm)} ft/min` : 'None']],
      buttons: `<button class="btn primary" data-a="restart">${icon('rotate-ccw')} Fly again</button><button class="btn" data-a="exit">${icon('log-out')} Main menu</button><button class="btn" data-a="stay">Stay in the cockpit</button>` });
  });
  bus.on('missionEnd', r => setTimeout(() => {
    if (S.mode !== 'fly') return;
    const i = MISSIONS.indexOf(r.m), next = MISSIONS[i + 1];
    showResult({ grade: r.ok ? r.grade : null, title: r.ok ? `${r.m.name} complete` : `${r.m.name} not completed`,
      sub: r.ok ? `Flight ${r.m.code}. Grade ${r.grade}.` : r.m.kind === 'rings' ? 'Fly through at least six in ten of the rings to pass.' : 'Touch down on the runway to pass.',
      lines: r.lines, xp: r.xp,
      buttons: `<button class="btn primary" data-a="restart">${icon('rotate-ccw')} ${r.ok ? 'Fly it again' : 'Try again'}</button>`
        + (r.ok && next ? `<button class="btn" data-a="next" data-id="${next.id}">${icon('plane-takeoff')} Next: ${next.code}</button>` : '')
        + `<button class="btn" data-a="exit">${icon('log-out')} Main menu</button><button class="btn" data-a="stay">Keep flying</button>` });
  }, 1400));
  onOpt(k => { if (k === 'sound') el.top.querySelector('[data-a="sound"]').innerHTML = icon(opt.sound ? 'volume-2' : 'volume-x'); });
  el.top.querySelector('[data-a="sound"]').innerHTML = icon(opt.sound ? 'volume-2' : 'volume-x');
}

export function uiShowFlight() {
  closeAll(); toggleOps(false); toggleMap(false);
  el.fly.hidden = false;
  el.atc.innerHTML = ''; el.toasts.innerHTML = ''; el.banner.innerHTML = ''; queue.length = 0; showing = false;
}
export function uiHideFlight() {
  closeAll(); toggleOps(false); toggleMap(false); hush();
  el.fly.hidden = true;
}
export const overlayOpen = () => !el.crash.hidden || !el.result.hidden || !el.pause.hidden;

// ---------- every frame ----------
const v = new THREE.Vector3();
function marker(camera) {
  const o = objective();
  const t = o || (house && S.mode === 'fly' && Math.hypot(S.p.x - house.x, S.p.z - house.z) > 500 ? { x: house.x, y: 90, z: house.z, title: 'Your house', step: 'Follow the beacon', name: house.name, dist: Math.hypot(S.p.x - house.x, S.p.z - house.z) } : null);
  if (!t) { el.objective.hidden = el.marker.hidden = true; return; }
  const km = t.dist >= 950 ? `${(t.dist / 1000).toFixed(1)} km` : `${Math.round(t.dist / 10) * 10} m`;
  el.objective.hidden = false;
  $('b', el.objective).textContent = t.title;
  $('span', el.objective).textContent = o ? `${t.step}: ${t.name}` : t.step;
  $('em', el.objective).textContent = km;
  $('i', el.objective).textContent = t.time || '';
  // on screen: a tag over the target. Off screen: an arrow at the edge pointing to it
  v.set(t.x, t.y, t.z).applyMatrix4(camera.matrixWorldInverse);
  const behind = v.z > 0;
  v.applyMatrix4(camera.projectionMatrix);
  let x = v.x, y = v.y;
  if (behind) { x = -x; y = -y; }
  const inside = !behind && Math.abs(x) < 0.86 && Math.abs(y) < 0.72;
  const arrow = $('.arrow', el.marker);
  if (!inside) {
    if (behind && Math.hypot(x, y) < 0.01) y = -1;
    const a = Math.atan2(x * innerWidth, y * innerHeight);
    x = Math.sin(a) * 0.8; y = Math.cos(a) * 0.62;
    arrow.style.transform = `rotate(${a - Math.PI / 4}rad)`;
  }
  el.marker.hidden = false;
  el.marker.classList.toggle('off', !inside);
  el.marker.style.transform = `translate(${((x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - y) / 2 * innerHeight).toFixed(1)}px)`;
  $('span', el.marker).textContent = km;
}

function warnings() {
  const s = S.sys, w = [];
  if (S.stall) w.push(['warn', 'Stall']);
  if (S.overspeed) w.push(['caut', 'Overspeed']);
  if (!S.onGround && S.agl < 250 && S.vs < -4 && !S.ctl.gear && !S.spec.heli) w.push(['warn', 'Too low, gear up']);
  if (s.bat.on && s.bat.lvl < 20 && !s.eng.running.some(Boolean)) w.push(['warn', 'Battery low']);
  if (s.fuel.kg < S.spec.fuel * 0.08) w.push(['caut', 'Fuel low']);
  if (s.pbrk && S.onGround && S.ctl.thr > 0.2) w.push(['caut', 'Park brake is on']);
  if (s.doors.some(d => d.open) && !S.onGround) w.push(['warn', 'Door open']);
  const html = w.map(([c, t]) => `<span class="${c}">${t}</span>`).join('');
  if (el.warn._html !== html) { el.warn._html = html; el.warn.innerHTML = html; }
}
const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
function readouts() {
  const fixed = S.spec.heli, flap = fixed ? '—' : String(S.spec.flaps[S.ctl.flaps]), pct = `${Math.round(S.ctl.thr * 100)}%`;
  const states = {
    gear: [fixed ? 'Fixed' : S.ctl.gear ? 'Down' : 'Up', !!S.ctl.gear && !fixed], spoil: [S.ctl.spoiler ? 'Out' : 'In', !!S.ctl.spoiler],
    brake: [S.sys.pbrk ? 'Parked' : S.ctl.brake ? 'On' : 'Off', !!(S.ctl.brake || S.sys.pbrk)], rev: [S.ctl.rev ? 'On' : 'Off', S.ctl.rev],
    ap: [S.nav.ap ? (S.nav.locMode ? 'ILS' : 'On') : 'Off', S.nav.ap], athr: [S.nav.athr ? `${Math.round((S.nav.tgtSpd || S.v) * KTS)} kt` : 'Off', S.nav.athr],
  };
  set($('.thr output', el.bar), pct);
  const range = $('.thr input', el.bar); if (document.activeElement !== range) range.value = Math.round(S.ctl.thr * 100);
  set($('.flaps b', el.bar), flap);
  for (const [c, [text, on]] of Object.entries(states)) {
    const b = $(`[data-c="${c}"]`, el.bar); set($('b', b), text); b.classList.toggle('on', !!on);
    const t = $(`[data-c="${c}"]`, el.touch); if (t) t.classList.toggle('on', !!on);
  }
  const lever = $('#lever', el.touch);
  lever.style.setProperty('--thr', S.ctl.thr.toFixed(3));
  set($('output', lever), pct);
}

export function uiUpdate(dt, camera) {
  if (S.mode !== 'fly' || !S.sys) return;
  marker(camera);
  warnings();
  updateVoice();
  instT += dt;
  if (instT > 0.1) {
    instT = 0; readouts();
    if (S.ac?.panel && S.view === 'cockpit') drawPanel(S.ac.panel);
  }
  miniT += dt;
  const mini = !document.body.classList.contains('touch') && opt.minimap && innerWidth >= 900 && el.ops.hidden;
  if (el.mini.hidden === mini) el.mini.hidden = !mini;
  if (mini && miniT > 0.08) { miniT = 0; drawMini(el.mini.firstChild); }
  opsT += dt;
  if (opsT > 1.5 && !el.ops.hidden) { opsT = 0; renderTab(); }
  updateMap();
}
export { toggleMap, mapIsOpen };
