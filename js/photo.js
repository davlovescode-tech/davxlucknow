// FlyDav Lucknow - photo mode: freeze the flight, orbit the aircraft, pick a look and save the shot
import * as THREE from 'three';
import { S, DATA, clamp } from './g.js';
import { opt, setOpt } from './settings.js';
import { TIMES } from './live.js';
import { icon } from './icons.js';
import { shutter, click } from './audio.js';
import { achieve } from './game.js';

const LOOKS = [
  { id: 'natural', name: 'Natural', css: 'none' },
  { id: 'vivid', name: 'Vivid', css: 'saturate(1.35) contrast(1.08)' },
  { id: 'nawabi', name: 'Nawabi', css: 'sepia(0.32) saturate(1.25) contrast(1.04)' },
  { id: 'monsoon', name: 'Monsoon', css: 'saturate(0.75) brightness(0.96) hue-rotate(-10deg)' },
  { id: 'mono', name: 'Mono', css: 'grayscale(1) contrast(1.18)' },
];
let api = null, root = null, shot = null, look = LOOKS[0];
export const photo = { active: false, yaw: 0, pitch: 0.2, dist: 60, fov: 45, wasPaused: false, time: null };

export function initPhoto(handles) { api = handles; }

function build() {
  root = document.createElement('div');
  root.id = 'photoUI'; root.hidden = true;
  root.innerHTML = `
    <div class="phTop"><div class="phTitle">Photo mode</div><button class="iconBtn" data-a="close" aria-label="Leave photo mode">${icon('x')}</button></div>
    <p class="phHint">Drag to look around. Pinch or scroll to move closer.</p>
    <div class="phDock">
      <div class="chips" data-g="look">${LOOKS.map(l => `<button data-look="${l.id}">${l.name}</button>`).join('')}</div>
      <div class="chips" data-g="time">${TIMES.map(t => `<button data-time="${t.id}">${t.name}</button>`).join('')}</div>
      <div class="phRow">
        <label class="phZoom">Lens <input type="range" min="18" max="80" value="45" aria-label="Lens angle"></label>
        <button class="shutter" data-a="shoot" aria-label="Take photo">${icon('camera')}</button>
      </div>
    </div>
    <div class="phShot" hidden>
      <img alt="Your photo">
      <div class="phShotRow">
        <button class="btn primary" data-a="save">${icon('download')} Save photo</button>
        <button class="btn" data-a="share">${icon('share-2')} Share</button>
        <button class="btn" data-a="back">Take another</button>
      </div>
    </div>`;
  document.body.appendChild(root);
  root.querySelector('[data-a="close"]').onclick = closePhoto;
  root.querySelector('[data-a="shoot"]').onclick = capture;
  root.querySelector('[data-a="back"]').onclick = () => { root.querySelector('.phShot').hidden = true; click(); };
  root.querySelector('[data-a="save"]').onclick = save;
  root.querySelector('[data-a="share"]').onclick = share;
  root.querySelector('input').oninput = e => { photo.fov = +e.target.value; };
  for (const b of root.querySelectorAll('[data-look]')) b.onclick = () => { setLook(b.dataset.look); click(); };
  for (const b of root.querySelectorAll('[data-time]')) b.onclick = () => { setOpt('time', b.dataset.time); mark(); click(); };
  // drag to orbit, pinch or wheel to move in and out
  const pts = new Map();
  let gap = 0;
  const gl = api.canvas;
  gl.addEventListener('pointerdown', e => { if (photo.active) { pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; } });
  addEventListener('pointermove', e => {
    if (!photo.active || !pts.has(e.pointerId)) return;
    const [px, py] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) photo.dist = clamp(photo.dist * gap / Math.max(d, 1), 10, 900);
      gap = d;
    } else {
      photo.yaw -= (e.clientX - px) * 0.006;
      photo.pitch = clamp(photo.pitch + (e.clientY - py) * 0.005, -0.35, 1.45);
    }
  });
  const up = e => { pts.delete(e.pointerId); gap = 0; };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  gl.addEventListener('wheel', e => { if (photo.active) photo.dist = clamp(photo.dist * (e.deltaY > 0 ? 1.1 : 0.9), 10, 900); }, { passive: true });
}
function mark() {
  for (const b of root.querySelectorAll('[data-look]')) b.classList.toggle('on', b.dataset.look === look.id);
  for (const b of root.querySelectorAll('[data-time]')) b.classList.toggle('on', b.dataset.time === opt.time);
}
function setLook(id) { look = LOOKS.find(l => l.id === id) || LOOKS[0]; api.canvas.style.filter = look.css === 'none' ? '' : look.css; mark(); }

export function openPhoto() {
  if (photo.active || S.mode !== 'fly' || !S.ac) return;
  if (!root) build();
  photo.active = true; photo.wasPaused = S.paused; photo.time = opt.time; S.paused = true;
  const off = api.camera.position.clone().sub(S.p);
  photo.dist = clamp(off.length(), 14, 400);
  photo.yaw = Math.atan2(off.x, off.z); photo.pitch = clamp(Math.asin(off.y / Math.max(off.length(), 1)), -0.2, 1.2);
  photo.fov = Math.round(api.camera.fov); root.querySelector('input').value = photo.fov;
  root.hidden = false; root.querySelector('.phShot').hidden = true;
  document.body.classList.add('photo');
  setLook(look.id);
}
export function closePhoto() {
  if (!photo.active) return;
  photo.active = false; S.paused = photo.wasPaused;
  root.hidden = true; api.canvas.style.filter = '';
  document.body.classList.remove('photo');
  if (photo.time && photo.time !== opt.time) setOpt('time', photo.time);
  S.cam.snap = true;
  click();
}
const target = new THREE.Vector3();
export function photoCamera(camera) {
  target.set(S.p.x, S.p.y + S.spec.camH * 0.22, S.p.z);
  camera.position.set(
    target.x + Math.sin(photo.yaw) * Math.cos(photo.pitch) * photo.dist,
    Math.max(1.5, target.y + Math.sin(photo.pitch) * photo.dist),
    target.z + Math.cos(photo.yaw) * Math.cos(photo.pitch) * photo.dist);
  camera.fov = photo.fov; camera.updateProjectionMatrix();
  camera.lookAt(target);
}

function areaName() {
  let best = null, bd = 2500;
  for (const c of DATA.clusters) { const d = Math.hypot(S.p.x - c.x, S.p.z - c.z); if (d < bd) { bd = d; best = c.n; } }
  if (Math.hypot(S.p.x, S.p.z) < 2200) best = 'Amausi airport';
  return best ? `over ${best}` : 'over Lucknow';
}
let blob = null;
function capture() {
  if (!root) return;
  api.render(); // draw and copy in the same task, while the frame is still there
  const src = api.canvas, w = src.width, h = src.height;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const c = out.getContext('2d');
  if (look.css !== 'none') c.filter = look.css;
  c.drawImage(src, 0, 0);
  c.filter = 'none';
  const u = Math.max(w, h * 1.3) / 1600;
  const shade = c.createLinearGradient(0, h - 170 * u, 0, h);
  shade.addColorStop(0, 'rgba(6,9,22,0)'); shade.addColorStop(1, 'rgba(6,9,22,0.62)');
  c.fillStyle = shade; c.fillRect(0, h - 170 * u, w, 170 * u);
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#f4f1e8'; c.font = `${44 * u}px "Rozha One", serif`; c.textAlign = 'left';
  c.fillText('FlyDav Lucknow', 34 * u, h - 56 * u);
  c.fillStyle = '#e8b75a'; c.font = `600 ${21 * u}px "Barlow", sans-serif`;
  c.fillText('Made by Daviccino   @chocosdealer', 34 * u, h - 24 * u);
  c.fillStyle = '#f4f1e8'; c.textAlign = 'right'; c.font = `600 ${22 * u}px "Barlow", sans-serif`;
  c.fillText(`${S.spec.name} ${areaName()}`, w - 34 * u, h - 24 * u);
  shutter();
  out.toBlob(b => {
    if (!b) return;
    blob = b;
    const img = root.querySelector('.phShot img');
    if (img.src) URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(b);
    root.querySelector('.phShot').hidden = false;
    const file = new File([b], 'flydav-lucknow.jpg', { type: 'image/jpeg' });
    root.querySelector('[data-a="share"]').hidden = !navigator.canShare?.({ files: [file] });
    achieve('shutter');
  }, 'image/jpeg', 0.92);
}
function save() {
  const a = document.createElement('a');
  a.href = root.querySelector('.phShot img').src;
  a.download = `flydav-lucknow-${Date.now()}.jpg`;
  document.body.appendChild(a); a.click(); a.remove();
}
async function share() {
  if (!blob) return;
  const file = new File([blob], 'flydav-lucknow.jpg', { type: 'image/jpeg' });
  try { await navigator.share({ files: [file], title: 'FlyDav Lucknow', text: 'Flying over Lucknow. Made by Daviccino, @chocosdealer' }); }
  catch (e) { /* the player closed the share sheet */ }
}
