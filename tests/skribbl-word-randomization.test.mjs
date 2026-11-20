import assert from 'node:assert';
import defaultWords from '../server/games/skribbl/drawWords.json' with { type: 'json' };
import { generateWordChoices, startDrawingTurn, resetDrawRoomToLobby } from '../server/games/skribbl/skribblState.js';

console.log('--- Starting Skribbl Word Randomization Tests ---');

// 1. Verify word dataset integrity
console.log(`Checking drawWords.json dataset size (${defaultWords.length} words)...`);
assert(defaultWords.length >= 1400, `Word pool should contain >= 1400 words, got ${defaultWords.length}`);
const lowerWords = defaultWords.map(w => w.toLowerCase().trim());
const uniqueWords = new Set(lowerWords);
assert.strictEqual(lowerWords.length, uniqueWords.size, 'All words in drawWords.json must be unique');
for (const word of defaultWords) {
  assert(typeof word === 'string' && word.length > 0, `Word "${word}" must be a non-empty string`);
  assert(!word.includes('\n') && !word.includes('\r'), `Word "${word}" must not contain newlines`);
}
console.log('✓ drawWords.json dataset is valid, non-empty, and deduplicated.');

// 2. Verify basic choice generation
const mockRoom = {
  id: 'TEST01',
  players: [{ id: 'p1', name: 'Alice' }, { id: 'p2', name: 'Bob' }],
  configuration: { wordCount: 3 },
  usedWords: [],
  recentWords: [],
  offeredWords: []
};

const choices = generateWordChoices(mockRoom);
assert.strictEqual(choices.length, 3, 'Should return exactly 3 choices');
assert.strictEqual(new Set(choices).size, 3, 'All 3 choices must be distinct');
console.log('✓ generateWordChoices generates distinct choices.');

// 3. Verify turn-by-turn non-repeat & offeredWords cooldown
const turn1Choices = generateWordChoices(mockRoom);
// Simulate drawer choosing choice[0]
startDrawingTurn(mockRoom, turn1Choices[0]);
assert(mockRoom.usedWords.includes(turn1Choices[0].toLowerCase()), 'Chosen word must be in usedWords');
assert(mockRoom.recentWords.includes(turn1Choices[0].toLowerCase()), 'Chosen word must be in recentWords');

const turn2Choices = generateWordChoices(mockRoom);
assert(!turn2Choices.includes(turn1Choices[0]), 'Chosen word from turn 1 must not appear in turn 2 choices');

// The unchosen words from turn 1 should be in offeredWords cooldown and not immediately re-appear
for (let i = 1; i < turn1Choices.length; i++) {
  assert(!turn2Choices.includes(turn1Choices[i]), `Unchosen word "${turn1Choices[i]}" from turn 1 should be on cooldown in turn 2`);
}
console.log('✓ Chosen word and unchosen turn 1 words are excluded from turn 2 choices via cooldown.');

// 4. Verify consecutive games non-repeat via recentWords
const roomMultiGame = {
  id: 'TEST02',
  players: [{ id: 'p1', name: 'Alice' }, { id: 'p2', name: 'Bob' }],
  configuration: { wordCount: 3 },
  usedWords: [],
  recentWords: [],
  offeredWords: []
};

const game1Words = [];
for (let turn = 0; turn < 10; turn++) {
  const c = generateWordChoices(roomMultiGame);
  startDrawingTurn(roomMultiGame, c[0]);
  game1Words.push(c[0].toLowerCase());
}
assert.strictEqual(game1Words.length, 10);
assert.strictEqual(new Set(game1Words).size, 10, 'All 10 turns in Game 1 must have unique drawn words');

// Reset to lobby for Game 2
resetDrawRoomToLobby(roomMultiGame);
assert.strictEqual(roomMultiGame.usedWords.length, 0, 'usedWords should be reset on lobby return');
assert.strictEqual(roomMultiGame.recentWords.length, 10, 'recentWords must persist across game resets');

const game2Words = [];
for (let turn = 0; turn < 10; turn++) {
  const c = generateWordChoices(roomMultiGame);
  startDrawingTurn(roomMultiGame, c[0]);
  game2Words.push(c[0].toLowerCase());
}
assert.strictEqual(new Set(game2Words).size, 10, 'All 10 turns in Game 2 must have unique drawn words');

// Verify none of the 10 words from Game 1 repeated in Game 2
const overlap = game2Words.filter(w => game1Words.includes(w));
assert.strictEqual(overlap.length, 0, `Game 2 words should not repeat Game 1 words. Overlap found: ${overlap.join(', ')}`);
console.log('✓ Words drawn in Game 1 did not repeat in Game 2 across resetDrawRoomToLobby.');

// 5. Verify graceful handling of small custom word pools
const smallPoolRoom = {
  id: 'TEST03',
  players: [{ id: 'p1', name: 'Alice' }],
  configuration: {
    wordCount: 3,
    customWords: 'Apple, Banana, Cherry, Date, Fig',
    useCustomOnly: true
  },
  usedWords: [],
  recentWords: [],
  offeredWords: []
};

for (let turn = 0; turn < 15; turn++) {
  const c = generateWordChoices(smallPoolRoom);
  assert(c.length >= 1 && c.length <= 3, 'Should provide choices without crashing on small pool');
  startDrawingTurn(smallPoolRoom, c[0]);
}
console.log('✓ Small custom word pools cycle cleanly without throwing errors.');

// 6. Verify high variety / non-clustering over multiple generations
const freshRoom = {
  id: 'TEST04',
  players: [{ id: 'p1', name: 'Alice' }],
  configuration: { wordCount: 3 },
  usedWords: [],
  recentWords: [],
  offeredWords: []
};

const seenWords = new Set();
for (let i = 0; i < 50; i++) {
  const c = generateWordChoices(freshRoom);
  for (const w of c) seenWords.add(w);
  startDrawingTurn(freshRoom, c[0]);
}
// Out of 50 turns with 3 choices each (150 total choice slots), we expect high word diversity
assert(seenWords.size >= 120, `Expected high diversity across 50 turns, got ${seenWords.size} unique words`);
console.log(`✓ High variety confirmed: ${seenWords.size} unique words offered across 50 turns.`);

console.log('--- ALL SKRIBBL WORD RANDOMIZATION TESTS PASSED ---');
