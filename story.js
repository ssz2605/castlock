// Turns plain sentences (English or Hinglish) into scene cards. No AI, no network.
export const CAST = ['Riya', 'Aman', 'Neha'];
export const PLACES = ['center', 'crate', 'car', 'tower', 'house', 'beach'];
export const ACTIONS = {
  walk: 'walks to', run: 'runs to', open: 'opens the crate', pick: 'picks something up', cheer: 'cheers',
  fight: 'attacks', jump: 'jumps', sit: 'sits down', fall: 'falls', say: 'says', narrate: 'narration',
};

const PLACE_WORDS = {
  crate: /\b(crate|box|drop|loot|dabba|peti)\b/i, car: /\b(car|gaadi|gadi|vehicle|jeep)\b/i,
  tower: /\b(tower|antenna|minar)\b/i, house: /\b(house|building|bunker|home|base|ghar)\b/i,
  beach: /\b(beach|sea|ocean|water|shore|samundar|kinare)\b/i, center: /\b(middle|cent(er|re)|back|beech)\b/i,
};
// order matters: the first match wins
const ACTION_WORDS = [
  ['open', /\b(open(s|ed|ing)?|unlock\w*|khol\w*)\b/i],
  ['pick', /\b(pick\w*|grab\w*|take[sn]?|took|collect\w*|utha\w*)\b/i],
  ['fight', /\b(fight\w*|attack\w*|hit[s]?|punch\w*|stab\w*|shoot\w*|lad(ta|ti|te|a|i|o)?|maar\w*)\b/i],
  ['cheer', /\b(cheer\w*|celebrat\w*|danc\w*|win[s]?|won|happy|naach\w*|jeet\w*|khush)\b/i],
  ['jump', /\b(jump\w*|kood\w*)\b/i],
  ['sit', /\b(sit[s]?|sitting|sat|rest\w*|baith\w*)\b/i],
  ['fall', /\b(fall\w*|fell|die[sd]?|faint\w*|collapse\w*|gir(ta|ti|te|a|i)?|mar (gaya|gayi))\b/i],
  ['run', /\b(run[s]?|running|ran|rush\w*|sprint\w*|escape\w*|bhaag\w*|bhag\w*|daud\w*)\b/i],
  ['walk', /\b(walk\w*|go(es|ing)?|went|come[s]?|came|arrive\w*|reach\w*|move\w*|head[s]?|return\w*|chal\w*|ja(ta|ti|te)|aa?(ta|ti|te|ya|yi)|pahunch\w*)\b/i],
];

export function parseStory(text) {
  const cards = [];
  let who = 'Riya';
  // keep quoted speech whole, then split on sentence ends and "then / phir"
  const quotes = [];
  const masked = text.replace(/["\u201c]([^"\u201d]*)["\u201d]/g, (_, q) => `\u00a7${quotes.push(q) - 1}\u00a7`);
  for (const raw of masked.split(/[.!?;\n]+|\bthen\b|\bphir\b|\baur fir\b|\b(?:and|aur)\b(?=\s+(?:says|kehta|kehti|bolta|bolti)\b)/i)) {
    const line = raw.trim();
    if (!line) continue;
    const named = CAST.filter(n => new RegExp(`\\b${n}\\b`, 'i').test(line));
    if (/\b(everyone|everybody|they|all|sab|teeno)\b/i.test(line)) who = 'Everyone';
    else if (named.length > 1) who = 'Everyone';
    else if (named.length === 1) who = named[0];
    const quote = line.match(/\u00a7(\d+)\u00a7/);
    if (quote) { cards.push({ who, action: 'say', place: 'center', text: quotes[+quote[1]].slice(0, 80) }); continue; }
    const place = PLACES.find(p => PLACE_WORDS[p].test(line));
    const hit = ACTION_WORDS.find(([, re]) => re.test(line));
    let action = hit?.[0];
    if (!action && place && named.length) action = 'walk';
    if (!action) { cards.push({ who, action: 'narrate', place: 'center', text: line.slice(0, 80) }); continue; }
    cards.push({ who, action, place: place || (action === 'open' ? 'crate' : 'center'), text: '' });
  }
  return cards.slice(0, 24);
}
