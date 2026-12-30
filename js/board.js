// FlyDav Lucknow - the global leaderboard: your pilot name, and the scores sent to it
import { S, bus } from './g.js';
import { opt } from './settings.js';
import { pilot } from './game.js';
import { MISSIONS } from './missions.js';

const API = '/api/leaderboard';
const ID_KEY = 'flydav-id';
const POINTS = { S: 5, A: 4, B: 3, C: 2, D: 1 };

// a secret number for this device, so that only it can change its own entry
let id = null;
function pilotId() {
  if (id) return id;
  try { id = localStorage.getItem(ID_KEY); } catch (e) { /* storage blocked */ }
  if (!/^[a-f0-9-]{32,40}$/.test(id || '')) {
    id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(ID_KEY, id); } catch (e) { /* lasts for this visit */ }
  }
  return id;
}

export const tidyName = raw => String(raw).normalize('NFKC').replace(/\s+/g, ' ').trim();
export const nameFits = name => /^[\p{L}\p{M}\p{N} _.-]+$/u.test(name) && /[\p{L}\p{N}]/u.test(name) && [...name].length >= 2 && [...name].length <= 16;

function score() {
  const grades = MISSIONS.map(m => pilot.missions[m.id]?.grade).filter(Boolean);
  return { air: Math.floor(pilot.air), done: grades.length, pts: grades.reduce((sum, g) => sum + POINTS[g], 0), xp: pilot.xp };
}

async function ask(url, init) {
  try {
    const r = await fetch(url, init);
    const out = await r.json().catch(() => ({}));
    return r.ok && out.ok ? { ...out, state: 'ok' } : { state: out.error || 'error' };
  } catch (e) {
    return { state: 'error' };
  }
}

let sent = '', sentAt = 0, failed = false, refused = false;
// Sends this pilot's scores. Gives back what happened, or null when there was nothing to send.
// force: send even if nothing changed. now: do not wait the usual two minutes since the last time.
export async function sendScore({ force = false, now = false, name = opt.pilotName, keepalive = false } = {}) {
  if (!name) return null;
  const mine = score(), sig = [name, Math.floor(mine.air / 60), mine.done, mine.pts].join();
  if (!force) {
    if (refused || sig === sent) return null;
    if (Date.now() - sentAt < (now && !failed ? 5000 : 120000)) return null; // the free store plan counts every write
  }
  sentAt = Date.now();
  const out = await ask(API, { method: 'POST', keepalive, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: pilotId(), name, ...mine }) });
  failed = out.state !== 'ok';
  refused = ['off', 'taken', 'name', 'banned'].includes(out.state); // asking again would get the same answer
  if (!failed) sent = sig;
  return out;
}

export const fetchBoard = by => ask(`${API}?by=${by}`, { cache: 'no-store', headers: { 'x-pilot': pilotId() } });

export function initBoard() {
  setInterval(() => sendScore({ now: S.mode === 'menu' }), 15000);
  bus.on('missionEnd', () => setTimeout(() => sendScore({ now: true }), 1000));
  document.addEventListener('visibilitychange', () => { if (document.hidden) sendScore({ now: true, keepalive: true }); });
  sendScore(); // whatever was flown without a connection
}
