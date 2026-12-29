// 執行：node tests/firecat-logic.test.js
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');

const html = fs.readFileSync(path.join(__dirname, '../games/fireCat/index.html'), 'utf8');
const m = html.match(/<script id="logic">([\s\S]*?)<\/script>/);
assert.ok(m, 'missing <script id="logic">');
const L = new Function(m[1] + '\nreturn { FC, DIFFICULTY, createGame, step, neighbors, sprayEnd, windowIndexAt, inHydrant, isLow, isEmpty, makePointer, inputFrom };')();
const { FC, DIFFICULTY, createGame, step, neighbors, sprayEnd, windowIndexAt, inHydrant, isLow, isEmpty, makePointer, inputFrom } = L;
const NOIN = { spray: false, aim: null, refill: false };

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

// 第一次起火在 t = FIRST_IGNITE，一次一扇，火勢從 1 開始
{
  const st = createGame(mulberry32(2), 'easy'); const evs = [];
  for (let i = 0; i < 25; i++) evs.push(...step(st, 0.05, NOIN, mulberry32(9)));   // 1.25 秒
  const ig = evs.filter(e => e.type === 'ignite');
  assert.strictEqual(ig.length, 1);
  assert.ok(st.wins[ig[0].idx].f >= 1);
  assert.strictEqual(st.ignited, 1);
}
// 配額用完就不再起火；每步把所有窗清空（讓每次起火都找得到空窗），跑 120 秒，起火事件數 === quota
const clearAll = st => st.wins.forEach(w => { w.f = 0; w.c = null; w.s = 0; });
for (const d of ['easy', 'normal', 'hard']) {
  const st = createGame(mulberry32(3), d), r = mulberry32(4); let n = 0;
  for (let i = 0; i < 2400; i++) { n += step(st, 0.05, NOIN, r).filter(e => e.type === 'ignite').length; clearAll(st); }
  assert.strictEqual(n, DIFFICULTY[d].quota);
}
// 連續兩次起火不同一扇窗；市民序號的 ignite 事件帶 citizen 且該窗 c 同值
{
  const st = createGame(mulberry32(8), 'hard'), r = mulberry32(5), ig = [];
  for (let i = 0; i < 2400; i++) { ig.push(...step(st, 0.05, NOIN, r).filter(e => e.type === 'ignite')); clearAll(st); }
  for (let i = 1; i < ig.length; i++) assert.notStrictEqual(ig[i].idx, ig[i - 1].idx);
  assert.strictEqual(ig.filter(e => e.citizen).length, 5);
  ig.forEach(e => { if (e.citizen) assert.ok(e.citizen === 'cat' || e.citizen === 'dog'); });
}
// 12 扇窗都在燒：到期不起火、ignited 不增加、nextIgnite = t + RETRY
{
  const st = createGame(mulberry32(5), 'easy');
  st.wins.forEach(w => { w.f = 2; }); st.t = 0.99; st.nextIgnite = 1;
  const evs = step(st, 0.05, NOIN, mulberry32(1));
  assert.strictEqual(evs.filter(e => e.type === 'ignite').length, 0);
  assert.strictEqual(st.ignited, 0);
  assert.ok(Math.abs(st.nextIgnite - (st.t + FC.RETRY)) < 1e-9);
}
// 成長：f 每秒 += 1 / growEvery，上限 3；沒在燒的窗不長
{
  const st = createGame(mulberry32(6), 'normal'); st.ignited = st.cfg.quota; st.wins[4].f = 1;
  for (let i = 0; i < 20; i++) step(st, 0.05, NOIN, mulberry32(1));
  assert.ok(Math.abs(st.wins[4].f - 1.1) < 1e-6);
  assert.strictEqual(st.wins[0].f, 0);
  for (let i = 0; i < 2000; i++) step(st, 0.05, NOIN, mulberry32(1));
  assert.ok(st.wins[4].f <= FC.MAX_FIRE);
}
// neighbors 邊界：上、左、右
assert.deepStrictEqual(neighbors(0), [1]);
assert.deepStrictEqual(neighbors(4), [1, 3, 5]);
assert.deepStrictEqual(neighbors(11), [8, 10]);
// 蔓延：f = 3 持續 spreadEvery 秒 → 相鄰空窗起火 f = 1；不增加 ignited；只有最上排角落時不會往上
{
  const st = createGame(mulberry32(7), 'hard'); st.ignited = st.cfg.quota; st.wins[4].f = 3;
  for (let i = 0; i < Math.ceil(st.cfg.spreadEvery / 0.05) + 2; i++) step(st, 0.05, NOIN, mulberry32(1));
  const lit = neighbors(4).filter(n => st.wins[n].f > 0);
  assert.strictEqual(lit.length, 1);
  assert.ok(st.wins[lit[0]].f >= 1 && st.wins[lit[0]].f < 1.5);
  assert.strictEqual(st.ignited, st.cfg.quota);
  assert.ok(st.wins.every((w, i) => i === 4 || lit.includes(i) || w.f === 0));
}
// 蔓延不燒到已在燒的窗：周圍都在燒時 4 號只重置計時
{
  const st = createGame(mulberry32(7), 'hard'); st.ignited = st.cfg.quota; st.wins[4].f = 3;
  neighbors(4).forEach(n => { st.wins[n].f = 2; });
  const before = neighbors(4).map(n => st.wins[n].f);
  for (let i = 0; i < Math.ceil(st.cfg.spreadEvery / 0.05) + 2; i++) step(st, 0.05, NOIN, mulberry32(1));
  neighbors(4).forEach((n, k) => assert.ok(st.wins[n].f >= before[k]));
  assert.ok(st.wins[4].s < st.cfg.spreadEvery);
}
// dt 上限：一次給 10 秒，時間只前進 MAX_DT
{
  const st = createGame(mulberry32(1), 'easy'); step(st, 10, NOIN, mulberry32(1));
  assert.ok(Math.abs(st.t - FC.MAX_DT) < 1e-9);
}

// sprayEnd：射程夾住
{ const e = sprayEnd({ x: 64, y: 16 }); assert.ok(Math.abs(e.len - 80) < 1e-9 && Math.abs(e.y - 36) < 1e-9); }   // 距離 100 → 夾到 80
{ const e = sprayEnd({ x: 64, y: 90 }); assert.ok(Math.abs(e.x - 64) < 1e-9 && Math.abs(e.y - 90) < 1e-9 && Math.abs(e.len - 26) < 1e-9); }   // 射程內不動
// windowIndexAt：窗中心命中；窗之間的牆面與屋外為 -1
assert.strictEqual(windowIndexAt(28, 24), 0);
assert.strictEqual(windowIndexAt(82, 90), 11);
assert.strictEqual(windowIndexAt(40, 24), -1);
assert.strictEqual(windowIndexAt(5, 5), -1);
// inHydrant
assert.ok(inHydrant({ x: 100, y: 130 })); assert.ok(!inHydrant({ x: 60, y: 130 }));
// 噴水：瞄準窗 4，噴 1 秒：f 減 0.8（同時還會成長 1/growEvery）、水量減 drain
{
  const st = createGame(mulberry32(7), 'normal'); st.ignited = st.cfg.quota; st.wins[4].f = 2.5;
  const inp = { spray: true, aim: { x: 55, y: 46 }, refill: false };
  for (let i = 0; i < 20; i++) step(st, 0.05, inp, mulberry32(1));
  assert.ok(Math.abs(st.wins[4].f - (2.5 + 0.1 - 0.8)) < 1e-6);
  assert.ok(Math.abs(st.water - 0.9) < 1e-6);
}
// 瞄準牆面：只耗水、不滅火
{
  const st = createGame(mulberry32(7), 'normal'); st.ignited = st.cfg.quota; st.wins[4].f = 2;
  const inp = { spray: true, aim: { x: 40, y: 30 }, refill: false };
  for (let i = 0; i < 20; i++) step(st, 0.05, inp, mulberry32(1));
  assert.ok(st.wins[4].f > 2);
  assert.ok(Math.abs(st.water - 0.9) < 1e-6);
}
// 水量 0：噴水沒有效果；水量不會變負
{
  const st = createGame(mulberry32(7), 'normal'); st.ignited = st.cfg.quota; st.wins[4].f = 2; st.water = 0;
  const inp = { spray: true, aim: { x: 55, y: 46 }, refill: false };
  for (let i = 0; i < 20; i++) step(st, 0.05, inp, mulberry32(1));
  assert.ok(st.wins[4].f > 2); assert.strictEqual(st.water, 0);
}
// 水量快用完時不會變負
{
  const st = createGame(mulberry32(7), 'hard'); st.ignited = st.cfg.quota; st.water = 0.001;
  step(st, 0.05, { spray: true, aim: { x: 55, y: 46 }, refill: false }, mulberry32(1));
  assert.strictEqual(st.water, 0);
}
// 補水：fill 速度、上限 1；spray 與 refill 同時為 true 時 refill 被忽略
{
  const st = createGame(mulberry32(7), 'normal'); st.ignited = st.cfg.quota; st.water = 0.2;
  for (let i = 0; i < 20; i++) step(st, 0.05, { spray: false, aim: null, refill: true }, mulberry32(1));
  assert.ok(Math.abs(st.water - (0.2 + 1 / 3)) < 1e-6);
  for (let i = 0; i < 200; i++) step(st, 0.05, { spray: false, aim: null, refill: true }, mulberry32(1));
  assert.strictEqual(st.water, 1);
  st.water = 0.5;
  step(st, 0.05, { spray: true, aim: { x: 40, y: 30 }, refill: true }, mulberry32(1));
  assert.ok(st.water < 0.5);
}
// isLow / isEmpty 邊界
{
  const st = createGame(mulberry32(1), 'easy');
  st.water = 0.25; assert.ok(isLow(st)); st.water = 0.26; assert.ok(!isLow(st));
  st.water = 0; assert.ok(isEmpty(st) && isLow(st)); st.water = 0.01; assert.ok(!isEmpty(st));
}
// makePointer / inputFrom
assert.strictEqual(makePointer({ x: 100, y: 130 }).mode, 'refill');
assert.strictEqual(makePointer({ x: 30, y: 60 }).mode, 'spray');
assert.deepStrictEqual(inputFrom({ mode: 'spray', x: 40, y: 70 }), { spray: true, aim: { x: 40, y: 58 }, refill: false });
assert.deepStrictEqual(inputFrom({ mode: 'refill', x: 100, y: 130 }), { spray: false, aim: null, refill: true });
assert.deepStrictEqual(inputFrom(null), { spray: false, aim: null, refill: false });
// 從非消防栓處按下、拖到消防栓上 → 仍是噴水（模式在按下時決定）
{ const p = makePointer({ x: 30, y: 60 }); p.x = 100; p.y = 130; assert.strictEqual(inputFrom(p).spray, true); assert.strictEqual(inputFrom(p).refill, false); }

console.log('firecat-logic: ok');
