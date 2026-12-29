// 執行：node tests/firecat-logic.test.js
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');

const html = fs.readFileSync(path.join(__dirname, '../games/fireCat/index.html'), 'utf8');
const m = html.match(/<script id="logic">([\s\S]*?)<\/script>/);
assert.ok(m, 'missing <script id="logic">');
const L = new Function(m[1] + '\nreturn { FC, DIFFICULTY, createGame, step, neighbors, nozzleFrom, nozzleStep, windowIndexAt, inHydrant, isLow, isEmpty, makePointer, inputFrom, starsFor, isDifficulty, INTRO, introPhase, introPanels, introCount, introTyped, introCursor, alarmPhase, introSkip, truckX, crewWalk, igniteOne, preIgnite };')();
const { FC, DIFFICULTY, createGame, step, neighbors, nozzleFrom, nozzleStep, windowIndexAt, inHydrant, isLow, isEmpty, makePointer, inputFrom, starsFor, isDifficulty, INTRO, introPhase, introPanels, introCount, introTyped, introCursor, alarmPhase, introSkip, truckX, crewWalk, igniteOne, preIgnite } = L;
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

// 落點在最上排右欄窗中心：直接命中
{
  const st = createGame(mulberry32(7), 'normal'); st.ignited = st.cfg.quota; st.wins[2].f = 2;
  step(st, 0.05, { spray: true, aim: { x: 82, y: 24 }, refill: false }, mulberry32(1));
  assert.ok(st.wins[2].f < 2, '落點在窗內應命中');
}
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
  const st = createGame(mulberry32(7), 'hard'); st.nextIgnite = 999; st.water = 0.001;
  step(st, 0.05, { spray: true, aim: { x: 55, y: 46 }, refill: false }, mulberry32(1));
  assert.strictEqual(st.water, 0);
}
// 補水：fill 速度、上限 1；spray 與 refill 同時為 true 時 refill 被忽略
{
  const st = createGame(mulberry32(7), 'normal'); st.nextIgnite = 999; st.water = 0.2;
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
// makePointer / nozzleFrom / inputFrom
const NZ = FC.NOZZLE;
assert.strictEqual(makePointer({ x: 100, y: 130 }, NZ).mode, 'refill');          // 消防栓優先
const GY = NZ.y + 8;                                                               // 水槍圖案中心
assert.strictEqual(FC.REACH, 30);
assert.strictEqual(makePointer({ x: NZ.x, y: GY }, NZ).mode, 'spray');
assert.strictEqual(makePointer({ x: NZ.x + FC.GRAB_HW, y: GY }, NZ).mode, 'spray');          // 恰在左右邊界上
assert.strictEqual(makePointer({ x: NZ.x + FC.GRAB_HW + 0.5, y: GY }, NZ), null);
assert.strictEqual(makePointer({ x: NZ.x, y: NZ.y + FC.GRAB_Y[0] }, NZ).mode, 'spray');      // 上邊界
assert.strictEqual(makePointer({ x: NZ.x, y: NZ.y + FC.GRAB_Y[0] - 0.5 }, NZ), null);
assert.strictEqual(makePointer({ x: NZ.x, y: NZ.y + FC.GRAB_Y[1] }, NZ).mode, 'spray');      // 下邊界
assert.strictEqual(makePointer({ x: NZ.x, y: NZ.y + FC.GRAB_Y[1] + 0.5 }, NZ), null);
assert.strictEqual(makePointer({ x: 30, y: 60 }, NZ), null);                       // 按在別處不抓
assert.strictEqual(makePointer({ x: 58, y: 123 }, NZ), null);                       // 按在貓頭上不抓
assert.strictEqual(makePointer({ x: 58, y: 135 }, NZ), null);                       // 貓身下方不抓
// 四排窗在新範圍內都打得到：槍口 y 取上下限時落點涵蓋最上與最下排窗
{ const top = { mode: 'spray', x: 82, y: FC.NOZ_Y[0], dx: 0, dy: 0 }, bot = { mode: 'spray', x: 82, y: FC.NOZ_Y[1], dx: 0, dy: 0 };
  assert.strictEqual(inputFrom(top).aim.y, 14); assert.strictEqual(inputFrom(bot).aim.y, 102);
  assert.ok(windowIndexAt(82, 24) >= 0 && windowIndexAt(82, 90) >= 0); assert.ok(FC.NOZ_Y[0] - FC.REACH <= 24 && FC.NOZ_Y[1] - FC.REACH >= 90); }
{ const p = makePointer({ x: 60, y: 120 }, { x: 64, y: 112 }); assert.strictEqual(p.dx, 4); assert.strictEqual(p.dy, -8);
  p.x = 30; p.y = 100; assert.deepStrictEqual(nozzleFrom(p), { x: 34, y: 92 });
  p.x = -50; p.y = 0; assert.deepStrictEqual(nozzleFrom(p), { x: FC.NOZ_X[0], y: FC.NOZ_Y[0] });
  p.x = 500; p.y = 500; assert.deepStrictEqual(nozzleFrom(p), { x: FC.NOZ_X[1], y: FC.NOZ_Y[1] });
  p.x = 60; p.y = 120; assert.deepStrictEqual(inputFrom(p), { spray: true, aim: { x: 64, y: 112 - FC.REACH }, refill: false }); }
assert.deepStrictEqual(inputFrom({ mode: 'refill', x: 100, y: 130 }), { spray: false, aim: null, refill: true });
assert.deepStrictEqual(inputFrom(null), { spray: false, aim: null, refill: false });
// 抓住後拖到消防栓上 → 仍是噴水（模式在按下時決定）
{ const p = makePointer({ x: NZ.x, y: GY }, NZ); p.x = 100; p.y = 130; assert.strictEqual(inputFrom(p).spray, true); assert.strictEqual(inputFrom(p).refill, false); }
// 真實手指座標是小數：槍頭與落點必須是整數（畫格子只認整數）
{ const p = makePointer({ x: 64.3, y: 120.7 }, NZ); p.x += 10.3; p.y -= 5.6; const n = nozzleFrom(p), a = inputFrom(p).aim;
  assert.ok(Number.isInteger(n.x) && Number.isInteger(n.y), '槍頭座標要整數'); assert.ok(Number.isInteger(a.x) && Number.isInteger(a.y), '落點座標要整數'); }
// nozzleStep：飛回待命位置，不過衝
{
  let cur = { x: 100, y: 148 }, prev = Math.hypot(cur.x - NZ.x, cur.y - NZ.y);
  for (let i = 0; i < 8; i++) {
    cur = nozzleStep(cur, 0.05);
    const d = Math.hypot(cur.x - NZ.x, cur.y - NZ.y);
    assert.ok(d <= prev, '距離應遞減'); assert.ok(cur.x >= NZ.x && cur.y >= NZ.y, '不過衝'); prev = d;
  }
  assert.deepStrictEqual(cur, { x: NZ.x, y: NZ.y });
  const home = nozzleStep({ x: NZ.x, y: NZ.y }, 0.05);
  assert.deepStrictEqual(home, { x: NZ.x, y: NZ.y }); assert.notStrictEqual(home, FC.NOZZLE);
}

// starsFor 邊界（含等號）
assert.strictEqual(starsFor('easy', 90), 3);    assert.strictEqual(starsFor('easy', 90.01), 2);
assert.strictEqual(starsFor('easy', 150), 2);   assert.strictEqual(starsFor('easy', 150.01), 1);
assert.strictEqual(starsFor('hard', 110), 3);   assert.strictEqual(starsFor('hard', 190.01), 1);

const win = (st, idx) => ({ cx: FC.COLX[idx % 3] + 9, cy: FC.ROWY[Math.floor(idx / 3)] + 8 });
// 救援：市民窗火勢降到 0 → 一次 rescue 事件，c 清空，計數 +1；其他火還在，不會勝利
{
  const st = createGame(mulberry32(1), 'easy'); st.ignited = 1;
  st.wins[4].f = 0.02; st.wins[4].c = 'dog'; st.wins[0].f = 2;
  const w = win(st, 4), evs = step(st, 0.1, { spray: true, aim: { x: w.cx, y: w.cy }, refill: false }, mulberry32(1));
  assert.deepStrictEqual(evs.filter(e => e.type === 'rescue'), [{ type: 'rescue', idx: 4, kind: 'dog' }]);
  assert.strictEqual(st.wins[4].c, null);
  assert.strictEqual(st.rescued.dog, 1); assert.strictEqual(st.rescued.cat, 0);
  assert.strictEqual(st.over, false);
}
// 市民等待：不噴水跑 200 秒，帶市民的窗仍有 c（不消失）、沒有 rescue、沒有 win
{
  const st = createGame(mulberry32(1), 'easy'); st.wins[2].f = 1; st.wins[2].c = 'cat'; st.ignited = 1;
  let evs = [];
  for (let i = 0; i < 4000; i++) evs.push(...step(st, 0.05, NOIN, mulberry32(i)));
  assert.strictEqual(st.wins[2].c, 'cat');
  assert.strictEqual(evs.filter(e => e.type === 'rescue' || e.type === 'win').length, 0);
  assert.strictEqual(st.over, false);
}
// 不會提早勝利：配額沒用完／還有窗在燒／還有市民
{
  const a = createGame(mulberry32(1), 'easy');   // 配額沒用完
  assert.strictEqual(step(a, 0.05, NOIN, mulberry32(1)).filter(e => e.type === 'win').length, 0);
  const b = createGame(mulberry32(1), 'easy'); b.ignited = b.cfg.quota; b.nextIgnite = 999; b.wins[5].f = 0.5;
  assert.strictEqual(step(b, 0.05, NOIN, mulberry32(1)).filter(e => e.type === 'win').length, 0);
  const c = createGame(mulberry32(1), 'easy'); c.ignited = c.cfg.quota; c.nextIgnite = 999; c.wins[5].c = 'cat'; c.wins[5].f = 1;
  assert.strictEqual(step(c, 0.05, NOIN, mulberry32(1)).filter(e => e.type === 'win').length, 0);
  assert.strictEqual(c.over, false);
}
// 勝利：發一次 win 事件，over true，stars 由 t 決定；之後 step 回傳 []
{
  const st = createGame(mulberry32(1), 'easy'); st.ignited = st.cfg.quota; st.nextIgnite = 999; st.t = 100;
  const evs = step(st, 0.05, NOIN, mulberry32(1));
  assert.deepStrictEqual(evs.filter(e => e.type === 'win'), [{ type: 'win', stars: 2 }]);
  assert.strictEqual(st.over, true); assert.strictEqual(st.stars, 2); assert.ok(Math.abs(st.time - 100.05) < 1e-9);
  assert.deepStrictEqual(step(st, 0.05, NOIN, mulberry32(1)), []);
}
// 整局模擬：聰明玩家（對最燒的窗噴水，水量低就補水）三個難度都能通關，救出全部市民
for (const d of ['easy', 'normal', 'hard']) {
  const st = createGame(mulberry32(11), d), r = mulberry32(12); let guard = 0;
  while (!st.over && guard++ < 12000) {          // 最多 600 秒
    let inp = NOIN;
    if (st.water < 0.4 || (st.water < 1 && !st.wins.some(w => w.f > 0))) inp = { spray: false, aim: null, refill: true };
    else {
      let best = -1; st.wins.forEach((w, i) => { if (w.f > 0 && (best < 0 || w.f > st.wins[best].f)) best = i; });
      if (best >= 0) { const w = win(st, best); inp = { spray: true, aim: { x: w.cx, y: w.cy }, refill: false }; }
    }
    step(st, 0.05, inp, r);
  }
  assert.ok(st.over, d + ' 應能通關');
  assert.strictEqual(st.rescued.cat + st.rescued.dog, DIFFICULTY[d].citizens);
  assert.ok(st.stars >= 1 && st.stars <= 3);
}

// 難度字串驗證：只認自己的 key，不認原型鏈上的名字（localStorage 被塞 constructor 之類時要退回預設）
assert.ok(isDifficulty('easy') && isDifficulty('normal') && isDifficulty('hard'));
for (const bad of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '', null, undefined, 'bogus']) assert.ok(!isDifficulty(bad), String(bad));

// ===== 序幕 =====
{
  const ph = [[0,'panels'],[2.39,'panels'],[2.4,'count'],[4.79,'count'],[4.8,'drive'],[6.19,'drive'],[6.2,'doors'],[6.59,'doors'],[6.6,'walk'],[7.99,'walk'],[8.0,'go'],[8.79,'go'],[8.8,'done']];
  for (const [t, p] of ph) assert.strictEqual(introPhase(t), p, 'introPhase ' + t);
  for (const [t, n] of [[-1,0],[0,1],[0.79,1],[0.8,2],[1.6,3],[2.4,4],[9,4]]) assert.strictEqual(introPanels(t), n, 'introPanels ' + t);
  for (const [t, n] of [[1,0],[2.4,3],[3.19,3],[3.2,2],[4.0,1],[4.79,1],[4.8,0]]) assert.strictEqual(introCount(t), n, 'introCount ' + t);
  for (const [t, n] of [[0.1,0],[0.15,0],[0.26,1],[0.65,5],[5,5]]) assert.strictEqual(introTyped(t, 5), n, 'introTyped ' + t);
  assert.strictEqual(introTyped(5, 0), 0);
  assert.strictEqual(introCursor(0.3, 5), true);
  assert.strictEqual(introCursor(0.3 + 0.125, 5), false);
  assert.strictEqual(introCursor(2, 5), false);
  assert.strictEqual(alarmPhase(0.82, 0.8), 'white');
  assert.strictEqual(alarmPhase(0.95, 0.8), 'red');
  assert.strictEqual(alarmPhase(1.08, 0.8), 'dark');
  assert.strictEqual(alarmPhase(2.4, 0.8), null);
  assert.strictEqual(alarmPhase(0.5, 0.8), null);
  assert.strictEqual(introSkip(3), 8.0);
  assert.strictEqual(introSkip(8.4), 8.4);
  assert.strictEqual(introSkip(introSkip(1)), 8.0);
  assert.strictEqual(FC.TRUCK_X, 2);
  assert.strictEqual(truckX(0), -50); assert.strictEqual(truckX(4.8), -50);
  assert.strictEqual(truckX(6.2), FC.TRUCK_X); assert.strictEqual(truckX(99), FC.TRUCK_X);
  let prevX = -50; for (let t = 4.9; t < 6.15; t += 0.1) { const x = truckX(t); assert.ok(x > prevX && x < FC.TRUCK_X, 'truckX 單調 ' + t); prevX = x; }
  assert.strictEqual(crewWalk(6.6), 0); assert.ok(Math.abs(crewWalk(7.3) - 0.5) < 1e-9);
  assert.strictEqual(crewWalk(8.0), 1); assert.strictEqual(crewWalk(99), 1);

  for (const d of ['easy', 'normal', 'hard']) {
    const st = createGame(mulberry32(7), d), cfg = DIFFICULTY[d];
    const ev = preIgnite(st, mulberry32(8));
    assert.strictEqual(ev.type, 'ignite');
    assert.strictEqual(st.ignited, 1); assert.strictEqual(st.t, 0);
    assert.strictEqual(st.wins.filter(w => w.f === 1).length, 1);
    assert.strictEqual(st.nextIgnite, cfg.igniteEvery);
    assert.strictEqual(st.wins[ev.idx].c, st.citizenAt[0] || null);
    const r = mulberry32(9);
    while (st.t < cfg.igniteEvery - 0.06) step(st, 0.05, NOIN, r);
    assert.strictEqual(st.ignited, 1, d + ' 太早起第 2 場');
    for (let i = 0; i < 4 && st.ignited < 2; i++) step(st, 0.05, NOIN, r);
    assert.strictEqual(st.ignited, 2, d + ' 應起第 2 場');
  }
  // 沒有空窗時 igniteOne 回 null 且不耗配額
  const full = createGame(mulberry32(1), 'easy'); full.wins.forEach(w => { w.f = 1; });
  assert.strictEqual(igniteOne(full, mulberry32(1)), null); assert.strictEqual(full.ignited, 0);
}

console.log('firecat-logic: ok');
