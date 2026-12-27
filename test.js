import assert from 'node:assert/strict';
import { parseStory } from './story.js';
const short = s => parseStory(s).map(c => `${c.who}:${c.action}:${c.place}`);

assert.deepEqual(short('Riya walks to the crate. She opens it. Aman runs to the car.'),
  ['Riya:walk:crate', 'Riya:open:crate', 'Aman:run:car']);
assert.deepEqual(short('Neha beach par jaati hai phir sab naachte hain'), ['Neha:walk:beach', 'Everyone:cheer:center']);
assert.equal(parseStory('Aman says "Run. Now!"')[0].text, 'Run. Now!');
assert.equal(parseStory('One stormy morning')[0].action, 'narrate');
assert.deepEqual(parseStory('   '), []);
console.log('parser tests passed');
