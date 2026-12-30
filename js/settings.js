// FlyDav Lucknow - player preferences, remembered in this browser
const KEY = 'flydav-settings';
const DEFAULTS = {
  quality: 'high', sound: true, volume: 0.85, voice: true, vibration: true,
  sensitivity: 1, invert: false, tilt: false, fullscreen: true,
  gauges: true, labels: true, minimap: true,
  time: 'golden', weather: 'scattered',
  aircraft: 'a320', start: 'cruise', liveries: {}, pilotName: '',
};
function load() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) || {};
    // players who had picked the live sky before keep it
    if (localStorage.getItem('flyx-sky') === 'live') { saved.time ??= 'live'; saved.weather ??= 'live'; }
  } catch (e) { /* storage blocked */ }
  return saved;
}
export const opt = { ...DEFAULTS, ...load() };
const listeners = [];
export function setOpt(key, value) {
  opt[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch (e) { /* storage blocked: lasts for this visit */ }
  for (const f of listeners) f(key, value);
}
export const onOpt = f => listeners.push(f);
export const liveryFor = acId => opt.liveries[acId] || 'nawab';
export const setLivery = (acId, livery) => setOpt('liveries', { ...opt.liveries, [acId]: livery });
