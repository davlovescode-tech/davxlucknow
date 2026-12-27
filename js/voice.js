// FlyDav Lucknow - spoken radio calls and height callouts, using the browser's own voice
import { S, FT } from './g.js';
import { opt } from './settings.js';

const can = () => 'speechSynthesis' in window && opt.voice && opt.sound;
function say(text, rate = 1.05, pitch = 1) {
  if (!can()) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-IN'; u.rate = rate; u.pitch = pitch; u.volume = opt.volume;
    speechSynthesis.speak(u);
  } catch (e) { /* no voices on this device */ }
}
export function hush() { try { speechSynthesis.cancel(); } catch (e) { /* unsupported */ } }

const RADIO = ['TWR', 'ATC', 'APP', 'GND'];
export function sayRadio(who, text) {
  if (!RADIO.includes(who)) return;
  say(text.replace(/FlyDav 2-1-3/g, 'Fly Dav two one three').replace(/\bILS\b/g, 'I L S').replace(/\bNM\b/g, 'miles')
    .replace(/fpm/g, 'feet per minute').replace(/\b27\b/g, 'two seven').replace(/260\/8/g, 'two six zero at eight'), 1.08, 0.92);
}

const CALLS = [[500, 'five hundred'], [100, 'one hundred'], [50, 'fifty'], [30, 'thirty'], [20, 'twenty'], [10, 'ten']];
let last = null;
export function updateVoice() {
  if (S.mode !== 'fly' || !S.spec || S.spec.heli || !S.ctl.gear || S.onGround || S.paused) { last = null; return; }
  const ft = S.agl * FT;
  if (last !== null && S.vs < -0.4) {
    for (const [h, words] of CALLS) if (last > h && ft <= h) { hush(); say(words, 1.25, 0.9); break; }
  }
  last = ft;
}
