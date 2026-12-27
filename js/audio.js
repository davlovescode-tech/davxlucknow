// FlyDav Lucknow - WebAudio engine, wind, rain, warnings and chimes
let ctx = null, master = null;
let engSrc = null, engFilter = null, engGain = null;
let windSrc = null, windFilter = null, windGain = null;
let heliLfo = null, heliLfoGain = null;
let rainGain = null;
let muted = false, level = 0.85;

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
    master = ctx.createGain(); master.gain.value = muted ? 0 : level; master.connect(ctx.destination);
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
    // rain on the airframe: the same noise, hissing
    const rainSrc = ctx.createBufferSource(), white = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = white.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.004 ? 1 : 0.35);
    rainSrc.buffer = white; rainSrc.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200;
    rainGain = ctx.createGain(); rainGain.gain.value = 0;
    rainSrc.connect(hp); hp.connect(rainGain); rainGain.connect(master);
    rainSrc.start();
  } catch (e) { ctx = null; }
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : level; }
export function setVolume(v) { level = v; if (master && !muted) master.gain.value = v; }
export function setRain(v) { if (rainGain) rainGain.gain.setTargetAtTime(v * 0.13, ctx.currentTime, 0.4); }
export function suspendAudio(on) { if (ctx) { if (on) ctx.suspend(); else ctx.resume(); } }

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

function tone(freq, at, dur, vol, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}
// a ring passed, a rank earned, a landmark found
export function ring(i = 0) { if (ctx && !muted) { const f = 660 * Math.pow(2, Math.min(i, 8) / 12); tone(f, 0, 0.35, 0.2); tone(f * 1.5, 0.07, 0.45, 0.14); } }
export function fanfare() { if (ctx && !muted) [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.5, 0.16, 'triangle')); }
export function discoverSound() { if (ctx && !muted) [587, 880, 1175].forEach((f, i) => tone(f, i * 0.085, 0.6, 0.12)); }
export function thud(hard) { if (ctx && !muted) { tone(hard ? 70 : 96, 0, 0.28, hard ? 0.5 : 0.25, 'triangle'); tone(880, 0, 0.09, 0.03, 'sawtooth'); } }
export function shutter() { if (ctx && !muted) { beep(1800, 0.025, 0.12); setTimeout(() => beep(900, 0.04, 0.12), 70); } }
export function thunder(vol = 1) {
  if (!ctx || muted) return;
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
  n.buffer = noiseBuffer(ctx); n.loop = true;
  f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.exponentialRampToValueAtTime(70, t + 2.4);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.85, t + 0.08);
  g.gain.exponentialRampToValueAtTime(vol * 0.25, t + 0.5); g.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.8);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
  n.connect(f); f.connect(g); g.connect(master);
  n.start(t); n.stop(t + 3);
}
