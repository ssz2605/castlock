import * as THREE from 'three';

export const W = 1280, H = 720;
const view = document.getElementById('view'), ui = view.getContext('2d');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x8d9aa6, 18, 90);
const camera = new THREE.PerspectiveCamera(42, W / H, .1, 500);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 3; const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------- sky, light ----------
scene.add(new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, fog: false,
  vertexShader: 'varying vec3 p; void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 p;
    float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){vec3 d=normalize(p); float y=max(d.y,0.); vec2 q=d.xz/(y+.18)*1.6;
    float c=n(q)*.55+n(q*2.3)*.3+n(q*5.1)*.15;
    vec3 col=mix(vec3(.55,.60,.65),vec3(.22,.33,.50),smoothstep(0.,.7,y));
    col=mix(col,vec3(.86,.84,.82),smoothstep(.45,.78,c)*smoothstep(.02,.2,y));
    col+=vec3(.35,.18,.05)*pow(max(dot(d,normalize(vec3(-.6,.15,.8))),0.),8.);
    gl_FragColor=vec4(col,1.);}` })));
scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x4a4030, 1.3));
const sun = new THREE.DirectionalLight(0xffd9a8, 2.6);
sun.position.set(-7, 10, -6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
scene.add(sun);
const fill = new THREE.DirectionalLight(0xaecbff, 1.1); fill.position.set(-4, 3, -8); scene.add(fill);

// ---------- world ----------
function speckle(base, spots, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { g.fillStyle = spots[i % spots.length]; g.globalAlpha = rnd(.15, .6); g.beginPath(); g.arc(rnd(0, 512), rnd(0, 512), rnd(1, 7), 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });
function add(geo, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

const ground = add(new THREE.CircleGeometry(34, 64), mat(0xffffff, { map: speckle('#6d6650', ['#4f5c32', '#857a62', '#3f4a2a', '#9a917c'], 9), roughness: 1 }), 0, 0, 0);
ground.rotation.x = -Math.PI / 2;
const sea = add(new THREE.PlaneGeometry(600, 600, 120, 120), mat(0x2d5566, { roughness: .25, metalness: .35 }), 0, -.6, 0);
sea.rotation.x = -Math.PI / 2; sea.castShadow = false;

const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(.035, .36, 4), mat(0x647a35), 3500);
const dummy = new THREE.Object3D();
for (let i = 0; i < grass.count; i++) {
  const a = rnd(0, 7), r = Math.sqrt(rnd()) * 30, clump = i % 7;
  dummy.position.set(Math.cos(a) * r + clump * .03, .13, Math.sin(a) * r);
  if (Math.hypot(dummy.position.x, dummy.position.z) < 2.2) dummy.position.x += 4.5;
  dummy.rotation.set(rnd(-.3, .3), 0, rnd(-.3, .3)); dummy.scale.setScalar(rnd(.4, 1.2)); dummy.updateMatrix(); grass.setMatrixAt(i, dummy.matrix);
}
scene.add(grass);

const rockMat = mat(0x77736a, { flatShading: true });
for (let i = 0; i < 70; i++) {
  const a = rnd(0, 7), r = rnd(7, 32), s = rnd(.1, .7) * (r > 26 ? 2.5 : 1);
  add(new THREE.DodecahedronGeometry(s, 0), rockMat, Math.cos(a) * r, s * .35, Math.sin(a) * r).rotation.set(rnd(0, 3), rnd(0, 3), 0);
}

// ruined bunker and tower
const concrete = mat(0xffffff, { map: speckle('#8b8980', ['#6f6d66', '#a5a298', '#5a5148'], 2) });
const dark = mat(0x15171a);
[[1.5, 1.8, 12, 7, 3.2, 4], [1.5, 4.4, 12.4, 4, 2, 3.2], [-10, 1.3, 14, 4, 2.6, 4]].forEach(([x, y, z, w, h, d]) => {
  add(box(w, h, d), concrete, x, y, z);
  add(box(w + .3, .25, d + .3), concrete, x, y + h / 2, z);
  for (let k = -w / 2 + 1; k < w / 2 - .5; k += 1.5) add(box(.7, .8, .06), dark, x + k, y + .15, z - d / 2 - .02);
});
const steel = mat(0x7a3b2c, { metalness: .5 });
function strut(a, b) {
  const d = b.clone().sub(a), m = add(new THREE.CylinderGeometry(.05, .05, d.length(), 5), steel, 0, 0, 0);
  m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(v(0, 1, 0), d.normalize());
}
for (let i = 0; i < 7; i++) {
  const corner = (lvl, c) => { const s = 1.3 - lvl * .15; return v(8 + (c === 1 || c === 2 ? s : -s), lvl * 1.5, 13 + (c > 1 ? s : -s)); };
  for (let c = 0; c < 4; c++) { strut(corner(i, c), corner(i + 1, c)); strut(corner(i + 1, c), corner(i + 1, (c + 1) % 4)); strut(corner(i, c), corner(i + 1, (c + 1) % 4)); }
}

// old orange car
const car = new THREE.Group(); car.position.set(3.6, 0, 3.6); car.rotation.y = .5; scene.add(car);
const paint = mat(0xc8601f, { roughness: .45, metalness: .35 });
add(box(3, .6, 1.4), paint, 0, .65, 0, car);
add(box(1.5, .55, 1.3), paint, -.2, 1.2, 0, car);
add(box(1.3, .36, 1.34), mat(0x1c2b33, { roughness: .15, metalness: .6 }), -.2, 1.22, 0, car);
for (const x of [-1, 1]) for (const z of [-.72, .72]) add(new THREE.CylinderGeometry(.36, .36, .24, 18), dark, x, .36, z, car).rotation.x = Math.PI / 2;

// ---------- supply crate ----------
const CRATE = v(-2.6, 0, 3.2);
const crate = new THREE.Group(); crate.position.copy(CRATE); crate.rotation.y = -.5; scene.add(crate);
add(box(1.1, .8, .9), mat(0x2f5d8c, { metalness: .4, roughness: .5 }), 0, .4, 0, crate);
const lid = add(box(1.16, .14, .96), mat(0xd9d5c8), 0, .87, 0, crate);
const glowMat = mat(0x220400, { emissive: 0xff5a1f, emissiveIntensity: 1 });
for (const x of [-.4, .4]) add(box(.1, .82, .93), glowMat, x, .41, 0, crate);
const beam = new THREE.PointLight(0xff4a2a, 4, 12, 1.6); beam.position.set(CRATE.x, 1.4, CRATE.z); scene.add(beam);

function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.5, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
const puffTex = puffTexture();
const smoke = Array.from({ length: 90 }, (_, i) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xff3b2a, fog: false, transparent: true, depthWrite: false, rotation: rnd(0, 6) }));
  s.userData = { phase: i / 90, dx: rnd(-.5, .5), dz: rnd(-.5, .5) }; scene.add(s); return s;
});

export { THREE, v, view, ui, renderer, scene, camera, CRATE, lid, glowMat, beam, smoke, sea };
