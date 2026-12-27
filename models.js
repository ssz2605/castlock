// Game-style vehicles and props, all built from code (no model files).
import { THREE, renderer } from './world.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const envMap = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
export const gloss = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, metalness: 0.75, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08, envMap, envMapIntensity: 1.25, ...o });
export const neon = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });
export const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 63);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();
const box = (w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.castShadow = true; return o; };
function slab(points, depth, bevel, material) {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(...p))), { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4 });
  geo.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(geo, material); m.castShadow = true; return m;
}

export function supercar() {
  const car = new THREE.Group(); car.rotation.order = 'YXZ';
  const paint = gloss(0x6a14ff, { roughness: 0.16 }), carbon = gloss(0x0b0d12, { roughness: 0.4 }), glass = gloss(0x071b28, { metalness: 1, roughness: 0.03 }), chrome = gloss(0xe8edf5, { roughness: 0.1 });
  const add = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); car.add(o); return o; };
  const arch = cx => Array.from({ length: 11 }, (_, i) => { const a = Math.PI * i / 10; return [cx - Math.cos(a) * 0.55, 0.36 + Math.sin(a) * 0.55]; });
  add(slab([[-1.95, 0.36], ...arch(-1.22), ...arch(1.22), [2.05, 0.34], [2.12, 0.5], [1.45, 0.76], [0.5, 0.9], [-1.2, 1], [-1.98, 0.96]], 1.36, 0.11, paint));
  add(slab([[0.78, 0.9], [0.02, 1.3], [-0.62, 1.32], [-1.45, 1]], 0.98, 0.08, glass));
  add(box(0.5, 0.08, 1.82, carbon), 2, 0.28); add(box(0.56, 0.07, 1.92, carbon), -1.86, 1.38).rotation.z = 0.12;
  for (const k of [-1, 1]) {
    add(box(0.1, 0.4, 0.07, carbon), -1.8, 1.15, k * 0.58);
    add(box(2, 0.045, 0.05, neon(0x2df0ff)), -0.05, 0.34, k * 0.83);
    add(box(0.34, 0.07, 0.34, neon(0xdffbff)), 1.82, 0.65, k * 0.5).rotation.z = -0.42;
  }
  add(box(0.06, 0.08, 1.45, neon(0xff1540)), -2.09, 0.84);
  for (const x of [-1.22, 1.22]) for (const k of [-1, 1]) {
    const wheel = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.36, 28), new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.85 })); tyre.rotation.x = Math.PI / 2; wheel.add(tyre);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.028, 8, 28), neon(0x2df0ff)); ring.position.z = k * 0.19; wheel.add(ring);
    for (let i = 0; i < 5; i++) { const s = box(0.56, 0.07, 0.03, chrome); s.rotation.z = i * Math.PI / 5; s.position.z = k * 0.19; wheel.add(s); }
    add(wheel, x, 0.47, k * 0.82);
  }
  return car;
}

export function jetFighter() {
  const jet = new THREE.Group();
  const body = gloss(0x2b3444), panel = gloss(0x12161f, { roughness: 0.35 }), accent = gloss(0xff5a14, { metalness: 0.45 }), glass = gloss(0x0aa6c8, { metalness: 1, roughness: 0.04 });
  const flat = (points, material) => { const m = slab(points, 0.12, 0.04, material); m.rotation.x = Math.PI / 2; jet.add(m); };
  jet.add(slab([[6.4, -0.05], [4.2, 0.42], [2.2, 0.72], [-0.6, 0.66], [-4.6, 0.48], [-5.2, -0.1], [-3.4, -0.55], [1.6, -0.55], [4.6, -0.32]], 0.75, 0.28, body));
  jet.add(slab([[4.3, 0.5], [3.1, 1.12], [1.5, 1.18], [0.4, 0.78]], 0.42, 0.2, glass));
  for (const k of [-1, 1]) {
    flat([[1.8, k * 0.5], [-2.6, k * 5.4], [-4.1, k * 5.4], [-3.6, k * 0.5]], body);
    const fin = slab([[-2.9, 0.4], [-4.5, 2.5], [-5.4, 2.5], [-5, 0.4]], 0.1, 0.05, accent); fin.position.z = k * 0.72; fin.rotation.x = k * 0.42; jet.add(fin);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.56, 3.4, 20), panel); pod.rotation.z = -Math.PI / 2; pod.position.set(-3.1, -0.12, k * 0.95); jet.add(pod);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x55c8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); flame.position.set(-5.4, -0.12, k * 0.95); flame.scale.setScalar(2.4); jet.add(flame);
  }
  return jet;
}

export function parachute(colour) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), new THREE.MeshStandardMaterial({ color: colour, side: THREE.DoubleSide, roughness: 0.7 })));
  const pts = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 1.44, 0.39, Math.sin(a) * 1.44), new THREE.Vector3(0, -1.5, 0)); }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x222222 })));
  return g;
}

export function rifle() {
  const g = new THREE.Group(), m = gloss(0x1b1e24, { roughness: 0.35 });
  for (const [w, h, d, y, z] of [[0.1, 0.16, 0.62, 0, 0.1], [0.05, 0.05, 0.4, 0.03, 0.58], [0.08, 0.24, 0.12, -0.17, 0], [0.08, 0.18, 0.16, -0.1, -0.22]]) { const p = box(w, h, d, m); p.position.set(0, y, z); g.add(p); }
  const glow = box(0.11, 0.03, 0.3, neon(0x2df0ff)); glow.position.set(0, 0.07, 0.12); g.add(glow);
  return g;
}
