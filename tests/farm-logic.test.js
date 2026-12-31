// 執行：node tests/farm-logic.test.js
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');

const html = fs.readFileSync(path.join(__dirname, '../games/farm/index.html'), 'utf8');
const m = html.match(/<script id="logic">([\s\S]*?)<\/script>/);
assert.ok(m, 'missing <script id="logic">');
const L = new Function(m[1] + '\nreturn { FARM, CROPS, ORDER, createFarm, plotIndex, plotCell, stageOf, act, dig, selectSeed, collectedCount, createPlayer, canStand, walk, frontPlot, overlapsTile, createHold, holdStep, holdProgress, SAVE_KEY, SAVE_VERSION, serialize, parseSave, loadGame, saveGame };')();
const { FARM, CROPS, ORDER, createFarm, plotIndex, plotCell, stageOf, act, dig, selectSeed, collectedCount, createPlayer, canStand, walk, frontPlot, overlapsTile, createHold, holdStep, holdProgress, SAVE_KEY, SAVE_VERSION, serialize, parseSave, loadGame, saveGame } = L;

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

// walk / collision
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' got ' + a + ' want ' + b);
{
  const f = createFarm(), p = createPlayer();
  assert.deepStrictEqual(p, { x: 96, y: 124, dir: 'up' });
  for (let i = 0; i < 20; i++) walk(f, p, 0, -1, 0.05);
  near(p.y, 76, 1, 'walk up 1s');
  assert.strictEqual(p.dir, 'up');
  for (let i = 0; i < 400; i++) walk(f, p, -1, -1, 0.05);
  assert.ok(p.x >= 4 - 1e-9 && p.y >= 5 - 1e-9, 'stays in bounds ' + p.x + ',' + p.y);
  for (let i = 0; i < 800; i++) walk(f, p, 1, 1, 0.05);
  assert.ok(p.x <= 188 + 1e-9 && p.y <= 128 + 1e-9, 'stays in bounds ' + p.x + ',' + p.y);
  assert.strictEqual(p.dir, 'right', 'dx wins over dy for facing');
}
{
  const f = createFarm(); selectSeed(f, 'apple');
  f.plots[plotIndex(5, 3)] = { crop: 'apple', wateredAt: null, cycle: 'first' };
  const p = { x: 40, y: 56, dir: 'right' };
  for (let i = 0; i < 100; i++) walk(f, p, 1, 0, 0.05);
  assert.ok(p.x + 4 <= 5 * 16 + 1e-9, 'blocked by tree, x=' + p.x);
  assert.ok(p.x > 70, 'reaches the tree');
  const q = { x: 75, y: 56, dir: 'right' };
  walk(f, q, 1, 0, 5);
  assert.ok(q.x + 4 <= 80 + 1e-9, 'huge dt does not tunnel');
  assert.strictEqual(canStand(f, 88, 56), false);
  assert.strictEqual(canStand(f, 88, 70), true);
  // veg does not block
  const g = createFarm();
  g.plots[plotIndex(5, 3)] = { crop: 'carrot', wateredAt: null, cycle: 'first' };
  const r = { x: 40, y: 56, dir: 'right' };
  for (let i = 0; i < 100; i++) walk(g, r, 1, 0, 0.05);
  assert.ok(r.x > 100, 'walks through veg, x=' + r.x);
}
{
  const f = createFarm(), p = { x: 96, y: 100, dir: 'up' };
  const q = { x: 96, y: 100, dir: 'up' };
  walk(f, p, 0, -1, 0.05); walk(f, q, 1, -1, 0.05);
  near(100 - p.y, 2.4, 1e-9, 'straight step');
  near(q.x - 96, 2.4 / Math.SQRT2, 1e-9, 'diag x'); near(100 - q.y, 2.4 / Math.SQRT2, 1e-9, 'diag y');
  const z = { x: 96, y: 100, dir: 'left' };
  walk(f, z, 0, 0, 0.05);
  assert.deepStrictEqual(z, { x: 96, y: 100, dir: 'left' }, 'no input = no change');
}

// frontPlot / overlapsTile
{
  assert.strictEqual(frontPlot({ x: 4 * 16 + 8, y: 3 * 16 + 8, dir: 'right' }), plotIndex(5, 3));
  assert.strictEqual(frontPlot({ x: 4 * 16 + 8, y: 3 * 16 + 8, dir: 'up' }), plotIndex(4, 2));
  assert.strictEqual(frontPlot({ x: 4 * 16 + 8, y: 3 * 16 + 8, dir: 'down' }), plotIndex(4, 4));
  assert.strictEqual(frontPlot({ x: 4 * 16 + 8, y: 3 * 16 + 8, dir: 'left' }), plotIndex(3, 3));
  assert.strictEqual(frontPlot({ x: 1 * 16 + 8, y: 1 * 16 + 8, dir: 'up' }), -1);
  assert.strictEqual(frontPlot({ x: 96, y: 124, dir: 'up' }), plotIndex(6, 6));
  assert.strictEqual(overlapsTile({ x: 88, y: 60 }, 5, 3), true);
  assert.strictEqual(overlapsTile({ x: 88, y: 70 }, 5, 3), false);
  assert.strictEqual(overlapsTile({ x: 88, y: 69 }, 5, 3), false, 'edge touching is not overlap');
  assert.strictEqual(overlapsTile({ x: 76, y: 56 }, 5, 3), false, 'right edge touching');
}

// hold
{
  const h = createHold(), out = [];
  [true, true, true, false].forEach(d => out.push(holdStep(h, d, 0.1)));
  assert.deepStrictEqual(out, [null, null, null, 'tap']);
  const h2 = createHold(), o2 = [];
  for (let i = 0; i < 3; i++) holdStep(h2, true, 0.1);
  near(holdProgress(h2), 0.5, 0.01, 'progress at 0.3s');
  const h3 = createHold(), o3 = [];
  for (let i = 0; i < 7; i++) o3.push(holdStep(h3, true, 0.1));
  assert.deepStrictEqual(o3, [null, null, null, null, null, 'dig', null]);
  assert.strictEqual(holdProgress(h3), 0, 'no progress after fired');
  assert.strictEqual(holdStep(h3, false, 0.1), null, 'release after dig is not a tap');
  assert.strictEqual(holdStep(h3, false, 0.1), null);
  assert.strictEqual(holdProgress(h3), 0);
  assert.strictEqual(holdStep(h3, true, 0.1), null);
  assert.strictEqual(holdStep(h3, false, 0.1), 'tap', 'next press is fresh');
}

// save / load
{
  assert.strictEqual(SAVE_KEY, 'farmSave');
  assert.strictEqual(SAVE_VERSION, 1);
  const f = createFarm();
  selectSeed(f, 'apple'); act(f, 7, NOW, false); act(f, 7, NOW, false);
  f.collection.carrot = 3; selectSeed(f, 'tomato');
  const p = { x: 40, y: 30, dir: 'left' };
  const back = parseSave(serialize(f, p));
  assert.deepStrictEqual(back.farm, f);
  assert.deepStrictEqual(back.player, p);

  const good = JSON.parse(serialize(f, p));
  const bad = fn => { const o = JSON.parse(JSON.stringify(good)); fn(o); return JSON.stringify(o); };
  [
    '{', 'null', '[]', '', undefined, 'garbage',
    bad(o => { o.v = 2; }),
    bad(o => { o.plots.pop(); }),
    bad(o => { o.plots[0] = { crop: 'banana', wateredAt: null, cycle: 'first' }; }),
    bad(o => { o.plots[0] = { crop: 'carrot', wateredAt: null, cycle: 'regrow' }; }),
    bad(o => { o.plots[0] = { crop: 'carrot', wateredAt: 'x', cycle: 'first' }; }),
    bad(o => { o.plots[0] = { crop: 'carrot', wateredAt: null, cycle: 'later' }; }),
    bad(o => { o.collection.banana = 1; }),
    bad(o => { o.collection.carrot = -1; }),
    bad(o => { o.collection.carrot = 1.5; }),
    bad(o => { o.seed = 'nope'; }),
    bad(o => { delete o.collection; })
  ].forEach((t, i) => assert.strictEqual(parseSave(t), null, 'bad save #' + i));

  // player in a tree / bad dir / bad coords: farm kept, player reset
  const inTree = createFarm();
  inTree.plots[plotIndex(5, 3)] = { crop: 'apple', wateredAt: null, cycle: 'first' };
  const r1 = parseSave(serialize(inTree, { x: 88, y: 60, dir: 'up' }));
  assert.deepStrictEqual(r1.player, createPlayer());
  assert.deepStrictEqual(r1.farm, inTree);
  assert.deepStrictEqual(parseSave(bad(o => { o.player.dir = 'north'; })).player, createPlayer());
  assert.deepStrictEqual(parseSave(bad(o => { o.player.x = null; })).player, createPlayer());
  assert.deepStrictEqual(parseSave(bad(o => { delete o.player; })).player, createPlayer());

  // loadGame
  const fresh = loadGame(null);
  assert.deepStrictEqual(fresh.farm, createFarm());
  assert.deepStrictEqual(fresh.player, createPlayer());
  assert.deepStrictEqual(loadGame({ getItem() { throw new Error('x'); } }).farm, createFarm());
  assert.deepStrictEqual(loadGame({ getItem: () => 'garbage' }).farm, createFarm());
  assert.deepStrictEqual(loadGame({ getItem: () => null }).farm, createFarm());
  let asked;
  const ok = loadGame({ getItem: k => { asked = k; return serialize(f, p); } });
  assert.strictEqual(asked, 'farmSave');
  assert.deepStrictEqual(ok.farm, f);

  // saveGame
  const mem = {};
  assert.strictEqual(saveGame({ setItem: (k, v) => { mem[k] = v; } }, f, p), true);
  assert.strictEqual(mem.farmSave, serialize(f, p));
  assert.strictEqual(saveGame({ setItem() { throw new Error('quota'); } }, f, p), false);
  assert.strictEqual(saveGame(null, f, p), false);
}

// hold is tied to the tile where it started (review: walking while holding must not dig another tile)
{
  const h = createHold(), out = [];
  for (let i = 0; i < 3; i++) out.push(holdStep(h, true, 0.1, 5));
  assert.ok(holdProgress(h) > 0);
  out.push(holdStep(h, true, 0.1, 6));
  assert.strictEqual(holdProgress(h), 0, 'moving to another tile cancels progress');
  for (let i = 0; i < 10; i++) out.push(holdStep(h, true, 0.1, 6));
  assert.ok(out.every(v => v === null), 'no dig after target changed: ' + out);
  assert.strictEqual(holdStep(h, false, 0.1, 6), null, 'release after cancel is not a tap');
  const h2 = createHold(), o2 = [];
  for (let i = 0; i < 7; i++) o2.push(holdStep(h2, true, 0.1, 5));
  assert.deepStrictEqual(o2, [null, null, null, null, null, 'dig', null], 'same tile still digs');
}

console.log('farm-logic: ok');
