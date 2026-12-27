// The playable character: one CC0 model, recoloured per outfit.
import { THREE, scene } from './world.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

export const OUTFITS = { green: null, blue: 0.6, red: 0.0, purple: 0.77, gold: 0.11, black: -1 };
export const CLIPS = { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', open: 'Interact', pick: 'PickUp', cheer: 'Cheer',
  fight: '1H_Melee_Attack_Slice_Diagonal', jump: 'Jump_Full_Short', sit: 'Sit_Floor_Down', fall: 'Death_A', say: 'Idle' };
const ONCE = ['sit', 'fall'];
const gltf = await new GLTFLoader().loadAsync('./assets/Rogue_Hooded.glb');
const cache = new Map();

// Repaint only the green cloth in the texture, so skin and leather keep their colours.
function recolour(map, hue) {
  const key = map.uuid + hue;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = map.image.width; c.height = map.image.height;
  const g = c.getContext('2d'); g.drawImage(map.image, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data, colour = new THREE.Color(), hsl = {};
  for (let i = 0; i < d.length; i += 4) {
    colour.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255).getHSL(hsl);
    if (hsl.h < 0.22 || hsl.h > 0.52 || hsl.s < 0.15) continue;
    if (hue < 0) colour.setHSL(hsl.h, 0.05, hsl.l * 0.45); else colour.setHSL(hue, hsl.s, hsl.l);
    d[i] = colour.r * 255; d[i + 1] = colour.g * 255; d[i + 2] = colour.b * 255;
  }
  g.putImageData(img, 0, 0);
  const t = map.clone(); t.source = new THREE.Source(c); t.needsUpdate = true;
  cache.set(key, t);
  return t;
}

export function makeActor(outfit = 'green') {
  const model = clone(gltf.scene); model.scale.setScalar(0.78); scene.add(model);
  const hue = OUTFITS[outfit] ?? null;
  model.traverse(o => {
    if (/crossbow|knife|throwable/i.test(o.name)) o.visible = false;
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    if (hue !== null && o.material.map) { o.material = o.material.clone(); o.material.map = recolour(o.material.map, hue); }
  });
  const mixer = new THREE.AnimationMixer(model), acts = {};
  for (const [key, name] of Object.entries(CLIPS)) {
    const clip = THREE.AnimationClip.findByName(gltf.animations, name);
    if (clip) acts[key] = mixer.clipAction(clip);
  }
  const actor = { model, mixer, acts, current: null };
  animate(actor, 'idle');
  return actor;
}

export function animate(a, key) {
  const next = a.acts[key] || a.acts.idle;
  if (a.current === next) return;
  next.reset().setLoop(ONCE.includes(key) ? THREE.LoopOnce : THREE.LoopRepeat); next.clampWhenFinished = true; next.play();
  if (a.current) a.current.crossFadeTo(next, 0.2, false);
  a.current = next;
}
