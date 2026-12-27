// FlyDav house liveries, painted onto canvas textures. All of the artwork is original:
// zardozi paisley, chikankari thread-work, a sunset over the Gomti and a night scheme.
import * as THREE from 'three';

export const LIVERIES = [
  { id: 'nawab', name: 'Nawab', note: 'Midnight navy with a gold zardozi paisley', swatch: ['#141d3d', '#e4b65b'],
    base: '#131c3a', belly: '#0d142b', ink: '#ecc672', reg: '#f3ead2', door: '#8f7a45', frame: '#8a743f',
    engine: 0x131c3a, ring: 0xd9ab52, tip: 0xd9ab52, wing: 0xbdc3ce, glow: '#ffd29a', rough: 0.28, gloss: 0.7 },
  { id: 'chikan', name: 'Chikankari', note: 'Pearl white with indigo thread-work', swatch: ['#f4f1ea', '#2c3a8c'],
    base: '#f5f2ea', belly: '#e2ded3', ink: '#26337f', reg: '#26337f', door: '#8b90ad', frame: '#aab0c8',
    engine: 0xf2efe6, ring: 0x2c3a8c, tip: 0x2c3a8c, wing: 0xc3c8d0, glow: '#ffdcae', rough: 0.3, gloss: 0.7 },
  { id: 'sunset', name: 'Gomti sunset', note: 'White with a saffron to plum sweep', swatch: ['#f4a62a', '#e0527a', '#4d2469'],
    base: '#f7f5f1', belly: '#d9d6d6', ink: '#4d2469', reg: '#ffffff', door: '#8d8792', frame: '#a9a3ae',
    engine: 0x4d2469, ring: 0xf4a62a, tip: 0xf08a3c, wing: 0xc3c8d0, glow: '#ffd7a0', rough: 0.3, gloss: 0.7 },
  { id: 'neon', name: 'Neon night', note: 'Matte charcoal with cyan and magenta lines', swatch: ['#1a1d24', '#2fe0ef', '#ff3fa4'],
    base: '#1b1e25', belly: '#14161c', ink: '#eafcff', reg: '#2fe0ef', door: '#4a5263', frame: '#3b4252',
    engine: 0x1b1e25, ring: 0x2fe0ef, tip: 0x2fe0ef, wing: 0x3b414c, glow: '#c9f6ff', rough: 0.55, gloss: 0.25 },
];
export const LIVERY = Object.fromEntries(LIVERIES.map(l => [l.id, l]));

// Where things sit on each fuselage. z is metres along the aircraft (nose negative),
// deg is the angle down from the spine, so 90 is half way down the side.
export const LAYOUTS = {
  a320: {
    nose: -18.8, len: 37.6, circ: 12.7, tw: 2048, th: 1024, cheat: 92, sweep: 4.6,
    title: { z: -7.2, deg: 50, size: 1.6 }, city: { z: -13.9, deg: 108, size: 0.62 }, reg: { z: 12.6, deg: 90, size: 0.46, str: 'VT-DAV' },
    rows: [{ deg: 78, z0: -11.8, z1: 9.4, step: 0.54, w: 0.22, h: 0.36 }],
    doors: [[-13.4, 86, 0.9, 1.7], [-0.9, 86, 0.62, 0.92], [0.3, 86, 0.62, 0.92], [11.0, 86, 0.9, 1.7]],
    panes: [[[-17.25, 1], [-16.35, 1], [-15.95, 36], [-16.95, 44]], [[-16.85, 49], [-15.9, 41], [-15.35, 55], [-16.25, 66]], [[-15.75, 40], [-15.05, 45], [-14.85, 55], [-15.2, 56]]],
    fin: { h: 6.9, c0: 7.2, c1: 2.1 },
  },
  a380: {
    nose: -35.5, len: 71, circ: 25.6, tw: 4096, th: 1024, cheat: 109, sweep: 10,
    title: { z: -13, deg: 33, size: 2.9 }, city: { z: -29.5, deg: 108, size: 1.0 }, reg: { z: 25, deg: 92, size: 0.8, str: 'VT-NWB' },
    rows: [{ deg: 60, z0: -23, z1: 20, step: 0.66, w: 0.26, h: 0.4 }, { deg: 96, z0: -28, z1: 23, step: 0.66, w: 0.26, h: 0.4 }],
    doors: [[-24, 99, 1.1, 1.95], [-13, 99, 1.1, 1.95], [-1, 99, 1.1, 1.95], [11, 99, 1.1, 1.95], [20, 99, 1.1, 1.95], [-19.5, 61, 1.0, 1.7], [6, 61, 1.0, 1.7]],
    panes: [[[-33.6, 46], [-32.5, 44], [-32.0, 66], [-33.2, 70]], [[-32.3, 45], [-31.3, 50], [-30.9, 70], [-31.8, 67]], [[-31.1, 52], [-30.4, 58], [-30.1, 72], [-30.7, 70]]],
    fin: { h: 9.0, c0: 11, c1: 3.6 },
  },
  g650: {
    nose: -15, len: 30, circ: 10.7, tw: 2048, th: 1024, cheat: 94, sweep: 3.4,
    title: { z: -5.6, deg: 46, size: 1.25 }, city: { z: -10.6, deg: 110, size: 0.5 }, reg: { z: 9.3, deg: 80, size: 0.42, str: 'VT-CHK' },
    rows: [{ deg: 74, z0: -6.6, z1: 6.8, step: 1.32, w: 0.52, h: 0.62 }],
    doors: [[-8.4, 86, 0.95, 1.6]],
    panes: [[[-13.45, 1], [-12.55, 1], [-12.15, 36], [-13.15, 44]], [[-13.05, 49], [-12.1, 41], [-11.55, 56], [-12.45, 66]], [[-11.95, 41], [-11.25, 47], [-11.05, 57], [-11.4, 58]]],
    fin: { h: 4.7, c0: 4.8, c1: 1.9 },
  },
};

// ---------- canvas helpers ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); }
const goldFill = (c, x0, x1) => {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, '#b98a34'); g.addColorStop(0.3, '#f4d68c'); g.addColorStop(0.55, '#c8973d'); g.addColorStop(0.8, '#f1d083'); g.addColorStop(1, '#b3832f');
  return g;
};

// ---------- motifs (drawn in metres, centred on 0,0) ----------
// boteh / paisley: a full bulb that curls over into a pointed tip
export function paisleyPath(c, s) {
  c.beginPath();
  c.moveTo(0.30 * s, -0.26 * s);
  c.bezierCurveTo(0.34 * s, -0.46 * s, 0.14 * s, -0.56 * s, -0.05 * s, -0.46 * s);
  c.bezierCurveTo(-0.25 * s, -0.34 * s, -0.40 * s, -0.06 * s, -0.36 * s, 0.18 * s);
  c.bezierCurveTo(-0.32 * s, 0.44 * s, -0.08 * s, 0.53 * s, 0.11 * s, 0.46 * s);
  c.bezierCurveTo(0.34 * s, 0.37 * s, 0.39 * s, 0.09 * s, 0.26 * s, -0.06 * s);
  c.bezierCurveTo(0.14 * s, -0.20 * s, 0.07 * s, -0.31 * s, 0.15 * s, -0.35 * s);
  c.bezierCurveTo(0.22 * s, -0.39 * s, 0.27 * s, -0.34 * s, 0.30 * s, -0.26 * s);
  c.closePath();
}
function dotted(c, colour, width, gap) {
  c.strokeStyle = colour; c.lineWidth = width; c.lineCap = 'round';
  c.setLineDash([0.001, gap]); c.stroke(); c.setLineDash([]);
}
function flower(c, x, y, r, colour, petals = 6) {
  c.fillStyle = colour;
  for (let i = 0; i < petals; i++) {
    const a = i / petals * Math.PI * 2;
    c.beginPath(); c.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.46, r * 0.22, a, 0, 7); c.fill();
  }
  c.beginPath(); c.arc(x, y, r * 0.2, 0, 7); c.fill();
}
function paisleyMotif(c, s, ink, ground) {
  paisleyPath(c, s); c.fillStyle = ink; c.fill();
  c.save(); c.translate(-0.015 * s, 0.035 * s); paisleyPath(c, s * 0.78); c.fillStyle = ground; c.fill(); c.restore();
  c.save(); c.translate(-0.02 * s, 0.05 * s); paisleyPath(c, s * 0.62); dotted(c, typeof ink === 'string' ? ink : '#f1d083', s * 0.028, s * 0.062); c.restore();
  flower(c, -0.04 * s, 0.14 * s, s * 0.17, ink, 8);
  c.beginPath(); c.moveTo(-0.04 * s, -0.03 * s); c.quadraticCurveTo(0.08 * s, -0.16 * s, 0.0 * s, -0.27 * s);
  c.strokeStyle = ink; c.lineWidth = s * 0.022; c.lineCap = 'round'; c.stroke();
}
// the great gate of Lucknow in silhouette: piers, pointed arch, crest of blossoms and a canopy
function gateSilhouette(c, s, colour) {
  const u = s / 10;
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(-4.4 * u, 5 * u); c.lineTo(-4.4 * u, -0.2 * u); c.lineTo(-3.5 * u, -0.2 * u); c.lineTo(-3.5 * u, -0.8 * u);
  c.bezierCurveTo(-3.2 * u, -2.9 * u, -1.6 * u, -3.5 * u, 0, -3.6 * u);
  c.bezierCurveTo(1.6 * u, -3.5 * u, 3.2 * u, -2.9 * u, 3.5 * u, -0.8 * u);
  c.lineTo(3.5 * u, -0.2 * u); c.lineTo(4.4 * u, -0.2 * u); c.lineTo(4.4 * u, 5 * u); c.lineTo(2.3 * u, 5 * u);
  c.lineTo(2.3 * u, 1.6 * u);
  c.bezierCurveTo(2.2 * u, -0.3 * u, 0.9 * u, -0.9 * u, 0, -1.6 * u);
  c.bezierCurveTo(-0.9 * u, -0.9 * u, -2.2 * u, -0.3 * u, -2.3 * u, 1.6 * u);
  c.lineTo(-2.3 * u, 5 * u);
  c.closePath(); c.fill();
  for (let i = -5; i <= 5; i++) { // blossoms around the crest
    const a = i / 5 * 1.25;
    c.beginPath(); c.arc(Math.sin(a) * 3.55 * u, -0.45 * u - Math.cos(a) * 3.45 * u, 0.3 * u, 0, 7); c.fill();
  }
  c.fillRect(-1.0 * u, -4.9 * u, 2.0 * u, 1.1 * u);
  c.beginPath(); c.ellipse(0, -4.9 * u, 1.15 * u, 0.85 * u, 0, Math.PI, Math.PI * 2); c.fill();
  c.fillRect(-0.09 * u, -6.5 * u, 0.18 * u, 0.9 * u);
  for (const x of [-4.0, 4.0]) {
    c.fillRect((x - 0.45) * u, -1.4 * u, 0.9 * u, 1.3 * u);
    c.beginPath(); c.ellipse(x * u, -1.4 * u, 0.55 * u, 0.55 * u, 0, Math.PI, Math.PI * 2); c.fill();
  }
}

// ---------- fuselage artwork per livery, in metres: x from the nose, y down from the spine ----------
const SIDE_ART = {
  nawab(c, { L, A, half }) {
    const y = A(L.cheat);
    c.fillStyle = goldFill(c, 0, L.len);
    c.beginPath(); c.moveTo(1.8, y); c.quadraticCurveTo(4, y - 0.09, 7, y - 0.09); c.lineTo(L.len, y - 0.09); c.lineTo(L.len, y + 0.09); c.lineTo(7, y + 0.09); c.quadraticCurveTo(4, y + 0.09, 1.8, y); c.fill();
    c.fillRect(4.5, y + 0.24, L.len - 4.5, 0.045);
    // a run of small stitched dots under the lines
    c.beginPath(); c.moveTo(6, y + 0.46); c.lineTo(L.len - 3, y + 0.46); dotted(c, '#c99c45', 0.07, 0.34);
    // paisley trail climbing into the tail
    c.save(); c.translate(L.len - L.sweep * 1.9, A(52)); c.rotate(-0.5); paisleyMotif(c, half * 0.42, '#d9ab52', '#131c3a'); c.restore();
    c.save(); c.translate(L.len - L.sweep * 2.6, A(62)); c.rotate(-0.8); paisleyMotif(c, half * 0.24, '#b98a34', '#131c3a'); c.restore();
  },
  chikan(c, { L, A }) {
    const y = A(L.cheat + 4), ink = '#2c3a8c', amp = 0.16;
    const wave = x => y + Math.sin(x * 2.1) * amp;
    c.beginPath(); for (let x = 2.4; x <= L.len; x += 0.15) x === 2.4 ? c.moveTo(x, wave(x)) : c.lineTo(x, wave(x));
    c.strokeStyle = ink; c.lineWidth = 0.055; c.lineCap = 'round'; c.stroke();
    c.fillStyle = ink;
    for (let x = 2.9, i = 0; x < L.len - 1; x += 0.62, i++) { // leaves either side of the stem
      const up = i % 2 ? 1 : -1;
      c.save(); c.translate(x, wave(x) + up * 0.19); c.rotate(up * 0.75);
      c.beginPath(); c.ellipse(0, 0, 0.2, 0.075, 0, 0, 7); c.fill(); c.restore();
      if (i % 4 === 2) flower(c, x + 0.3, wave(x + 0.3) - up * 0.3, 0.24, ink);
    }
    for (const d of [-0.56, 0.56]) { c.beginPath(); c.moveTo(3, y + d); c.lineTo(L.len, y + d); c.strokeStyle = '#7f8bc4'; c.lineWidth = 0.035; c.setLineDash([0.22, 0.14]); c.stroke(); c.setLineDash([]); }
    c.save(); c.translate(L.len - L.sweep * 1.9, A(50)); c.rotate(-0.5); paisleyMotif(c, L.circ * 0.19, ink, '#f5f2ea'); c.restore();
  },
  sunset(c, { L, A, half }) {
    const band = (x0, colour) => {
      const k = L.sweep;
      c.fillStyle = colour; c.beginPath();
      c.moveTo(x0, half);
      c.bezierCurveTo(x0 + k * 0.7, half * 0.83, x0 + k * 0.8, half * 0.33, x0 + k * 1.85, 0);
      c.lineTo(L.len, 0); c.lineTo(L.len, half); c.closePath(); c.fill();
    };
    const x = L.len - L.sweep * 3.1;
    band(x, '#f4a62a'); band(x + L.sweep * 0.3, '#e0527a'); band(x + L.sweep * 0.68, '#4d2469');
    c.fillStyle = '#f4a62a'; c.fillRect(3, A(L.cheat + 8), x + L.sweep * 0.2 - 3, 0.07);
  },
  neon(c, { L, A }) {
    const y = A(L.cheat);
    const trace = (dy, colour, width, x0) => {
      c.beginPath(); c.moveTo(x0, y + dy); c.lineTo(L.len - L.sweep * 2.4, y + dy);
      c.bezierCurveTo(L.len - L.sweep * 1.4, y + dy, L.len - L.sweep * 1.2, A(24) + dy, L.len, A(14) + dy);
      c.strokeStyle = colour; c.lineCap = 'round'; c.globalAlpha = 0.28; c.lineWidth = width * 3; c.stroke(); c.globalAlpha = 1; c.lineWidth = width; c.stroke();
    };
    trace(0, '#2fe0ef', 0.11, 2.4); trace(0.34, '#ff3fa4', 0.07, 4.2); trace(0.6, '#2fe0ef', 0.03, 7);
  },
};

// ---------- tail artwork ----------
function finScope(c, W, H, fin, u, v, draw) {
  const chord = fin.c0 + (fin.c1 - fin.c0) * v;
  c.save(); c.setTransform(W / chord, 0, 0, H / fin.h, u * W, (1 - v) * H); draw(); c.restore();
}
const TAIL_ART = {
  nawab(c, W, H, fin) {
    c.fillStyle = '#131c3a'; c.fillRect(0, 0, W, H);
    const glow = c.createRadialGradient(W * 0.56, H * 0.55, 10, W * 0.56, H * 0.55, W * 0.62);
    glow.addColorStop(0, 'rgba(58,74,140,0.75)'); glow.addColorStop(1, 'rgba(19,28,58,0)');
    c.fillStyle = glow; c.fillRect(0, 0, W, H);
    finScope(c, W, H, fin, 0.56, 0.47, () => paisleyMotif(c, fin.h * 0.66, goldFill(c, -fin.h * 0.3, fin.h * 0.3), '#131c3a'));
    c.fillStyle = goldFill(c, 0, W); c.fillRect(0, H * 0.925, W, H * 0.014); c.fillRect(0, H * 0.952, W, H * 0.006);
  },
  chikan(c, W, H, fin) {
    const g = c.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, '#2c3a8c'); g.addColorStop(1, '#157d86');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    finScope(c, W, H, fin, 0.56, 0.46, () => {
      paisleyMotif(c, fin.h * 0.62, '#f5f2ea', '#27528a');
      for (let i = 0; i < 9; i++) flower(c, Math.cos(i * 2.4) * fin.h * (0.34 + (i % 3) * 0.05), Math.sin(i * 2.4) * fin.h * (0.36 + (i % 2) * 0.06), fin.h * 0.028, 'rgba(245,242,234,0.7)', 5);
    });
  },
  sunset(c, W, H, fin) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2e1650'); g.addColorStop(0.45, '#7a2a6e'); g.addColorStop(0.72, '#e0527a'); g.addColorStop(1, '#f4a62a');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    finScope(c, W, H, fin, 0.56, 0.5, () => { c.fillStyle = 'rgba(255,214,140,0.9)'; c.beginPath(); c.arc(0, -fin.h * 0.02, fin.h * 0.27, 0, 7); c.fill(); });
    finScope(c, W, H, fin, 0.56, 0.36, () => gateSilhouette(c, fin.h * 0.52, '#fff6ea'));
  },
  neon(c, W, H, fin) {
    c.fillStyle = '#1b1e25'; c.fillRect(0, 0, W, H);
    finScope(c, W, H, fin, 0.56, 0.45, () => {
      const s = fin.h * 0.2;
      c.lineCap = 'round'; c.lineJoin = 'round';
      ['#2fe0ef', '#ff3fa4', '#2fe0ef'].forEach((col, i) => {
        c.strokeStyle = col; c.beginPath(); c.moveTo(-s * 1.2 + i * s * 0.75, s * 1.3); c.lineTo(i * s * 0.75, 0); c.lineTo(-s * 1.2 + i * s * 0.75, -s * 1.3);
        c.globalAlpha = 0.25; c.lineWidth = s * 0.6; c.stroke(); c.globalAlpha = 1; c.lineWidth = s * 0.2; c.stroke();
      });
    });
  },
};

// ---------- texture builders ----------
function fuselageTex(liv, L, scale) {
  return canvasTex(L.tw * scale, L.th * scale, (c, W, H) => {
    const kx = W / L.len, ky = H / L.circ, half = L.circ / 2;
    const A = deg => deg / 360 * L.circ;
    c.fillStyle = liv.base; c.fillRect(0, 0, W, H);
    c.fillStyle = liv.belly; c.fillRect(0, H * 146 / 360, W, H * 68 / 360); // underside
    for (const left of [true, false]) {
      const local = () => c.setTransform(kx, 0, 0, left ? ky : -ky, 0, left ? 0 : H);
      c.save(); local(); SIDE_ART[liv.id](c, { L, A, half, left }); c.restore();
      // lettering reads the right way round from both sides
      const write = (str, z, deg, size, colour, font = 'Barlow Condensed', weight = '700') => {
        c.save(); c.translate((z - L.nose) * kx, (left ? deg / 360 : 1 - deg / 360) * H);
        if (!left) c.rotate(Math.PI);
        c.scale(kx / ky, 1);
        c.font = `${weight} ${size * ky}px "${font}", "Barlow", sans-serif`;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        if (liv.id === 'neon') { c.shadowColor = '#2fe0ef'; c.shadowBlur = size * ky * 0.28; }
        c.fillStyle = colour; c.fillText(str, 0, 0); c.restore();
      };
      write('FlyDav', L.title.z, L.title.deg, L.title.size, liv.ink, 'Rozha One', '400');
      write('\u0932\u0916\u0928\u090a', L.city.z, L.city.deg, L.city.size, liv.ink, 'Rozha One', '400');
      write(L.reg.str, L.reg.z, L.reg.deg, L.reg.size, liv.reg);
      c.save(); local();
      for (const row of L.rows) for (let z = row.z0; z <= row.z1; z += row.step) {
        const x = z - L.nose, y = A(row.deg);
        c.fillStyle = liv.frame; rr(c, x - row.w / 2 - 0.035, y - row.h / 2 - 0.035, row.w + 0.07, row.h + 0.07, row.w * 0.48); c.fill();
        c.fillStyle = '#141d29'; rr(c, x - row.w / 2, y - row.h / 2, row.w, row.h, row.w * 0.44); c.fill();
        c.fillStyle = 'rgba(150,190,230,0.35)'; rr(c, x - row.w * 0.3, y - row.h * 0.34, row.w * 0.6, row.h * 0.2, row.w * 0.1); c.fill();
      }
      c.strokeStyle = liv.door; c.lineWidth = 0.055;
      for (const [z, deg, w, h] of L.doors) { rr(c, z - L.nose - w / 2, A(deg) - h / 2, w, h, 0.18); c.stroke(); }
      for (const pane of L.panes) {
        c.beginPath(); pane.forEach(([z, d], i) => i ? c.lineTo(z - L.nose, A(d)) : c.moveTo(z - L.nose, A(d))); c.closePath();
        c.fillStyle = '#0d1621'; c.fill(); c.strokeStyle = '#2a2f37'; c.lineWidth = 0.09; c.stroke();
      }
      c.restore();
    }
  });
}
// cabin windows that light up after dark
function glowTexFor(liv, L) {
  return canvasTex(L.tw / 2, L.th / 2, (c, W, H) => {
    const kx = W / L.len, ky = H / L.circ;
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const left of [true, false]) {
      c.setTransform(kx, 0, 0, left ? ky : -ky, 0, left ? 0 : H);
      for (const row of L.rows) for (let z = row.z0; z <= row.z1; z += row.step) {
        if (rnd() < 0.16) continue; // a few blinds are down
        c.fillStyle = liv.glow;
        rr(c, z - L.nose - row.w / 2, row.deg / 360 * L.circ - row.h / 2, row.w, row.h, row.w * 0.44); c.fill();
      }
    }
  });
}
const finTex = (liv, L, scale) => canvasTex(512 * scale, 512 * scale, (c, W, H) => TAIL_ART[liv.id](c, W, H, L.fin));

// ---------- materials ----------
export const nightMats = new Set(); // materials that glow after dark
const cache = new Map();

export function paintMat(o, liv) {
  return new THREE.MeshPhysicalMaterial({ roughness: liv?.rough ?? 0.3, metalness: 0.08, clearcoat: liv?.gloss ?? 0.7, clearcoatRoughness: 0.22, envMapIntensity: 0.9, ...o });
}
function glowing(mat, amount) { mat.userData.glow = amount; nightMats.add(mat); return mat; }

// one shared set of materials per aircraft type and livery
export function liveryMats(acId, livId, scale = 1) {
  const liv = LIVERY[livId] || LIVERIES[0], L = LAYOUTS[acId], key = `${acId}|${liv.id}|${scale}`;
  let m = cache.get(key);
  if (m) return m;
  const flat = (o) => paintMat(o, liv);
  m = {
    liv,
    engine: flat({ color: liv.engine }),
    ring: new THREE.MeshStandardMaterial({ color: liv.ring, metalness: 0.75, roughness: 0.25 }),
    tip: flat({ color: liv.tip, metalness: liv.id === 'nawab' ? 0.55 : 0.2 }),
    wing: flat({ color: liv.wing, roughness: 0.38, metalness: 0.25 }),
  };
  if (L) {
    const fin = finTex(liv, L, scale);
    m.body = glowing(flat({ map: fuselageTex(liv, L, scale), emissive: 0xffffff, emissiveMap: glowTexFor(liv, L), emissiveIntensity: 0 }), 1.25);
    m.fin = glowing(flat({ map: fin, emissive: 0xffffff, emissiveMap: fin, emissiveIntensity: 0 }), 0.3);
  }
  cache.set(key, m);
  return m;
}

// flat tail artwork for aircraft without a lofted fin (the helicopter)
export function tailPanelTex(livId) {
  const key = 'panel|' + livId;
  if (!cache.has(key)) cache.set(key, finTex(LIVERY[livId] || LIVERIES[0], { fin: { h: 1.7, c0: 1.0, c1: 1.0 } }, 0.5));
  return cache.get(key);
}
export function titlePanelTex(livId) {
  const key = 'title|' + livId;
  if (!cache.has(key)) {
    const liv = LIVERY[livId] || LIVERIES[0];
    cache.set(key, canvasTex(512, 128, (c) => {
      c.clearRect(0, 0, 512, 128);
      c.font = '400 92px "Rozha One", serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = liv.ink; c.fillText('FlyDav', 256, 68);
    }));
  }
  return cache.get(key);
}
