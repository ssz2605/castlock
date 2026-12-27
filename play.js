import { W, H, v, view, ui, renderer, scene, camera, CRATE, lid, glowMat, beam, smoke, sea } from './world.js';
import { makeActor, animate, OUTFITS, HAS_SOLDIER } from './actors.js';
import { connect } from './net.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- me ----------
let kind = HAS_SOLDIER ? 'soldier' : 'hooded', outfit = 'gold', me = makeActor(outfit, kind), myName = 'Player', link = null, playing = false;
let yaw = Math.PI, action = null, actionUntil = 0, crateOpen = 0, title = 'The Last Supply Drop', titleAt = 0;
const others = new Map(), speech = new Map();
me.model.rotation.y = yaw;

const soldierLacks = ['jump', 'cheer', 'fight', 'sit', 'fall'];
function showMoves() { document.querySelectorAll('[data-act]').forEach(b => { b.hidden = kind === 'soldier' && soldierLacks.includes(b.dataset.act); }); }
$('outfit').onchange = $('character').onchange = () => {
  scene.remove(me.model); const p = me.model.position.clone();
  outfit = $('outfit').value; kind = $('character').value; showMoves(); me = makeActor(outfit, kind); me.model.position.copy(p); me.model.rotation.y = yaw;
};

function onMessage(m) {
  if (m.type === 'state') {
    let o = others.get(m.id);
    if (!o || o.outfit !== m.outfit || o.kind !== m.kind) {
      if (!o && others.size >= 5) return;
      if (o) scene.remove(o.actor.model);
      o = { actor: makeActor(m.outfit, m.kind), outfit: m.outfit, kind: m.kind, target: v(m.x, 0, m.z) };
      o.actor.model.position.copy(o.target); others.set(m.id, o);
      if (link && $('hosting').value === 'yes') { link.send({ type: 'scene', title }); link.send({ type: 'crate', open: crateOpen > 0 }); }
    }
    o.name = m.name; o.target.set(m.x, 0, m.z); o.yaw = m.yaw; o.anim = m.anim;
  } else if (m.type === 'left') { const o = others.get(m.id); if (o) scene.remove(o.actor.model); others.delete(m.id); speech.delete(m.id); }
  else if (m.type === 'say') speech.set(m.id, { text: m.text, until: performance.now() + 4000 });
  else if (m.type === 'crate') setCrate(m.open);
  else if (m.type === 'scene' && m.title !== title) setScene(m.title);
}
function setScene(t) { title = t; titleAt = performance.now(); }
function setCrate(open) { if (open && !crateOpen) { crateOpen = performance.now(); boom(); } if (!open) crateOpen = 0; }

function enter(mode) {
  myName = $('name').value.trim().slice(0, 12) || 'Player';
  const code = mode === 'join' ? $('code').value.trim().toUpperCase() : Math.random().toString(36).slice(2, 8).toUpperCase();
  if (mode === 'join' && !/^[A-Z0-9]{6}$/.test(code)) { $('status').textContent = 'Enter the 6-character room code.'; return; }
  playing = true; $('lobby').hidden = true; $('game').hidden = false; $('hosting').value = mode === 'host' ? 'yes' : 'no';
  $('scene').disabled = mode === 'join';
  me.model.position.set(Math.random() * 3 - 1.5, 0, Math.random() * 1.5 - 1);
  startAudio(); setScene(title);
  if (mode === 'solo') { $('room').textContent = 'Solo'; $('status').textContent = ''; return; }
  $('room').textContent = 'Room ' + code;
  if (typeof Peer === 'undefined') { $('status').textContent = 'Could not load the connection library. You can still play alone.'; return; }
  link = connect({ code, hosting: mode === 'host', onMessage, onStatus: s => { $('status').textContent = s; } });
}
for (const mode of ['host', 'join', 'solo']) $(mode).onclick = () => enter(mode);
$('scene').onchange = () => { setScene($('scene').value); link?.send({ type: 'scene', title }); };

// ---------- controls ----------
const held = new Set();
const typing = () => /INPUT|SELECT/.test(document.activeElement?.tagName);
function act(move) {
  if (!playing) return;
  if (kind === 'soldier' && soldierLacks.includes(move)) return;
  if (move === 'open') {
    if (me.model.position.distanceTo(CRATE) > 2.4) { $('status').textContent = 'Walk closer to the crate to open it.'; return; }
    const open = !crateOpen; setCrate(open); link?.send({ type: 'crate', open });
  }
  action = move; actionUntil = move === 'sit' || move === 'fall' ? Infinity : performance.now() + 1600;
  if (move === 'cheer') [392, 494, 587, 784].forEach((f, i) => tone(0.5, f, f, 0.2, 'triangle', i * 0.1));
  if (move === 'fight') tone(0.35, 170, 50, 0.7, 'sine', 0.3);
}
addEventListener('keydown', e => {
  if (!playing || typing()) return;
  const k = e.key.toLowerCase(), moves = { e: 'open', f: 'fight', c: 'cheer', x: 'sit', z: 'fall', ' ': 'jump' };
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
  held.add(k);
  if (moves[k] && !e.repeat) act(moves[k]);
  if (k >= '1' && k <= '4') $('camera').value = k;
  if (k === 't') { e.preventDefault(); $('say').focus(); }
});
addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
addEventListener('blur', () => held.clear());
document.querySelectorAll('[data-act]').forEach(b => { b.onclick = () => { b.blur(); act(b.dataset.act); }; });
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
let ac, out, tape, recorder = null, recordedAt = 0;
function startAudio() {
  ac = new AudioContext(); out = ac.createDynamicsCompressor(); tape = ac.createMediaStreamDestination();
  out.connect(ac.destination); out.connect(tape);
  for (const f of [55, 82.4, 110.3]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.value = 0.025; o.connect(g).connect(out); o.start(); }
}
function tone(dur, from, to, vol, type = 'sine', delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
function boom() { tone(2.2, 120, 30, 0.9); tone(1.5, 300, 60, 0.3, 'sawtooth'); }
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

// ---------- drawing ----------
function text(s, x, y, size, colour = '#fff', alpha = 1) {
  if (alpha <= 0) return;
  ui.save(); ui.globalAlpha = alpha; ui.fillStyle = colour; ui.textAlign = 'center'; ui.textBaseline = 'middle';
  ui.font = `${size}px Impact, 'Bahnschrift', sans-serif`; ui.shadowColor = 'rgba(0,0,0,.85)'; ui.shadowBlur = 10;
  ui.fillText(s, x, y, W - 60); ui.restore();
}
function tag(actor, name, said) {
  const p = actor.model.position.clone().setY(2.3).project(camera);
  if (p.z > 1) return;
  const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H;
  text(name, x, y, 20, '#ffd34d');
  if (said) text(said, x, y - 34, 26);
}
const cam = v(0, 2.5, -6), look = v(0, 1, 0);
function moveCamera(dt) {
  const p = me.model.position, mode = $('camera').value;
  const everyone = [p, ...[...others.values()].map(o => o.actor.model.position)];
  const mid = everyone.reduce((s, q) => s.add(q), v(0, 0, 0)).divideScalar(everyone.length);
  const spread = Math.max(0, ...everyone.map(q => q.distanceTo(mid)));
  const shots = {
    1: [v(p.x, 2.8, p.z - 5), v(p.x, 1, p.z)],                                      // follow
    2: [v(mid.x + 2, 4 + spread * 0.5, mid.z - 8 - spread), v(mid.x, 0.8, mid.z)],   // wide: everyone
    3: [v(p.x + 0.6, 1.5, p.z - 2.4), v(p.x, 1.25, p.z)],                            // close-up
    4: [v(p.x - 2.6, 0.45, p.z - 2.6), v(p.x, 1.4, p.z)],                            // low hero shot
  };
  const [eye, aim] = shots[mode], k = 1 - Math.exp(-4 * dt);
  cam.lerp(eye, k); look.lerp(aim, k); camera.position.copy(cam);
  if (crateOpen) { const s = Math.max(0, 1 - (performance.now() - crateOpen) / 1000) * 0.12; camera.position.x += Math.sin(performance.now() * 0.06) * s; camera.position.y += Math.sin(performance.now() * 0.047) * s; }
  camera.lookAt(look);
}
function effects(now) {
  const t = now / 1000, fire = crateOpen ? clamp((now - crateOpen) / 500, 0, 1) : 0;
  lid.rotation.z = 0.6 * fire; lid.position.y = 0.87 + 0.25 * fire;
  glowMat.emissiveIntensity = 1 + 0.4 * Math.sin(t * 6) + 4 * fire;
  beam.intensity = 4 + 36 * fire;
  for (const s of smoke) {
    const u = s.userData, age = (t * 0.28 + u.phase) % 1;
    s.position.set(CRATE.x + u.dx * age * 2 - age * age * 2.2, 0.9 + age * (1.6 + 4.6 * fire), CRATE.z + u.dz * age * 2 + age * 0.8);
    s.scale.setScalar(0.3 + age * (0.6 + 3 * fire));
    s.material.opacity = Math.sin(Math.PI * Math.min(1, age * 1.1)) * 0.85 * (0.12 + 0.88 * fire);
  }
  const p = sea.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.12 * Math.sin(p.getX(i) * 0.35 + t * 1.4) * Math.cos(p.getY(i) * 0.27 + t));
  p.needsUpdate = true;
}
function move(dt, now) {
  const down = (...keys) => keys.some(k => held.has(k));
  const dx = (down('a', 'arrowleft') ? 1 : 0) - (down('d', 'arrowright') ? 1 : 0);   // camera looks towards +z
  const dz = (down('w', 'arrowup') ? 1 : 0) - (down('s', 'arrowdown') ? 1 : 0);
  let anim = 'idle';
  if (playing && (dx || dz)) {
    const running = held.has('shift'), speed = running ? 4.2 : 1.8, len = Math.hypot(dx, dz), p = me.model.position;
    p.x += dx / len * speed * dt; p.z += dz / len * speed * dt;
    const r = Math.hypot(p.x, p.z); if (r > 28) p.multiplyScalar(28 / r);
    yaw = Math.atan2(dx, dz); anim = running ? 'run' : 'walk'; action = null;
  } else if (action && now < actionUntil) anim = action;
  me.model.rotation.y = yaw; animate(me, anim); me.mixer.update(dt);
  return anim;
}

let last = performance.now(), myAnim = 'idle';
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  myAnim = move(dt, now);
  for (const o of others.values()) {
    const m = o.actor.model; m.position.lerp(o.target, 1 - Math.exp(-10 * dt)); m.rotation.y = o.yaw;
    animate(o.actor, o.anim); o.actor.mixer.update(dt);
  }
  if (playing) moveCamera(dt); else { camera.position.set(0, 1.8, -4.6); camera.lookAt(0, 1, 0); }
  effects(now);
  renderer.render(scene, camera); ui.drawImage(renderer.domElement, 0, 0, W, H);
  const said = id => (speech.get(id)?.until > now ? speech.get(id).text : '');
  if (playing) { tag(me, myName, said('me')); others.forEach((o, id) => tag(o.actor, o.name, said(id))); }
  else text('CASTLOCK WORLD', W / 2, 640, 70, '#ffc61a');
  if (playing && titleAt) { const age = (now - titleAt) / 1000; text(title.toUpperCase(), W / 2, 120, 58, '#fff', clamp(Math.min(age * 2, 3.5 - age), 0, 1)); }
  if (recorder) {                                       // letterbox is part of the saved movie
    ui.fillStyle = '#000'; ui.fillRect(0, 0, W, 50); ui.fillRect(0, H - 50, W, 50);
    if (now - recordedAt > 180000) recorder.stop();      // keep files a sensible size
  }
}
// a timer, not the drawing loop: a player whose tab is in the background must stay visible to friends
setInterval(() => {
  if (!link) return;
  const p = me.model.position;
  link.send({ type: 'state', name: myName, outfit, kind, x: p.x, z: p.z, yaw, anim: myAnim });
}, 66);
renderer.setAnimationLoop(frame);
for (const name of Object.keys(OUTFITS)) $('outfit').add(new Option(name, name, false, name === outfit));
$('character').value = kind; $('character').options[0].disabled = !HAS_SOLDIER; showMoves();
window.castlock = { get players() { return [...others.values()].map(o => ({ name: o.name, outfit: o.outfit, x: +o.target.x.toFixed(2), z: +o.target.z.toFixed(2) })); }, get crateOpen() { return !!crateOpen; } };
console.log('CASTLOCK ready');
