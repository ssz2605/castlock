// Peer-to-peer rooms. The host relays messages between guests. Everything received is checked,
// because anyone who has a room code can send data.
import { OUTFITS, CLIPS, KINDS } from './actors.js';

export const MAX_PLAYERS = 6;
const PREFIX = 'castlock-room-';
const num = (x, limit) => (Number.isFinite(x) ? Math.max(-limit, Math.min(limit, x)) : 0);
const str = (x, n) => String(x ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);

export function clean(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const id = str(msg.id, 80);
  if (msg.type === 'state') return { type: 'state', id, name: str(msg.name, 12) || 'Player', outfit: Object.hasOwn(OUTFITS, msg.outfit) ? msg.outfit : 'green', kind: KINDS.includes(msg.kind) ? msg.kind : 'hooded',
    x: num(msg.x, 30), z: num(msg.z, 30), yaw: num(msg.yaw, 100), anim: Object.hasOwn(CLIPS, msg.anim) ? msg.anim : 'idle' };
  if (msg.type === 'say') return { type: 'say', id, text: str(msg.text, 80) };
  if (msg.type === 'crate') return { type: 'crate', id, open: msg.open === true };
  if (msg.type === 'scene') return { type: 'scene', id, title: str(msg.title, 40) };
  if (msg.type === 'left') return { type: 'left', id };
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
        if (msg.type === 'scene' || msg.type === 'left') return;   // host only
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
  return { send: msg => relay({ ...msg, id: peer.id }) };
}
