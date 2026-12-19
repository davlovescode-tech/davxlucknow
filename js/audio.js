// FLYX Lucknow - WebAudio engine/wind/warnings
let ctx = null, master = null;
let engSrc = null, engFilter = null, engGain = null;
let windSrc = null, windFilter = null, windGain = null;
let heliLfo = null, heliLfoGain = null;
let muted = false;

function noiseBuffer(c) {
  const len = c.sampleRate * 2;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const wn = Math.random() * 2 - 1; last = (last + 0.02 * wn) / 1.02; d[i] = last * 3.5; }
  return buf;
}

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(ctx.destination);
    const nb = noiseBuffer(ctx);
    // engine rumble
    engSrc = ctx.createBufferSource(); engSrc.buffer = nb; engSrc.loop = true;
    engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 220;
    engGain = ctx.createGain(); engGain.gain.value = 0;
    engSrc.connect(engFilter); engFilter.connect(engGain); engGain.connect(master);
    engSrc.start();
    // rotor chop
    heliLfo = ctx.createOscillator(); heliLfo.type = 'sine'; heliLfo.frequency.value = 14;
    heliLfoGain = ctx.createGain(); heliLfoGain.gain.value = 0;
    heliLfo.connect(heliLfoGain); heliLfoGain.connect(engGain.gain);
    heliLfo.start();
    // wind
    windSrc = ctx.createBufferSource(); windSrc.buffer = nb; windSrc.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 900; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    windSrc.start();
  } catch (e) { ctx = null; }
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.85; }

export function updateAudio(dt, n1, spd, heli, airborne) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const nv = Math.min(1, Math.max(0, n1 / 100));
  if (engGain) {
    engGain.gain.setTargetAtTime(nv * (heli ? 0.32 : 0.4) + (nv > 0.05 ? 0.03 : 0), t, 0.2);
    engFilter.frequency.setTargetAtTime(150 + nv * 1100, t, 0.25);
  }
  if (heliLfoGain) heliLfoGain.gain.setTargetAtTime(heli && nv > 0.05 ? nv * 0.16 : 0, t, 0.2);
  if (heliLfo) heliLfo.frequency.setTargetAtTime(9 + nv * 10, t, 0.3);
  if (windGain) windGain.gain.setTargetAtTime(airborne ? Math.min(0.5, spd / 160) : Math.min(0.12, spd / 220), t, 0.3);
  if (windFilter) windFilter.frequency.setTargetAtTime(500 + spd * 8, t, 0.3);
}

export function beep(freq = 660, dur = 0.09, vol = 0.22) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'square'; o.frequency.value = freq;
  g.gain.value = vol;
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g); g.connect(master);
  o.start(); o.stop(ctx.currentTime + dur + 0.02);
}
export function chime() {
  if (!ctx || muted) return;
  beep(880, 0.14, 0.1); setTimeout(() => beep(1175, 0.18, 0.1), 140);
}
export function click() { beep(2200, 0.03, 0.06); }
export function stallWarn() { beep(520, 0.28, 0.3); }
export function gearWarn() { beep(400, 0.4, 0.24); }
