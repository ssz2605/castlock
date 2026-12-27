// Short-lived effects: explosions, bullets, dust and warning rings.
import { THREE, scene } from './world.js';
import { glowTex } from './models.js';

const live = [];
function spawn(object, life, update) { scene.add(object); live.push({ object, life, age: 0, update }); return object; }
const sprite = (color, add = true) => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
const r = (a, b) => a + Math.random() * (b - a);

export function updateEffects(dt) {
  for (let i = live.length - 1; i >= 0; i--) {
    const e = live[i]; e.age += dt;
    if (e.age >= e.life) { scene.remove(e.object); e.object.material?.dispose(); live.splice(i, 1); continue; }
    e.update(e.object, e.age, e.age / e.life);
  }
}
export function puff(at, color, size, life = 0.5, rise = 0.5, add = true) {
  const from = at.clone(), s = spawn(sprite(color, add), life, (o, age, k) => { o.position.set(from.x, from.y + age * rise, from.z); o.scale.setScalar(size * (0.5 + k)); o.material.opacity = 1 - k; });
  s.position.copy(from); s.scale.setScalar(size * 0.5);
}
export function explosion(x, z, size = 1) {
  if (live.length > 400) return;
  for (let i = 0; i < 20; i++) {
    const d = new THREE.Vector3(r(-1, 1), r(0.1, 1.3), r(-1, 1));
    spawn(sprite(i % 3 ? 0xff6a14 : 0xffd060), 1.3, (o, age, k) => {
      const out = size * (1 - Math.exp(-age * 5)) * 2.4;
      o.position.set(x + d.x * out, 0.4 + d.y * out + age * 1.2, z + d.z * out); o.scale.setScalar(size * (1 + age * 2.6)); o.material.opacity = 1 - k;
    });
  }
}
export function dust(at) {
  for (let i = 0; i < 14; i++) puff(at.clone().add(new THREE.Vector3(Math.cos(i) * r(0.3, 1.4), 0.2, Math.sin(i) * r(0.3, 1.4))), 0xb8a98a, r(0.6, 1.4), 1.2, 0.3, false);
}
const tracerGeo = new THREE.BoxGeometry(0.05, 0.05, 1.3);
export function tracer(from, to) {
  if (live.length > 400) return;
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, blending: THREE.AdditiveBlending }));
  const a = from.clone(), b = to.clone(), life = Math.min(0.25, a.distanceTo(b) / 90);
  spawn(m, life, (o, age, k) => { o.position.lerpVectors(a, b, k); o.lookAt(b); });
  m.position.copy(a); m.lookAt(b);
  puff(a, 0xffc860, 0.7, 0.08, 0);
  puff(b, 0xfff0c0, 0.5, 0.18, 0);
}
export function warningRing(x, z, seconds, radius) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.82, radius, 40), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.08, z);
  spawn(ring, seconds, (o, age) => { o.material.opacity = 0.35 + 0.45 * Math.abs(Math.sin(age * 11)); });
}
