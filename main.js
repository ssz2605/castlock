import { THREE, W, H, v, view, ui, renderer, scene, camera, CRATE, lid, glowMat, beam, smoke, sea } from './world.js';
import { makeActor, animate } from './actors.js';
import { CAST, PLACES, ACTIONS, parseStory } from './story.js';

const $ = id => document.getElementById(id);
const clamp = x => Math.max(0, Math.min(1, x));
const ease = (t, a, b) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };

// ---------- cast ----------
const actors = ['green', 'blue', 'red'].map((outfit, i) => ({ name: CAST[i], ...makeActor(outfit) }));

const SPOTS = { center: v(0, 0, 0), crate: v(-1.7, 0, 2.1), car: v(2.4, 0, 2), tower: v(6.3, 0, 10.5), house: v(1.5, 0, 8.4), beach: v(-9, 0, -12) };
const spot = (place, i) => SPOTS[place].clone().add([v(0, 0, 0), v(1.25, 0, -.5), v(-1.25, 0, -.7)][i]);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
function reset() {
  actors.forEach((a, i) => { a.model.position.copy(spot('center', i)); a.model.rotation.y = Math.PI; a.mixer.stopAllAction(); a.current = null; animate(a, 'idle'); });
  opened = 0;
}
let opened = 0;

// ---------- story cards ----------
let cards = [];
const option = (value, label, chosen) => `<option value="${value}"${value === chosen ? ' selected' : ''}>${label}</option>`;
function showCards() {
  $('cards').replaceChildren(...cards.map((c, i) => {
    const row = document.createElement('li');
    row.innerHTML = `<select data-k="who">${[...CAST, 'Everyone'].map(n => option(n, n, c.who)).join('')}</select>
      <select data-k="action">${Object.entries(ACTIONS).map(([k, l]) => option(k, l, c.action)).join('')}</select>
      <select data-k="place">${PLACES.map(p => option(p, p, c.place)).join('')}</select>
      <input data-k="text" maxlength="80" placeholder="words on screen">
      <button type="button" data-m="-1" title="Move up">\u2191</button><button type="button" data-m="1" title="Move down">\u2193</button><button type="button" data-m="0" title="Delete">\u00d7</button>`;
    row.querySelector('input').value = c.text;
    const show = () => {
      row.querySelector('[data-k=place]').hidden = !['walk', 'run'].includes(c.action);
      row.querySelector('input').hidden = !['say', 'narrate'].includes(c.action);
    };
    show();
    row.addEventListener('input', e => { c[e.target.dataset.k] = e.target.value; show(); });
    row.addEventListener('click', e => {
      const m = e.target.dataset.m; if (m === undefined) return;
      if (m === '0') cards.splice(i, 1);
      else { const j = i + Number(m); if (j < 0 || j >= cards.length) return; [cards[i], cards[j]] = [cards[j], cards[i]]; }
      showCards();
    });
    return row;
  }));
}
$('write').onclick = () => { cards = parseStory($('story').value); showCards(); };
$('add').onclick = () => { if (cards.length < 24) cards.push({ who: 'Riya', action: 'walk', place: 'crate', text: '' }); showCards(); };
$('share').onclick = async () => {
  const data = { t: $('title').value, s: $('smoke').value, c: cards };
  location.hash = encodeURIComponent(JSON.stringify(data));
  try { await navigator.clipboard.writeText(location.href); $('status').textContent = 'Story link copied.'; }
  catch { $('status').textContent = 'Copy the link from the address bar.'; }
};
function loadShared() {
  try {
    const d = JSON.parse(decodeURIComponent(location.hash.slice(1)));
    cards = d.c.slice(0, 24).map(c => ({   // links come from strangers: accept known values only
      who: [...CAST, 'Everyone'].includes(c.who) ? c.who : 'Riya',
      action: Object.hasOwn(ACTIONS, c.action) ? c.action : 'narrate',
      place: PLACES.includes(c.place) ? c.place : 'center',
      text: String(c.text ?? '').slice(0, 80),
    }));
    $('title').value = String(d.t).slice(0, 22);
    if ([...$('smoke').options].some(o => o.value === d.s)) $('smoke').value = d.s;
    return true;
  } catch { return false; }
}

// ---------- timeline ----------
const INTRO = 2.8, OUTRO = 3.5;
function plan() {
  const where = actors.map((_, i) => spot('center', i));
  let t = INTRO;
  const beats = cards.map((c, n) => {
    const who = c.who === 'Everyone' ? [0, 1, 2] : [CAST.indexOf(c.who)];
    const moving = c.action === 'walk' || c.action === 'run';
    // whoever opens the crate has to be standing at it first
    const target = moving ? c.place : c.action === 'open' ? 'crate' : null;
    const from = who.map(i => where[i].clone());
    const to = who.map((i, k) => target ? spot(target, i) : from[k]);
    const far = Math.max(...from.map((p, k) => p.distanceTo(to[k])));
    const travel = far < .05 ? 0 : Math.min(6, far / (c.action === 'walk' ? 1.6 : 3.6));
    const stay = moving ? .4 : c.action === 'say' || c.action === 'narrate' ? 2.8 : 2.4;
    who.forEach((i, k) => { where[i] = to[k]; });
    const beat = { ...c, n, who, from, to, travel, start: t, length: travel + stay };
    t += beat.length;
    return beat;
  });
  return { beats, end: t + OUTRO };
}

// ---------- sound (synthesised, no files) ----------
let ac, out, noise;
function hiss(dur, freq, vol, type = 'lowpass', delay = 0) {
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.4, dur / 8)); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dur);
}
function tone(dur, from, to, vol, type = 'sine', delay = 0) {
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .03); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
function startSound(end) {
  ac = new AudioContext(); out = ac.createDynamicsCompressor(); out.connect(ac.destination);
  const tape = ac.createMediaStreamDestination(); out.connect(tape);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  hiss(end, 420, .2);
  for (const f of [55, 82.4, 110.3]) tone(end, f, f, .05, 'triangle');
  return tape.stream;
}
function cue(b) {
  for (let s = 0; s < b.travel - .2; s += b.action === 'walk' ? .5 : .3) hiss(.14, 900, .35, 'lowpass', s);
  const at = b.travel;
  if (b.action === 'open') { tone(2.4, 110, 30, .9, 'sine', at + .6); hiss(2, 1800, .6, 'lowpass', at + .6); }
  if (b.action === 'fight') { hiss(.25, 2500, .7, 'highpass', at + .4); tone(.4, 160, 50, .8, 'sine', at + .55); }
  if (b.action === 'cheer') [392, 494, 587, 784].forEach((f, i) => tone(.6, f, f, .2, 'triangle', at + i * .12));
  if (b.action === 'jump') tone(.45, 220, 620, .25, 'sine', at);
  if (b.action === 'fall') tone(1, 200, 40, .6, 'sine', at + .5);
  if (b.action === 'pick') tone(.3, 700, 1200, .2, 'sine', at + .7);
  if (b.action === 'say') for (let i = 0; i < 7; i++) tone(.08, 300 + (i % 3) * 70, 260, .12, 'square', at + i * .13);
}

// ---------- overlay ----------
function label(text, x, y, size, color, alpha, spacing = 0, align = 'center') {
  if (alpha <= 0) return;
  ui.save(); ui.globalAlpha = alpha; ui.fillStyle = color; ui.textAlign = align; ui.textBaseline = 'middle';
  ui.font = `${size}px Impact, 'Bahnschrift', sans-serif`; ui.letterSpacing = spacing + 'px';
  ui.shadowColor = 'rgba(0,0,0,.8)'; ui.shadowBlur = 14; ui.fillText(text, x, y, W - 80); ui.restore();
}
function panel(x, y, w, h, color, alpha) { ui.save(); ui.globalAlpha = alpha; ui.fillStyle = color; ui.fillRect(x, y, w, h); ui.restore(); }
const title = () => $('title').value.trim().toUpperCase() || 'MY STORY';
function lobbyOverlay(alpha) {
  panel(30, 28, 320, 66, '#000', .45 * alpha);
  label('CASTLOCK', 52, 52, 30, '#ffd34d', alpha, 5, 'left');
  label(CAST.join('  \u00b7  ').toUpperCase(), 52, 78, 15, '#fff', alpha, 3, 'left');
  label(title(), W / 2, 640, 56, '#fff', alpha, 10);
}

// ---------- camera and playback ----------
const eye = v(0, 0, 0), aim = v(0, 0, 0);
function lobbyCamera(t) { camera.position.set(.3 - .08 * t, 1.6, -5.2 + .12 * t); camera.lookAt(0, .95, 0); }
function direct(b, t) {
  const points = b.who.map(i => actors[i].model.position);
  const focus = points.reduce((sum, p) => sum.add(p), v(0, 0, 0)).divideScalar(points.length);
  const wide = b.who.length > 1 ? 1.6 : 0, k = clamp((t - b.start) / b.length);
  // four angles, taken in turn, all from the near side so faces and the set stay visible
  const angle = [[2.6, 1.6, -3.6], [-3, 1.3, -3], [.4, 2.8, -5], [-1.4, 1.1, -3.4]][b.n % 4];
  eye.set(focus.x + angle[0] * (1 + wide * .3), angle[1] + wide * .4, focus.z + (angle[2] - wide) * (1 - .15 * k));
  aim.set(focus.x, .95, focus.z);
  if (b.action === 'open') { aim.lerp(CRATE, .5); aim.y = 1.1; }
  camera.position.copy(eye); camera.lookAt(aim);
}
function effects(t) {
  const fire = opened ? ease(t, opened, opened + .5) : 0;
  lid.rotation.z = .6 * fire; lid.position.y = .87 + .25 * fire;
  glowMat.emissiveIntensity = 1 + .4 * Math.sin(t * 6) + 4 * fire;
  beam.intensity = 4 + 36 * fire; beam.color.set($('smoke').value);
  for (const s of smoke) {
    const u = s.userData, age = (t * .28 + u.phase) % 1;
    s.material.color.set($('smoke').value);
    s.position.set(CRATE.x + u.dx * age * 2 - age * age * 2.2, .9 + age * (1.6 + 4.6 * fire), CRATE.z + u.dz * age * 2 + age * .8);
    s.scale.setScalar(.3 + age * (.6 + 3 * fire));
    s.material.opacity = Math.sin(Math.PI * Math.min(1, age * 1.1)) * .85 * (.12 + .88 * fire);
  }
  const p = sea.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, .12 * Math.sin(p.getX(i) * .35 + t * 1.4) * Math.cos(p.getY(i) * .27 + t));
  p.needsUpdate = true;
}

let movie = null;
function step(t, dt) {
  const { beats, end } = movie.plan;
  const b = beats.findLast(x => t >= x.start);
  if (b && t < end - OUTRO) {
    const into = t - b.start, going = into < b.travel;
    if (movie.beat !== b) { movie.beat = b; cue(b); }
    b.who.forEach((i, k) => {
      const a = actors[i], m = a.model;
      if (going) {
        m.position.lerpVectors(b.from[k], b.to[k], into / b.travel); m.rotation.y = yawTo(b.from[k], b.to[k]);
        animate(a, b.action === 'walk' ? 'walk' : 'run');
      } else {
        m.position.copy(b.to[k]);
        m.rotation.y = b.action === 'open' ? yawTo(m.position, CRATE) : Math.PI;
        animate(a, ['walk', 'run', 'narrate'].includes(b.action) ? 'idle' : b.action);
      }
    });
    // people who have finished an action go back to standing, unless they sat or fell
    actors.forEach((a, i) => { if (!b.who.includes(i) && a.current !== a.acts.sit && a.current !== a.acts.fall) animate(a, 'idle'); });
    if (b.action === 'open' && !going && !opened) opened = t + .6;
    direct(b, t);
  } else if (!b) lobbyCamera(t);
  actors.forEach(a => a.mixer.update(dt));
  effects(t);
  renderer.render(scene, camera); ui.drawImage(renderer.domElement, 0, 0, W, H);

  const bar = 56 * ease(t, INTRO - .8, INTRO);
  lobbyOverlay(1 - ease(t, INTRO - .8, INTRO - .2));
  panel(0, 0, W, bar, '#000', 1); panel(0, H - bar, W, bar, '#000', 1);
  if (b && t < end - OUTRO && ['say', 'narrate'].includes(b.action) && b.text) {
    const a = ease(t, b.start, b.start + .3);
    if (b.action === 'say') label((b.who.length > 1 ? 'ALL' : CAST[b.who[0]].toUpperCase()) + ':', W / 2, 565, 24, '#ffd34d', a, 4);
    label(b.text, W / 2, 615, 40, '#fff', a, 2);
  }
  const card = ease(t, end - OUTRO, end - OUTRO + .8);
  panel(0, 0, W, H, '#05060a', .7 * card);
  label(title(), W / 2, 335, 90, '#ffc61a', card, 10);
  label('MADE WITH CASTLOCK', W / 2, 425, 24, '#fff', card, 7);
  panel(0, 0, W, H, '#000', ease(t, end - .7, end));
}

function play() {
  if (movie) return;
  if (!cards.length) { cards = parseStory($('story').value); showCards(); }
  if (!cards.length) { $('status').textContent = 'Write a story or add a scene first.'; return; }
  reset();
  const p = plan(), stream = view.captureStream(30);
  startSound(p.end).getAudioTracks().forEach(tr => stream.addTrack(tr));
  const type = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10e6 }), chunks = [];
  recorder.ondataavailable = e => chunks.push(e.data);
  recorder.onstop = () => {
    const save = $('save');
    URL.revokeObjectURL(save.href);
    save.href = URL.createObjectURL(new Blob(chunks, { type }));
    save.download = 'castlock.' + (type.includes('mp4') ? 'mp4' : 'webm');
    save.hidden = false; ac.close(); movie = null; $('make').disabled = false; $('status').textContent = 'Your movie is ready.';
  };
  $('save').hidden = true; $('make').disabled = true; $('status').textContent = `Recording ${Math.round(p.end)} seconds. Keep this tab visible.`;
  view.scrollIntoView({ behavior: 'smooth', block: 'center' });
  recorder.start(); movie = { plan: p, recorder, began: performance.now(), last: 0, beat: null };
}
$('make').onclick = play;

let idle = 0;
renderer.setAnimationLoop(now => {
  if (movie) {
    const t = Math.min((now - movie.began) / 1000, movie.plan.end);
    step(t, Math.min(.1, t - movie.last)); movie.last = t;
    if (t >= movie.plan.end && movie.recorder.state === 'recording') movie.recorder.stop();
    return;
  }
  const dt = Math.min(.1, (now - idle) / 1000); idle = now;
  if (!$('save').hidden) return;
  lobbyCamera(0); actors.forEach(a => a.mixer.update(dt)); effects(now / 1000);
  renderer.render(scene, camera); ui.drawImage(renderer.domElement, 0, 0, W, H); lobbyOverlay(1);
});

reset();
if (!loadShared()) cards = parseStory($('story').value);
showCards();
console.log('CASTLOCK ready');
