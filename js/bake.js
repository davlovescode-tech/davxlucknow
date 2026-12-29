// FlyDav Lucknow - a top-down picture of the satellite ground around the plane.
// Building roofs wear it, so from the air each one shows its real rooftop.
import * as THREE from 'three';

const NEAR = 1280, FAR = 7680; // metres covered by the sharp and the wide picture

export const roofUniforms = {
  uNear: { value: null }, uFar: { value: null },
  uNearBox: { value: new THREE.Vector4() }, // west x, south z, 1 / size, ready
  uFarBox: { value: new THREE.Vector4() },
};

const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 3000);
cam.up.set(0, 0, -1); // north at the top
const copies = new Map(); // ground tile -> its flat copy
const clear = new THREE.Color();
let renderer = null, levels = null, version = 0;

export function initBake(r, low) {
  renderer = r;
  const make = (size, px, texture, box) => {
    const target = new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    target.texture.anisotropy = 4;
    texture.value = target.texture;
    return { size, target, box, x: 0, z: 0, seen: -1, at: 0 };
  };
  levels = [
    make(NEAR, low ? 1024 : 2048, roofUniforms.uNear, roofUniforms.uNearBox),
    make(FAR, low ? 1024 : 2048, roofUniforms.uFar, roofUniforms.uFarBox),
  ];
}

export function bakeAdd(mesh, zoom) {
  const m = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ map: mesh.material.map, depthTest: false, depthWrite: false, fog: false }));
  m.position.copy(mesh.position); m.rotation.copy(mesh.rotation);
  m.renderOrder = zoom; // sharper tiles are painted last, over the coarse ones
  copies.set(mesh, m); scene.add(m); version++;
}
export function bakeRemove(mesh) {
  const m = copies.get(mesh); if (!m) return;
  scene.remove(m); m.material.dispose(); copies.delete(mesh); version++;
}

function paint(l, p) {
  const step = l.size / 64; // snapping keeps the pixels from shimmering
  l.x = Math.round(p.x / step) * step; l.z = Math.round(p.z / step) * step;
  const h = l.size / 2;
  cam.left = -h; cam.right = h; cam.top = h; cam.bottom = -h; cam.updateProjectionMatrix();
  cam.position.set(l.x, 1000, l.z); cam.lookAt(l.x, 0, l.z); cam.updateMatrixWorld();
  const target = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
  renderer.getClearColor(clear);
  renderer.setRenderTarget(l.target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.setRenderTarget(target);
  renderer.setClearColor(clear, alpha);
  l.box.value.set(l.x - h, l.z + h, 1 / l.size, 1);
}

// repaint when the plane has moved on, or when sharper tiles have arrived
export function updateBake(p) {
  if (!levels || !copies.size) return;
  const now = performance.now();
  for (const l of levels) {
    const moved = Math.max(Math.abs(p.x - l.x), Math.abs(p.z - l.z)) > l.size / 10;
    if (l.box.value.w && !moved && !(l.seen !== version && now - l.at > 1200)) continue;
    paint(l, p); l.at = now; l.seen = version;
    return; // one picture per pass is enough work
  }
}
