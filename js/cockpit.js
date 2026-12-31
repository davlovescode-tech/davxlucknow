// FlyDav Lucknow - the flight decks. Each one lives in its own small scene, drawn over the world
// after it, so it gets its own close-up camera, lighting and sun shadows through the windows.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { S, clamp, lerp } from './g.js';
import * as D from './displays.js';

const PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
const mirror = p => [-p[0], p[1], p[2]];
const move = (p, x = 0, y = 0, z = 0) => [p[0] + x, p[1] + y, p[2] + z];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ---------- geometry: many small parts, welded into one mesh per material ----------
class Kit {
  constructor() { this.bins = { paint: [], soft: [], metal: [] }; this.stack = [new THREE.Matrix4()]; }
  get top() { return this.stack[this.stack.length - 1]; }
  push(m) { this.stack.push(this.top.clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  add(geo, color, mat = 'paint', m) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (m) g.applyMatrix4(m);
    g.applyMatrix4(this.top);
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.bins[mat].push(g);
    return this;
  }
  box(w, h, d, x, y, z, color, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), color, o.mat, M4(x, y, z, o.rx, o.ry, o.rz)); }
  round(w, h, d, r, x, y, z, color, o = {}) { return this.add(new RoundedBoxGeometry(w, h, d, 2, r), color, o.mat, M4(x, y, z, o.rx, o.ry, o.rz)); }
  cyl(r1, r2, h, x, y, z, color, o = {}) { return this.add(new THREE.CylinderGeometry(r1, r2, h, o.seg || 14), color, o.mat, M4(x, y, z, o.rx, o.ry, o.rz)); }
  ball(r, x, y, z, color, o = {}) { return this.add(new THREE.SphereGeometry(r, 12, 9), color, o.mat, M4(x, y, z)); }
  // a rectangular bar running from a to b
  bar(a, b, w, h, color, o = {}) {
    const A = V(...a), B = V(...b), dir = B.clone().sub(A), len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir.normalize());
    return this.add(new THREE.BoxGeometry(w, h, len), color, o.mat, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, V(1, 1, 1)));
  }
  // a round tube through a list of points
  tube(pts, r, color, o = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => V(...p)));
    return this.add(new THREE.TubeGeometry(curve, pts.length * 7, r, 10, false), color, o.mat);
  }
  // a flat plate with thickness, from its corners in order
  slab(pts, t, color, o = {}) {
    const P = pts.map(p => V(...p)), n = V(0, 0, 0);
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y);
    }
    n.normalize().multiplyScalar(t / 2);
    const front = P.map(p => p.clone().add(n)), back = P.map(p => p.clone().sub(n)), tri = [];
    const push = (a, b, c) => tri.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 1; i < P.length - 1; i++) { push(front[0], front[i], front[i + 1]); push(back[0], back[i + 1], back[i]); }
    for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; push(front[i], back[i], back[j]); push(front[i], back[j], front[j]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    g.computeVertexNormals();
    return this.add(g, color, o.mat);
  }
  build(materials) {
    const out = new THREE.Group();
    for (const [name, list] of Object.entries(this.bins)) {
      if (!list.length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(list), materials[name]);
      list.forEach(g => g.dispose()); list.length = 0;
      mesh.castShadow = mesh.receiveShadow = true;
      out.add(mesh);
    }
    return out;
  }
}

// ---------- painted panels: draw() works in metres, (0,0) at the centre, y up ----------
function painted(w, h, base, res, draw) {
  const W = Math.round(w * res), H = Math.round(h * res);
  const [cv, c] = canvas(W, H), [gv, g] = canvas(W, H);
  c.fillStyle = base; c.fillRect(0, 0, W, H);
  for (let i = 0; i < W * H / 110; i++) {
    c.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.08)';
    c.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
  }
  const shade = c.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(0,0,0,0.3)'); shade.addColorStop(0.3, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.12)');
  c.fillStyle = shade; c.fillRect(0, 0, W, H);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const X = x => (x + w / 2) * res, Y = y => (h / 2 - y) * res;
  const p = {
    text(s, x, y, size = 0.009, color = '#eef2f6') {
      for (const k of [c, g]) {
        k.font = `600 ${size * res}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
        k.textAlign = 'center'; k.textBaseline = 'middle';
        k.fillStyle = k === g ? '#ffcf8f' : color; k.fillText(s, X(x), Y(y));
      }
    },
    rect(x, y, rw, rh, fill, stroke, lw = 0.0012) {
      if (fill) { c.fillStyle = fill; c.fillRect(X(x - rw / 2), Y(y + rh / 2), rw * res, rh * res); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw * res; c.strokeRect(X(x - rw / 2), Y(y + rh / 2), rw * res, rh * res); }
    },
    line(x1, y1, x2, y2, color = '#d5dbe1', lw = 0.001) {
      for (const k of [c, g]) { k.strokeStyle = k === g ? '#7a5c38' : color; k.lineWidth = Math.max(1, lw * res); k.beginPath(); k.moveTo(X(x1), Y(y1)); k.lineTo(X(x2), Y(y2)); k.stroke(); }
    },
    circle(x, y, r, fill, stroke, lw = 0.001) {
      c.beginPath(); c.arc(X(x), Y(y), r * res, 0, PI * 2);
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw * res; c.stroke(); }
    },
    screw(x, y) { p.circle(x, y, 0.0036, '#2c3238', '#aab2ba', 0.0008); c.strokeStyle = '#0d0f11'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(X(x) - 0.002 * res, Y(y) - 0.002 * res); c.lineTo(X(x) + 0.002 * res, Y(y) + 0.002 * res); c.stroke(); },
    // a titled group of controls, outlined the way flight decks mark them
    group(x, y, rw, rh, title, size = 0.01) {
      p.line(x - rw / 2, y + rh / 2, x + rw / 2, y + rh / 2); p.line(x - rw / 2, y - rh / 2, x + rw / 2, y - rh / 2);
      p.line(x - rw / 2, y + rh / 2, x - rw / 2, y - rh / 2); p.line(x + rw / 2, y + rh / 2, x + rw / 2, y - rh / 2);
      if (title) { const tw = title.length * size * 0.5; c.fillStyle = base; c.fillRect(X(x - tw / 2), Y(y + rh / 2) - size * res * 0.6, tw * res, size * res * 1.2); p.text(title, x, y + rh / 2, size); }
    },
  };
  draw(p);
  return { map: texture(cv), glow: texture(gv) };
}

// ---------- one flight deck ----------
class Deck {
  constructor(spec, quality) {
    this.low = quality === 'low';
    this.spec = spec;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.02, 14);
    this.kit = new Kit();
    this.eye = V(-0.53, 0, 0);
    this.tilt = -0.23;               // how far down the pilot looks when at rest
    this.fill = 1.15;                // soft fill, raised on the darker decks
    this.screens = []; this.lamps = []; this.movers = []; this.lit = []; this.rainPanes = []; this.wipers = [];
    const mat = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.3, ...o });
    this.mats = { paint: mat({ roughness: 0.74, metalness: 0.06 }), soft: mat({ roughness: 0.96 }), metal: mat({ roughness: 0.34, metalness: 0.72 }) };

    this.hemi = new THREE.HemisphereLight(0xd5e4f7, 0x92887a, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.target.position.set(0, -0.3, -0.4);
    if (!this.low) {
      this.sun.castShadow = true;
      const size = quality === 'high' ? 2048 : 1024, c = this.sun.shadow.camera;
      this.sun.shadow.mapSize.set(size, size);
      c.left = -1.7; c.right = 1.7; c.top = 1.7; c.bottom = -1.7; c.near = 0.5; c.far = 8;
      this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.012;
    }
    this.dome = new THREE.PointLight(0xffd4a0, 0, 3); this.dome.position.set(0, 0.34, -0.1);
    this.flood = new THREE.PointLight(0xffc890, 0, 1.3); this.flood.position.set(0, -0.215, -0.62);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.dome, this.flood);
    this.shake = V(0, 0, 0);
  }

  // place a mesh at (x,y,z) in the frame the kit is currently drawing in
  put(mesh, x = 0, y = 0, z = 0) {
    this.kit.top.clone().multiply(M4(x, y, z)).decompose(mesh.position, mesh.quaternion, mesh.scale);
    this.scene.add(mesh);
    return mesh;
  }
  face(w, h, paint, x = 0, y = 0, z = 0) {
    const m = new THREE.MeshStandardMaterial({ map: paint.map, emissive: 0xffffff, emissiveMap: paint.glow, emissiveIntensity: 0, roughness: 0.66, metalness: 0.05, envMapIntensity: 0.3 });
    this.lit.push(m);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.receiveShadow = true;
    return this.put(mesh, x, y, z);
  }
  // a live screen: w x h metres, showing draw() painted on a pw x ph canvas every `every` seconds
  screen(w, h, pw, ph, draw, every, x = 0, y = 0, z = 0.003, material) {
    const k = this.low ? 0.6 : 1, [cv, c] = canvas(Math.round(pw * k), Math.round(ph * k));
    c.scale(cv.width / pw, cv.height / ph);
    const t = texture(cv);
    const m = material ? material(t) : new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: new THREE.Color(1.3, 1.3, 1.3) });
    const mesh = this.put(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), x, y, z);
    this.screens.push({ c, t, draw, every: this.low ? every * 2 : every, wait: 0, mesh });
    return mesh;
  }
  // screen with a raised bezel round it
  display(w, h, pw, ph, draw, every, x, y, rim = 0.011) {
    const k = this.kit, col = '#14161a';
    k.box(w + rim * 2, rim, 0.01, x, y + h / 2 + rim / 2, 0.004, col); k.box(w + rim * 2, rim, 0.01, x, y - h / 2 - rim / 2, 0.004, col);
    k.box(rim, h, 0.01, x - w / 2 - rim / 2, y, 0.004, col); k.box(rim, h, 0.01, x + w / 2 + rim / 2, y, 0.004, col);
    k.box(w, h, 0.002, x, y, -0.001, '#020304');
    for (let i = 0; i < 4; i++) k.cyl(0.0035, 0.0035, 0.004, x - w / 2 + 0.02 + i * 0.016, y - h / 2 - rim / 2, 0.011, '#777f88', { rx: PI / 2, mat: 'metal' });
    return this.screen(w, h, pw, ph, draw, every, x, y, 0.002);
  }
  knob(x, y, r = 0.011, h = 0.018, color = '#17191c', cap = '#3b4046') {
    const k = this.kit;
    k.cyl(r, r * 1.1, h, x, y, h / 2, color, { rx: PI / 2, seg: 16 });
    k.cyl(r * 0.74, r * 0.74, 0.0025, x, y, h + 0.0012, cap, { rx: PI / 2 });
    k.box(0.002, r * 0.85, 0.0015, x, y + r * 0.42, h + 0.0028, '#e8ebee');
  }
  button(x, y, w, h, color = '#1b1e22', depth = 0.007) { this.kit.round(w, h, depth, Math.min(w, h) * 0.16, x, y, depth / 2, color); }
  // an indicator light that shows `color` while test(d) is true
  lamp(x, y, z, w, h, color, test) {
    this.lamps.push({ m: this.kit.top.clone().multiply(M4(x, y, z)).scale(V(w, h, 1)), color: new THREE.Color(color), test });
  }
  // a part that moves: its own group, drawn with its own kit, animated by tick(group, d, dt)
  mover(draw, x, y, z, tick) {
    const k = new Kit();
    draw(k);
    const g = k.build(this.mats);
    this.put(g, x, y, z);
    this.movers.push({ g, tick, base: g.quaternion.clone(), at: g.position.clone() });
    return g;
  }
  glass(pts, map, opacity = 1) {
    const g = new THREE.BufferGeometry(), P = pts.map(p => V(...p));
    g.setFromPoints([P[0], P[1], P[2], P[0], P[2], P[3]]);
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.scene.add(mesh);
    return mesh;
  }

  finish() {
    this.scene.add(this.kit.build(this.mats));
    if (this.lamps.length) {
      const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, color: new THREE.Color(1.3, 1.3, 1.3) }), this.lamps.length);
      this.lamps.forEach((l, i) => { m.setMatrixAt(i, l.m); m.setColorAt(i, new THREE.Color(0x15181b)); });
      m.frustumCulled = false;
      this.scene.add(m);
      this.lampMesh = m;
    }
    this.update(0, null);
  }

  // ---------- per frame ----------
  update(dt, world) {
    const d = D.snapshot();
    if (!d.sys) return;
    const dead = !d.sys.power;
    this.dead = dead;
    this.screens.forEach((s, i) => {
      if (dead && !s.draw.always) {                 // no electrics: the glass goes black
        if (s.dark) return;
        s.c.save(); s.c.setTransform(1, 0, 0, 1, 0, 0); s.c.clearRect(0, 0, s.c.canvas.width, s.c.canvas.height); s.c.restore();
        s.t.needsUpdate = true; s.dark = true;
        return;
      }
      if (s.dark) { s.dark = false; s.wait = 0; }
      s.wait -= dt;
      if (s.wait > 0 || !s.mesh.visible) return;
      s.wait = s.drawn ? s.every : s.every * (0.5 + (i % 5) * 0.2);
      s.drawn = true;
      s.draw(s.c, d); s.t.needsUpdate = true;
    });
    const ease = 1 - Math.exp(-dt * 12) || 1;
    for (const m of this.movers) m.tick(m.g, d, ease, m, dt);
    if (this.lampMesh) {
      const off = new THREE.Color(0x15181b);
      this.lamps.forEach((l, i) => this.lampMesh.setColorAt(i, !dead && l.test(d) ? l.color : off));
      this.lampMesh.instanceColor.needsUpdate = true;
    }
    // head movement: rumble on the ground, buffet in rough air
    const rough = (d.ground ? clamp(d.v / 70, 0, 1) * 0.0016 : 0) + (S.turb || 0) * 0.003 + (d.stall ? 0.004 : 0);
    this.shake.set((Math.random() - 0.5) * rough, (Math.random() - 0.5) * rough * 1.4, 0);
  }

  // match the light outside: sun direction in the aircraft's own axes, so it moves as you turn
  light(world, attitude, env) {
    if (!world) return;
    const sunLocal = V(0, 1, 0).copy(world.sunDir).applyQuaternion(attitude.clone().invert());
    this.sun.position.copy(sunLocal).multiplyScalar(4).add(this.sun.target.position);
    this.sun.color.copy(world.sun.color);
    this.sun.intensity = world.sun.intensity * 1.05;
    const day = env.day, night = 1 - day;
    this.hemi.intensity = lerp(0.3, 1.5 - env.overcast * 0.35, day) * lerp(1, this.fill, day);
    this.hemi.color.set(0xd5e4f7).lerp(new THREE.Color(0x5a6a96), night);
    this.dome.intensity = 0.32 * night;
    this.flood.intensity = 0.09 * night;
    for (const m of this.lit) m.emissiveIntensity = this.dead ? 0 : night * 0.85;
    this.rain(env.rain || 0);
  }

  rain(amount) {
    if (!this.rainPanes.length) return;
    const on = amount > 0.02;
    for (const p of this.rainPanes) p.visible = on;
    for (const w of this.wipers) {
      const sweep = on ? (1 - Math.cos(S.t * (amount > 0.6 ? 6.5 : 4))) / 2 : 0;
      w.g.quaternion.setFromAxisAngle(w.axis, w.sign * sweep * 1.35);
    }
    if (!on || S.t - (this.rainAt || 0) < 0.07) return;
    const step = Math.min(0.2, S.t - (this.rainAt || 0));
    this.rainAt = S.t;
    const c = this.rainCtx, W = 512, H = 256;
    this.drops = this.drops || [];
    const flow = 0.08 + clamp(S.v / 90, 0, 1) * 1.3;
    for (let i = 0; i < 14 * amount; i++) this.drops.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 3.2, life: 1 });
    c.clearRect(0, 0, W, H);
    this.drops = this.drops.filter(p => (p.life -= step * 0.55) > 0 && p.y > -8);
    for (const p of this.drops) {
      p.y -= flow * step * H * (p.r / 3);                 // the airflow pushes water up the glass
      const tail = flow * p.r * 5;
      c.strokeStyle = `rgba(200,220,240,${0.2 * p.life})`; c.lineWidth = p.r * 0.9;
      c.beginPath(); c.moveTo(p.x, p.y + tail); c.lineTo(p.x, p.y); c.stroke();
      c.fillStyle = `rgba(20,30,45,${0.35 * p.life})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, PI * 2); c.fill();
      c.fillStyle = `rgba(255,255,255,${0.75 * p.life})`; c.beginPath(); c.arc(p.x - p.r * 0.25, p.y + p.r * 0.35, p.r * 0.42, 0, PI * 2); c.fill();
    }
    this.rainTex.needsUpdate = true;
  }

  // head position and direction, then the same lens as the world camera
  aim(main, look) {
    const c = this.camera;
    c.position.copy(this.eye).add(this.shake);
    c.quaternion.copy(look);
    if (c.fov !== main.fov || c.aspect !== main.aspect) { c.fov = main.fov; c.aspect = main.aspect; c.updateProjectionMatrix(); }
  }
  draw(renderer, target) {
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = auto;
  }
  dispose() {
    this.scene.traverse(o => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); }
      if (o.isInstancedMesh) o.dispose();
    });
    this.sun.shadow.map?.dispose();
    this.sun.dispose();
  }
}

// draws the current flight deck into the frame, over the world
export class CockpitPass extends Pass {
  constructor(current) { super(); this.current = current; this.needsSwap = false; }
  render(renderer, writeBuffer, readBuffer) { this.current()?.draw(renderer, this.renderToScreen ? null : readBuffer); }
}

// ================= shared pieces =================

// a window opening: rubber seal round it, rounded corners, and glass that catches a little light
function windowTrim(deck, q, frame, radius = 0.05) {
  const k = deck.kit;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], prev = q[(i + 3) % 4];
    k.bar(a, b, 0.017, 0.017, '#0b0c0e');
    const toB = V(...b).sub(V(...a)).normalize(), toP = V(...prev).sub(V(...a)).normalize(), A = V(...a);
    const s = A.clone().addScaledVector(toB, radius), e = A.clone().addScaledVector(toP, radius);
    const pts = [a];
    for (let t = 0; t <= 1.001; t += 0.2) {
      const p = s.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(A, 2 * t * (1 - t)).addScaledVector(e, t * t);
      pts.push([p.x, p.y, p.z]);
    }
    k.slab(pts, 0.018, frame);
  }
}
let reflectionMap = null;
function reflection() {
  if (reflectionMap) return reflectionMap;
  const [cv, c] = canvas(128, 128);
  let g = c.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(12,16,22,0.20)'); g.addColorStop(0.22, 'rgba(12,16,22,0.04)'); g.addColorStop(0.7, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(60,110,120,0.14)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  g = c.createLinearGradient(0, 0, 128, 128);
  g.addColorStop(0.3, 'rgba(255,255,255,0)'); g.addColorStop(0.42, 'rgba(255,255,255,0.045)'); g.addColorStop(0.55, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return (reflectionMap = texture(cv));
}
function panes(deck, quads, rainy) {
  for (const q of quads) deck.glass(q, reflection().clone());
  if (!rainy) return;
  const [cv, c] = canvas(512, 256);
  deck.rainCtx = c; deck.rainTex = texture(cv);
  for (const q of rainy) {
    const pane = deck.glass(q, deck.rainTex);
    pane.visible = false; pane.renderOrder = 2;
    deck.rainPanes.push(pane);
    // a wiper parked along the bottom of the pane
    const [outer, inner] = [q[0], q[1]], along = V(...inner).sub(V(...outer)), up = V(...q[3]).sub(V(...outer));
    const normal = along.clone().cross(up).normalize(), pivot = mix3(outer, inner, 0.45);
    if (normal.z < 0) normal.negate();
    const k = new Kit(), dir = along.clone().normalize(), lift = normal.clone().multiplyScalar(0.012);
    const end = dir.multiplyScalar(along.length() * 0.42);
    k.bar([lift.x, lift.y, lift.z], [end.x + lift.x, end.y + lift.y, end.z + lift.z], 0.009, 0.012, '#0c0d0f');
    k.bar([end.x * 0.45 + lift.x, end.y * 0.45 + lift.y + 0.006, end.z * 0.45 + lift.z], [end.x * 1.35 + lift.x, end.y * 1.35 + lift.y + 0.006, end.z * 1.35 + lift.z], 0.006, 0.02, '#17191c');
    const g = k.build(deck.mats);
    g.position.set(...pivot);
    deck.scene.add(g);
    const sign = along.clone().applyAxisAngle(normal, 0.3).y > along.y ? 1 : -1;
    deck.wipers.push({ g, axis: normal, sign });
  }
}

// a crew seat facing forward
function seat(k, x, floor, z, fabric, cover) {
  k.round(0.46, 0.1, 0.44, 0.035, x, floor + 0.42, z, fabric, { mat: 'soft' });
  k.round(0.34, 0.035, 0.36, 0.015, x, floor + 0.48, z, cover, { mat: 'soft' });
  k.round(0.44, 0.66, 0.11, 0.05, x, floor + 0.8, z + 0.25, fabric, { mat: 'soft', rx: -0.1 });
  k.round(0.3, 0.52, 0.035, 0.015, x, floor + 0.8, z + 0.185, cover, { mat: 'soft', rx: -0.1 });
  k.round(0.25, 0.17, 0.1, 0.045, x, floor + 1.2, z + 0.3, cover, { mat: 'soft' });
  k.cyl(0.012, 0.012, 0.16, x - 0.06, floor + 1.1, z + 0.29, '#2a2d31', { mat: 'metal' });
  k.cyl(0.012, 0.012, 0.16, x + 0.06, floor + 1.1, z + 0.29, '#2a2d31', { mat: 'metal' });
  for (const s of [-1, 1]) {
    k.round(0.06, 0.045, 0.34, 0.02, x + s * 0.265, floor + 0.62, z + 0.04, '#202327', { mat: 'soft' });
    k.box(0.02, 0.18, 0.03, x + s * 0.265, floor + 0.52, z + 0.18, '#3a3f45', { mat: 'metal' });
    k.bar([x + s * 0.12, floor + 1.06, z + 0.21], [x + s * 0.04, floor + 0.52, z + 0.14], 0.035, 0.006, '#23262a', { mat: 'soft' });
  }
  k.cyl(0.07, 0.1, 0.34, x, floor + 0.2, z + 0.06, '#2b2f34', { mat: 'metal' });
}

// Overhead panel sections, drawn and given real push-buttons. [x, y, width, height, title, labels, kind]
function overhead(deck, sections, w, h, base) {
  const paint = painted(w, h, base, deck.low ? 700 : 1200, p => {
    for (const x of [-w / 2 + 0.012, w / 2 - 0.012]) for (let y = -h / 2 + 0.02; y < h / 2; y += 0.11) p.screw(x, y);
    for (const [x, y, sw, sh, title, labels, kind] of sections) {
      p.group(x, y, sw, sh, title, 0.0105);
      const step = sw / labels.length;
      labels.forEach((s, i) => {
        const cx = x - sw / 2 + step * (i + 0.5);
        p.text(s, cx, y - sh / 2 + 0.01, 0.0078);
        if (kind === 'knob') p.circle(cx, y + 0.003, 0.019, null, '#d5dbe1', 0.0008);
        else if (kind === 'fire') { p.rect(cx, y + 0.002, 0.052, 0.038, '#5a0f0f', '#e8d44a', 0.003); p.text('FIRE', cx, y + 0.002, 0.012, '#ffb0a0'); }
        else p.rect(cx, y + 0.003, 0.031, 0.031, '#14171a', '#0a0b0d');
      });
    }
  });
  deck.face(w, h, paint);
  for (const [x, y, sw, sh, , labels, kind] of sections) {
    const step = sw / labels.length;
    labels.forEach((s, i) => {
      const cx = x - sw / 2 + step * (i + 0.5);
      if (kind === 'knob') deck.knob(cx, y + 0.003, 0.014, 0.018);
      else if (kind === 'fire') { deck.button(cx, y + 0.002, 0.042, 0.028, '#b51d16', 0.016); deck.kit.box(0.05, 0.004, 0.022, cx, y + 0.021, 0.012, '#c62a1f'); }
      else if (kind === 'switch') {
        deck.kit.cyl(0.0085, 0.0085, 0.006, cx, y + 0.003, 0.003, '#9aa2ab', { rx: PI / 2, mat: 'metal' });
        deck.kit.cyl(0.0032, 0.0046, 0.03, cx, y + 0.012, 0.016, '#c7ccd2', { rx: PI / 2 - 0.6, mat: 'metal' });
      } else deck.button(cx, y + 0.003, 0.027, 0.027, '#22262b', 0.009);
    });
  }
}

// ================= Airbus A320 and A380 =================
function airliner(deck, big) {
  const k = deck.kit, W = big ? 1.1 : 1;
  const C = big
    ? { panel: '#48586a', trim: '#2b3138', wall: '#6b737b', ceil: '#8b9298', frame: '#3d454e', glare: '#1b1e22', ped: '#46566a', seat: '#2c3545', cover: '#a99a7e' }
    : { panel: '#5a7083', trim: '#323a42', wall: '#747d84', ceil: '#98a0a6', frame: '#454f59', glare: '#1c2024', ped: '#526779', seat: '#2e3a4c', cover: '#b5a586' };
  deck.eye.set(-0.53 * W, 0, 0);
  const X = p => [p[0] * W, p[1], p[2]];
  // window corners on the captain's side, in order: outer-bottom, inner-bottom, inner-top, outer-top
  const F = [[-0.86, -0.12, -0.8], [-0.034, -0.135, -1.03], [-0.03, 0.197, -0.7], [-0.7, 0.2, -0.57]].map(X);
  const Si = [[-1.01, -0.1, -0.02], [-0.935, -0.118, -0.72], [-0.765, 0.212, -0.5], [-0.875, 0.235, -0.05]].map(X);
  const R = [[-1.045, -0.06, 0.42], [-1.015, -0.095, 0.08], [-0.885, 0.23, 0.05], [-0.955, 0.215, 0.38]].map(X);
  const H = [[0, 0.255, -0.695], X([-0.69, 0.262, -0.555]), X([-0.755, 0.272, -0.49]), X([-0.85, 0.295, -0.04]), X([-0.93, 0.275, 0.4])];
  const O = [[0, 0.405, -0.47], X([-0.43, 0.405, -0.47]), X([-0.43, 0.56, 0.2]), [0, 0.56, 0.2]];
  const floor = -1.09;

  for (const s of [1, -1]) {
    const m = s > 0 ? p => p : mirror;
    const q = pts => pts.map(m);
    // pillars and the frame over the windows
    k.slab(q([F[0], Si[1], Si[2], F[3]]), 0.045, C.frame);
    k.slab(q([Si[0], R[1], R[2], Si[3]]), 0.04, C.frame);
    k.slab(q([R[0], X([-1.06, -0.05, 0.95]), X([-0.97, 0.22, 0.95]), R[3]]), 0.04, C.wall);
    k.slab(q([F[2], F[3], H[1], H[0]]), 0.04, C.frame);
    k.slab(q([F[3], Si[2], H[2], H[1]]), 0.04, C.frame);
    k.slab(q([Si[2], Si[3], H[3], H[2]]), 0.04, C.frame);
    k.slab(q([Si[3], R[3], H[4], H[3]]), 0.04, C.frame);
    // ceiling lining down to the overhead panel
    k.slab(q([H[0], H[1], O[1], O[0]]), 0.02, C.ceil);
    k.slab(q([H[1], H[2], H[3], O[1]]), 0.02, C.ceil);
    k.slab(q([O[1], H[3], O[2]]), 0.02, C.ceil);
    k.slab(q([H[3], H[4], X([-0.62, 0.62, 0.95]), O[2]]), 0.02, C.ceil);
    k.slab(q([H[4], X([-0.97, 0.22, 0.95]), X([-0.62, 0.62, 0.95])]), 0.02, C.ceil);
    // lining under the windows, down to the floor
    const low = move(F[1], 0, -0.08, 0.03), lowOut = move(F[0], 0, -0.08, 0.03), lowSide = move(Si[1], 0, -0.08, 0.02);
    k.slab(q([F[0], F[1], low, lowOut]), 0.03, C.trim);
    k.slab(q([Si[1], F[0], lowOut, lowSide]), 0.03, C.trim);
    k.slab(q([Si[1], Si[0], X([-1.02, floor, -0.02]), X([-0.93, floor, -0.74])]), 0.035, C.wall);
    k.slab(q([Si[0], R[1], R[0], X([-1.05, floor, 0.42]), X([-1.02, floor, -0.02])]), 0.035, C.wall);
    k.slab(q([R[0], X([-1.06, -0.05, 0.95]), X([-1.06, floor, 0.95]), X([-1.05, floor, 0.42])]), 0.035, C.wall);
    // the corner between the side wall and the bulkhead ahead of your feet
    k.slab(q([Si[1], X([-0.93, floor, -0.74]), X([-0.96, floor, -0.89]), X([-0.96, -0.2, -0.98])]), 0.035, C.wall);
    k.slab(q([F[0], Si[1], X([-0.96, -0.2, -0.98])]), 0.03, C.trim);
    // lower lining with a rubbing strip, loudspeaker slots and the chart holder
    k.slab(q([X([-0.998, -0.3, -0.02]), X([-0.92, -0.3, -0.72]), X([-0.918, floor, -0.73]), X([-1.008, floor, -0.02])]), 0.012, C.trim);
    k.bar(m(X([-0.99, -0.3, -0.02])), m(X([-0.912, -0.3, -0.72])), 0.012, 0.014, '#1a1d21');
    for (let i = 0; i < 6; i++) k.box(0.006, 0.006, 0.13, ...m(X([-0.93, -0.36 - i * 0.017, -0.54])), '#111316', { ry: -s * 0.107 });
    k.round(0.03, 0.17, 0.24, 0.01, ...m(X([-0.95, -0.44, -0.27])), '#2b3138', { ry: -s * 0.107 });
    k.box(0.006, 0.02, 0.2, ...m(X([-0.93, -0.385, -0.27])), '#c9ced4', { ry: -s * 0.107, mat: 'metal' });
    // sill shelf, map light and the air outlet in the corner
    k.slab(q([Si[1], Si[0], move(Si[0], 0.075, -0.012, 0), move(Si[1], 0.075, -0.012, 0)]), 0.016, C.trim);
    const vent = m(move(Si[1], 0.07, -0.006, 0.07));
    k.cyl(0.03, 0.033, 0.018, ...vent, '#15171a'); k.cyl(0.021, 0.021, 0.022, ...vent, '#8d959d', { mat: 'metal' });
    // sun visor, stowed
    k.slab(q([move(F[3], 0.03, 0.035, 0.035), move(F[2], -0.22, 0.04, 0.045), move(F[2], -0.22, 0.08, 0.075), move(F[3], 0.03, 0.075, 0.07)]), 0.01, '#232a2e');
    windowTrim(deck, q(F), C.frame, 0.07);
    windowTrim(deck, q(Si), C.frame, 0.06);
    windowTrim(deck, q(R), C.frame, 0.07);
  }
  // centre post with the compass and the registration plate
  k.slab([F[1], mirror(F[1]), mirror(F[2]), F[2]], 0.05, C.frame);
  k.round(0.085, 0.062, 0.06, 0.012, 0, 0.19, -0.695, '#121417');
  const plate = painted(0.07, 0.048, '#0d1013', 2600, p => {
    p.text('N  3  6  E', 0, 0.011, 0.0085, '#ffd9a0'); p.line(0, 0.019, 0, 0.002, '#ffb020');
    p.rect(0, -0.012, 0.052, 0.015, '#d8dde2'); p.text('VT-DAV', 0, -0.012, 0.012, '#0b0d10');
  });
  k.push(M4(0, 0.19, -0.663, 0.2)); deck.face(0.07, 0.048, plate); k.pop();
  // overhead well, rear ceiling, rear wall with the door, floor and the wall behind the panel
  k.slab([mirror(O[1]), O[1], O[2], mirror(O[2])].map(p => move(p, 0, 0.022, 0)), 0.02, C.trim);
  k.slab([O[2], mirror(O[2]), X([0.62, 0.62, 0.95]), X([-0.62, 0.62, 0.95])], 0.02, C.ceil);
  k.slab([X([-1.08, floor, 0.95]), X([1.08, floor, 0.95]), X([1.0, 0.25, 0.95]), X([0.62, 0.64, 0.95]), X([-0.62, 0.64, 0.95]), X([-1.0, 0.25, 0.95])], 0.04, C.wall);
  k.box(0.66, 1.55, 0.02, 0, floor + 0.78, 0.925, C.trim);
  k.box(0.6, 1.48, 0.012, 0, floor + 0.77, 0.91, C.wall);
  k.cyl(0.012, 0.012, 0.01, 0, 0.05, 0.9, '#08090a', { rx: PI / 2 });
  k.round(0.11, 0.03, 0.035, 0.012, 0.2, -0.22, 0.9, '#c7ccd2', { mat: 'metal' });
  k.slab([X([-1.05, floor, -0.9]), X([1.05, floor, -0.9]), X([1.05, floor, 0.95]), X([-1.05, floor, 0.95])], 0.03, '#2c2f33');
  k.slab([X([-0.95, -0.2, -0.97]), X([0.95, -0.2, -0.97]), X([0.95, floor, -0.88]), X([-0.95, floor, -0.88])], 0.03, '#1a1d21');

  // glareshield: a padded shelf that shades the instruments
  const lipY = -0.146, back = -1.01;
  k.slab([X([-0.79, lipY, -0.668]), X([0.79, lipY, -0.668]), X([0.83, -0.122, back + 0.14]), [0, -0.114, back], X([-0.83, -0.122, back + 0.14])], 0.016, C.glare, { mat: 'soft' });
  k.cyl(0.0125, 0.0125, 1.58 * W, 0, lipY - 0.004, -0.668, C.glare, { rz: PI / 2, mat: 'soft' });
  k.box(1.58 * W, 0.062, 0.022, 0, -0.18, -0.679, '#272c32');
  for (const s of [-1, 1]) {
    k.slab([[s * 0.79 * W, lipY, -0.668], [s * 0.945 * W, -0.135, -0.615], [s * 0.93 * W, -0.122, -0.72], [s * 0.83 * W, -0.122, -0.87]], 0.016, C.glare, { mat: 'soft' });
    k.bar([s * 0.79 * W, lipY - 0.004, -0.668], [s * 0.945 * W, -0.14, -0.615], 0.022, 0.022, C.glare, { mat: 'soft' });
  }

  // flight control unit and the two display-control panels beside it
  k.push(M4(0, -0.181, -0.662));
  const fcuPaint = painted(0.372, 0.072, '#2a3138', 2600, p => {
    for (const x of [-0.175, 0.175]) { p.screw(x, 0.026); p.screw(x, -0.026); }
    p.rect(0, 0.015, 0.262, 0.03, '#07090b', '#8b929b', 0.001);
    p.text('SPD MACH', -0.108, -0.029, 0.0078); p.text('HDG TRK', -0.04, -0.029, 0.0078); p.text('ALT', 0.05, -0.029, 0.0078); p.text('V/S FPA', 0.122, -0.029, 0.0078);
    p.text('AP1', -0.012, -0.0085, 0.0075); p.text('AP2', 0.016, -0.0085, 0.0075); p.text('LOC', -0.076, -0.0085, 0.0075); p.text('A/THR', 0.002, -0.03, 0.0075); p.text('APPR', 0.086, -0.0085, 0.0075);
  });
  deck.face(0.372, 0.072, fcuPaint, 0, 0, 0.011);
  k.box(0.378, 0.078, 0.018, 0, 0, 0, '#1c2127');
  deck.screen(0.258, 0.0323, 512, 64, D.fcu, 0.15, 0, 0.015, 0.0125);
  for (const x of [-0.108, -0.04, 0.05, 0.122]) { k.push(M4(0, 0, 0.011)); deck.knob(x, -0.0135, 0.0095, 0.02, '#15181b', '#6b737c'); k.pop(); }
  for (const [x, t] of [[-0.012, d => d.ap], [0.016, () => false], [-0.076, d => d.loc], [0.002, d => d.athr], [0.086, d => d.armed]]) {
    const y = x === 0.002 ? -0.02 : -0.017;
    k.push(M4(0, 0, 0.011)); deck.button(x, y, 0.019, 0.011, '#14171b'); k.pop();
    deck.lamp(x, y, 0.0188, 0.013, 0.0022, '#39ff6a', t);
  }
  k.pop();
  for (const s of [-1, 1]) {
    k.push(M4(s * 0.272, -0.181, -0.662));
    deck.face(0.15, 0.072, painted(0.15, 0.072, '#2a3138', 2600, p => {
      p.text('BARO', -0.052, 0.027, 0.0078); p.text('FD', -0.005, 0.028, 0.0075); p.text('LS', 0.02, 0.028, 0.0075);
      p.text('CSTR  WPT  VOR.D  NDB', 0, -0.029, 0.0072); p.text('ROSE ARC PLAN', 0.045, 0.028, 0.0065); p.text('in Hg  hPa', -0.052, -0.014, 0.0065);
    }), 0, 0, 0.011);
    k.box(0.154, 0.076, 0.018, 0, 0, 0, '#1c2127');
    k.push(M4(0, 0, 0.011));
    deck.knob(-0.052, 0.006, 0.012, 0.018); deck.knob(0.052, 0.004, 0.012, 0.018); deck.button(-0.005, 0.008, 0.019, 0.015); deck.button(0.02, 0.008, 0.019, 0.015);
    for (let i = 0; i < 4; i++) deck.button(-0.03 + i * 0.021, -0.014, 0.016, 0.012);
    k.pop(); k.pop();
    // master warning and caution
    k.push(M4(s * 0.45 * W, -0.181, -0.667));
    deck.button(-0.022, 0, 0.034, 0.03, '#2a1111', 0.008); deck.button(0.022, 0, 0.034, 0.03, '#2a2011', 0.008);
    deck.lamp(-0.022, 0, 0.0085, 0.028, 0.022, '#ff2a1a', d => d.stall && Math.sin(d.t * 14) > 0);
    deck.lamp(0.022, 0, 0.0085, 0.028, 0.022, '#ffa51a', d => d.sys.bat.lvl < 20 || d.sys.fuel.kg < d.spec.fuel * 0.12);
    k.pop();
  }

  // main instrument panel
  const py = -0.336, pz = -0.752, pw = 1.52 * W, ph = 0.31;
  const size = big ? 0.19 : 0.176;
  const main = M4(0, py, pz, -0.12);
  const pfd = -0.59 * W, nd = -0.394 * W;
  k.push(main);
  deck.face(pw, ph, painted(pw, ph, C.panel, deck.low ? 650 : 1150, p => {
    for (let x = -pw / 2 + 0.018; x < pw / 2; x += (pw - 0.036) / 8) { p.screw(x, ph / 2 - 0.02); p.screw(x, -ph / 2 + 0.015); }
    for (const s of [-1, 1]) {
      p.group(-s * (pfd + nd) / 2, -0.002, nd - pfd + size + 0.024, ph - 0.03, '');
      p.text('PFD', s * -pfd, -ph / 2 + 0.025, 0.009); p.text('ND', s * -nd, -ph / 2 + 0.025, 0.009);
      for (let i = 0; i < 9; i++) p.rect(s * (pw / 2 - 0.028), -0.02 - i * 0.011, 0.04, 0.005, '#101316');   // loudspeaker
      p.text('LOUD SPEAKER', s * (pw / 2 - 0.04), 0.01, 0.007);
    }
    p.text('CLOCK', -0.2 * W, -0.135, 0.008); p.text('ISIS', -0.2 * W, 0.09, 0.008);
    p.group(0.205 * W, 0.0, 0.15, ph - 0.04, 'LDG GEAR', 0.01);
    p.text('AUTO BRK', 0.205 * W, 0.112, 0.008); p.text('LO    MED    MAX', 0.205 * W, 0.068, 0.0078);
    p.text('UP', 0.245 * W, 0.02, 0.011); p.text('DOWN', 0.248 * W, -0.075, 0.011); p.text('BRAKES', 0.16 * W, -0.135, 0.008);
    p.circle(0.16 * W, -0.098, 0.027, '#0b0d10', '#c9ced6', 0.0016);
    for (let a = -2; a <= 2; a++) p.line(0.16 * W + Math.sin(a * 0.6) * 0.018, -0.098 + Math.cos(a * 0.6) * 0.018, 0.16 * W + Math.sin(a * 0.6) * 0.024, -0.098 + Math.cos(a * 0.6) * 0.024);
    p.line(0.16 * W, -0.098, 0.146 * W, -0.084, '#35e04a', 0.0022);
  }));
  deck.display(size, size, 400, 400, D.airbusPFD, 0.05, pfd, 0);
  deck.display(size, size, 400, 400, D.airbusND, 0.1, nd, 0);
  deck.display(size, size, 400, 400, D.airbusND, 0.25, -nd, 0);
  deck.display(size, size, 400, 400, D.airbusPFD, 0.12, -pfd, 0);
  deck.display(0.09, 0.09, 256, 256, D.standby, 0.08, -0.2 * W, 0.028, 0.008);
  deck.display(size, size, 400, 400, D.airbusEWD, 0.1, 0, 0);
  // clock
  k.cyl(0.036, 0.036, 0.008, -0.2 * W, -0.088, 0.004, '#121417', { rx: PI / 2, seg: 24 });
  deck.screen(0.058, 0.04, 160, 110, Object.assign((c, d) => {   // runs off the hot battery bus
    c.fillStyle = '#07090b'; c.fillRect(0, 0, 160, 110);
    const now = new Date(), two = n => String(n).padStart(2, '0');
    c.font = "700 40px 'Barlow Condensed', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffb020';
    c.fillText(two(now.getUTCHours()) + ':' + two(now.getUTCMinutes()), 80, 38);
    const el = Math.floor(d.t); c.fillStyle = '#35e04a'; c.font = "600 30px 'Barlow Condensed', sans-serif";
    c.fillText('ET ' + two(Math.floor(el / 60) % 100) + ':' + two(el % 60), 80, 82);
  }, { always: true }), 0.5, -0.2 * W, -0.088, 0.0095);
  // landing gear lever, its lights and autobrake
  for (let i = 0; i < 3; i++) {
    const x = (0.18 + i * 0.025) * W;
    deck.button(x, 0.09, 0.02, 0.016, '#15181b');
    deck.lamp(x, 0.09, 0.0078, 0.013, 0.01, '#31e85a', d => d.gear);
    deck.button((0.175 + i * 0.03) * W, 0.046, 0.022, 0.02, '#15181b');
    deck.lamp((0.175 + i * 0.03) * W, 0.04, 0.0078, 0.015, 0.0028, '#39d6ff', d => i === 2 ? d.ground && !d.sys.pbrk : i === 1 && !d.ground && d.gear);
  }
  k.box(0.03, 0.14, 0.006, 0.2 * W, -0.04, 0.003, '#0d0f12');
  k.pop();
  k.push(main);
  deck.mover(g => {
    g.bar([0, 0, 0], [0, 0, 0.06], 0.014, 0.014, '#c9ced4', { mat: 'metal' });
    g.cyl(0.027, 0.027, 0.022, 0, 0, 0.072, '#e8e4da', { rz: PI / 2, seg: 20 });
    g.cyl(0.011, 0.011, 0.025, 0, 0, 0.072, '#8a2018', { rz: PI / 2 });
  }, 0.2 * W, -0.04, 0.004, (g, d, e, m) => {
    const want = d.gear ? 0.5 : -0.45;
    m.a = lerp(m.a ?? want, want, e * 0.5);
    g.quaternion.copy(m.base).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), m.a));
  });
  k.pop();

  pedestal(deck, C, W, big ? 4 : 2, big);
  sidesticks(deck, C, W);

  // overhead panel
  k.push(M4(0, 0.479, -0.135, PI / 2 - 0.227));
  const L = -0.268 * W, Rr = 0.268 * W, sw = 0.232 * W;
  overhead(deck, [
    [0, 0.268, sw, 0.082, 'FIRE', ['ENG 1', 'APU', 'ENG 2'], 'fire'],
    [0, 0.185, sw, 0.058, 'HYD', ['ENG 1', 'PTU', 'ELEC', 'ENG 2']],
    [0, 0.11, sw, 0.062, 'FUEL', ['L PMP 1', 'L PMP 2', 'R PMP 1', 'R PMP 2']],
    [0, 0.033, sw, 0.066, 'ELEC', ['BAT 1', 'EXT PWR', 'APU GEN', 'BAT 2']],
    [0, -0.047, sw, 0.07, 'AIR COND', ['FLOW', 'CKPT', 'FWD', 'AFT'], 'knob'],
    [0, -0.126, sw, 0.062, 'ANTI ICE', ['WING', 'ENG 1', 'ENG 2']],
    [0, -0.2, sw, 0.062, 'SIGNS', ['BELTS', 'NO SMKG', 'EXIT LT'], 'switch'],
    [0, -0.285, 0.76 * W, 0.066, 'EXT LT', ['STROBE', 'BEACON', 'WING', 'NAV', 'RWY OFF', 'LAND L', 'LAND R', 'NOSE', 'DOME', 'ANN LT'], 'switch'],
    [L, 0.255, sw, 0.11, 'ADIRS', ['IR 1', 'IR 3', 'IR 2'], 'knob'],
    [L, 0.155, sw, 0.058, 'FLT CTL', ['ELAC 1', 'SEC 1', 'FAC 1']],
    [L, 0.082, sw, 0.058, 'EVAC', ['COMMAND', 'HORN']],
    [L, 0.01, sw, 0.058, 'EMER ELEC', ['RAT', 'GEN 1', 'MAN ON']],
    [L, -0.063, sw, 0.058, 'GPWS', ['TERR', 'SYS', 'G/S', 'FLAP']],
    [L, -0.136, sw, 0.058, 'OXYGEN', ['CREW', 'MASK', 'PAX']],
    [L, -0.208, sw, 0.058, 'CALLS', ['MECH', 'ALL', 'FWD', 'AFT']],
    [Rr, 0.27, sw, 0.074, 'CARGO SMOKE', ['FWD', 'AFT', 'TEST']],
    [Rr, 0.185, sw, 0.058, 'ENG', ['MODE 1', 'MODE 2']],
    [Rr, 0.11, sw, 0.058, 'FLT CTL', ['ELAC 2', 'SEC 2', 'FAC 2']],
    [Rr, 0.035, sw, 0.058, 'CARGO HEAT', ['ISOL', 'HOT AIR', 'FWD']],
    [Rr, -0.04, sw, 0.058, 'VENT', ['BLOWER', 'EXTRACT', 'FANS']],
    [Rr, -0.122, sw, 0.072, 'CABIN PRESS', ['LDG ELEV', 'MODE'], 'knob'],
    [Rr, -0.208, sw, 0.058, 'APU', ['MASTER', 'START']],
  ], 0.82 * W, 0.66, C.panel);
  const cell = (x, sw2, n, i) => x - sw2 / 2 + sw2 / n * (i + 0.5);
  deck.lamp(cell(Rr, sw, 2, 0), -0.202, 0.0095, 0.022, 0.006, '#39b6ff', d => d.sys.apu.on);
  deck.lamp(cell(Rr, sw, 2, 1), -0.202, 0.0095, 0.022, 0.006, '#39ff6a', d => d.sys.apu.running);
  [0, 1, 2, 3].forEach(i => deck.lamp(cell(0, sw, 4, i), 0.108, 0.0095, 0.022, 0.006, '#e8ecef', d => !d.sys.pumps[i < 2 ? 0 : 1]));
  [0, 3].forEach(i => deck.lamp(cell(0, sw, 4, i), 0.031, 0.0095, 0.022, 0.006, '#e8ecef', d => !d.sys.bat.on));
  deck.lamp(cell(0, sw, 4, 1), 0.031, 0.0095, 0.022, 0.006, '#39b6ff', d => d.sys.gpu.on);
  k.pop();

  // seats, footwell pedals and the fold-away table in front of each pilot
  seat(k, 0.53 * W, floor, 0.06, C.seat, C.cover);
  for (const s of [-1, 1]) for (const dx of [-0.11, 0.11]) {
    k.box(0.09, 0.14, 0.02, s * 0.53 * W + dx, -0.93, -0.83, '#4a5058', { rx: -0.5, mat: 'metal' });
    k.bar([s * 0.53 * W + dx, -0.93, -0.85], [s * 0.53 * W + dx, -0.75, -0.9], 0.02, 0.02, '#2b2f34', { mat: 'metal' });
  }
  for (const s of [-1, 1]) {
    k.round(0.4, 0.016, 0.12, 0.006, s * 0.53 * W, -0.515, -0.705, '#3b434b', { rx: 0.32 });
    k.box(0.1, 0.008, 0.012, s * 0.53 * W, -0.52, -0.645, '#8d959d', { rx: 0.32, mat: 'metal' });
    if (big) {
      k.push(M4(s * 0.53 * W, -0.502, -0.702, -PI / 2 + 0.32));
      deck.face(0.34, 0.1, painted(0.34, 0.1, '#20252b', 1500, p => {
        const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
        rows.forEach((r, j) => [...r].forEach((ch, i) => { const x = -0.145 + i * 0.029 + j * 0.012, y = 0.024 - j * 0.026; p.rect(x, y, 0.024, 0.022, '#0d1013', '#4a525b'); p.text(ch, x, y, 0.011); }));
      }), 0, 0, 0.001);
      k.pop();
    }
  }

  const front = [F, F.map(mirror)];
  panes(deck, [...front, Si, Si.map(mirror)], front);
}

// centre pedestal: keyboards, thrust levers, trim wheels and the radios
function pedestal(deck, C, W, engines, big) {
  const k = deck.kit, floor = -1.09;
  // the pedestal body
  k.slab([[-0.27, -0.6, -0.6], [0.27, -0.6, -0.6], [0.27, -0.66, -0.38], [-0.27, -0.66, -0.38]], 0.03, C.trim);
  k.box(0.54, 0.38, 0.77, 0, -0.875, 0.01, C.trim);
  k.box(0.54, 0.03, 0.55, 0, -0.672, 0.11, C.ped);
  for (const s of [-1, 1]) k.round(0.025, 0.05, 0.9, 0.01, s * 0.28, -0.655, -0.08, '#2a3036');

  // lower system display, facing up at the crew
  k.push(M4(0, -0.535, -0.668, -0.62));
  deck.face(big ? 0.6 : 0.27, 0.19, painted(big ? 0.6 : 0.27, 0.19, C.panel, 1100, p => {
    for (const x of [-0.12, 0.12]) { p.screw(x, 0.08); p.screw(x, -0.08); }
    p.text('ECAM', 0, -0.086, 0.008);
  }));
  deck.display(0.162, 0.162, 400, 400, D.airbusSD, 0.2, 0, 0.004, 0.008);
  if (big) for (const s of [-1, 1]) deck.display(0.15, 0.162, 256, 208, (c, d) => D.mcdu(c, d, s), 0.5, s * 0.2, 0.004, 0.008);
  k.pop();

  if (!big) for (const s of [-1, 1]) {
    // flight management units: screen above, keys below
    k.push(M4(s * 0.166, -0.6, -0.468, -PI / 2 + 0.17));
    k.round(0.152, 0.215, 0.04, 0.01, 0, 0, -0.021, '#2a3036');
    deck.face(0.146, 0.208, painted(0.146, 0.208, '#3c4650', 1500, p => {
      p.rect(0, 0.052, 0.128, 0.092, '#0a0d0c', '#14181b', 0.004);
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      [...letters].forEach((ch, i) => { const x = -0.015 + (i % 5) * 0.0185, y = -0.012 - Math.floor(i / 5) * 0.0155; p.rect(x, y, 0.014, 0.012, '#111418', '#596069', 0.0006); p.text(ch, x, y, 0.0085); });
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '+/-'].forEach((ch, i) => { const x = -0.062 + (i % 3) * 0.0145, y = -0.04 - Math.floor(i / 3) * 0.0145; p.circle(x, y, 0.0058, '#111418', '#596069', 0.0006); p.text(ch, x, y, 0.0075); });
      ['DIR', 'PROG', 'PERF', 'INIT', 'DATA', 'F-PLN'].forEach((ch, i) => { const x = -0.052 + i * 0.021, y = -0.0, w = 0.018; p.rect(x, y, w, 0.01, '#111418', '#596069', 0.0006); p.text(ch, x, y, 0.0065); });
    }), 0, 0, 0.0005);
    deck.screen(0.118, 0.085, 256, 208, (c, d) => D.mcdu(c, d, s), 0.5, 0, 0.052, 0.002);
    for (const x of [-0.069, 0.069]) for (let i = 0; i < 6; i++) deck.button(x, 0.083 - i * 0.0135, 0.008, 0.007, '#14171a', 0.004);
    k.pop();
  }
  // switching panel between the keyboards
  k.push(M4(0, -0.617, -0.468, -PI / 2 + 0.17));
  deck.face(0.165, 0.2, painted(0.165, 0.2, C.ped, 1500, p => {
    p.group(0, 0.05, 0.15, 0.075, 'ECAM', 0.009); p.group(0, -0.045, 0.15, 0.085, 'CTL PNL', 0.009);
    ['ENG', 'BLEED', 'PRESS', 'ELEC', 'HYD', 'FUEL'].forEach((t, i) => p.text(t, -0.055 + (i % 3) * 0.055, 0.062 - Math.floor(i / 3) * 0.032, 0.0078));
    ['APU', 'COND', 'DOOR', 'WHEEL', 'F/CTL', 'ALL'].forEach((t, i) => p.text(t, -0.055 + (i % 3) * 0.055, -0.034 - Math.floor(i / 3) * 0.032, 0.0078));
  }));
  for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) deck.button(-0.055 + i * 0.055, j < 2 ? 0.05 - j * 0.032 : -0.046 - (j - 2) * 0.032, 0.033, 0.016, '#1a1e23', 0.008);
  k.pop();

  // thrust quadrant
  k.round(0.23 + (engines > 2 ? 0.05 : 0), 0.05, 0.22, 0.014, 0, -0.66, -0.262, C.ped);
  const q = painted(0.2, 0.2, '#171b20', 1300, p => {
    for (const x of [-0.078, 0.078]) { p.text('TOGA', x, 0.082, 0.011); p.text('FLX', x, 0.052, 0.01); p.text('CL', x, 0.015, 0.011); p.text('0', x, -0.05, 0.012); p.text('REV', x, -0.082, 0.009); }
    for (const x of [-0.03, 0.03]) p.rect(x, 0, 0.02, 0.19, '#050607');
    p.line(-0.09, 0.066, -0.066, 0.066); p.line(0.066, 0.066, 0.09, 0.066); p.line(-0.09, 0.034, -0.066, 0.034); p.line(0.066, 0.034, 0.09, 0.034);
  });
  k.push(M4(0, -0.6335, -0.262, -PI / 2)); deck.face(engines > 2 ? 0.25 : 0.2, 0.2, q); k.pop();
  const gap = engines > 2 ? 0.043 : 0.062;
  for (let i = 0; i < engines; i++) {
    const x = (i - (engines - 1) / 2) * gap, n = engines === 4 ? i : i * 2;
    deck.mover(g => {
      g.box(0.014, 0.12, 0.024, 0, 0.06, 0, '#b9c0c7', { mat: 'metal' });
      g.round(engines > 2 ? 0.034 : 0.05, 0.05, 0.058, 0.016, 0, 0.138, 0.004, '#202328');
      g.round(engines > 2 ? 0.036 : 0.052, 0.012, 0.03, 0.005, 0, 0.168, 0.004, '#c9c5ba');
      g.box(0.008, 0.016, 0.014, i < engines / 2 ? -0.027 : 0.027, 0.136, 0.012, '#a3241b');   // autothrust disconnect
    }, x, -0.68, -0.25, (g, d, e, m) => {
      m.a = lerp(m.a ?? 0, d.rev ? 0.85 : 0.5 - (d.thr || 0) * 0.92, e);
      g.rotation.set(m.a, 0, 0);
    });
  }
  // trim wheels with their painted marks
  for (const s of [-1, 1]) deck.mover(g => {
    g.cyl(0.092, 0.092, 0.02, 0, 0, 0, '#15171a', { rz: PI / 2, seg: 28 });
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * PI * 2;
      g.box(0.022, 0.006, i % 2 ? 0.012 : 0.022, 0, Math.cos(a) * 0.092, Math.sin(a) * 0.092, i % 2 ? '#aab0b6' : '#eceff2', { rx: a });
    }
    g.cyl(0.022, 0.022, 0.03, 0, 0, 0, '#8d959d', { rz: PI / 2, mat: 'metal' });
  }, s * (engines > 2 ? 0.155 : 0.128), -0.7, -0.248, (g, d, e, m, dt) => {
    m.a = (m.a || 0) + clamp(d.pitch - (m.p ?? d.pitch), -2, 2) * 0.12; m.p = d.pitch;
    g.rotation.set(m.a, 0, 0);
  });
  // speed brake and flap levers
  const lever = (x, colour, tick, lamp) => deck.mover(g => {
    g.box(0.012, 0.085, 0.014, 0, 0.042, 0, '#aab1b8', { mat: 'metal' });
    g.round(0.052, 0.022, 0.028, 0.009, 0, 0.092, 0, colour);
  }, x, -0.675, -0.075, tick);
  lever(-0.175, '#d8d4c8', (g, d, e, m) => { m.a = lerp(m.a ?? 0, d.spoiler ? 0.55 : -0.3, e); g.rotation.set(m.a, 0, 0); });
  lever(0.175, '#d8d4c8', (g, d, e, m) => { m.a = lerp(m.a ?? 0, -0.55 + 1.1 * d.flaps / Math.max(1, d.spec.flaps.length - 1), e); g.rotation.set(m.a, 0, 0); });
  // engine masters and mode selector
  k.push(M4(0, -0.656, -0.07, -PI / 2));
  deck.face(0.46, 0.13, painted(0.46, 0.13, C.ped, 1300, p => {
    p.text('SPEED BRAKE', -0.175, -0.048, 0.009); p.text('FLAPS', 0.175, -0.048, 0.009);
    ['0', '1', '2', '3', 'FULL'].forEach((t, i) => p.text(t, 0.215, -0.034 + i * 0.019, 0.0085));
    p.text('RET', -0.215, -0.025, 0.0085); p.text('1/2', -0.215, 0.012, 0.0085); p.text('FULL', -0.215, 0.045, 0.0085);
    p.text('ENG MASTER', 0, 0.052, 0.0085); p.text('1', -0.045, 0.036, 0.009); p.text('2', 0.045, 0.036, 0.009);
    p.text('CRANK  NORM  IGN', 0, -0.052, 0.008);
    for (const x of [-0.175, 0.175]) p.rect(x, 0.005, 0.02, 0.075, '#07080a');
  }));
  for (const x of [-0.045, 0.045]) {
    k.box(0.044, 0.05, 0.006, x, 0.008, 0.003, '#14171a');
    deck.lamp(x, -0.028, 0.008, 0.02, 0.006, '#ff3b25', () => false);
  }
  deck.knob(0, -0.03, 0.017, 0.022);
  k.pop();
  for (const [i, x] of [[0, -0.045], [1, 0.045]]) deck.mover(g => {
    g.cyl(0.0055, 0.0055, 0.045, 0, 0.022, 0, '#c7ccd2', { mat: 'metal' });
    g.round(0.022, 0.018, 0.02, 0.006, 0, 0.048, 0, '#d8d4c8');
  }, x, -0.655, -0.078, (g, d) => g.rotation.set(d.sys.eng.running[i] ? -0.42 : 0.42, 0, 0));
  // radio and audio panels
  k.push(M4(0, -0.6555, 0.15, -PI / 2));
  deck.face(0.5, 0.3, painted(0.5, 0.3, C.ped, 1000, p => {
    for (const s of [-1, 1]) {
      const x = s * 0.155;
      p.group(x, 0.08, 0.17, 0.11, 'RADIO', 0.01);
      p.rect(x - 0.036, 0.1, 0.064, 0.024, '#0a0c0b'); p.rect(x + 0.036, 0.1, 0.064, 0.024, '#0a0c0b');
      p.text(s < 0 ? '118.100' : '121.750', x - 0.036, 0.1, 0.017, '#ffb347'); p.text(s < 0 ? '119.300' : '113.400', x + 0.036, 0.1, 0.017, '#ffb347');
      ['VHF1', 'VHF2', 'HF', 'AM', 'NAV'].forEach((t, i) => p.text(t, x - 0.062 + i * 0.031, 0.072, 0.0075));
      p.group(x, -0.065, 0.17, 0.14, 'AUDIO', 0.01);
      ['1', '2', '3', 'INT', 'CAB', 'PA'].forEach((t, i) => p.text(t, x - 0.062 + i * 0.025, -0.02, 0.0075));
    }
    p.group(0, 0.085, 0.11, 0.1, 'WX RADAR', 0.009); p.group(0, -0.04, 0.11, 0.09, 'TCAS', 0.009); p.group(0, -0.118, 0.11, 0.045, 'RUD TRIM', 0.008);
    p.rect(0, -0.03, 0.06, 0.022, '#0a0c0b'); p.text('2000', 0, -0.03, 0.016, '#ffb347');
  }));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) { deck.knob(s * 0.155 - 0.062 + i * 0.025, -0.048, 0.007, 0.014); deck.button(s * 0.155 - 0.062 + i * 0.025, -0.093, 0.017, 0.017); }
    deck.knob(s * 0.155, 0.045, 0.014, 0.022);
    for (const dx of [-0.055, 0.055]) deck.button(s * 0.155 + dx, 0.045, 0.028, 0.016);
  }
  deck.knob(-0.028, 0.065, 0.012, 0.018); deck.knob(0.028, 0.065, 0.012, 0.018); deck.knob(0, -0.067, 0.012, 0.018); deck.knob(0, -0.12, 0.011, 0.02);
  k.pop();
  k.box(0.52, 0.02, 0.1, 0, -0.66, 0.35, C.trim);
  k.round(0.17, 0.09, 0.012, 0.004, 0, floor + 0.2, 0.4, '#1b1f24');
}

// sidestick, tiller and side console for both pilots
function sidesticks(deck, C, W) {
  const k = deck.kit;
  for (const s of [-1, 1]) {
    const x = s * 0.895 * W;
    k.round(0.19, 0.06, 0.98, 0.02, s * 0.91 * W, -0.66, -0.23, C.trim);
    k.box(0.19, 0.4, 0.98, s * 0.91 * W, -0.89, -0.23, C.trim);
    k.cyl(0.052, 0.062, 0.03, x, -0.62, -0.215, '#15171a', { mat: 'soft' });
    k.round(0.11, 0.04, 0.2, 0.018, x, -0.615, 0.03, '#23272c', { mat: 'soft' });   // armrest
    // tiller for steering on the ground
    k.cyl(0.035, 0.04, 0.04, s * 0.91 * W, -0.625, -0.53, '#1b1e22');
    k.tube([[s * 0.93 * W, -0.6, -0.58], [s * 0.875 * W, -0.585, -0.56], [s * 0.855 * W, -0.585, -0.5], [s * 0.895 * W, -0.6, -0.47]], 0.013, '#101214');
    // oxygen mask stowage and cup holder
    k.round(0.13, 0.055, 0.13, 0.015, s * 0.915 * W, -0.615, -0.37, '#2d343b');
    k.box(0.05, 0.004, 0.09, s * 0.915 * W, -0.586, -0.37, '#c2261c');
    deck.mover(g => {
      g.cyl(0.015, 0.02, 0.06, 0, 0.03, 0, '#2a2e33', { mat: 'metal' });
      g.round(0.042, 0.11, 0.05, 0.018, 0, 0.11, 0.004, '#17191c', { rx: 0.12 });
      g.round(0.046, 0.024, 0.055, 0.01, 0, 0.167, 0.012, '#24272b');
      g.ball(0.011, -s * 0.014, 0.182, 0.018, '#c4261b');
    }, x, -0.615, -0.215, (g, d, e, m) => {
      const mine = s < 0;
      m.p = lerp(m.p || 0, mine ? S.ctl.pitch : 0, e); m.r = lerp(m.r || 0, mine ? S.ctl.roll : 0, e);
      g.rotation.set(m.p * 0.33, 0, -m.r * 0.33);
    });
  }
}

// ================= business jet =================
function bizjet(deck) {
  const k = deck.kit;
  const C = { panel: '#464c54', trim: '#32363b', wall: '#a7a096', ceil: '#b6b0a6', frame: '#3b3e43', glare: '#1a1b1e', ped: '#42474f', leather: '#8d7357', seat: '#a28563', cover: '#c3ab88' };
  deck.eye.set(-0.5, 0, 0);
  deck.fill = 1.45;
  const F = [[-0.83, -0.15, -0.8], [-0.03, -0.15, -1.02], [-0.026, 0.228, -0.68], [-0.69, 0.232, -0.55]];
  const Si = [[-0.96, -0.13, 0.06], [-0.9, -0.14, -0.7], [-0.745, 0.235, -0.48], [-0.835, 0.25, 0.02]];
  const H = [[0, 0.29, -0.675], [-0.69, 0.295, -0.535], [-0.74, 0.3, -0.47], [-0.82, 0.315, 0.03]];
  const O = [[0, 0.43, -0.45], [-0.36, 0.43, -0.45], [-0.36, 0.55, 0.14], [0, 0.55, 0.14]];
  const floor = -1.08;
  for (const s of [1, -1]) {
    const m = s > 0 ? p => p : mirror, q = pts => pts.map(m);
    k.slab(q([F[0], Si[1], Si[2], F[3]]), 0.035, C.frame);
    k.slab(q([F[2], F[3], H[1], H[0]]), 0.035, C.frame);
    k.slab(q([F[3], Si[2], H[2], H[1]]), 0.035, C.frame);
    k.slab(q([Si[2], Si[3], H[3], H[2]]), 0.035, C.frame);
    k.slab(q([H[0], H[1], O[1], O[0]]), 0.02, C.ceil, { mat: 'soft' });
    k.slab(q([H[1], H[2], H[3], O[1]]), 0.02, C.ceil, { mat: 'soft' });
    k.slab(q([O[1], H[3], O[2]]), 0.02, C.ceil, { mat: 'soft' });
    k.slab(q([H[3], [-0.93, 0.29, 0.95], [-0.55, 0.62, 0.95], O[2]]), 0.02, C.ceil, { mat: 'soft' });
    const low = move(F[1], 0, -0.07, 0.03), lowOut = move(F[0], 0, -0.06, 0.03), lowSide = move(Si[1], 0, -0.06, 0.02);
    k.slab(q([F[0], F[1], low, lowOut]), 0.03, C.trim);
    k.slab(q([Si[1], F[0], lowOut, lowSide]), 0.03, C.trim);
    k.slab(q([Si[1], Si[0], [-0.98, floor, 0.06], [-0.9, floor, -0.72]]), 0.035, C.wall);
    k.slab(q([Si[0], [-0.98, -0.11, 0.95], [-0.99, floor, 0.95], [-0.98, floor, 0.06]]), 0.035, C.wall);
    k.slab(q([Si[3], Si[0], [-0.98, -0.11, 0.95], [-0.93, 0.29, 0.95], H[3]]), 0.03, C.wall);
    k.slab(q([Si[1], [-0.9, floor, -0.72], [-0.91, floor, -0.9], [-0.91, -0.21, -0.97]]), 0.035, C.wall);
    k.slab(q([F[0], Si[1], [-0.91, -0.21, -0.97]]), 0.03, C.trim);
    k.slab(q([[-0.955, -0.32, 0.04], [-0.885, -0.32, -0.69], [-0.88, floor, -0.71], [-0.96, floor, 0.04]]), 0.012, C.trim);
    k.bar(m([-0.95, -0.32, 0.04]), m([-0.88, -0.32, -0.69]), 0.016, 0.016, C.leather, { mat: 'soft' });
    k.slab(q([Si[1], Si[0], move(Si[0], 0.08, -0.015, 0), move(Si[1], 0.08, -0.015, 0)]), 0.02, C.leather, { mat: 'soft' });
    const vent = m(move(Si[1], 0.07, -0.006, 0.08));
    k.cyl(0.032, 0.035, 0.018, ...vent, '#141619'); k.cyl(0.022, 0.022, 0.022, ...vent, '#b9a98c', { mat: 'metal' });
    windowTrim(deck, q(F), C.frame, 0.11);
    windowTrim(deck, q(Si), C.frame, 0.12);
  }
  k.slab([F[1], mirror(F[1]), mirror(F[2]), F[2]], 0.04, C.frame);
  k.slab([mirror(O[1]), O[1], O[2], mirror(O[2])].map(p => move(p, 0, 0.02, 0)), 0.02, C.trim);
  k.slab([O[2], mirror(O[2]), [0.55, 0.62, 0.95], [-0.55, 0.62, 0.95]], 0.02, C.ceil);
  k.slab([[-0.99, floor, 0.95], [0.99, floor, 0.95], [0.93, 0.3, 0.95], [0.55, 0.64, 0.95], [-0.55, 0.64, 0.95], [-0.93, 0.3, 0.95]], 0.04, C.wall);
  k.box(0.62, 1.55, 0.02, 0, floor + 0.78, 0.925, C.leather, { mat: 'soft' });
  k.slab([[-1, floor, -0.9], [1, floor, -0.9], [1, floor, 0.95], [-1, floor, 0.95]], 0.03, '#3a3129', { mat: 'soft' });
  k.slab([[-0.9, -0.21, -0.97], [0.9, -0.21, -0.97], [0.9, floor, -0.9], [-0.9, floor, -0.9]], 0.03, '#1a1c20');

  // glareshield with a stitched leather edge
  const lipY = -0.152;
  k.slab([[-0.77, lipY, -0.668], [0.77, lipY, -0.668], [0.82, -0.128, -0.87], [0, -0.118, -1.0], [-0.82, -0.128, -0.87]], 0.016, C.glare, { mat: 'soft' });
  k.cyl(0.016, 0.016, 1.54, 0, lipY - 0.006, -0.668, C.leather, { rz: PI / 2, mat: 'soft' });
  k.box(1.54, 0.058, 0.022, 0, -0.184, -0.68, C.glare, { mat: 'soft' });
  for (const s of [-1, 1]) {
    k.slab([[s * 0.77, lipY, -0.668], [s * 0.91, -0.14, -0.62], [s * 0.89, -0.128, -0.73], [s * 0.82, -0.128, -0.87]], 0.016, C.glare, { mat: 'soft' });
    k.bar([s * 0.77, lipY - 0.006, -0.668], [s * 0.91, -0.146, -0.62], 0.028, 0.028, C.leather, { mat: 'soft' });
  }
  // guidance panel
  k.push(M4(0, -0.185, -0.662));
  k.round(0.46, 0.07, 0.02, 0.012, 0, 0, 0, '#2b2f35', { mat: 'metal' });
  deck.face(0.44, 0.062, painted(0.44, 0.062, '#262a30', 2400, p => {
    p.rect(0, 0.013, 0.262, 0.027, '#06080a', '#8b929b', 0.001);
    ['FD', 'LNAV', 'VNAV', 'HDG', 'APR', 'FLCH', 'AT', 'AP'].forEach((t, i) => p.text(t, -0.19 + i * 0.054, -0.024, 0.0075));
  }), 0, 0, 0.011);
  deck.screen(0.256, 0.028, 512, 64, D.fcu, 0.15, 0, 0.013, 0.0125);
  k.push(M4(0, 0, 0.011));
  deck.knob(-0.182, 0.008, 0.012, 0.02, '#121418', '#8d959d'); deck.knob(0.182, 0.008, 0.012, 0.02, '#121418', '#8d959d');
  ['FD', 'LNAV', 'VNAV', 'HDG', 'APR', 'FLCH', 'AT', 'AP'].forEach((t, i) => {
    deck.button(-0.19 + i * 0.054, -0.011, 0.028, 0.012);
    const test = { LNAV: d => d.ap && !d.loc, VNAV: d => d.ap && !d.loc, APR: d => d.loc || d.armed, AT: d => d.athr, AP: d => d.ap, FD: () => true }[t] || (() => false);
    deck.lamp(-0.19 + i * 0.054, -0.008, 0.0078, 0.016, 0.0022, '#39ff6a', test);
  });
  k.pop(); k.pop();
  for (const s of [-1, 1]) {
    k.push(M4(s * 0.44, -0.186, -0.665));
    deck.button(-0.03, 0, 0.036, 0.028, '#2a1111', 0.008); deck.button(0.012, 0, 0.036, 0.028, '#2a2011', 0.008); deck.knob(0.058, 0, 0.012, 0.016);
    deck.lamp(-0.03, 0, 0.0085, 0.03, 0.022, '#ff2a1a', d => d.stall && Math.sin(d.t * 14) > 0);
    deck.lamp(0.012, 0, 0.0085, 0.03, 0.022, '#ffa51a', d => d.sys.fuel.kg < d.spec.fuel * 0.12);
    k.pop();
  }

  // four wide displays
  const main = M4(0, -0.338, -0.757, -0.12);
  k.push(main);
  deck.face(1.46, 0.29, painted(1.46, 0.29, C.panel, deck.low ? 650 : 1100, p => {
    for (let x = -0.7; x <= 0.71; x += 0.35) { p.screw(x, 0.125); p.screw(x, -0.13); }
    p.text('PFD 1', -0.5, -0.127, 0.009); p.text('MFD 1', -0.167, -0.127, 0.009); p.text('MFD 2', 0.167, -0.127, 0.009); p.text('PFD 2', 0.5, -0.127, 0.009);
  }));
  deck.display(0.31, 0.194, 640, 400, D.jetPFD, 0.05, -0.5, 0, 0.01);
  deck.display(0.31, 0.194, 640, 400, (c, d) => D.movingMap(c, d, 640, 400, 8), 0.15, -0.167, 0, 0.01);
  deck.display(0.31, 0.194, 640, 400, D.jetSystems, 0.2, 0.167, 0, 0.01);
  deck.display(0.31, 0.194, 640, 400, D.jetPFD, 0.12, 0.5, 0, 0.01);
  for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) deck.button(s * 0.695, 0.07 - i * 0.045, 0.028, 0.03); }
  k.pop();

  // pedestal
  k.slab([[-0.3, -0.555, -0.66], [0.3, -0.555, -0.66], [0.3, -0.66, -0.4], [-0.3, -0.66, -0.4]], 0.03, C.ped);
  k.box(0.6, 0.38, 0.79, 0, -0.875, 0.0, C.trim);
  k.box(0.6, 0.02, 0.8, 0, -0.67, 0.0, C.ped);
  for (const s of [-1, 1]) {
    k.round(0.03, 0.05, 0.92, 0.012, s * 0.31, -0.655, -0.09, C.leather, { mat: 'soft' });
    k.push(M4(s * 0.19, -0.6, -0.52, -PI / 2 + 0.36));
    k.round(0.17, 0.2, 0.03, 0.012, 0, 0, -0.017, '#22252a');
    deck.display(0.145, 0.13, 256, 208, (c, d) => D.mcdu(c, d, s), 0.5, 0, 0.022, 0.008);
    for (let i = 0; i < 5; i++) deck.button(-0.056 + i * 0.028, -0.072, 0.022, 0.016);
    k.pop();
    // cursor control: palm rest and trackball
    k.round(0.09, 0.035, 0.15, 0.016, s * 0.17, -0.645, -0.13, '#1b1d21');
    k.ball(0.022, s * 0.17, -0.63, -0.17, '#8d959d', { mat: 'metal' });
    for (const dx of [-0.022, 0.022]) k.round(0.018, 0.01, 0.022, 0.004, s * 0.17 + dx, -0.625, -0.11, '#0f1113');
  }
  k.push(M4(0, -0.617, -0.52, -PI / 2 + 0.36));
  deck.display(0.1, 0.1, 256, 256, D.standby, 0.08, 0, 0.035, 0.008);
  deck.knob(-0.03, -0.055, 0.011, 0.018); deck.knob(0.03, -0.055, 0.011, 0.018);
  k.pop();
  k.round(0.17, 0.04, 0.23, 0.014, 0, -0.655, -0.27, C.ped);
  for (let i = 0; i < 2; i++) deck.mover(g => {
    g.box(0.016, 0.12, 0.026, 0, 0.06, 0, '#c3c9cf', { mat: 'metal' });
    g.round(0.042, 0.05, 0.075, 0.018, 0, 0.138, 0.008, '#c3c9cf', { mat: 'metal' });
    g.round(0.044, 0.02, 0.05, 0.008, 0, 0.165, 0.006, '#14161a');
  }, i ? 0.033 : -0.033, -0.68, -0.255, (g, d, e, m) => { m.a = lerp(m.a ?? 0, d.rev ? 0.85 : 0.5 - (d.thr || 0) * 0.9, e); g.rotation.set(m.a, 0, 0); });
  const lever = (x, z, grip, w, tick) => deck.mover(g => {
    g.box(0.014, 0.08, 0.016, 0, 0.04, 0, '#aab1b8', { mat: 'metal' });
    g.round(w, 0.022, 0.03, 0.009, 0, 0.088, 0, grip);
  }, x, -0.675, z, tick);
  lever(0, -0.08, '#17191d', 0.095, (g, d, e, m) => { m.a = lerp(m.a ?? 0, d.spoiler ? 0.6 : -0.35, e); g.rotation.set(m.a, 0, 0); });
  lever(0.09, -0.06, '#d8d4c8', 0.05, (g, d, e, m) => { m.a = lerp(m.a ?? 0, -0.55 + 1.1 * d.flaps / Math.max(1, d.spec.flaps.length - 1), e); g.rotation.set(m.a, 0, 0); });
  k.push(M4(0, -0.658, 0.11, -PI / 2));
  deck.face(0.56, 0.4, painted(0.56, 0.4, C.ped, 900, p => {
    p.group(-0.14, 0.11, 0.2, 0.13, 'AUDIO 1'); p.group(0.14, 0.11, 0.2, 0.13, 'AUDIO 2');
    p.group(0, 0.0, 0.2, 0.06, 'ENGINE RUN'); p.group(-0.14, -0.1, 0.2, 0.13, 'TRIM'); p.group(0.14, -0.1, 0.2, 0.13, 'LIGHTING');
  }));
  for (const s of [-1, 1]) { for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) deck.knob(s * 0.14 - 0.07 + i * 0.028, 0.13 - j * 0.042, 0.008, 0.014); for (let i = 0; i < 3; i++) deck.knob(s * 0.14 - 0.05 + i * 0.05, -0.1, 0.014, 0.018); }
  for (const x of [-0.04, 0.04]) deck.button(x, -0.005, 0.045, 0.028, '#15171b', 0.012);
  k.pop();

  // control yokes
  for (const s of [-1, 1]) {
    const x = s * 0.5;
    k.round(0.11, 0.06, 0.12, 0.02, x, -1.04, -0.66, '#1d2024');
    deck.mover(g => {
      g.bar([0, -0.55, -0.16], [0, -0.02, -0.02], 0.055, 0.05, '#2c3036', { mat: 'metal' });
      g.round(0.1, 0.07, 0.05, 0.018, 0, 0, 0.005, '#1a1d21');
      for (const h of [-1, 1]) {
        g.tube([[h * 0.03, -0.008, 0.01], [h * 0.1, -0.03, 0.012], [h * 0.145, -0.008, 0.012], [h * 0.158, 0.05, 0.008]], 0.015, '#1a1d21');
        g.cyl(0.02, 0.022, 0.075, h * 0.156, 0.045, 0.01, '#101113', { rz: -h * 0.16, mat: 'soft' });
        g.ball(0.008, h * 0.152, 0.092, 0.012, h < 0 ? '#b5261c' : '#c9c5ba');
      }
      g.box(0.062, 0.026, 0.004, 0, 0.002, 0.033, '#0b2a5b'); g.box(0.04, 0.004, 0.005, 0, -0.004, 0.034, '#e7b53c');
    }, x, -0.475, -0.51, (g, d, e, m) => {
      const mine = s < 0;
      m.p = lerp(m.p || 0, mine ? S.ctl.pitch : 0, e); m.r = lerp(m.r || 0, mine ? S.ctl.roll : 0, e);
      g.position.copy(m.at).z += m.p * 0.06;
      g.rotation.set(0, 0, -m.r * 0.8);
    });
    k.round(0.17, 0.06, 0.98, 0.02, s * 0.855, -0.67, -0.22, C.trim);
    k.box(0.17, 0.4, 0.98, s * 0.855, -0.9, -0.22, C.wall);
    k.round(0.11, 0.045, 0.3, 0.02, s * 0.82, -0.62, 0.02, C.leather, { mat: 'soft' });
    k.cyl(0.04, 0.04, 0.02, s * 0.87, -0.63, -0.42, '#16181b');
    // steering tiller, side switch panel and the oxygen mask box
    k.tube([[s * 0.895, -0.6, -0.6], [s * 0.83, -0.59, -0.58], [s * 0.81, -0.59, -0.52], [s * 0.85, -0.6, -0.47], [s * 0.905, -0.6, -0.49]], 0.014, '#121315');
    k.cyl(0.02, 0.028, 0.05, s * 0.86, -0.625, -0.535, '#2b2e33', { mat: 'metal' });
    k.push(M4(s * 0.875, -0.638, -0.27, -PI / 2));
    deck.face(0.1, 0.2, painted(0.1, 0.2, C.ped, 1400, p => { p.group(0, 0.045, 0.085, 0.08, 'MIC / INPH', 0.008); p.group(0, -0.05, 0.085, 0.08, 'PANEL LTS', 0.008); }));
    for (const [bx, by, r] of [[-0.02, 0.045, 0.008], [0.02, 0.045, 0.008], [-0.02, -0.05, 0.011], [0.02, -0.05, 0.011]]) deck.knob(bx, by, r, 0.014);
    k.pop();
    k.round(0.12, 0.06, 0.13, 0.014, s * 0.875, -0.62, 0.3, '#2b3036');
    k.box(0.05, 0.004, 0.09, s * 0.875, -0.588, 0.3, '#c2261c');
  }
  // head-up display in front of the captain
  const hz = -0.42, hw = 0.21, hh = 0.156, hy = 0.004;
  k.box(0.012, 0.012, 0.02, -0.5 - hw / 2, hy + hh / 2, hz, C.trim, { mat: 'metal' });
  for (const s of [-1, 1]) k.bar([-0.5 + s * (hw / 2 + 0.004), hy + hh / 2 + 0.004, hz], [-0.5 + s * (hw / 2 + 0.004), hy - hh / 2, hz], 0.006, 0.006, '#22252a', { mat: 'metal' });
  k.bar([-0.5 - hw / 2 - 0.006, hy + hh / 2 + 0.006, hz], [-0.5 + hw / 2 + 0.006, hy + hh / 2 + 0.006, hz], 0.014, 0.012, '#22252a', { mat: 'metal' });
  k.bar([-0.5, hy + hh / 2 + 0.012, hz], [-0.5, 0.29, hz + 0.05], 0.022, 0.016, '#22252a', { mat: 'metal' });
  k.round(0.11, 0.05, 0.16, 0.018, -0.5, 0.315, -0.32, '#1c1f23');
  deck.glass([[-0.5 - hw / 2, hy - hh / 2, hz], [-0.5 + hw / 2, hy - hh / 2, hz], [-0.5 + hw / 2, hy + hh / 2, hz], [-0.5 - hw / 2, hy + hh / 2, hz]], null, 0.045).material.color.set(0x7fd8b0);
  const f = -hz * 2667;
  deck.screen(hw, hh, 560, 416, (c, d) => D.hud(c, d, 560, 416, f, 280, 208 + hy * 2667), 0.033, -0.5, hy, hz, t =>
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: new THREE.Color(1.4, 1.4, 1.4) }));

  // overhead panel
  k.push(M4(0, 0.487, -0.155, PI / 2 - 0.2));
  overhead(deck, [
    [0, 0.21, 0.6, 0.09, 'FIRE PROTECTION', ['L ENG', 'APU', 'R ENG'], 'fire'],
    [-0.2, 0.09, 0.26, 0.07, 'ELECTRICAL', ['L BATT', 'R BATT', 'L GEN', 'R GEN']],
    [0.2, 0.09, 0.26, 0.07, 'FUEL', ['L MAIN', 'L ALT', 'R ALT', 'R MAIN']],
    [-0.2, -0.01, 0.26, 0.07, 'HYDRAULICS', ['L SYS', 'PTU', 'AUX', 'R SYS']],
    [0.2, -0.01, 0.26, 0.07, 'ENVIRONMENT', ['CKPT', 'CABIN', 'FLOW'], 'knob'],
    [-0.2, -0.11, 0.26, 0.07, 'ANTI-ICE', ['WING', 'L COWL', 'R COWL']],
    [0.2, -0.11, 0.26, 0.07, 'APU', ['MASTER', 'START', 'BLEED']],
    [0, -0.215, 0.66, 0.072, 'EXTERIOR LIGHTS', ['NAV', 'BEACON', 'STROBE', 'LOGO', 'TAXI', 'L LDG', 'R LDG', 'WING'], 'switch'],
  ], 0.7, 0.6, C.panel);
  deck.lamp(0.2 - 0.087, -0.104, 0.0095, 0.022, 0.006, '#39b6ff', d => d.sys.apu.on);
  deck.lamp(0.2, -0.104, 0.0095, 0.022, 0.006, '#39ff6a', d => d.sys.apu.running);
  k.pop();

  seat(k, 0.5, floor, 0.08, C.seat, C.cover);
  for (const s of [-1, 1]) for (const dx of [-0.11, 0.11]) k.box(0.09, 0.14, 0.02, s * 0.5 + dx, -0.92, -0.82, '#53585f', { rx: -0.5, mat: 'metal' });
  const front = [F, F.map(mirror)];
  panes(deck, [...front, Si, Si.map(mirror)], front);
}

// ================= flying wing =================
function wing(deck) {
  const k = deck.kit;
  const C = { panel: '#3a4047', trim: '#31363c', wall: '#59616a', frame: '#454b53', glare: '#1a1c1f', seat: '#4a5340', cover: '#3a4033' };
  deck.eye.set(-0.45, 0, 0);
  deck.fill = 1.8;
  // four small armoured windows
  const F = [[-0.66, -0.115, -0.76], [-0.045, -0.122, -0.9], [-0.04, 0.165, -0.68], [-0.555, 0.17, -0.585]];
  const Si = [[-0.86, -0.085, -0.06], [-0.76, -0.105, -0.66], [-0.63, 0.172, -0.51], [-0.74, 0.19, -0.08]];
  const floor = -1.08;
  for (const s of [1, -1]) {
    const m = s > 0 ? p => p : mirror, q = pts => pts.map(m);
    k.slab(q([F[0], Si[1], Si[2], F[3]]), 0.07, C.frame);
    k.slab(q([F[2], F[3], [-0.54, 0.29, -0.52], [0, 0.29, -0.6]]), 0.07, C.frame);
    k.slab(q([F[3], Si[2], [-0.62, 0.29, -0.45], [-0.54, 0.29, -0.52]]), 0.06, C.frame);
    k.slab(q([Si[2], Si[3], [-0.72, 0.31, -0.08], [-0.62, 0.29, -0.45]]), 0.06, C.frame);
    k.slab(q([[-0.54, 0.29, -0.52], [0, 0.29, -0.6], [0, 0.55, -0.25], [-0.38, 0.55, -0.25]]), 0.03, C.wall);
    k.slab(q([[-0.54, 0.29, -0.52], [-0.62, 0.29, -0.45], [-0.72, 0.31, -0.08], [-0.38, 0.55, -0.25]]), 0.03, C.wall);
    k.slab(q([[-0.72, 0.31, -0.08], [-0.85, 0.28, 0.95], [-0.45, 0.6, 0.95], [-0.38, 0.55, -0.25]]), 0.03, C.wall);
    k.slab(q([F[0], F[1], move(F[1], 0, -0.09, 0.03), move(F[0], 0, -0.09, 0.03)]), 0.05, C.trim);
    k.slab(q([Si[1], F[0], move(F[0], 0, -0.09, 0.03), move(Si[1], 0, -0.09, 0.02)]), 0.05, C.trim);
    k.slab(q([Si[1], Si[0], [-0.92, floor, -0.06], [-0.82, floor, -0.7]]), 0.05, C.wall);
    k.slab(q([Si[0], [-0.9, -0.06, 0.95], [-0.93, floor, 0.95], [-0.92, floor, -0.06]]), 0.05, C.wall);
    k.slab(q([Si[3], Si[0], [-0.9, -0.06, 0.95], [-0.85, 0.28, 0.95], [-0.72, 0.31, -0.08]]), 0.05, C.wall);
    k.slab(q([Si[1], [-0.82, floor, -0.7], [-0.86, floor, -0.85], [-0.86, -0.2, -0.9]]), 0.04, C.wall);
    k.slab(q([F[0], Si[1], [-0.86, -0.2, -0.9]]), 0.04, C.trim);
    // conduit and cable runs
    for (let i = 0; i < 3; i++) k.tube([m([-0.79, -0.25 - i * 0.07, -0.55]), m([-0.87, -0.23 - i * 0.07, -0.1]), m([-0.88, -0.22 - i * 0.07, 0.5])], 0.012, i === 1 ? '#3f4a33' : '#141618');
    windowTrim(deck, q(F), C.frame, 0.05);
    windowTrim(deck, q(Si), C.frame, 0.06);
  }
  k.slab([F[1], mirror(F[1]), mirror(F[2]), F[2]], 0.08, C.frame);
  k.slab([[-0.38, 0.55, -0.25], [0.38, 0.55, -0.25], [0.45, 0.6, 0.95], [-0.45, 0.6, 0.95]], 0.03, C.wall);
  k.slab([[-0.95, floor, 0.95], [0.95, floor, 0.95], [0.85, 0.3, 0.95], [0.45, 0.62, 0.95], [-0.45, 0.62, 0.95], [-0.85, 0.3, 0.95]], 0.04, C.wall);
  k.slab([[-0.95, floor, -0.85], [0.95, floor, -0.85], [0.95, floor, 0.95], [-0.95, floor, 0.95]], 0.03, C.trim);
  k.slab([[-0.85, -0.2, -0.9], [0.85, -0.2, -0.9], [0.85, floor, -0.84], [-0.85, floor, -0.84]], 0.03, '#111315');

  // glareshield
  k.slab([[-0.7, -0.142, -0.668], [0.7, -0.142, -0.668], [0.68, -0.125, -0.8], [0, -0.118, -0.9], [-0.68, -0.125, -0.8]], 0.022, C.glare, { mat: 'soft' });
  k.box(1.4, 0.055, 0.025, 0, -0.178, -0.682, C.glare, { mat: 'soft' });
  k.cyl(0.015, 0.015, 1.4, 0, -0.148, -0.668, C.glare, { rz: PI / 2, mat: 'soft' });
  k.push(M4(0, -0.18, -0.662));
  deck.face(0.34, 0.05, painted(0.34, 0.05, '#1c1f23', 2200, p => { p.rect(0, 0.008, 0.26, 0.022, '#05070a', '#6d747c'); p.text('AIRSPEED      HEADING      ALTITUDE      V/S', 0, -0.015, 0.0075); }), 0, 0, 0.006);
  deck.screen(0.252, 0.022, 512, 64, D.fcu, 0.15, 0, 0.008, 0.0072);
  k.pop();
  for (const s of [-1, 1]) {
    k.push(M4(s * 0.45, -0.18, -0.668));
    deck.button(-0.03, 0, 0.042, 0.028, '#2a1111', 0.008); deck.button(0.022, 0, 0.042, 0.028, '#2a2011', 0.008);
    deck.lamp(-0.03, 0, 0.0085, 0.034, 0.02, '#ff2a1a', d => d.stall && Math.sin(d.t * 14) > 0);
    deck.lamp(0.022, 0, 0.0085, 0.034, 0.02, '#ffa51a', d => d.sys.fuel.kg < d.spec.fuel * 0.12 || d.sys.bat.lvl < 20);
    k.pop();
  }

  // eight colour displays: three across and one below for each pilot, one between them
  k.push(M4(0, -0.335, -0.752, -0.12));
  deck.face(1.44, 0.37, painted(1.44, 0.37, C.panel, deck.low ? 650 : 1100, p => {
    for (let x = -0.68; x <= 0.69; x += 0.17) { p.screw(x, 0.165); p.screw(x, -0.17); }
  }));
  const size = 0.122;
  for (const s of [-1, 1]) {
    const cx = s * 0.45;
    deck.display(size, size, 400, 400, s < 0 ? D.wingEngines : D.wingStatus, 0.15, cx - 0.148, 0.034, 0.009);
    deck.display(size, size, 400, 400, D.airbusPFD, s < 0 ? 0.05 : 0.12, cx, 0.034, 0.009);
    deck.display(size, size, 400, 400, s < 0 ? D.wingStatus : D.wingEngines, 0.15, cx + 0.148, 0.034, 0.009);
    deck.display(size, 0.11, 400, 360, (c, d) => D.movingMap(c, d, 400, 360, 6), 0.15, cx, -0.108, 0.009);
    for (let i = 0; i < 3; i++) deck.button(s * 0.702, 0.04 - i * 0.045, 0.022, 0.03);
    for (const dx of [-0.115, 0.115]) { deck.knob(cx + dx, -0.1, 0.014, 0.02); deck.knob(cx + dx, -0.14, 0.009, 0.014); }
  }
  deck.display(0.18, 0.2, 400, 444, (c, d) => D.movingMap(c, d, 400, 444, 16), 0.2, 0, -0.006, 0.01);
  for (let i = 0; i < 5; i++) deck.button(-0.064 + i * 0.032, -0.135, 0.024, 0.02);
  k.pop();

  // centre console and each pilot's throttles on the left
  k.slab([[-0.2, -0.57, -0.63], [0.2, -0.57, -0.63], [0.2, -0.66, -0.36], [-0.2, -0.66, -0.36]], 0.03, C.panel);
  k.box(0.4, 0.4, 0.95, 0, -0.88, 0.08, C.trim);
  k.box(0.4, 0.02, 0.75, 0, -0.668, 0.0, C.panel);
  k.push(M4(0, -0.66, 0.16, -PI / 2));
  deck.face(0.3, 0.3, painted(0.3, 0.3, C.panel, 1000, p => { p.group(0, 0.08, 0.26, 0.1, 'COMM'); p.group(0, -0.05, 0.26, 0.12, 'NAVIGATION'); }));
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) deck.button(-0.1 + i * 0.04, 0.085 - j * 0.07 + (j ? 0 : -0.01), 0.028, 0.022);
  k.pop();
  for (const [x, box] of [[-0.82, true], [0.07, false]]) {
    k.round(0.14, 0.1, 0.34, 0.018, x, -0.66, -0.24, C.panel);
    if (box) k.box(0.17, 0.42, 0.9, x - 0.02, -0.9, -0.12, C.trim);
    for (let i = 0; i < 4; i++) deck.mover(g => {
      g.box(0.01, 0.09, 0.016, 0, 0.045, 0, '#9aa2ab', { mat: 'metal' });
      g.round(0.022, 0.035, 0.045, 0.009, 0, 0.1, 0.004, '#17191c');
    }, x - 0.039 + i * 0.026, -0.62, -0.23, (g, d, e, m) => { m.a = lerp(m.a ?? 0, 0.55 - (d.thr || 0) * 0.95, e); g.rotation.set(m.a, 0, 0); });
  }
  // control sticks, inboard of each pilot
  for (const s of [-1, 1]) {
    k.cyl(0.05, 0.065, 0.05, s * 0.19, -0.65, -0.42, '#111214', { mat: 'soft' });
    deck.mover(g => {
      g.cyl(0.015, 0.018, 0.15, 0, 0.07, 0, '#44494f', { mat: 'metal' });
      g.round(0.042, 0.1, 0.052, 0.018, 0, 0.17, 0.002, '#141517', { rx: 0.15 });
      g.ball(0.011, s * 0.012, 0.228, 0.01, '#b5261c');
      g.box(0.008, 0.035, 0.012, 0, 0.16, -0.034, '#c9c5ba');
    }, s * 0.19, -0.66, -0.42, (g, d, e, m) => {
      m.p = lerp(m.p || 0, s < 0 ? S.ctl.pitch : 0, e); m.r = lerp(m.r || 0, s < 0 ? S.ctl.roll : 0, e);
      g.rotation.set(m.p * 0.3, 0, -m.r * 0.3);
    });
  }
  // ejection seat beside you, with its striped handles
  seat(k, 0.47, floor, 0.1, C.seat, C.cover);
  for (let i = 0; i < 8; i++) k.box(0.022, 0.022, 0.03, 0.41 + i * 0.017, -0.555, -0.1, i % 2 ? '#15161a' : '#e8c026');
  k.round(0.3, 0.2, 0.16, 0.03, 0.47, 0.17, 0.45, '#2a2e27');
  k.push(M4(0, 0.535, -0.04, PI / 2 - 0.12));
  overhead(deck, [
    [-0.14, 0.07, 0.24, 0.08, 'ELEC', ['BATT', 'GEN 1', 'GEN 2']], [0.14, 0.07, 0.24, 0.08, 'FUEL', ['XFEED', 'PUMPS', 'DUMP']],
    [-0.14, -0.05, 0.24, 0.08, 'ENG START', ['1', '2', '3', '4'], 'switch'], [0.14, -0.05, 0.24, 0.08, 'LIGHTS', ['NAV', 'FORM', 'LDG'], 'switch'],
  ], 0.56, 0.26, C.panel);
  k.pop();
  const front = [F, F.map(mirror)];
  panes(deck, [...front, Si, Si.map(mirror)], front);
}

// ================= helicopter =================
function helicopter(deck) {
  const k = deck.kit;
  const C = { panel: '#17181a', trim: '#2a2e2a', wall: '#4a5048', ceil: '#565c53', frame: '#2f332f', glare: '#0e0f10', seat: '#4b5340', cover: '#3a4033' };
  deck.eye.set(0.42, 0, 0);
  deck.fill = 1.55;
  deck.tilt = -0.27;
  // big bubble windscreen, side doors, roof windows and chin windows; the pilot sits on the right
  const F = [[-0.84, -0.36, -0.68], [-0.022, -0.3, -0.96], [-0.02, 0.33, -0.62], [-0.72, 0.3, -0.49]];
  const Si = [[-0.96, -0.34, 0.42], [-0.9, -0.36, -0.58], [-0.775, 0.3, -0.42], [-0.85, 0.32, 0.36]];
  const T = [[-0.65, 0.385, -0.47], [-0.06, 0.41, -0.58], [-0.2, 0.55, -0.16], [-0.6, 0.52, -0.14]];
  const Ch = [[-0.86, -0.6, -0.62], [-0.54, -0.6, -0.88], [-0.56, -0.93, -0.7], [-0.86, -0.93, -0.46]];
  const floor = -1.06;
  for (const s of [-1, 1]) {
    const m = s < 0 ? p => p : mirror, q = pts => pts.map(m);
    k.slab(q([F[0], Si[1], Si[2], F[3]]), 0.04, C.frame);
    // header bar and the frame round the roof windows
    k.slab(q([F[3], F[2], T[1], T[0]]), 0.03, C.frame);
    k.slab(q([T[1], [0, 0.42, -0.6], [0, 0.56, -0.16], T[2]]), 0.03, C.ceil);
    k.slab(q([F[2], [0, 0.34, -0.63], [0, 0.42, -0.6], T[1]]), 0.03, C.frame);
    k.slab(q([F[3], T[0], T[3], [-0.8, 0.36, 0.0], Si[2]]), 0.03, C.frame);
    k.slab(q([Si[2], [-0.8, 0.36, 0.0], Si[3]]), 0.03, C.frame);
    k.slab(q([T[3], T[2], [-0.2, 0.58, 0.95], [-0.62, 0.55, 0.95], Si[3], [-0.8, 0.36, 0.0]]), 0.03, C.ceil);
    // door pillar, lower door and the nose below the windscreen
    k.slab(q([Si[0], [-0.95, -0.34, 0.95], [-0.86, 0.33, 0.95], Si[3]]), 0.04, C.wall);
    k.slab(q([Si[1], Si[0], [-0.95, floor, 0.42], [-0.9, floor, -0.44]]), 0.04, C.wall);
    k.slab(q([Si[0], [-0.95, -0.34, 0.95], [-0.95, floor, 0.95], [-0.95, floor, 0.42]]), 0.04, C.wall);
    k.slab(q([F[0], F[1], Ch[1], Ch[0]]), 0.035, C.trim);
    k.slab(q([Si[1], F[0], Ch[0], Ch[3], [-0.9, floor, -0.44]]), 0.035, C.trim);
    k.slab(q([F[1], [0, -0.31, -0.97], [0, floor, -0.72], [-0.44, floor, -0.72], Ch[2], Ch[1]]), 0.035, C.trim);
    k.slab(q([Ch[2], [-0.44, floor, -0.72], [-0.9, floor, -0.44], Ch[3]]), 0.03, C.trim);
    // grab handle, door handle and armrest
    k.tube([m([-0.77, 0.24, -0.34]), m([-0.79, 0.29, -0.24]), m([-0.81, 0.29, -0.06]), m([-0.82, 0.24, 0.04])], 0.012, '#c9a227');
    k.round(0.04, 0.03, 0.14, 0.01, s * 0.89, -0.52, -0.1, '#b9bfc5', { mat: 'metal' });
    k.round(0.07, 0.04, 0.36, 0.018, s * 0.87, -0.42, 0.12, '#1c1f1c', { mat: 'soft' });
    windowTrim(deck, q(F), C.frame, 0.16);
    windowTrim(deck, q(Si), C.frame, 0.13);
    windowTrim(deck, q(T), C.frame, 0.1);
    windowTrim(deck, q(Ch), C.frame, 0.1);
    for (let i = 0; i < 4; i++) k.tube([m([-0.42 + i * 0.06, 0.55, 0.9]), m([-0.3 + i * 0.04, 0.56, 0.35]), m([-0.19, 0.545, -0.12])], 0.007, i % 2 ? '#101210' : '#27301f');
  }
  k.slab([F[1], mirror(F[1]), mirror(F[2]), F[2]], 0.028, C.frame);
  k.slab([[-0.2, 0.56, -0.16], [0.2, 0.56, -0.16], [0.2, 0.58, 0.95], [-0.2, 0.58, 0.95]], 0.03, C.ceil);
  k.slab([[-0.97, floor, 0.95], [0.97, floor, 0.95], [0.9, 0.34, 0.95], [0.62, 0.56, 0.95], [0.2, 0.6, 0.95], [-0.2, 0.6, 0.95], [-0.62, 0.56, 0.95], [-0.9, 0.34, 0.95]], 0.04, C.wall);
  k.slab([[-0.46, floor, -0.72], [0.46, floor, -0.72], [0.92, floor, -0.44], [0.97, floor, 0.95], [-0.97, floor, 0.95], [-0.92, floor, -0.44]], 0.03, C.trim);
  // instrument console: low and narrow, so there is plenty to see around it
  k.slab([[-0.47, -0.285, -0.68], [0.47, -0.285, -0.68], [0.4, -0.262, -0.83], [0, -0.252, -0.87], [-0.4, -0.262, -0.83]], 0.02, C.glare, { mat: 'soft' });
  k.cyl(0.018, 0.018, 0.94, 0, -0.293, -0.678, C.glare, { rz: PI / 2, mat: 'soft' });
  k.box(0.88, 0.27, 0.05, 0, -0.45, -0.776, '#202224');
  k.box(0.34, 0.34, 0.09, 0, -0.73, -0.72, C.trim);
  k.push(M4(0, -0.445, -0.726, -0.14));
  deck.face(0.9, 0.268, painted(0.9, 0.268, C.panel, deck.low ? 700 : 1300, p => {
    for (const x of [-0.43, -0.22, 0.22, 0.43]) { p.screw(x, 0.118); p.screw(x, -0.118); }
    p.text('PFD', 0.32, -0.111, 0.009); p.text('NAV', 0.163, -0.111, 0.009); p.text('ENGINE', -0.163, -0.111, 0.009); p.text('PFD', -0.32, -0.111, 0.009);
    p.text('STBY', 0.075, 0.1, 0.008); p.text('STBY', -0.075, 0.1, 0.008);
  }));
  deck.display(0.138, 0.175, 320, 400, D.heliPFD, 0.05, 0.327, 0.008, 0.009);
  deck.display(0.138, 0.175, 320, 400, (c, d) => D.movingMap(c, d, 320, 400, 4), 0.15, 0.166, 0.008, 0.009);
  deck.display(0.138, 0.175, 320, 400, D.heliEngines, 0.15, -0.166, 0.008, 0.009);
  deck.display(0.138, 0.175, 320, 400, D.heliPFD, 0.12, -0.327, 0.008, 0.009);
  // standby instruments with real dials
  const dial = (y, draw, every) => {
    k.cyl(0.039, 0.039, 0.012, 0, y, 0.006, '#101113', { rx: PI / 2, seg: 24 });
    deck.screen(0.068, 0.068, 256, 256, draw, every, 0, y, 0.0128);
  };
  dial(0.082, D.gaugeAttitude, 0.06); dial(0, D.gaugeSpeed, 0.1); dial(-0.082, D.gaugeAlt, 0.1);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) deck.button(s * 0.062, 0.08 - i * 0.03, 0.02, 0.018, '#22252a', 0.006);
  for (const [x, y] of [[0.062, -0.035], [-0.062, -0.035], [0.062, -0.07]]) deck.button(x, y, 0.022, 0.017, '#15171a', 0.005);
  deck.lamp(0.062, -0.035, 0.0058, 0.018, 0.012, '#ffa51a', d => d.sys.fuel.kg < d.spec.fuel * 0.15);
  deck.lamp(-0.062, -0.035, 0.0058, 0.018, 0.012, '#ff2a1a', d => d.sys.eng.running.some(r => !r));
  deck.lamp(0.062, -0.07, 0.0058, 0.018, 0.012, '#39ff6a', d => d.ap);
  k.pop();

  // centre console between the seats, with the radios
  k.slab([[-0.14, -0.62, -0.69], [0.14, -0.62, -0.69], [0.14, -0.78, -0.3], [-0.14, -0.78, -0.3]], 0.03, C.panel);
  k.box(0.28, 0.22, 0.62, 0, -0.93, 0.0, C.trim);
  k.push(M4(0, -0.685, -0.495, -PI / 2 + 0.39));
  deck.face(0.24, 0.4, painted(0.24, 0.4, C.panel, 1100, p => {
    p.group(0, 0.12, 0.2, 0.1, 'VHF / NAV'); p.group(0, -0.005, 0.2, 0.1, 'AUTOPILOT'); p.group(0, -0.12, 0.2, 0.09, 'FUEL');
    p.rect(-0.045, 0.135, 0.07, 0.022, '#0a0c0b'); p.rect(0.045, 0.135, 0.07, 0.022, '#0a0c0b'); p.text('118.10', -0.045, 0.135, 0.017, '#ffb347'); p.text('113.40', 0.045, 0.135, 0.017, '#ffb347');
  }), 0, 0, 0.017);
  k.push(M4(0, 0, 0.017));
  deck.knob(-0.05, 0.095, 0.014, 0.02); deck.knob(0.05, 0.095, 0.014, 0.02);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) deck.button(-0.066 + i * 0.044, 0.008 - j * 0.035, 0.032, 0.022);
  for (let i = 0; i < 3; i++) deck.knob(-0.05 + i * 0.05, -0.125, 0.011, 0.018);
  k.pop(); k.pop();

  // overhead console with the engine control levers
  k.box(0.3, 0.035, 0.5, 0, 0.525, -0.02, C.panel);
  k.push(M4(0, 0.505, -0.02, PI / 2));
  deck.face(0.28, 0.48, painted(0.28, 0.48, C.panel, 900, p => {
    p.group(0, -0.14, 0.24, 0.13, 'ENG CONTROL'); p.text('OFF   IDLE   FLIGHT', 0, -0.195, 0.011);
    p.group(0, 0.03, 0.24, 0.13, 'ELECTRICAL'); p.group(0, 0.17, 0.24, 0.09, 'LIGHTS');
  }));
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) deck.kit.cyl(0.004, 0.0055, 0.03, -0.075 + i * 0.05, 0.05 - j * 0.05, 0.015, '#c7ccd2', { rx: PI / 2 - 0.5, mat: 'metal' });
  for (let i = 0; i < 3; i++) deck.knob(-0.06 + i * 0.06, 0.165, 0.012, 0.018);
  k.pop();
  for (const [i, x] of [[0, -0.045], [1, 0.045]]) deck.mover(g => {
    g.box(0.012, 0.085, 0.016, 0, -0.042, 0, '#aab1b8', { mat: 'metal' });
    g.round(0.036, 0.028, 0.032, 0.01, 0, -0.092, 0, i ? '#c9a227' : '#c4261b');
  }, x, 0.5, 0.11, (g, d) => g.rotation.set(d.sys.eng.running[i] ? 0.55 : -0.55, 0, 0));

  // cyclic, collective and pedals for both seats
  for (const s of [-1, 1]) {
    const x = s * 0.42, mine = s > 0;
    k.cyl(0.055, 0.075, 0.07, x, floor + 0.04, -0.43, '#14160f', { mat: 'soft' });
    deck.mover(g => {
      g.tube([[0, 0, 0], [0, 0.2, 0.01], [0, 0.4, -0.05], [0, 0.5, -0.035]], 0.016, '#3b4045', { mat: 'metal' });
      g.round(0.042, 0.11, 0.05, 0.018, 0, 0.55, -0.02, '#141517', { rx: 0.3 });
      g.ball(0.011, -0.012, 0.61, 0.0, '#c4261b'); g.ball(0.008, 0.012, 0.605, 0.0, '#e8ebee');
    }, x, floor + 0.05, -0.43, (g, d, e, m) => {
      m.p = lerp(m.p || 0, mine ? S.ctl.pitch : 0, e); m.r = lerp(m.r || 0, mine ? S.ctl.roll : 0, e);
      g.rotation.set(m.p * 0.22, 0, -m.r * 0.22);
    });
    deck.mover(g => {
      g.bar([0, 0, 0], [0, 0.02, -0.4], 0.03, 0.03, '#3b4045', { mat: 'metal' });
      g.cyl(0.024, 0.024, 0.11, 0, 0.022, -0.44, '#141517', { rx: PI / 2, mat: 'soft' });
      g.round(0.06, 0.055, 0.06, 0.018, 0, 0.03, -0.52, '#22252a');
    }, x - 0.31, -0.82, 0.24, (g, d, e, m) => { m.a = lerp(m.a ?? 0, d.thr * 0.55 - 0.05, e); g.rotation.set(m.a, 0, 0); });
    for (const dx of [-0.11, 0.11]) deck.mover(g => {
      g.box(0.09, 0.14, 0.022, 0, 0, 0, '#53585f', { rx: -0.45, mat: 'metal' });
      g.bar([0, -0.02, -0.01], [0, -0.12, -0.06], 0.022, 0.022, '#2b2f34', { mat: 'metal' });
    }, x + dx, -0.93, -0.66, (g, d, e, m) => { g.position.copy(m.at).z += (dx < 0 ? 1 : -1) * S.ctl.yaw * 0.05; });
  }
  seat(k, -0.42, floor, 0.12, C.seat, C.cover);
  // compass hung from the centre post
  k.round(0.07, 0.05, 0.05, 0.012, 0, 0.27, -0.64, '#121316');
  k.push(M4(0, 0.27, -0.612, 0.3));
  deck.face(0.058, 0.036, painted(0.058, 0.036, '#0d1013', 2600, p => { p.text('33  N  3', 0, 0.007, 0.0085, '#ffd9a0'); p.text('VT-DAV', 0, -0.009, 0.01); }));
  k.pop();
  const front = [F, F.map(mirror)];
  panes(deck, [...front, Si, Si.map(mirror)], front);
  // the roof windows are tinted green against the sun
  for (const q of [T, T.map(mirror)]) deck.glass(q, null, 0.3).material.color.set(0x2c6b4a);
}

const BUILD = { a320: d => airliner(d, false), a380: d => airliner(d, true), g650: bizjet, b2: wing, dhruv: helicopter };

export function createCockpit(spec, quality) {
  const deck = new Deck(spec, quality);
  (BUILD[spec.id] || BUILD.a320)(deck);
  deck.finish();
  return deck;
}
