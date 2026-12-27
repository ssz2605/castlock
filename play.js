import { THREE, W, H, v, view, ui, renderer, scene, camera, CRATE, lid, glowMat, beam, smoke, sea } from './world.js';
import { makeActor, animate, OUTFITS, HAS_SOLDIER } from './actors.js';
import { connect } from './net.js';
import { supercar, jetFighter, parachute, rifle, gloss, neon } from './models.js';
import { updateEffects, puff, explosion, dust, tracer, warningRing } from './fx.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- me ----------
let kind = HAS_SOLDIER ? 'soldier' : 'hooded', outfit = 'gold', me = makeActor(outfit, kind), myName = 'Player', link = null, playing = false, isHost = true;
let yaw = Math.PI, action = null, actionUntil = 0, crateOpen = 0, title = 'The Last Supply Drop', titleAt = 0;
let vy = 0, chute = false, armed = false, hp = 100, downUntil = 0, ride = null, lastShot = 0, firingPose = 0, flash = 0;
const others = new Map(), speech = new Map();
const myId = () => link?.id || 'me';
me.model.rotation.order = 'YXZ'; me.model.rotation.y = yaw;
const myChute = parachute('#ffc61a'); scene.add(myChute);
const myGun = rifle(); scene.add(myGun);

// ---------- car, ramp, jet, boss ----------
scene.children.find(o => o.isGroup && Math.abs(o.position.x - 3.6) < 0.01 && Math.abs(o.position.z - 3.6) < 0.01).visible = false;   // old block car
const car = supercar(); scene.add(car);
const ride0 = { x: 3.6, y: 0, z: 3.6, yaw: 0.5, roll: 0, pitch: 0 };
const carState = { ...ride0, speed: 0, vy: 0, driver: null };
const RAMP = v(9, 0, -7);
const ramp = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 2.8), gloss(0x3a3f4a, { roughness: 0.45 }));
ramp.position.set(RAMP.x, 0.62, RAMP.z); ramp.rotation.z = 0.3; ramp.castShadow = ramp.receiveShadow = true; scene.add(ramp);
for (const z of [-1.35, 1.35]) { const s = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.05, 0.08), neon(0xffc61a)); s.position.set(0, 0.11, z); ramp.add(s); }
const jet = jetFighter(); jet.visible = false; scene.add(jet);
let jetAt = 0;

let boss = null;                                      // { hp, born, actor }
const bossEyes = [-1, 1].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffd23a, fog: false })); m.visible = false; scene.add(m); return m; });
let bossModel = null, bossDiedAt = 0, nextStomp = 0;
const stomps = [];
function bossRise() { return boss ? clamp((performance.now() - boss.born) / 3000, 0, 1) : 0; }
function setBoss(on, health, age) {
  if (on && !boss) {
    if (!bossModel) {
      bossModel = makeActor('red', HAS_SOLDIER ? 'soldier' : 'hooded');
      bossModel.model.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(0x5a1c16); o.material.emissive?.set(0x300400); o.material.fog = false; o.castShadow = false; } });
      bossModel.model.scale.setScalar(9);
    }
    boss = { hp: health, born: performance.now() - age * 1000 };
    if (age < 1) { banner('SOMETHING WOKE UP'); tone(2.4, 110, 30, 0.8, 'sawtooth'); noiseBurst(2, 500, 0.6); }
  }
  if (boss) boss.hp = health;
  if (!on && boss) {
    if (boss.hp <= 0) { banner('BOSS DOWN'); bossDiedAt = performance.now(); for (let i = 0; i < 6; i++) explosion(-1 + Math.random() * 8 - 4, 27 + Math.random() * 4, 2); boom(); }
    boss = null;
  }
}
const bannerState = { text: '', at: 0 };
function banner(text) { bannerState.text = text; bannerState.at = performance.now(); }

// ---------- effects everyone shares ----------
let slowUntil = 0;
function runFx(kindOf, x, z) {
  if (kindOf === 'slow') { slowUntil = performance.now() + 3500; tone(1.2, 400, 60, 0.25); return; }
  if (kindOf === 'stomp') { warningRing(x, z, 1.3, 2.6); stomps.push({ x, z, at: performance.now() + 1300 }); return; }
  explosion(x, z, 1.3); boom(); flash = 0.5; hurtNear(x, z, 3, 30);
}
function hurtNear(x, z, radius, damage) {
  const p = me.model.position;
  if (playing && p.y < 2.5 && Math.hypot(p.x - x, p.z - z) < radius) damageMe(damage);
}
function damageMe(n) {
  if (downUntil) return;
  hp = Math.max(0, hp - n); flash = Math.max(flash, 0.35);
  if (hp === 0) { downUntil = performance.now() + 3500; armed = false; leaveCar(); tone(1, 200, 40, 0.6); }
}

// ---------- outfit and character ----------
const soldierLacks = ['jump', 'cheer', 'fight', 'sit', 'fall'];
function showMoves() { document.querySelectorAll('[data-act]').forEach(b => { b.hidden = kind === 'soldier' && soldierLacks.includes(b.dataset.act); }); }
$('outfit').onchange = $('character').onchange = () => {
  scene.remove(me.model); const p = me.model.position.clone();
  outfit = $('outfit').value; kind = $('character').value; showMoves(); me = makeActor(outfit, kind);
  me.model.rotation.order = 'YXZ'; me.model.position.copy(p); me.model.rotation.y = yaw;
};

// ---------- messages ----------
function onMessage(m) {
  if (m.type === 'state') {
    let o = others.get(m.id);
    if (!o || o.outfit !== m.outfit || o.kind !== m.kind) {
      if (!o && others.size >= 5) return;
      if (o) dropPlayer(o);
      o = { actor: makeActor(m.outfit, m.kind), outfit: m.outfit, kind: m.kind, target: v(m.x, m.y, m.z), chuteMesh: parachute('#3aa0ff'), gunMesh: rifle() };
      o.actor.model.rotation.order = 'YXZ'; o.actor.model.position.copy(o.target); scene.add(o.chuteMesh, o.gunMesh); others.set(m.id, o);
      if (link && isHost) { link.send({ type: 'scene', title }); link.send({ type: 'crate', open: crateOpen > 0 }); }
    }
    Object.assign(o, { name: m.name, yaw: m.yaw, anim: m.anim, chute: m.chute, jet: m.jet, gun: m.gun, down: m.down, hp: m.hp });
    o.target.set(m.x, m.y, m.z);
  } else if (m.type === 'left') { const o = others.get(m.id); if (o) dropPlayer(o); others.delete(m.id); speech.delete(m.id); if (carState.driver === m.id) carState.driver = null; }
  else if (m.type === 'say') speech.set(m.id, { text: m.text, until: performance.now() + 4000 });
  else if (m.type === 'crate') setCrate(m.open);
  else if (m.type === 'scene' && m.title !== title) setScene(m.title);
  else if (m.type === 'car') {
    if (ride === 'drive' && m.driven) { if (m.id < myId()) ride = 'roof'; else return; }   // two drivers: one wins
    Object.assign(carState, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, roll: m.roll, pitch: m.pitch, driver: m.driven ? m.id : null });
  } else if (m.type === 'shot') {
    const o = others.get(m.id);
    if (o) { tracer(o.actor.model.position.clone().add(v(0, 1.35, 0)), v(m.x, m.y, m.z)); shotSound(0.12); }
    if (m.target === myId()) damageMe(10);
    if (m.target === 'boss' && isHost) hitBoss();
  } else if (m.type === 'boss') setBoss(m.on, m.hp, m.age);
  else if (m.type === 'fx') runFx(m.kind, m.x, m.z);
}
function dropPlayer(o) { scene.remove(o.actor.model, o.chuteMesh, o.gunMesh); }
function setScene(t) { title = t; titleAt = performance.now(); }
function setCrate(open) { if (open && !crateOpen) { crateOpen = performance.now(); boom(); } if (!open) crateOpen = 0; }

function enter(mode) {
  myName = $('name').value.trim().slice(0, 12) || 'Player';
  const code = mode === 'join' ? $('code').value.trim().toUpperCase() : Math.random().toString(36).slice(2, 8).toUpperCase();
  if (mode === 'join' && !/^[A-Z0-9]{6}$/.test(code)) { $('status').textContent = 'Enter the 6-character room code.'; return; }
  playing = true; isHost = mode !== 'join'; $('lobby').hidden = true; $('game').hidden = false; $('hosting').value = mode === 'host' ? 'yes' : 'no';
  $('scene').disabled = !isHost; document.querySelectorAll('[data-host]').forEach(b => { b.hidden = !isHost; });
  me.model.position.set(Math.random() * 3 - 1.5, 0, Math.random() * 1.5 - 1);
  startAudio(); setScene(title);
  if (mode === 'solo') { $('room').textContent = 'Solo'; $('status').textContent = ''; return; }
  $('room').textContent = 'Room ' + code;
  if (typeof Peer === 'undefined') { $('status').textContent = 'Could not load the connection library. You can still play alone.'; isHost = true; return; }
  link = connect({ code, hosting: mode === 'host', onMessage, onStatus: s => { $('status').textContent = s; } });
}
for (const mode of ['host', 'join', 'solo']) $(mode).onclick = () => enter(mode);
$('scene').onchange = () => { setScene($('scene').value); link?.send({ type: 'scene', title }); };

// ---------- controls ----------
const held = new Set();
const typing = () => /INPUT|SELECT/.test(document.activeElement?.tagName);
function leaveCar() {
  if (!ride) return;
  if (ride === 'drive') { carState.driver = null; carState.speed = 0; sendCar(false); }
  ride = null;
  const p = me.model.position; p.set(carState.x + Math.sin(carState.yaw) * 1.8, 0, carState.z + Math.cos(carState.yaw) * 1.8);
}
function act(move) {
  if (!playing) return;
  if (move === 'slow' || move === 'blast' || move === 'boss') {
    if (!isHost) return;
    if (move === 'boss') { if (boss) { setBoss(false, boss.hp, 0); link?.send({ type: 'boss', on: false, hp: 1, age: 0 }); } else { setBoss(true, 100, 0); nextStomp = performance.now() + 4500; } return; }
    const x = CRATE.x + Math.random() * 8 - 4, z = CRATE.z + Math.random() * 6 - 3;
    runFx(move, x, z); link?.send({ type: 'fx', kind: move, x, z }); return;
  }
  if (downUntil) return;
  if (move === 'car') {
    if (ride) return leaveCar();
    if (me.model.position.distanceTo(v(carState.x, carState.y, carState.z)) > 3.5) { $('status').textContent = 'Walk closer to the car.'; return; }
    ride = carState.driver && carState.driver !== myId() ? 'roof' : 'drive'; chute = false; armed = false; action = null;
    if (ride === 'drive') { carState.driver = myId(); tone(0.9, 60, 180, 0.3, 'sawtooth'); }
    return;
  }
  if (move === 'drop') { leaveCar(); const p = me.model.position; p.y = 24; chute = true; vy = 0; jetAt = performance.now(); noiseBurst(1.6, 700, 0.5); return; }
  if (move === 'gun') { if (!ride) armed = !armed; return; }
  if (kind === 'soldier' && soldierLacks.includes(move)) return;
  if (move === 'open') {
    if (me.model.position.distanceTo(CRATE) > 2.4) { $('status').textContent = 'Walk closer to the crate to open it.'; return; }
    const open = !crateOpen; setCrate(open); link?.send({ type: 'crate', open });
  }
  action = move; actionUntil = move === 'sit' || move === 'fall' ? Infinity : performance.now() + 1600;
  if (move === 'cheer') [392, 494, 587, 784].forEach((f, i) => tone(0.5, f, f, 0.2, 'triangle', i * 0.1));
  if (move === 'fight') tone(0.35, 170, 50, 0.7, 'sine', 0.3);
}

function hitBoss() {
  if (!boss || bossRise() < 1) return;
  boss.hp = Math.max(0, boss.hp - 2);
  if (boss.hp === 0) { setBoss(false, 0, 0); link?.send({ type: 'boss', on: false, hp: 0, age: 0 }); }
}
function fire(now) {
  if (!armed || downUntil || ride || now - lastShot < 170) return;
  lastShot = now; firingPose = now + 250;
  const from = me.model.position.clone().add(v(0, 1.35, 0));
  let target = '', point = null, best = 32;
  others.forEach((o, id) => {
    const p = o.actor.model.position.clone().add(v(0, 1.2, 0)), d = p.distanceTo(from);
    if (!o.down && d < best) { best = d; target = id; point = p; }
  });
  if (boss && bossRise() >= 1 && !point) { target = 'boss'; point = v(-1 + Math.random() * 3 - 1.5, 10 + Math.random() * 5, 29); }
  if (point) yaw = Math.atan2(point.x - from.x, point.z - from.z);       // aim assist
  else point = from.clone().add(v(Math.sin(yaw) * 22, 0, Math.cos(yaw) * 22));
  tracer(from.clone().add(v(Math.sin(yaw) * 0.9, 0, Math.cos(yaw) * 0.9)), point); shotSound(0.3);
  link?.send({ type: 'shot', target, x: point.x, y: point.y, z: point.z });
  if (target === 'boss' && isHost) hitBoss();
}

const KEYS = { e: 'open', f: 'fight', c: 'cheer', x: 'sit', z: 'fall', ' ': 'jump', v: 'car', p: 'drop', g: 'gun', b: 'boss', n: 'blast', m: 'slow' };
addEventListener('keydown', e => {
  if (!playing || typing()) return;
  const k = e.key.toLowerCase();
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
  held.add(k);
  if (KEYS[k] && !e.repeat && !(k === 'f' && armed)) act(KEYS[k]);
  if (k >= '1' && k <= '4') $('camera').value = k;
  if (k === 't') { e.preventDefault(); $('say').focus(); }
});
addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
addEventListener('blur', () => held.clear());
document.querySelectorAll('[data-act],[data-do]').forEach(b => { b.onclick = () => { b.blur(); act(b.dataset.act || b.dataset.do); }; });
document.querySelectorAll('[data-hold]').forEach(b => {
  const off = () => held.delete(b.dataset.hold);
  b.onpointerdown = e => { e.preventDefault(); held.add(b.dataset.hold); };
  b.onpointerup = b.onpointerleave = b.onpointercancel = off;
});
function talk() {
  const text = $('say').value.trim().slice(0, 80);
  if (!text) return;
  speech.set('me', { text, until: performance.now() + 4000 }); link?.send({ type: 'say', text });
  $('say').value = ''; $('say').blur();
  for (let i = 0; i < 7; i++) tone(0.08, 300 + (i % 3) * 70, 260, 0.1, 'square', i * 0.12);
}
$('say').onkeydown = e => { if (e.key === 'Enter') talk(); };
$('send').onclick = talk;

// ---------- sound and recording ----------
let ac, out, tape, noise, engine, engineGain, recorder = null, recordedAt = 0;
function startAudio() {
  ac = new AudioContext(); out = ac.createDynamicsCompressor(); tape = ac.createMediaStreamDestination();
  out.connect(ac.destination); out.connect(tape);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  for (const f of [55, 82.4, 110.3]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.value = 0.025; o.connect(g).connect(out); o.start(); }
  engine = ac.createOscillator(); engineGain = ac.createGain(); engine.type = 'sawtooth'; engineGain.gain.value = 0; engine.connect(engineGain).connect(out); engine.start();
}
function tone(dur, from, to, vol, type = 'sine', delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
function noiseBurst(dur, freq, vol) {
  if (!ac) return;
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dur);
}
function shotSound(vol) { noiseBurst(0.09, 3500, vol); tone(0.07, 190, 60, vol * 0.6, 'square'); }
function boom() { tone(2, 120, 30, 0.9); noiseBurst(1.3, 1200, 0.8); }
function record() {
  if (!playing) return;
  if (recorder) { recorder.stop(); return; }
  if (typeof MediaRecorder === 'undefined') { $('status').textContent = 'This browser cannot record.'; return; }
  const stream = view.captureStream(30); tape.stream.getAudioTracks().forEach(t => stream.addTrack(t));
  const type = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  const chunks = [];
  recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 });
  recorder.ondataavailable = e => chunks.push(e.data);
  recorder.onstop = () => {
    URL.revokeObjectURL($('save').href);
    $('save').href = URL.createObjectURL(new Blob(chunks, { type }));
    $('save').download = 'castlock.' + (type.includes('mp4') ? 'mp4' : 'webm');
    $('save').hidden = false; $('record').textContent = '\u25cf Record'; recorder = null;
  };
  recorder.start(); recordedAt = performance.now(); $('record').textContent = '\u25a0 Stop'; $('save').hidden = true; setScene(title);
}
$('record').onclick = () => { $('record').blur(); record(); };

// ---------- movement ----------
const down = (...keys) => keys.some(k => held.has(k));
function drive(dt) {
  const c = carState, gas = (down('w', 'arrowup') ? 1 : 0) - (down('s', 'arrowdown') ? 1 : 0), turn = (down('a', 'arrowleft') ? 1 : 0) - (down('d', 'arrowright') ? 1 : 0);
  if (c.y <= 0) {
    c.speed = clamp(c.speed + gas * 13 * dt - c.speed * (gas ? 0.35 : 1.6) * dt, -6, held.has('shift') ? 20 : 14);
    c.yaw += turn * 1.9 * dt * clamp(c.speed / 5, -1, 1);
    const onRamp = Math.abs(c.x - RAMP.x) < 1.4 && Math.abs(c.z - RAMP.z) < 1.5;
    if (onRamp && c.speed > 7 && Math.cos(c.yaw) > 0.75) { c.vy = 9.5; c.y = 1; tone(1.4, 200, 600, 0.2, 'sawtooth'); }
  }
  c.x += Math.cos(c.yaw) * c.speed * dt; c.z -= Math.sin(c.yaw) * c.speed * dt;
  const r = Math.hypot(c.x, c.z); if (r > 29) { c.x *= 29 / r; c.z *= 29 / r; c.speed *= -0.3; }
  if (c.y > 0 || c.vy > 0) {                          // airborne: one full barrel roll
    c.vy -= 12 * dt; c.y += c.vy * dt; c.roll = Math.min(Math.PI * 2, c.roll + dt * Math.PI * 2 / 1.55); c.pitch = c.vy * 0.025;
    if (c.y <= 0) { c.y = 0; c.vy = 0; c.roll = 0; c.pitch = 0; dust(v(c.x, 0, c.z)); noiseBurst(0.6, 900, 0.8); tone(0.7, 90, 35, 0.8); }
  }
}
function placeCar(now) {
  const c = carState, lift = v(0, 0.85, 0);
  car.rotation.set(c.roll, c.yaw, c.pitch);
  car.position.set(c.x, c.y, c.z).add(lift).sub(lift.clone().applyEuler(car.rotation));   // roll about the middle
  if (c.driver && Math.random() < 0.5 && (c.y > 0 || held.has('shift'))) puff(car.localToWorld(v(-2.2, 0.55, Math.random() < 0.5 ? 0.45 : -0.45)), Math.random() < 0.5 ? 0x50b8ff : 0xffa024, 0.7, 0.25, 0);
  if (engine) {
    engine.frequency.value = 55 + Math.abs(c.speed) * 9;
    engineGain.gain.value = ride === 'drive' ? 0.05 + Math.abs(c.speed) * 0.003 : 0;
  }
}
function move(dt, now) {
  const p = me.model.position;
  if (downUntil) {
    if (now > downUntil) { downUntil = 0; hp = 100; p.set(Math.random() * 4 - 2, 0, Math.random() * 2 - 1); action = null; }
    else { p.y = Math.max(0, p.y - 9 * dt); chute = false; return 'fall'; }
  }
  if (ride) {
    if (ride === 'drive') drive(dt);
    placeCar(now);
    p.copy(car.localToWorld(v(ride === 'drive' ? -0.2 : -0.95, 1.36, 0)));     // everyone rides on top, like in the trailer
    yaw = carState.yaw + Math.PI / 2; vy = 0;
    return 'idle';
  }
  const dx = (down('a', 'arrowleft') ? 1 : 0) - (down('d', 'arrowright') ? 1 : 0);   // the camera looks towards +z
  const dz = (down('w', 'arrowup') ? 1 : 0) - (down('s', 'arrowdown') ? 1 : 0);
  const jetting = down('j');
  if (jetting) { chute = false; vy = Math.min(7, vy + 24 * dt); if (Math.random() < 0.8) puff(p.clone().add(v(0, 0.8, 0.3)), Math.random() < 0.5 ? 0x59c8ff : 0xffa030, 0.6, 0.3, -5); if (Math.random() < 0.15) noiseBurst(0.3, 1600, 0.12); }
  const wasHigh = p.y > 0.4;
  if (p.y > 0 || vy > 0) {
    vy = chute ? -3.4 : Math.max(-9, vy - 12 * dt);
    p.y = Math.min(16 + (chute ? 12 : 0), p.y + vy * dt);
    if (p.y <= 0) { p.y = 0; vy = 0; chute = false; if (wasHigh) { dust(p); noiseBurst(0.4, 500, 0.5); } }
  }
  let anim = 'idle';
  if (playing && (dx || dz)) {
    const air = p.y > 0, running = air || held.has('shift'), speed = running ? 4.6 : 1.8, len = Math.hypot(dx, dz);
    p.x += dx / len * speed * dt; p.z += dz / len * speed * dt;
    const r = Math.hypot(p.x, p.z); if (r > 28) { p.x *= 28 / r; p.z *= 28 / r; }
    yaw = Math.atan2(dx, dz); anim = air ? 'idle' : running ? 'run' : 'walk'; action = null;
  } else if (action && now < actionUntil) anim = action;
  if (down('f') || down('fire')) fire(now);
  return anim;
}

// arms of the soldier model hold the rifle
const bone = (a, n) => a.model.getObjectByName('mixamorig' + n);
function point(a, from, to, dir) {
  const b = bone(a, from), c = bone(a, to); if (!b || !c) return;
  a.model.updateMatrixWorld(true);
  const current = c.getWorldPosition(v(0, 0, 0)).sub(b.getWorldPosition(v(0, 0, 0))).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(current, dir.clone().normalize());
  const parent = b.parent.getWorldQuaternion(new THREE.Quaternion());
  b.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
}
function holdGun(a, gun, show, facing) {
  gun.visible = show;
  if (!show) return;
  const f = v(Math.sin(facing), 0, Math.cos(facing)), right = v(-f.z, 0, f.x);
  const mix = (...parts) => parts.reduce((s, [d, k]) => s.addScaledVector(d, k), v(0, 0, 0)), upV = v(0, 1, 0);
  point(a, 'RightArm', 'RightForeArm', mix([f, 0.5], [right, 0.35], [upV, -0.75]));
  point(a, 'RightForeArm', 'RightHand', mix([f, 1], [right, -0.25], [upV, 0.15]));
  point(a, 'LeftArm', 'LeftForeArm', mix([f, 0.75], [right, -0.1], [upV, -0.55]));
  point(a, 'LeftForeArm', 'LeftHand', mix([f, 1], [right, 0.55], [upV, 0.2]));
  a.model.updateMatrixWorld(true);
  const hand = bone(a, 'RightHand');
  if (hand) hand.getWorldPosition(gun.position).addScaledVector(f, 0.12).y += 0.06;
  else gun.position.copy(a.model.position).addScaledVector(f, 0.55).addScaledVector(right, 0.2).y += 0.85;
  gun.lookAt(gun.position.clone().add(f));
}

// ---------- drawing ----------
function text(s, x, y, size, colour = '#fff', alpha = 1) {
  if (alpha <= 0) return;
  ui.save(); ui.globalAlpha = alpha; ui.fillStyle = colour; ui.textAlign = 'center'; ui.textBaseline = 'middle';
  ui.font = `${size}px Impact, 'Bahnschrift', sans-serif`; ui.shadowColor = 'rgba(0,0,0,.85)'; ui.shadowBlur = 10;
  ui.fillText(s, x, y, W - 60); ui.restore();
}
function bar(x, y, w, h, part, colour) { ui.fillStyle = 'rgba(0,0,0,.6)'; ui.fillRect(x, y, w, h); ui.fillStyle = colour; ui.fillRect(x + 2, y + 2, (w - 4) * clamp(part, 0, 1), h - 4); }
function tag(actor, name, said, health) {
  const p = actor.model.position.clone(); p.y += 2.3; p.project(camera);
  if (p.z > 1) return;
  const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H;
  text(name, x, y, 20, '#ffd34d');
  if (health < 100) bar(x - 34, y + 13, 68, 8, health / 100, '#ff4a3a');
  if (said) text(said, x, y - 34, 26);
}
const cam = v(0, 2.5, -6), look = v(0, 1, 0);
function moveCamera(dt, now) {
  const p = me.model.position, mode = $('camera').value;
  const everyone = [p, ...[...others.values()].map(o => o.actor.model.position)];
  const mid = everyone.reduce((s, q) => s.add(q), v(0, 0, 0)).divideScalar(everyone.length);
  const spread = Math.max(0, ...everyone.map(q => q.distanceTo(mid)));
  let shots = {
    1: [v(p.x, p.y + 2.8, p.z - 5.2), v(p.x, p.y + 1, p.z)],                                  // follow
    2: [v(mid.x + 2, mid.y + 4 + spread * 0.5, mid.z - 8 - spread), v(mid.x, mid.y + 0.8, mid.z)],   // wide: everyone
    3: [v(p.x + 0.6, p.y + 1.5, p.z - 2.4), v(p.x, p.y + 1.25, p.z)],                          // close-up
    4: [v(p.x - 2.6, 0.45, p.z - 2.6), v(p.x, p.y + 1.4, p.z)],                                // low hero shot
  }[mode];
  if (ride && (mode === '1' || mode === '3')) {                                               // chase the car
    const c = carState, back = mode === '1' ? 7 : 4.5;
    shots = [v(c.x - Math.cos(c.yaw) * back, c.y * 0.6 + 2.6, c.z + Math.sin(c.yaw) * back), v(c.x, c.y + 1, c.z)];
  }
  if (chute && mode === '1') shots = [v(p.x, p.y + 4, p.z - 10), v(p.x, p.y + 2.2, p.z)];          // show the canopy
  if (boss && mode === '1') { shots[1].y += 3.5 * bossRise(); shots[1].z += 6 * bossRise(); }
  const k = 1 - Math.exp(-(ride ? 9 : 4) * dt);
  cam.lerp(shots[0], k); look.lerp(shots[1], k); camera.position.copy(cam);
  const shake = Math.max(crateOpen ? 1 - (now - crateOpen) / 1000 : 0, flash * 2, boss ? 1 - (now - boss.born) / 3000 : 0, 0) * 0.14;
  camera.position.x += Math.sin(now * 0.06) * shake; camera.position.y += Math.sin(now * 0.047) * shake;
  camera.lookAt(look);
}
function effects(now) {
  const t = now / 1000, fireUp = crateOpen ? clamp((now - crateOpen) / 500, 0, 1) : 0;
  lid.rotation.z = 0.6 * fireUp; lid.position.y = 0.87 + 0.25 * fireUp;
  glowMat.emissiveIntensity = 1 + 0.4 * Math.sin(t * 6) + 4 * fireUp;
  beam.intensity = 4 + 36 * fireUp;
  for (const s of smoke) {
    const u = s.userData, age = (t * 0.28 + u.phase) % 1;
    s.position.set(CRATE.x + u.dx * age * 2 - age * age * 2.2, 0.9 + age * (1.6 + 4.6 * fireUp), CRATE.z + u.dz * age * 2 + age * 0.8);
    s.scale.setScalar(0.3 + age * (0.6 + 3 * fireUp));
    s.material.opacity = Math.sin(Math.PI * Math.min(1, age * 1.1)) * 0.85 * (0.12 + 0.88 * fireUp);
  }
  const p = sea.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.12 * Math.sin(p.getX(i) * 0.35 + t * 1.4) * Math.cos(p.getY(i) * 0.27 + t));
  p.needsUpdate = true;
  // the drop plane flying over
  const jt = (now - jetAt) / 2600; jet.visible = jetAt > 0 && jt < 1;
  if (jet.visible) jet.position.set(-45 + jt * 90, 26, me.model.position.z + 5);
  // the boss
  if (bossModel) bossModel.model.visible = false;
  bossEyes.forEach(e => { e.visible = false; });
  if (boss) {
    const m = bossModel.model, rise = bossRise();
    m.visible = true; m.position.set(-1, -19 + 17 * rise + Math.sin(t * 1.3) * 0.3, 31); m.rotation.y = Math.PI; animate(bossModel, 'idle'); bossModel.mixer.update(1 / 60);
    bossEyes.forEach((e, i) => { e.visible = rise > 0.6; e.position.set(-1 + (i ? 0.72 : -0.72), m.position.y + 16.2, 29.2); });
    if (isHost && now > nextStomp && rise >= 1) {
      nextStomp = now + 2600;
      const targets = [me.model.position, ...[...others.values()].map(o => o.actor.model.position)];
      const q = targets[Math.floor(Math.random() * targets.length)];
      runFx('stomp', q.x, q.z); link?.send({ type: 'fx', kind: 'stomp', x: q.x, z: q.z });
    }
  }
  for (let i = stomps.length - 1; i >= 0; i--) if (now >= stomps[i].at) { const s = stomps[i]; stomps.splice(i, 1); explosion(s.x, s.z, 1.2); boom(); hurtNear(s.x, s.z, 2.6, 25); }
}

let last = performance.now(), myAnim = 'idle';
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000); last = now;
  const dt = real * (now < slowUntil ? 0.3 : 1);
  myAnim = move(dt, now);
  const p = me.model.position;
  me.model.rotation.set(downUntil && kind === 'soldier' ? -1.35 : 0, yaw, 0);
  animate(me, myAnim); me.mixer.update(dt);
  myChute.visible = chute; myChute.position.set(p.x, p.y + 3.6, p.z);
  holdGun(me, myGun, armed && !ride, yaw);
  for (const o of others.values()) {
    const m = o.actor.model; m.position.lerp(o.target, 1 - Math.exp(-12 * dt));
    m.rotation.set(o.down && o.kind === 'soldier' ? -1.35 : 0, o.yaw, 0);
    animate(o.actor, o.anim); o.actor.mixer.update(dt);
    o.chuteMesh.visible = o.chute; o.chuteMesh.position.set(m.position.x, m.position.y + 3.6, m.position.z);
    holdGun(o.actor, o.gunMesh, o.gun, o.yaw);
    if (o.jet && Math.random() < 0.6) puff(m.position.clone().add(v(0, 0.8, 0.3)), 0x59c8ff, 0.6, 0.3, -5);
  }
  if (!ride) placeCar(now);
  if (playing) moveCamera(dt, now); else { camera.position.set(0, 1.8, -4.6); camera.lookAt(0, 1, 0); }
  effects(now); updateEffects(dt);
  renderer.render(scene, camera); ui.drawImage(renderer.domElement, 0, 0, W, H);
  overlay(now);
  flash = Math.max(0, flash - real * 1.5);
}
function overlay(now) {
  const said = id => (speech.get(id)?.until > now ? speech.get(id).text : '');
  if (boss) { ui.save(); ui.globalCompositeOperation = 'multiply'; ui.globalAlpha = 0.45 * bossRise(); ui.fillStyle = '#8a1a10'; ui.fillRect(0, 0, W, H); ui.restore(); }
  if (flash > 0) { ui.fillStyle = `rgba(255,120,60,${Math.min(0.45, flash)})`; ui.fillRect(0, 0, W, H); }
  if (!playing) { text('CASTLOCK WORLD', W / 2, 640, 70, '#ffc61a'); return; }
  tag(me, myName, said('me'), hp); others.forEach((o, id) => tag(o.actor, o.name, said(id), o.hp));
  if (boss) { bar(W / 2 - 260, 62, 520, 20, boss.hp / 100, '#e11d3a'); text('THE DEEP ONE', W / 2, 100, 24, '#ff8a70'); }
  if (hp < 100 || armed) { bar(30, H - 100, 260, 20, hp / 100, hp > 40 ? '#35d07f' : '#ff4a3a'); text(armed ? 'ARMED' : 'HEALTH', 160, H - 114, 18); }
  if (downUntil) text('KNOCKED DOWN', W / 2, H / 2, 70, '#ff5a3c');
  if (now < slowUntil) text('SLOW MOTION', W / 2, H - 80, 30, '#7fd4ff');
  const b = (now - bannerState.at) / 1000; text(bannerState.text, W / 2, 200, 70, '#ff6a4a', clamp(Math.min(b * 3, 2.5 - b), 0, 1));
  if (titleAt) { const age = (now - titleAt) / 1000; text(title.toUpperCase(), W / 2, 150, 58, '#fff', clamp(Math.min(age * 2, 3.5 - age), 0, 1)); }
  if (recorder) {                                       // letterbox is part of the saved movie
    ui.fillStyle = '#000'; ui.fillRect(0, 0, W, 50); ui.fillRect(0, H - 50, W, 50);
    if (now - recordedAt > 180000) recorder.stop();      // keep files a sensible size
  }
}
function sendCar(driven) { link?.send({ type: 'car', x: carState.x, y: carState.y, z: carState.z, yaw: carState.yaw, roll: carState.roll, pitch: carState.pitch, driven }); }
// a timer, not the drawing loop: a player whose tab is in the background must stay visible to friends
let beat = 0;
setInterval(() => {
  if (!link) return;
  const p = me.model.position;
  link.send({ type: 'state', name: myName, outfit, kind, x: p.x, y: p.y, z: p.z, yaw, anim: myAnim, chute, jet: held.has('j') && !ride, gun: armed && !ride, down: downUntil > 0, hp });
  if (ride === 'drive') sendCar(true);
  if (isHost && ++beat % 8 === 0 && boss) link.send({ type: 'boss', on: true, hp: boss.hp, age: (performance.now() - boss.born) / 1000 });
}, 66);
renderer.setAnimationLoop(frame);
for (const name of Object.keys(OUTFITS)) $('outfit').add(new Option(name, name, false, name === outfit));
$('character').value = kind; $('character').options[0].disabled = !HAS_SOLDIER; showMoves();
window.castlock = {
  get players() { return [...others.values()].map(o => ({ name: o.name, x: +o.target.x.toFixed(2), y: +o.target.y.toFixed(2), z: +o.target.z.toFixed(2), hp: o.hp, gun: o.gun })); },
  get me() { const p = me.model.position; return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), hp, ride, armed, chute }; },
  get car() { return Object.fromEntries(['x', 'y', 'z', 'yaw', 'roll', 'speed'].map(k => [k, +carState[k].toFixed(2)])); },
  get boss() { return boss && { hp: boss.hp }; },
  get crateOpen() { return !!crateOpen; },
};
console.log('CASTLOCK ready');
