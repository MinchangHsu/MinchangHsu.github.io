// 執行：node tests/firecat-logic.test.js
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');

const html = fs.readFileSync(path.join(__dirname, '../games/fireCat/index.html'), 'utf8');
const m = html.match(/<script id="logic">([\s\S]*?)<\/script>/);
assert.ok(m, 'missing <script id="logic">');
const L = new Function(m[1] + '\nreturn { FC, DIFFICULTY, createGame };')();
const { FC, DIFFICULTY, createGame } = L;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// createGame
for (const [d, quota, citizens] of [['easy', 6, 3], ['normal', 8, 4], ['hard', 10, 5]]) {
  const st = createGame(mulberry32(1), d);
  assert.strictEqual(st.wins.length, 12);
  assert.ok(st.wins.every(w => w.f === 0 && w.c === null && w.s === 0));
  assert.strictEqual(st.water, 1);
  assert.strictEqual(st.cfg.quota, quota);
  const ords = Object.keys(st.citizenAt).map(Number);
  assert.strictEqual(ords.length, citizens);
  assert.ok(ords.every(o => o >= 0 && o < quota));
  assert.ok(Object.values(st.citizenAt).every(k => k === 'cat' || k === 'dog'));
  assert.strictEqual(st.ignited, 0);
  assert.strictEqual(st.over, false);
  assert.strictEqual(st.nextIgnite, FC.FIRST_IGNITE);
}
assert.strictEqual(DIFFICULTY.normal.fill, 1 / 3);

console.log('firecat-logic: ok');
