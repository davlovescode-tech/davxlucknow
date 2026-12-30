// FlyDav Lucknow - the home screen: free flight, departures board, hangar, leaderboard, logbook and settings
import { S } from './g.js';
import { icon } from './icons.js';
import { opt, setOpt, onOpt, liveryFor, setLivery } from './settings.js';
import { AC_SPECS, AC_BY_ID } from './aircraft.js';
import { LIVERIES, LIVERY } from './liveries.js';
import { TIMES, WEATHERS, liveReport } from './live.js';
import { pilot, rankInfo, LANDMARKS, ACHIEVEMENTS } from './game.js';
import { sendScore, fetchBoard, tidyName, nameFits } from './board.js';
import { MISSIONS } from './missions.js';
import { click } from './audio.js';

export const IG = 'https://instagram.com/chocosdealer';
let root = null, panel = null, hero = null, actions = null, section = 'fly', mission = MISSIONS[0].id;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const touch = () => matchMedia('(pointer: coarse)').matches;

export const paisley = `<svg class="paisley" viewBox="0 0 44 44" aria-hidden="true">
  <path d="M21 41C10 41 3 33 4 24c1-9 9-13 17-12 6 1 10-3 8-9 9 4 13 13 12 22-2 10-10 16-20 16z"/>
  <path class="run" d="M21 36c-7 0-12-5-11-11 1-6 6-9 12-8 7 1 13-2 13-7 2 4 2 9 1 14-2 7-8 12-15 12z"/>
  <circle cx="21" cy="26" r="4"/></svg>`;
export function epaulette(rank, width = 30) {
  let bars = '';
  for (let i = 0; i < rank.stripes; i++) bars += `<rect x="6" y="${43 - i * 7.5}" width="24" height="4" fill="#e8b75a"/>`;
  return `<svg class="epaulette" viewBox="0 0 36 56" width="${width}" aria-hidden="true">
    <path d="M3 11 18 2l15 9v43H3z" fill="${rank.gold ? '#7a5a1c' : '#161e4a'}" stroke="#e8b75a" stroke-width="1.4"/>
    <circle cx="18" cy="13.5" r="3.6" fill="#e8b75a"/>${bars}</svg>`;
}
export const credit = `<span>Made by <b>Daviccino</b></span><a href="${IG}" target="_blank" rel="noopener">@chocosdealer on Instagram</a>`;
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const flown = s => s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')} min` : `${Math.floor(s / 60)} min`;
const board = { by: 'time', data: {}, note: '' };

function boardList() {
  const by = board.by, d = board.data[by];
  if (!d) return '<p class="note">Loading the leaderboard…</p>';
  if (d.state === 'off') return '<p class="note">The leaderboard is not switched on yet. Your name is kept on this device, and your flights will count once it is.</p>';
  if (d.state !== 'ok') return '<p class="note">The leaderboard could not be reached. Check your connection.</p><button class="btn" data-a="reload">Try again</button>';
  if (!d.rows.length) return `<p class="note">No pilots here yet. ${by === 'time' ? 'Save a name and fly for a minute to be the first.' : 'Save a name and pass a mission to be the first.'}</p>`;
  const line = r => `<li class="${r.you ? 'you' : ''} ${r.rank <= 3 ? `top${r.rank}` : ''}"><b>${r.rank}</b>
    <span>${esc(r.name)}<small>${r.you ? 'You, ' : ''}${rankInfo(r.xp).rank.name}</small></span>
    <em>${by === 'time' ? flown(r.air) : `${r.done} of ${MISSIONS.length}<small>${r.pts} grade points</small>`}</em></li>`;
  const below = d.you && !d.rows.some(r => r.you) ? `<li class="gap" aria-hidden="true"></li>${line(d.you)}` : '';
  return `<div class="rHead"><span>Rank</span><span>Pilot</span><span>${by === 'time' ? 'Time in the air' : 'Missions passed'}</span></div>
    <ol>${d.rows.map(line).join('')}${below}</ol>`;
}
function boardNote(text) {
  board.note = text;
  const p = panel.querySelector('.callsign .note');
  if (p) p.textContent = text;
}
async function loadBoard() {
  const by = board.by;
  const sent = await sendScore({ now: true });
  if (sent?.state === 'taken') boardNote('That name is taken. Pick another one.');
  board.data[by] = await fetchBoard(by);
  const list = section === 'board' && board.by === by && panel.querySelector('.ranks');
  if (list) list.innerHTML = boardList();
}
async function saveName(typed) {
  const name = tidyName(typed);
  if (!nameFits(name)) return boardNote('Use 2 to 16 letters or numbers.');
  boardNote('Saving…');
  const out = await sendScore({ force: true, name });
  if (out.state === 'taken') return boardNote('That name is taken. Try another one.');
  if (out.state === 'name') return boardNote('That name is not allowed. Try another one.');
  if (out.state === 'banned') return boardNote('This device has been taken off the leaderboard.');
  if (out.state !== 'ok' && out.state !== 'off') return boardNote('Could not save just now. Try again in a moment.');
  setOpt('pilotName', out.name || name);
  pilotCard();
  const place = out.rank?.time;
  boardNote(out.state === 'off' ? 'Saved on this device.' : place ? `Saved. You are number ${place} for flight time.` : 'Saved. Fly for a minute to appear on the board.');
  loadBoard();
}
const date = t => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const chips = (name, list, value) => `<div class="chips" role="group" aria-label="${name}">${list.map(x =>
  `<button data-set="${name}" data-value="${x.id}" class="${x.id === value ? 'on' : ''}" aria-pressed="${x.id === value}">${icon(x.icon)}<span>${x.name}</span></button>`).join('')}</div>`;

function starts() {
  const heli = AC_BY_ID[opt.aircraft]?.heli;
  return heli ? [
    ['cruise', 'In the air over Gomti Nagar', 'Already flying'],
    ['ready', 'Airport helipad', 'Engines running, lift off when ready'],
    ['cold', 'Helipad, cold and dark', 'Start everything yourself'],
    ['approach', 'Coming in to the helipad', 'A short hop from touchdown'],
  ] : [
    ['cruise', 'In the air over Gomti Nagar', 'Already flying at 2,500 ft'],
    ['ready', 'Runway 27', 'Lined up and ready to roll'],
    ['cold', 'Stand A2, cold and dark', 'Start everything yourself'],
    ['approach', 'Final approach', '9 miles out with the autopilot flying the ILS'],
  ];
}
function liveLine() {
  const r = liveReport();
  return r ? `Outside now: ${r.temp}°C, ${r.sky.toLowerCase()}` : '';
}
const views = {
  fly: () => `
    <h2>Free flight</h2>
    <fieldset class="starts"><legend>Where to start</legend>
      ${starts().map(([id, name, sub]) => `<label class="start"><input type="radio" name="start" value="${id}" ${opt.start === id ? 'checked' : ''}><span><b>${name}</b><small>${sub}</small></span></label>`).join('')}
    </fieldset>
    <h3>Time of day</h3>${chips('time', TIMES, opt.time)}
    <h3>Weather <small class="liveNow">${liveLine()}</small></h3>${chips('weather', WEATHERS, opt.weather)}`,

  missions: () => {
    const m = MISSIONS.find(x => x.id === mission) || MISSIONS[0], rec = pilot.missions[m.id];
    const time = TIMES.find(t => t.id === m.time).name.toLowerCase(), wx = WEATHERS.find(w => w.id === m.weather).name.toLowerCase();
    return `
    <h2>Departures</h2>
    <div class="board" role="listbox" aria-label="Missions">
      <div class="bHead"><span>Flight</span><span>Mission</span><span>Grade</span></div>
      ${MISSIONS.map(x => {
        const g = pilot.missions[x.id]?.grade;
        return `<button role="option" aria-selected="${x.id === m.id}" class="${x.id === m.id ? 'on' : ''}" data-mission="${x.id}"><span class="code">${x.code}</span><span class="name">${x.name}</span><span class="grade ${g ? 'got' : ''}">${g || 'New'}</span></button>`;
      }).join('')}
    </div>
    <div class="brief">
      <h3>${m.name}</h3>
      <p>${m.brief}</p>
      <p class="meta">${AC_BY_ID[m.aircraft].name}, ${time}, ${wx}. Up to ${m.xp} XP.</p>
      ${rec?.time ? `<p class="meta">Your best time: ${clock(rec.time)}</p>` : ''}
      <button class="btn primary" data-a="mission">${icon('plane-takeoff')} Fly ${m.code}</button>
    </div>`;
  },

  hangar: () => {
    const sel = AC_BY_ID[opt.aircraft] || AC_SPECS[0], liv = LIVERY[liveryFor(sel.id)];
    const bar = (label, v) => `<span class="meter"><i>${label}</i><u><s style="width:${Math.round(v * 100)}%"></s></u></span>`;
    return `
    <h2>Hangar</h2>
    <div class="fleet" role="listbox" aria-label="Aircraft">
      ${AC_SPECS.map(a => `<button role="option" aria-selected="${a.id === sel.id}" class="${a.id === sel.id ? 'on' : ''}" data-ac="${a.id}">
        <span class="who"><b>${a.name}</b><small>${a.sub}</small></span>
        <span class="meters">${bar('Speed', a.stats.speed)}${bar('Agility', a.stats.agility)}${bar('Size', a.stats.size)}</span></button>`).join('')}
    </div>
    <h3>Livery</h3>
    <div class="swatches">
      ${LIVERIES.map(l => `<button class="swatch ${l.id === liv.id ? 'on' : ''}" data-livery="${l.id}" aria-pressed="${l.id === liv.id}">
        <i style="background:linear-gradient(135deg, ${l.swatch[0]} 0 55%, ${l.swatch[1]} 55% ${l.swatch[2] ? '78%' : '100%'}${l.swatch[2] ? `, ${l.swatch[2]} 78%` : ''})"></i><span>${l.name}</span></button>`).join('')}
    </div>
    <p class="note">${liv.note}.</p>`;
  },

  board: () => `
    <h2>Leaderboard</h2>
    <form class="callsign" novalidate>
      <label for="callsign">Your pilot name</label>
      <div><input id="callsign" type="text" maxlength="16" placeholder="Pick a nickname" autocomplete="off" spellcheck="false" enterkeyhint="done" value="${esc(opt.pilotName)}"><button class="btn primary" type="submit">Save</button></div>
      <p class="note" aria-live="polite">${esc(board.note || (opt.pilotName ? 'Your flights go on the board by themselves.' : 'Everyone can see it, so use a nickname.'))}</p>
    </form>
    <div class="seg" role="group" aria-label="Rank pilots by">${[['time', 'Flight time'], ['missions', 'Missions']].map(([v, n]) => `<button data-by="${v}" class="${board.by === v ? 'on' : ''}" aria-pressed="${board.by === v}">${n}</button>`).join('')}</div>
    <div class="ranks">${boardList()}</div>`,

  log: () => {
    const { rank, next, progress } = rankInfo(), seen = Object.keys(pilot.seen).length, done = Object.keys(pilot.done).length;
    return `
    <h2>Logbook</h2>
    <div class="rankBig">${epaulette(rank, 46)}<div><b>${rank.name}</b>
      <small>${pilot.xp.toLocaleString('en-IN')} XP${next ? `, ${(next.xp - pilot.xp).toLocaleString('en-IN')} to ${next.name}` : ''}</small>
      <i class="xpbar"><u style="width:${Math.round(progress * 100)}%"></u></i></div></div>
    <dl class="stats">
      <div><dt>Flights</dt><dd>${pilot.flights}</dd></div>
      <div><dt>Landings</dt><dd>${pilot.landings}</dd></div>
      <div><dt>Softest landing</dt><dd>${pilot.best === null ? 'None yet' : `${pilot.best} ft/min`}</dd></div>
      <div><dt>Time in the air</dt><dd>${flown(pilot.air)}</dd></div>
      <div><dt>Distance</dt><dd>${Math.round(pilot.metres / 1000).toLocaleString('en-IN')} km</dd></div>
    </dl>
    <h3>Landmark passport <small>${seen} of ${LANDMARKS.length}</small></h3>
    <ul class="stamps">${LANDMARKS.map(l => pilot.seen[l.id]
      ? `<li class="got"><b>${esc(l.name)}</b><small>${date(pilot.seen[l.id])}</small></li>`
      : `<li><b>${esc(l.name)}</b><small>Fly over it</small></li>`).join('')}</ul>
    <h3>Achievements <small>${done} of ${ACHIEVEMENTS.length}</small></h3>
    <ul class="achList">${ACHIEVEMENTS.map(a => `<li class="${pilot.done[a.id] ? 'got' : ''}">${icon(pilot.done[a.id] ? 'trophy' : 'lock')}<span><b>${a.name}</b><small>${a.desc}</small></span><em>${a.xp} XP</em></li>`).join('')}</ul>
    <h3>Recent landings</h3>
    ${pilot.log.length ? `<ul class="landings">${pilot.log.slice(0, 8).map(l => `<li><b class="g${l.g}">${l.g}</b><span>${esc(l.ac)}<small>${l.fpm} ft/min ${esc(l.where)}</small></span><em>${date(l.at)}</em></li>`).join('')}</ul>`
      : '<p class="note">No landings yet. Try Butter landing on the departures board.</p>'}`;
  },

  settings: () => {
    const sw = (key, label, help) => `<label class="switch"><span><b>${label}</b>${help ? `<small>${help}</small>` : ''}</span><input type="checkbox" data-toggle="${key}" ${opt[key] ? 'checked' : ''}><i></i></label>`;
    const slide = (key, label, min, max, step) => `<label class="slide"><span>${label}</span><input type="range" data-range="${key}" min="${min}" max="${max}" step="${step}" value="${opt[key]}"></label>`;
    return `
    <h2>Settings</h2>
    <h3>Graphics</h3>
    <div class="seg" role="group" aria-label="Graphics quality">${[['low', 'Low'], ['med', 'Medium'], ['high', 'High']].map(([v, n]) => `<button data-set="quality" data-value="${v}" class="${opt.quality === v ? 'on' : ''}" aria-pressed="${opt.quality === v}">${n}</button>`).join('')}</div>
    <h3>Sound</h3>
    ${sw('sound', 'Sound')}${slide('volume', 'Volume', 0, 1, 0.05)}${sw('voice', 'Spoken radio calls', 'Tower messages and height callouts')}
    <h3>Flying</h3>
    ${slide('sensitivity', 'Stick sensitivity', 0.5, 1.5, 0.05)}${sw('invert', 'Reverse up and down')}
    ${touch() ? sw('tilt', 'Tilt to steer', 'Hold the phone like a yoke') + sw('fullscreen', 'Full screen when flying') + sw('vibration', 'Vibration') : ''}
    <h3>On screen</h3>
    ${sw('gauges', 'Instruments')}${sw('labels', 'Landmark names')}${touch() ? '' : sw('minimap', 'Mini map')}
    <h3>Controls</h3>
    ${touch() ? '<p class="note">Left stick steers, the right slider is the throttle, and the two arrows are the rudder. Drag the view to look around.</p>' : `
    <dl class="keys">${[['↑ ↓ or W S', 'Nose down and up'], ['← →', 'Roll'], ['A D', 'Rudder and steering'], ['Shift and Ctrl', 'Throttle'], ['F, Shift F', 'Flaps out and in'],
      ['G', 'Landing gear'], ['Space', 'Spoilers'], ['B', 'Brakes'], ['R', 'Reverse thrust'], ['Y, T', 'Autopilot, autothrottle'], ['V or 1 to 6', 'Camera'], ['M', 'Map'],
      ['O', 'Photo mode'], ['I', 'Ground services'], ['H', 'Find my house'], ['N', 'Sound'], ['P or Esc', 'Pause']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`}`;
  },
};

function pilotCard() {
  const { rank, progress } = rankInfo(), name = opt.pilotName;
  root.querySelector('.pilotCard').innerHTML = `${epaulette(rank, 26)}<span><b>${esc(name || rank.name)}</b><i class="xpbar"><u style="width:${Math.round(progress * 100)}%"></u></i><small>${name ? `${rank.name}, ` : ''}${pilot.xp.toLocaleString('en-IN')} XP</small></span>`;
}
function render(keepScroll) {
  if (!root) return;
  const top = panel.scrollTop;
  panel.innerHTML = views[section]();
  panel.scrollTop = keepScroll ? top : 0;
  for (const b of root.querySelectorAll('.mNav [data-go]')) { b.classList.toggle('on', b.dataset.go === section); b.setAttribute('aria-current', b.dataset.go === section); }
  pilotCard();
  const a = AC_BY_ID[opt.aircraft] || AC_SPECS[0];
  hero.querySelector('.heroName').textContent = a.name;
  hero.querySelector('.heroSub').textContent = `${LIVERY[liveryFor(a.id)].name} livery`;
  hero.querySelector('.btn').hidden = section === 'missions';
  root.dataset.section = section;
}

function go(id) {
  if (id === 'house') { actions.finder(); return; }
  const changed = id !== section;
  if (changed) board.note = '';
  section = id; render(!changed);
  if (id === 'board') loadBoard();
}

export function initMenu(handlers) {
  actions = handlers;
  root = document.createElement('div'); root.id = 'menu'; root.hidden = true;
  root.innerHTML = `
    <header class="mHead">
      <div class="brand">${paisley}<div><h1>FlyDav</h1><p>Lucknow flight simulator</p></div></div>
      <button class="pilotCard" data-go="log" aria-label="Open your logbook"></button>
    </header>
    <nav class="mNav" aria-label="Main menu">
      ${[['fly', 'plane-takeoff', 'Free flight'], ['missions', 'flag', 'Missions'], ['hangar', 'plane', 'Hangar'], ['board', 'trophy', 'Leaderboard'], ['log', 'book-open', 'Logbook'], ['house', 'house', 'My house'], ['settings', 'sliders-horizontal', 'Settings']]
        .map(([id, ic, name]) => `<button data-go="${id}">${icon(ic)}<span>${name}</span></button>`).join('')}
    </nav>
    <main class="mPanel"></main>
    <div class="mHero">
      <div><p class="heroName"></p><p class="heroSub"></p></div>
      <button class="btn primary big" data-a="fly">${icon('plane-takeoff')} Start flight</button>
    </div>
    <footer class="mFoot">${credit}</footer>`;
  document.body.appendChild(root);
  panel = root.querySelector('.mPanel'); hero = root.querySelector('.mHero');
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    click();
    if (d.go) go(d.go);
    else if (d.a === 'fly') actions.fly();
    else if (d.a === 'mission') actions.mission(MISSIONS.find(m => m.id === mission));
    else if (d.a === 'reload') { delete board.data[board.by]; render(true); loadBoard(); }
    else if (d.by) { board.by = d.by; render(true); loadBoard(); }
    else if (d.set) { setOpt(d.set, d.value); render(true); }
    else if (d.mission) { mission = d.mission; render(true); }
    else if (d.ac) { setOpt('aircraft', d.ac); actions.preview(); render(true); }
    else if (d.livery) { setLivery(opt.aircraft, d.livery); actions.preview(); render(true); }
  });
  root.addEventListener('change', e => {
    const d = e.target.dataset;
    if (e.target.name === 'start') setOpt('start', e.target.value);
    if (d.toggle) { setOpt(d.toggle, e.target.checked); if (d.toggle === 'tilt' && e.target.checked) actions.tilt(); }
  });
  root.addEventListener('input', e => { const k = e.target.dataset.range; if (k) setOpt(k, +e.target.value); });
  root.addEventListener('submit', e => {
    e.preventDefault();
    const input = e.target.querySelector('#callsign');
    input.blur(); // put the phone's keyboard away
    saveName(input.value);
  });
}
export function showMenu(to) {
  if (to) section = to;
  root.hidden = false; render(false);
  if (section === 'board') loadBoard();
}
export function hideMenu() { root.hidden = true; }
export const menuSection = () => section;
// the part of the screen the menu leaves clear, so the aircraft can be framed in it
export function heroArea() {
  const W = innerWidth, H = innerHeight;
  if (!root || root.hidden) return { x0: 0, y0: 0, x1: W, y1: H };
  const p = panel.getBoundingClientRect();
  if (p.width < W * 0.8) return { x0: p.right, y0: 0, x1: W, y1: H }; // the panel is down the side
  const head = root.querySelector('.mHead').getBoundingClientRect(), nav = root.querySelector('.mNav').getBoundingClientRect();
  return { x0: 0, y0: head.bottom, x1: W, y1: nav.top }; // the panel is a sheet at the bottom
}
export function refreshMenu() {
  if (!root || root.hidden) return;
  if (section === 'fly') { const p = panel.querySelector('.liveNow'); if (p) p.textContent = liveLine(); }
  else if (section !== 'board') render(true); // redrawing would wipe a half-typed name
}
