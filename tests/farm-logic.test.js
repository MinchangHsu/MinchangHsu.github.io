// 執行：node tests/farm-logic.test.js
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');

const html = fs.readFileSync(path.join(__dirname, '../games/farm/index.html'), 'utf8');
const m = html.match(/<script id="logic">([\s\S]*?)<\/script>/);
assert.ok(m, 'missing <script id="logic">');
const L = new Function(m[1] + '\nreturn { FARM, CROPS, ORDER, createFarm, plotIndex, plotCell, stageOf, act, dig, selectSeed, collectedCount };')();
const { FARM, CROPS, ORDER, createFarm, plotIndex, plotCell, stageOf, act, dig, selectSeed, collectedCount } = L;

const NOW = 1000000;

// constants
assert.strictEqual(ORDER.length, 8);
assert.strictEqual(CROPS.carrot.grow, 60);
assert.strictEqual(CROPS.apple.regrow, 120);
assert.strictEqual(createFarm().plots.length, 60);
assert.strictEqual(plotIndex(1, 1), 0);
assert.strictEqual(plotIndex(10, 6), 59);
assert.strictEqual(plotIndex(0, 1), -1);
assert.strictEqual(plotIndex(11, 3), -1);
assert.strictEqual(plotIndex(5, 7), -1);
assert.deepStrictEqual(plotCell(59), { col: 10, row: 6 });
assert.deepStrictEqual(plotCell(0), { col: 1, row: 1 });

// stageOf
{
  const p = { crop: 'carrot', wateredAt: null, cycle: 'first' };
  assert.strictEqual(stageOf(p, NOW), 0);
  p.wateredAt = NOW;
  [[0, 0], [19, 0], [20, 1], [40, 2], [60, 3]].forEach(([s, want]) =>
    assert.strictEqual(stageOf(p, NOW + s * 1000), want, 'carrot after ' + s + 's'));
  assert.strictEqual(stageOf(p, NOW - 5000), 0, 'clock rewound');
  const t = { crop: 'apple', wateredAt: NOW, cycle: 'regrow' };
  assert.strictEqual(stageOf(t, NOW), 2);
  assert.strictEqual(stageOf(t, NOW + 119000), 2);
  assert.strictEqual(stageOf(t, NOW + 120000), 3);
  assert.strictEqual(stageOf(t, NOW - 9000), 2, 'regrow tree clock rewound stays at 2');
}

// act: plant
{
  const f = createFarm();
  assert.strictEqual(f.seed, 'carrot');
  assert.deepStrictEqual(act(f, 0, NOW, false), { type: 'plant', crop: 'carrot' });
  assert.deepStrictEqual(f.plots[0], { crop: 'carrot', wateredAt: null, cycle: 'first' });
  assert.deepStrictEqual(act(f, -1, NOW, false), { type: 'none' });
  selectSeed(f, 'apple');
  assert.deepStrictEqual(act(f, 1, NOW, true), { type: 'blocked' });
  assert.strictEqual(f.plots[1], null);
  assert.strictEqual(act(f, 1, NOW, false).type, 'plant');
  selectSeed(f, 'tomato');
  assert.strictEqual(act(f, 2, NOW, true).type, 'plant', 'veg may be planted under player');
}

// act: water, wait, harvest (veg)
{
  const f = createFarm();
  act(f, 0, NOW, false);
  assert.strictEqual(act(f, 0, NOW, false).type, 'water');
  assert.strictEqual(f.plots[0].wateredAt, NOW);
  assert.strictEqual(act(f, 0, NOW + 10000, false).type, 'wait');
  const r = act(f, 0, NOW + 60000, false);
  assert.deepStrictEqual(r, { type: 'harvest', crop: 'carrot', isNew: true });
  assert.strictEqual(f.plots[0], null);
  assert.strictEqual(f.collection.carrot, 1);
  act(f, 0, NOW, false); act(f, 0, NOW, false);
  assert.strictEqual(act(f, 0, NOW + 60000, false).isNew, false);
  assert.strictEqual(f.collection.carrot, 2);
  assert.strictEqual(collectedCount(f), 1);
}

// act: harvest tree regrows
{
  const f = createFarm();
  selectSeed(f, 'apple');
  act(f, 3, NOW, false); act(f, 3, NOW, false);
  const T = NOW + 240000;
  assert.strictEqual(act(f, 3, T, false).type, 'harvest');
  assert.ok(f.plots[3], 'tree stays');
  assert.strictEqual(f.plots[3].cycle, 'regrow');
  assert.strictEqual(f.plots[3].wateredAt, T);
  assert.strictEqual(stageOf(f.plots[3], T), 2);
  assert.strictEqual(act(f, 3, T + 1000, false).type, 'wait');
  assert.strictEqual(act(f, 3, T + 120000, false).type, 'harvest');
  assert.strictEqual(f.collection.apple, 2);
}

// dig
{
  const f = createFarm();
  assert.deepStrictEqual(dig(f, 0), { type: 'none' });
  assert.deepStrictEqual(dig(f, -1), { type: 'none' });
  selectSeed(f, 'cherry');
  act(f, 0, NOW, false); act(f, 0, NOW, false);
  f.plots[0].cycle = 'regrow';
  assert.deepStrictEqual(dig(f, 0), { type: 'dig', crop: 'cherry' });
  assert.strictEqual(f.plots[0], null);
  assert.deepStrictEqual(f.collection, {});
}

// selectSeed / collectedCount
{
  const f = createFarm();
  assert.strictEqual(selectSeed(f, 'nope'), false);
  assert.strictEqual(f.seed, 'carrot');
  assert.strictEqual(selectSeed(f, 'corn'), true);
  assert.strictEqual(f.seed, 'corn');
  f.collection = { carrot: 3, corn: 0, apple: 1 };
  assert.strictEqual(collectedCount(f), 2);
}

console.log('farm-logic: ok');
