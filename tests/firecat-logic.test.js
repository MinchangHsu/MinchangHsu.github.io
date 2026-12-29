// 執行：node tests/firecat-logic.test.js
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');

const html = fs.readFileSync(path.join(__dirname, '../games/fireCat/index.html'), 'utf8');
const m = html.match(/<script id="logic">([\s\S]*?)<\/script>/);
assert.ok(m, 'missing <script id="logic">');
const L = new Function(m[1] + '\nreturn { FC, DIFFICULTY, createGame, step, neighbors };')();
const { FC, DIFFICULTY, createGame, step, neighbors } = L;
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

console.log('firecat-logic: ok');
