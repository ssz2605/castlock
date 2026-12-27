// Peer-to-peer rooms. The host relays messages between guests. Everything received is checked,
// because anyone who has a room code can send data.
import { OUTFITS, CLIPS, KINDS } from './actors.js';

export const MAX_PLAYERS = 6;
const PREFIX = 'castlock-room-';
const num = (x, limit) => (Number.isFinite(x) ? Math.max(-limit, Math.min(limit, x)) : 0);
const str = (x, n) => String(x ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
const HOST_ONLY = ['scene', 'left', 'boss', 'fx'];

export function clean(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const id = str(msg.id, 80), type = msg.type;
  if (type === 'state') return { type, id, name: str(msg.name, 12) || 'Player', outfit: Object.hasOwn(OUTFITS, msg.outfit) ? msg.outfit : 'green', kind: KINDS.includes(msg.kind) ? msg.kind : 'hooded',
    x: num(msg.x, 32), y: num(msg.y, 40), z: num(msg.z, 32), yaw: num(msg.yaw, 1000), anim: Object.hasOwn(CLIPS, msg.anim) ? msg.anim : 'idle',
    chute: msg.chute === true, jet: msg.jet === true, gun: msg.gun === true, down: msg.down === true, hp: num(msg.hp, 100) };
  if (type === 'car') return { type, id, x: num(msg.x, 32), y: num(msg.y, 20), z: num(msg.z, 32), yaw: num(msg.yaw, 1000), roll: num(msg.roll, 10), pitch: num(msg.pitch, 2), driven: msg.driven === true };
  if (type === 'shot') return { type, id, target: str(msg.target, 80), x: num(msg.x, 60), y: num(msg.y, 40), z: num(msg.z, 60) };
  if (type === 'boss') return { type, id, on: msg.on === true, hp: num(msg.hp, 100), age: num(msg.age, 36000) };
  if (type === 'fx') return { type, id, kind: ['blast', 'stomp', 'slow'].includes(msg.kind) ? msg.kind : 'blast', x: num(msg.x, 32), z: num(msg.z, 32) };
  if (type === 'say') return { type, id, text: str(msg.text, 80) };
  if (type === 'crate') return { type, id, open: msg.open === true };
  if (type === 'scene') return { type, id, title: str(msg.title, 40) };
  if (type === 'left') return { type, id };
  return null;
}

export function connect({ code, hosting, onMessage, onStatus }) {
  const peer = hosting ? new Peer(PREFIX + code) : new Peer();
  const links = new Map();
  const relay = (msg, except) => links.forEach((c, id) => { if (id !== except && c.open) c.send(msg); });
  function wire(c) {
    c.on('open', () => { links.set(c.peer, c); onStatus(hosting ? `${links.size + 1} in the room` : 'Connected'); });
    c.on('data', raw => {
      const msg = clean(raw);
      if (!msg) return;
      if (hosting) {
        msg.id = c.peer;                                   // guests cannot pose as each other
        if (HOST_ONLY.includes(msg.type)) return;
        relay(msg, c.peer);
      }
      onMessage(msg);
    });
    c.on('close', () => {
      links.delete(c.peer);
      if (hosting) { relay({ type: 'left', id: c.peer }); onMessage({ type: 'left', id: c.peer }); onStatus(`${links.size + 1} in the room`); }
      else onStatus('The host left the room.');
    });
  }
  peer.on('open', () => {
    if (hosting) onStatus('Room ready. Share the code.');
    else { onStatus('Joining...'); wire(peer.connect(PREFIX + code, { reliable: true })); }
  });
  peer.on('connection', c => { if (!hosting || links.size >= MAX_PLAYERS - 1) c.on('open', () => c.close()); else wire(c); });
  peer.on('error', e => onStatus(e.type === 'peer-unavailable' ? 'No room with that code.' : `Connection problem (${e.type}). You can still play alone.`));
  return { send: msg => relay({ ...msg, id: peer.id }), get id() { return peer.id; } };
}
