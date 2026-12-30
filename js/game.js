// FlyDav Lucknow - the pilot's career: XP, ranks, achievements, landmarks and the logbook
import { CFG, S, DATA, bus, KTS } from './g.js';
import { envState } from './live.js';

const KEY = 'flydav-pilot';
export const RANKS = [
  { name: 'Cadet', xp: 0, stripes: 0 },
  { name: 'Second Officer', xp: 400, stripes: 1 },
  { name: 'First Officer', xp: 1200, stripes: 2 },
  { name: 'Senior First Officer', xp: 2800, stripes: 3 },
  { name: 'Captain', xp: 5500, stripes: 4 },
  { name: 'Nawab of the Skies', xp: 10000, stripes: 4, gold: true },
];
const STAMPS = ['Bara Imambara', 'Rumi Darwaza', 'Clock Tower', 'Chhattar Manzil', 'The Residency', 'La Martiniere', 'Vidhan Bhawan', 'Hazratganj',
  'Aminabad', 'Charbagh Rly Stn', 'Lucknow University', 'Sikandar Bagh', 'Dilkusha', 'Gomti Barrage', 'Gomti Nagar', 'Ambedkar Park',
  'Janeshwar Mishra Pk', 'Ekana Stadium', 'Kukrail Forest', 'Lucknow Airport VILK'];
export const LANDMARKS = STAMPS.map(n => DATA.pois.find(p => p.n === n)).filter(Boolean)
  .map(p => ({ id: p.n, name: p.n === 'Charbagh Rly Stn' ? 'Charbagh station' : p.n === 'Janeshwar Mishra Pk' ? 'Janeshwar Mishra Park' : p.n === 'Lucknow Airport VILK' ? 'Amausi airport' : p.n, x: p.x, z: p.z }));

export const ACHIEVEMENTS = [
  { id: 'wheels', name: 'Wheels up', desc: 'Take off for the first time', xp: 50 },
  { id: 'down', name: 'Welcome to Lucknow', desc: 'Land in one piece', xp: 50 },
  { id: 'butter', name: 'Butter', desc: 'Touch down softer than 120 feet a minute', xp: 150 },
  { id: 'runway', name: 'On the numbers', desc: 'Land on runway 09/27', xp: 100 },
  { id: 'tourist', name: 'Tourist', desc: 'Stamp 5 landmarks', xp: 100 },
  { id: 'lucknowi', name: 'Pakka Lucknowi', desc: 'Stamp every landmark', xp: 500 },
  { id: 'rooftop', name: 'Rooftop run', desc: 'Cross Hazratganj below 500 feet, fast', xp: 150 },
  { id: 'night', name: 'Night owl', desc: 'Land after dark', xp: 100 },
  { id: 'rain', name: 'Rain rider', desc: 'Land in a monsoon storm', xp: 200 },
  { id: 'rotor', name: 'Rotorhead', desc: 'Set the helicopter down', xp: 80 },
  { id: 'heavy', name: 'Heavy metal', desc: 'Land the A380', xp: 150 },
  { id: 'home', name: 'Ghar wapsi', desc: 'Fly over your own house', xp: 80 },
  { id: 'shutter', name: 'Shutterbug', desc: 'Take a photo', xp: 40 },
  { id: 'board', name: 'Full departures board', desc: 'Finish every mission', xp: 500 },
];

const blank = () => ({ xp: 0, flights: 0, landings: 0, best: null, seconds: 0, air: null, metres: 0, seen: {}, done: {}, missions: {}, log: [] });
function load() {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch (e) { return blank(); }
}
export const pilot = load();
pilot.air ??= pilot.seconds; // time off the ground; logbooks from before it was counted start from the total
export function savePilot() {
  try { localStorage.setItem(KEY, JSON.stringify(pilot)); } catch (e) { /* storage blocked: lasts for this visit */ }
}

export function rankInfo(xp = pilot.xp) {
  let i = 0; while (i < RANKS.length - 1 && xp >= RANKS[i + 1].xp) i++;
  const rank = RANKS[i], next = RANKS[i + 1] || null;
  return { rank, next, progress: next ? (xp - rank.xp) / (next.xp - rank.xp) : 1 };
}
export function award(amount) {
  if (!amount) return;
  const before = rankInfo().rank;
  pilot.xp += Math.round(amount); savePilot();
  const after = rankInfo().rank;
  if (after !== before) bus.emit('rankUp', after);
}
export function achieve(id) {
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (!a || pilot.done[id]) return;
  pilot.done[id] = Date.now();
  bus.emit('achievement', a);
  award(a.xp);
}

export const GRADES = [
  { g: 'S', max: 120, name: 'Butter landing', xp: 200 },
  { g: 'A', max: 200, name: 'Smooth landing', xp: 140 },
  { g: 'B', max: 300, name: 'Good landing', xp: 90 },
  { g: 'C', max: 450, name: 'Firm landing', xp: 50 },
  { g: 'D', max: Infinity, name: 'Hard landing', xp: 20 },
];
export const gradeFor = fpm => GRADES.find(x => fpm < x.max);
const onRunway = (x, z) => Math.abs(z) < CFG.RWY.w && x > CFG.RWY.x0 - 40 && x < CFG.RWY.x1 + 40;
export function placeName(x, z) {
  if (onRunway(x, z)) return 'on runway 09/27';
  if (Math.hypot(x - CFG.HELIPAD.x, z - CFG.HELIPAD.z) < 30) return 'on the airport helipad';
  let best = null, bd = 1600;
  for (const c of DATA.clusters) { const d = Math.hypot(x - c.x, z - c.z); if (d < bd) { bd = d; best = c; } }
  return best ? `in ${best.n}` : 'in open country';
}

let airTime = 0, wasGround = true, tick = 0, saveTick = 0, house = null;
export function gameFlightStart() {
  airTime = S.onGround ? 0 : 10; wasGround = S.onGround;
  pilot.flights++; savePilot();
}

bus.on('houseFound', t => { house = t; });
bus.on('touchdown', ({ fpm, x, z }) => {
  if (S.mode !== 'fly' || airTime < 4) return; // bounces are not new landings
  airTime = 0;
  const grade = gradeFor(fpm), where = placeName(x, z);
  pilot.landings++;
  if (pilot.best === null || fpm < pilot.best) pilot.best = Math.round(fpm);
  pilot.log.unshift({ at: Date.now(), ac: S.spec.name, fpm: Math.round(fpm), g: grade.g, where });
  pilot.log.length = Math.min(pilot.log.length, 20);
  award(grade.xp);
  bus.emit('landed', { fpm, grade, where });
  achieve('down');
  if (grade.g === 'S') achieve('butter');
  if (onRunway(x, z)) achieve('runway');
  if (envState.night > 0.7) achieve('night');
  if (envState.storm > 0.5) achieve('rain');
  if (S.acId === 'dhruv') achieve('rotor');
  if (S.acId === 'a380') achieve('heavy');
});

export function updateGame(dt) {
  if (S.mode !== 'fly' || S.paused || S.crashed || !S.sys) return;
  pilot.seconds += dt;
  if (!S.onGround) { airTime += dt; pilot.air += dt; pilot.metres += S.v * dt; }
  if (wasGround && !S.onGround && S.v > 8) { achieve('wheels'); }
  wasGround = S.onGround;
  saveTick += dt; if (saveTick > 15) { saveTick = 0; savePilot(); }
  tick += dt; if (tick < 0.4) return; tick = 0;
  if (S.onGround) return;
  for (const l of LANDMARKS) {
    if (pilot.seen[l.id] || S.p.y > 1500 || Math.hypot(S.p.x - l.x, S.p.z - l.z) > 450) continue;
    pilot.seen[l.id] = Date.now();
    bus.emit('discover', l);
    award(40);
    const n = Object.keys(pilot.seen).length;
    if (n >= 5) achieve('tourist');
    if (n >= LANDMARKS.length) achieve('lucknowi');
  }
  const hz = LANDMARKS.find(l => l.id === 'Hazratganj');
  if (hz && !S.spec.heli && S.agl < 152 && S.v * KTS > 150 && Math.hypot(S.p.x - hz.x, S.p.z - hz.z) < 650) achieve('rooftop');
  if (house && Math.hypot(S.p.x - house.x, S.p.z - house.z) < 420 && S.p.y < 900) achieve('home');
}
