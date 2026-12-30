// FlyDav Lucknow - what buildings wear: hand-painted Lucknow walls and shopfronts,
// windows that light up after dark, and roofs dressed in the satellite photo.
import * as THREE from 'three';
import { roofUniforms } from './bake.js';

export const facadeUniforms = { uNight: { value: 0 } };

// one layer is two window bays (6.4 m) wide and one floor (3.2 m) high
export const STYLE = { HOME: 0, BALCONY: 1, SIDE: 2, GLASS: 3, OLD: 4, BRICK: 5, FLATS: 6, DOOR: 7, GROCER: 8, CHEMIST: 9, BAZAAR: 10, LOBBY: 11, PARAPET: 12, ARCH: 13, RUIN: 14, NONE: 255 };
const W = 256, H = 128;
// what each pixel is: plaster takes the building's paint, fixed keeps its own colour,
// glass keeps its colour, shines, and may light up at night (shop signs are lit this way too)
const PLASTER = 0, FIXED = 128, GLASS = 255;

function brush(c, m, rnd) {
  const mask = v => `rgb(${v},${v},${v})`;
  const b = {
    c, rnd,
    rect(x, y, w, h, colour, kind = FIXED) { c.fillStyle = colour; c.fillRect(x, y, w, h); m.fillStyle = mask(kind); m.fillRect(x, y, w, h); },
    disc(x, y, r, colour, kind = FIXED) {
      for (const [g, style] of [[c, colour], [m, mask(kind)]]) { g.fillStyle = style; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    },
    // a shadow or a stain: darkens without changing what the pixel is
    shade(x, y, w, h, alpha) { c.fillStyle = `rgba(30,24,18,${alpha})`; c.fillRect(x, y, w, h); },
    arch(cx, top, half, bottom, colour, kind = FIXED) {
      for (const [g, style] of [[c, colour], [m, mask(kind)]]) {
        g.fillStyle = style; g.beginPath(); g.moveTo(cx - half, bottom); g.lineTo(cx - half, top + half);
        g.arc(cx, top + half, half, Math.PI, 0); g.lineTo(cx + half, bottom); g.closePath(); g.fill();
      }
    },
    sign(x, y, w, h, back, ink, text) {
      b.rect(x, y, w, h, back, GLASS);
      c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `700 ${Math.round(h * 0.62)}px "Noto Sans Devanagari", "Barlow Condensed", sans-serif`;
      c.fillText(text, x + w / 2, y + h / 2 + 1, w - 6);
    },
    // rain stains and patches, so no two stretches of wall look freshly painted
    grime(amount) {
      for (let i = 0; i < 260 * amount; i++) b.shade(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2, 0.05 + rnd() * 0.08);
      for (let i = 0; i < 16 * amount; i++) b.shade(rnd() * W, rnd() * 20, 2 + rnd() * 5, 20 + rnd() * 90, 0.025 + rnd() * 0.04);
      for (let i = 0; i < 5 * amount; i++) b.shade(rnd() * W, rnd() * H, 14 + rnd() * 40, 8 + rnd() * 22, 0.03);
    },
  };
  return b;
}

// a barred window with a sunshade over it, the everyday Lucknow window
function window_(b, x, frame) {
  b.rect(x - 9, 28, 64, 7, '#f6f3ec', PLASTER); b.shade(x - 7, 35, 62, 8, 0.3);
  b.rect(x - 3, 40, 52, 56, frame);
  b.rect(x + 1, 44, 21, 48, '#25303b', GLASS); b.rect(x + 24, 44, 21, 48, '#31414f', GLASS);
  b.rect(x + 3, 46, 9, 44, 'rgba(190,210,230,0.18)', GLASS);
  for (let gx = x + 5; gx < x + 45; gx += 8) b.rect(gx, 44, 1.6, 48, '#8d897f');
  b.rect(x + 1, 66, 44, 2, '#8d897f');
  b.rect(x - 5, 95, 56, 5, '#d6d1c6'); b.shade(x - 3, 100, 54, 5, 0.22);
}
const goods = (b, x, y, w, rows) => {
  const hues = ['#d9534f', '#f0ad4e', '#5bc0de', '#5cb85c', '#f7e27a', '#c56cc0', '#eeeeee'];
  for (let r = 0; r < rows; r++) {
    b.rect(x, y + r * 17 + 12, w, 3, '#8a6a48');
    for (let gx = x + 2; gx < x + w - 6; gx += 6 + b.rnd() * 4) b.rect(gx, y + r * 17 + 2 + b.rnd() * 4, 5, 10, hues[(b.rnd() * hues.length) | 0]);
  }
};
const shutter = (b, x, y, w, h) => {
  b.rect(x, y, w, h, '#8f969c');
  for (let yy = y + 4; yy < y + h; yy += 6) { b.rect(x, yy, w, 1.5, '#6b7278'); b.rect(x, yy + 1.5, w, 1, '#aab1b6'); }
};

const LAYERS = [
  // HOME
  b => { b.grime(1); window_(b, 41, '#5b4334'); window_(b, 169, '#e4ded2'); b.rect(0, 121, W, 7, '#cdc9c1', PLASTER); b.shade(0, 0, W, 3, 0.2); },
  // BALCONY
  b => {
    b.grime(0.8);
    b.rect(14, 34, 40, 80, '#6e4a33'); b.shade(18, 40, 14, 68, 0.2); b.shade(36, 40, 14, 68, 0.2);
    b.rect(62, 40, 46, 48, '#d8d2c4'); b.rect(66, 44, 18, 40, '#27333f', GLASS); b.rect(87, 44, 18, 40, '#31414f', GLASS);
    b.rect(5, 114, 118, 9, '#dcd8cf', PLASTER); b.shade(7, 123, 118, 5, 0.38);
    b.rect(72, 80, 11, 24, '#b8336a'); b.rect(86, 80, 9, 19, '#1f7a8c'); // washing on the rail
    b.rect(5, 77, 118, 4, '#3f3b37');
    for (let x = 8; x < 122; x += 8) b.rect(x, 81, 2.4, 33, '#4a4641');
    window_(b, 169, '#5b4334'); b.rect(0, 123, W, 5, '#cdc9c1', PLASTER);
  },
  // SIDE: the wall nobody looks at
  b => {
    b.grime(2);
    b.rect(170, 20, 26, 22, '#3b352f'); for (let x = 174; x < 196; x += 6) b.rect(x, 20, 1.5, 22, '#77726a');
    b.rect(232, 0, 5, H, '#8b877f'); b.shade(237, 0, 3, H, 0.2);
    b.rect(0, 124, W, 4, '#d5d1c9', PLASTER);
  },
  // GLASS office front
  b => {
    for (let i = 0; i < 8; i++) b.rect(i * 32, 0, 32, 112, ['#3b5770', '#48677f', '#33506a', '#51718a'][(i * 3) % 4], GLASS);
    for (let i = 0; i < 9; i++) b.rect(i * 32 - 1, 0, 3, 112, '#c2c8cc');
    b.rect(0, 38, W, 2, '#aab1b6'); b.rect(0, 112, W, 16, '#99a0a6'); b.shade(0, 112, W, 3, 0.35);
    b.rect(0, 2, W, 14, 'rgba(210,230,245,0.22)', GLASS);
  },
  // OLD CITY: lime plaster arches and wooden shutters
  b => {
    b.grime(1.4);
    for (const x of [0, 124, 248]) { b.rect(x, 0, 8, H, '#f4efe4', PLASTER); b.shade(x + 8, 0, 3, H, 0.22); }
    b.rect(0, 4, W, 7, '#f1e9d6', PLASTER); b.shade(0, 11, W, 4, 0.25);
    for (let x = 4; x < W; x += 12) b.rect(x, 12, 5, 4, '#e4dbc4');
    for (const [cx, wood] of [[66, '#2e5e52'], [190, '#6d412c']]) {
      b.arch(cx, 24, 31, 106, '#ece3cd'); b.arch(cx, 31, 24, 102, '#2b211a');
      b.rect(cx - 21, 60, 20, 42, wood); b.rect(cx + 1, 60, 20, 42, wood);
      for (let y = 66; y < 100; y += 7) { b.shade(cx - 18, y, 14, 3, 0.3); b.shade(cx + 4, y, 14, 3, 0.3); }
      for (let x = cx - 16; x <= cx + 16; x += 8) b.rect(x, 40, 1.6, 20, '#cdbb92');
      b.rect(cx - 20, 58, 40, 3, '#cdbb92'); b.rect(cx - 3, 18, 6, 9, '#e9ddc0');
      b.rect(cx - 33, 106, 66, 6, '#ded5bf'); b.shade(cx - 31, 112, 64, 4, 0.25);
    }
    b.rect(0, 118, W, 10, '#e2dac6', PLASTER); for (let x = 6; x < W; x += 14) b.shade(x, 120, 6, 8, 0.3);
  },
  // BRICK: not yet plastered, as so much of the city is
  b => {
    b.rect(0, 0, W, H, '#a1553a');
    for (let y = 0; y < H; y += 8) for (let x = -(y % 16); x < W; x += 20) b.rect(x, y, 19, 7, ['#a85b3d', '#97492f', '#b1684a', '#8f4a33'][(b.rnd() * 4) | 0]);
    for (let y = 7; y < H; y += 8) b.rect(0, y, W, 1, '#b9a593');
    b.rect(0, 0, W, 11, '#a9a49a'); b.rect(0, 0, 9, H, '#a39e94'); b.rect(124, 0, 9, H, '#a39e94');
    for (const x of [40, 170]) { b.rect(x - 4, 34, 56, 7, '#b0aba1'); b.rect(x, 41, 48, 54, '#231d19'); b.rect(x + 22, 41, 3, 54, '#5a4636'); }
    b.grime(0.6);
  },
  // FLATS: balconies with glass rails
  b => {
    b.grime(0.4);
    for (const x of [14, 142]) { b.rect(x, 20, 100, 92, '#dde1e4'); b.rect(x + 3, 23, 45, 86, '#283845', GLASS); b.rect(x + 52, 23, 45, 86, '#34495a', GLASS); }
    b.rect(0, 74, W, 36, 'rgba(150,180,198,0.78)'); b.rect(0, 72, W, 4, '#d7dbde');
    for (let x = 0; x < W; x += 32) b.rect(x, 74, 2, 36, '#c3cace');
    b.rect(0, 108, W, 15, '#f2f0ea', PLASTER); b.shade(0, 123, W, 5, 0.4);
    b.rect(0, 0, 9, H, '#c9c5bd', PLASTER);
  },
  // DOOR: ground floor of a house, with its iron gate
  b => {
    b.grime(1);
    b.rect(20, 24, 84, 8, '#efebe2', PLASTER); b.shade(22, 32, 82, 8, 0.3);
    b.rect(28, 40, 68, 80, '#2f6f68'); b.rect(61, 40, 2, 80, '#1d4a45');
    for (let x = 34; x < 94; x += 9) b.shade(x, 46, 3, 70, 0.22);
    b.rect(52, 80, 5, 5, '#d9b44a'); b.rect(68, 80, 5, 5, '#d9b44a'); b.rect(108, 46, 14, 10, '#f4efe0');
    window_(b, 169, '#2b4c7e');
    b.rect(0, 119, W, 9, '#8d857b'); b.rect(22, 122, 80, 6, '#b5ada2');
  },
  // GROCER and SWEET SHOP
  b => {
    for (const x of [0, 124, 248]) b.rect(x, 0, 8, H, '#e8e4dc', PLASTER);
    b.sign(8, 8, 116, 28, '#b8321f', '#fff6e0', 'किराना स्टोर'); b.sign(132, 8, 116, 28, '#f0b030', '#4a1f00', 'मिठाई भंडार');
    for (let x = 8; x < 248; x += 14) b.rect(x, 37, 7, 10, x < 124 ? '#e9e2d0' : '#c0392b');
    for (let x = 15; x < 248; x += 14) b.rect(x, 37, 7, 10, x < 124 ? '#2f7d5b' : '#f4efe0');
    b.shade(8, 47, 240, 6, 0.4);
    b.rect(8, 47, 116, 72, '#372c24', GLASS); goods(b, 11, 52, 110, 3);
    b.rect(132, 47, 116, 72, '#4a3a2a', GLASS); goods(b, 135, 52, 110, 2); b.rect(132, 90, 116, 29, '#8a5f3c'); b.rect(136, 94, 108, 12, '#c9d9dd', GLASS);
    b.rect(0, 119, W, 9, '#8f877d');
  },
  // CHEMIST and PHONE SHOP
  b => {
    for (const x of [0, 124, 248]) b.rect(x, 0, 8, H, '#e8e4dc', PLASTER);
    b.sign(8, 8, 116, 28, '#177245', '#ffffff', '✚ मेडिकल स्टोर'); b.sign(132, 8, 116, 28, '#1c4fa3', '#ffffff', 'MOBILE RECHARGE');
    b.shade(8, 36, 240, 9, 0.4);
    b.rect(8, 44, 116, 75, '#3d5560', GLASS); goods(b, 12, 50, 108, 3); b.rect(64, 44, 3, 75, '#cfd5d8');
    shutter(b, 132, 44, 116, 34); b.rect(132, 78, 116, 41, '#2b3b47', GLASS); b.rect(150, 84, 20, 30, '#8fd0ea', GLASS); b.rect(196, 84, 20, 30, '#f2a0c0', GLASS);
    b.rect(0, 119, W, 9, '#8f877d');
  },
  // BAZAAR: old city shops selling chikankari and ittar
  b => {
    b.grime(1.2);
    for (const x of [0, 124, 248]) b.rect(x, 0, 8, H, '#efe7d4', PLASTER);
    b.sign(14, 6, 104, 24, '#f4ecd8', '#7a2e1d', 'चिकन कढ़ाई'); b.sign(138, 6, 104, 24, '#1f4d45', '#f3dfae', 'इत्र भंडार');
    for (const cx of [66, 190]) { b.arch(cx, 34, 54, 120, '#e7ddc4'); b.arch(cx, 40, 48, 119, '#33271e', GLASS); }
    for (let x = 26; x < 108; x += 13) b.rect(x, 62, 10, 42, ['#f6f2e8', '#e9c9d3', '#cfe3e8', '#f3e3b5'][(b.rnd() * 4) | 0]);
    goods(b, 150, 66, 80, 3); shutter(b, 142, 44, 96, 18);
    b.rect(0, 119, W, 9, '#8f877d');
  },
  // LOBBY: offices, malls and hospitals at street level
  b => {
    b.rect(0, 0, W, 26, '#d9dde0'); b.shade(0, 26, W, 9, 0.4);
    b.rect(0, 28, W, 91, '#3a5468', GLASS);
    for (let x = 0; x < W; x += 43) b.rect(x, 28, 3, 91, '#c6ccd0');
    b.rect(104, 46, 46, 73, '#22333f', GLASS); b.rect(125, 46, 3, 73, '#d5dade');
    b.rect(0, 119, W, 9, '#9a958d');
  },
  // PARAPET: plain wall with a coping along the top
  b => { b.grime(1.2); b.rect(0, 0, W, 18, '#dcd7cc'); b.shade(0, 18, W, 12, 0.28); },
  // ARCH: cusped arches in carved lime plaster, the old nawabi front
  b => {
    b.grime(1.1);
    for (const x of [0, 124, 248]) { b.rect(x, 0, 8, H, '#f6ecd2', PLASTER); b.shade(x + 8, 0, 3, H, 0.2); b.rect(x - 2, 14, 12, 6, '#f9f1dc'); b.rect(x - 2, 112, 12, 6, '#f9f1dc'); }
    b.rect(0, 0, W, 9, '#f4ebd4', PLASTER); b.shade(0, 9, W, 4, 0.28);
    for (let x = 3; x < W; x += 9) b.rect(x, 13, 4, 4, '#ecdfbd');
    for (const cx of [66, 190]) {
      b.rect(cx - 48, 20, 96, 98, '#f1e4c4', PLASTER); b.shade(cx - 48, 20, 96, 2, 0.22);
      for (const dx of [-38, 38]) { b.disc(cx + dx, 33, 5, '#ddca9f'); b.disc(cx + dx, 33, 2, '#f7eed8'); } // rosettes
      b.arch(cx, 25, 38, 117, '#faf3e0'); b.arch(cx, 32, 31, 117, '#4a382a');
      for (let i = 0; i <= 8; i++) { const a = Math.PI + i * Math.PI / 8; b.disc(cx + Math.cos(a) * 31, 63 + Math.sin(a) * 31, 5, '#faf3e0'); } // the cusps
      for (const y of [72, 88, 104]) for (const dx of [-31, 31]) b.disc(cx + dx, y, 3, '#efe2c2');
      b.rect(cx - 17, 68, 34, 49, '#2a1f16'); b.rect(cx - 15, 70, 14, 30, '#31414f', GLASS); b.rect(cx + 1, 70, 14, 30, '#25303b', GLASS);
      b.rect(cx - 1, 68, 2, 49, '#6d5236'); b.shade(cx - 24, 52, 48, 16, 0.22);
    }
    b.rect(0, 117, W, 11, '#e8dcc0'); b.shade(0, 117, W, 2, 0.3);
  },
  // RUIN: the shelled lakhauri brick of the Residency
  b => {
    b.rect(0, 0, W, H, '#7f5843');
    for (let y = 0; y < H; y += 6) for (let x = -(y % 12); x < W; x += 13) b.rect(x, y, 12, 5, ['#93664e', '#7e5541', '#9b7157', '#714c3b'][(b.rnd() * 4) | 0]);
    for (let i = 0; i < 9; i++) { const x = b.rnd() * W, y = b.rnd() * H; for (let k = 0; k < 6; k++) b.disc(x + b.rnd() * 30 - 15, y + b.rnd() * 18 - 9, 4 + b.rnd() * 9, '#b9a78b'); } // what is left of the plaster
    for (let i = 0; i < 46; i++) b.disc(b.rnd() * W, b.rnd() * H, 1 + b.rnd() * 3, '#4f3428'); // shot marks
    for (const cx of [66, 190]) { b.arch(cx, 26, 27, 104, '#c9b494'); b.arch(cx, 33, 20, 101, '#1d1510'); }
    b.grime(2.2);
  },
];

function paintAtlas() {
  const n = LAYERS.length, data = new Uint8Array(W * H * 4 * n * 2); // the second half: what lights up
  const colour = document.createElement('canvas'), mask = document.createElement('canvas');
  colour.width = mask.width = W; colour.height = mask.height = H;
  const c = colour.getContext('2d', { willReadFrequently: true }), m = mask.getContext('2d', { willReadFrequently: true });
  let seed = 9301;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  LAYERS.forEach((draw, k) => {
    c.fillStyle = '#eae7e0'; c.fillRect(0, 0, W, H);
    m.fillStyle = '#000'; m.fillRect(0, 0, W, H);
    draw(brush(c, m, rnd));
    const rgb = c.getImageData(0, 0, W, H).data, kind = m.getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      // textures are read bottom row first
      const s = (y * W + x) * 4, d = (k * W * H + (H - 1 - y) * W + x) * 4;
      data[d] = rgb[s]; data[d + 1] = rgb[s + 1]; data[d + 2] = rgb[s + 2]; data[d + 3] = kind[s];
      const lamp = d + n * W * H * 4;
      data[lamp] = data[lamp + 1] = data[lamp + 2] = Math.max(0, kind[s] - FIXED) * 2; data[lamp + 3] = 255;
    }
  });
  const t = new THREE.DataArrayTexture(data, W, H, n * 2);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function wallMaterial() {
  const atlas = paintAtlas();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uFacade = { value: atlas };
    sh.uniforms.uNight = facadeUniforms.uNight;
    sh.vertexShader = 'attribute vec2 aUv; attribute vec3 aFacade; varying vec2 vWallUv; varying vec3 vFacade; varying float vWallY;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWallUv = aUv; vFacade = aFacade; vWallY = position.y;');
    sh.fragmentShader = 'uniform highp sampler2DArray uFacade; uniform float uNight; varying vec2 vWallUv; varying vec3 vFacade; varying float vWallY;\n' +
      sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
  float floorNo = floor(vWallUv.y);
  bool atGround = floorNo < 1.0 && vFacade.y < 200.0;
  float layer = floor((atGround ? vFacade.y : vFacade.x) + 0.5);
  vec4 face = texture(uFacade, vec3(vWallUv, layer));
  float glass = clamp(face.a * 2.0 - 1.0, 0.0, 1.0);
  diffuseColor.rgb = face.rgb * mix(vec3(1.0), diffuseColor.rgb, clamp(1.0 - face.a * 2.0, 0.0, 1.0));
  diffuseColor.rgb *= 0.86 * (0.68 + 0.32 * smoothstep(0.0, 3.0, vWallY)); // the lane shades the foot of each wall`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.16, glass);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float chance = fract(sin(dot(vec3(floor(vWallUv.x * 2.0), floorNo, floor(vFacade.z + 0.5)), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float lamp = texture(uFacade, vec3(vWallUv, layer + ${LAYERS.length}.0)).r;
  vec3 bulb = mix(vec3(1.7, 1.05, 0.48), vec3(1.0, 1.15, 1.35), step(0.84, fract(chance * 13.0))); // bulbs and tube lights
  totalEmissiveRadiance += lamp * uNight * step(atGround ? 0.3 : 0.52, chance) * (atGround ? 0.7 : 1.0) * (face.rgb * 1.2 + bulb * (0.5 + fract(chance * 7.0)));`);
  };
  return m;
}

// fine speckle that fades out before it could shimmer
export const GRAIN = `
float speck(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
float grain(vec2 p) {
  float near = clamp(1.0 - length(fwidth(p)) * 2.2, 0.0, 1.0);
  return 1.0 + near * ((speck(p * 3.1) - 0.5) * 0.16 + (speck(p * 0.9 + 17.0) - 0.5) * 0.12);
}
`;

// flat roofs show the satellite photo of the very same spot
export function roofMaterial(tint) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, roofUniforms, { uTint: { value: tint } });
    sh.vertexShader = 'varying vec2 vXZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vXZ = position.xz;');
    sh.fragmentShader = 'uniform sampler2D uNear, uFar; uniform vec4 uNearBox, uFarBox; uniform vec3 uTint; varying vec2 vXZ;\n' + GRAIN +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  vec2 un = vec2(vXZ.x - uNearBox.x, uNearBox.y - vXZ.y) * uNearBox.z;
  vec2 uf = vec2(vXZ.x - uFarBox.x, uFarBox.y - vXZ.y) * uFarBox.z;
  vec4 pn = texture2D(uNear, un), pf = texture2D(uFar, uf);
  float inNear = uNearBox.w * step(abs(un.x - 0.5), 0.497) * step(abs(un.y - 0.5), 0.497) * step(0.4, pn.a);
  float inFar = uFarBox.w * step(abs(uf.x - 0.5), 0.497) * step(abs(uf.y - 0.5), 0.497) * step(0.4, pf.a);
  vec4 photo = mix(pf, pn, inNear);
  diffuseColor.rgb = mix(diffuseColor.rgb, photo.rgb / max(photo.a, 0.01), max(inNear, inFar)) * uTint;
  diffuseColor.rgb *= grain(vXZ);`);
  };
  return m;
}
