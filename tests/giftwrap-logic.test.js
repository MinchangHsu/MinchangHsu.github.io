// 執行：node tests/giftwrap-logic.test.js
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');

const html = fs.readFileSync(path.join(__dirname, '../games/giftWrap/index.html'), 'utf8');
const m = html.match(/<script id="logic">([\s\S]*?)<\/script>/);
assert.ok(m, 'missing <script id="logic">');
const L = new Function(m[1] + '\nreturn { GW, SHAPES, newBoard, newPiece, newHand, canPlace, anyPlacement, hasMove, applyPlace, createGame, play, totalBoxes, REWARDS, ITEM_ORDER, rollReward, rollBoxes, sumRewards, fireworkLevel, DIFFICULTY, hand: null };')();
const { GW, SHAPES, newBoard, newPiece, newHand, canPlace, hasMove, applyPlace, createGame, play, totalBoxes } = L;
const shape = id => SHAPES.find(s => s.id === id);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 放置規則：不可出界、不可重疊
{
  const b = newBoard();
  assert.ok(canPlace(b, shape('sq'), 3, 3));
  assert.ok(!canPlace(b, shape('sq'), 4, 4), '田字不可出界');
  assert.ok(!canPlace(b, shape('h3'), 0, 3), '橫三不可出界');
  b[0][0] = 'red';
  assert.ok(!canPlace(b, shape('s1'), 0, 0), '不可重疊');
}
// 消一行：5 格一般方塊 = 5 分
{
  const b = newBoard();
  for (let c = 0; c < 4; c++) b[2][c] = 'red';
  const r = applyPlace(b, { shape: shape('s1'), kind: 'grn' }, 2, 4);
  assert.strictEqual(r.cleared.length, 5);
  assert.strictEqual(r.normal, 5); assert.strictEqual(r.gold, 0);
  assert.ok(b[2].every(x => x === null));
}
// 黃金方塊每格 5 分；行列交會只算一次
{
  const b = newBoard();
  for (let c = 0; c < 5; c++) if (c !== 2) b[2][c] = 'red';
  for (let r = 0; r < 5; r++) if (r !== 2) b[r][2] = 'wht';
  const r = applyPlace(b, { shape: shape('s1'), kind: 'gld' }, 2, 2);
  assert.strictEqual(r.cleared.length, 9, '十字 9 格');
  assert.strictEqual(r.gold, 5); assert.strictEqual(r.normal, 8);
}
// 沒消除就不得分
{
  const b = newBoard();
  const r = applyPlace(b, { shape: shape('sq'), kind: 'red' }, 0, 0);
  assert.strictEqual(r.cleared.length, 0); assert.strictEqual(r.normal + r.gold, 0);
}
// 一個方塊整塊同色；黃金機率約 20%
{
  const rnd = mulberry32(1); let gold = 0; const N = 5000;
  for (let i = 0; i < N; i++) { const p = newPiece(rnd); assert.ok(['red', 'grn', 'wht', 'gld'].includes(p.kind)); if (p.kind === 'gld') gold++; }
  assert.ok(Math.abs(gold / N - GW.GOLD_RATE) < 0.03, 'gold rate ' + gold / N);
  assert.strictEqual(newHand(rnd).length, 3);
}
// 無空位 → hasMove false
{
  const b = newBoard();
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (!(r === 0 && c === 0)) b[r][c] = 'red';
  assert.ok(hasMove(b, [{ shape: shape('s1'), kind: 'red' }, null, null]));
  assert.ok(!hasMove(b, [{ shape: shape('sq'), kind: 'red' }, null, null]));
}
// 完整對局：15 次放置後結束 'done'，或放不下時 'stuck'；分數與箱數一致
for (let seed = 1; seed <= 200; seed++) {
  const rnd = mulberry32(seed), st = createGame(rnd);
  let guard = 0, normal = 0, gold = 0;
  while (!st.over && guard++ < 100) {
    let done = false;
    for (let s = 0; s < 3 && !done; s++) {
      if (!st.hand[s]) continue;
      for (let r = 0; r < 5 && !done; r++) for (let c = 0; c < 5 && !done; c++) {
        const res = play(st, s, r, c, rnd);
        if (res) { normal += res.normal; gold += res.gold + (res.perfect ? GW.PERFECT_GOLD : 0); done = true; }
      }
    }
    assert.ok(done || st.over, 'hasMove 為真卻找不到位置');
  }
  assert.ok(st.over === 'done' || st.over === 'stuck');
  assert.ok(st.moves <= GW.ROUNDS * GW.HAND);
  if (st.over === 'done') assert.strictEqual(st.moves, st.rounds * 3);
  assert.strictEqual(st.normal, normal); assert.strictEqual(st.gold, gold);
  assert.strictEqual(totalBoxes(st), normal + gold);
  assert.strictEqual(play(st, 0, 0, 0, rnd), null, '結束後不可再放');
}
// 獎勵表：各表機率合計 100、道具 id 都在顯示順序內
{
  const { REWARDS, ITEM_ORDER, rollReward, rollBoxes, sumRewards } = L;
  for (const tier of ['normal', 'gold']) {
    const sum = REWARDS[tier].reduce((a, x) => a + x.pct, 0);
    assert.ok(Math.abs(sum - 100) < 1e-9, tier + ' pct sum ' + sum);
    REWARDS[tier].forEach(x => assert.ok(ITEM_ORDER.includes(x.id), x.id));
  }
  assert.strictEqual(REWARDS.normal.length, 7); assert.strictEqual(REWARDS.gold.length, 9);
  // 抽樣分佈接近表上機率
  for (const tier of ['normal', 'gold']) {
    const rnd = mulberry32(7), cnt = {}, N = 40000;
    for (let i = 0; i < N; i++) { const it = rollReward(tier, rnd); cnt[it.id] = (cnt[it.id] || 0) + 1; }
    REWARDS[tier].forEach(x => assert.ok(Math.abs(cnt[x.id] / N * 100 - x.pct) < 1, tier + ' ' + x.id));
  }
  // 開箱數 = 一般 + 黃金；黃金箱排前面；加總正確
  const st = { normal: 3, gold: 10 };
  const boxes = rollBoxes(st, mulberry32(3));
  assert.strictEqual(boxes.length, 13);
  assert.ok(boxes.slice(0, 10).every(b => b.tier === 'gold') && boxes.slice(10).every(b => b.tier === 'normal'));
  const sums = sumRewards(boxes);
  assert.strictEqual(sums.reduce((a, x) => a + x.total, 0), boxes.reduce((a, b) => a + b.item.qty, 0));
  assert.deepStrictEqual(sums.map(x => x.id), ITEM_ORDER.filter(id => sums.some(x => x.id === id)));
}
// 煙火等級隨開箱數遞增，1~5 級，0 箱不放
{
  const { fireworkLevel } = L;
  assert.strictEqual(fireworkLevel(0), 0);
  const seq = [1, 4, 5, 9, 10, 19, 20, 39, 40, 500].map(fireworkLevel);
  assert.deepStrictEqual(seq, [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
}
// 難度：回合數與黃金機率；未知難度退回中等
{
  const { DIFFICULTY } = L;
  assert.deepStrictEqual(Object.keys(DIFFICULTY), ['easy', 'normal', 'hard']);
  assert.strictEqual(createGame(mulberry32(1), 'easy').rounds, 5);
  assert.strictEqual(createGame(mulberry32(1), 'hard').rounds, 4);
  assert.strictEqual(createGame(mulberry32(1)).rounds, 5);
  assert.strictEqual(createGame(mulberry32(1), 'x').rounds, 5);
  for (const d of ['easy', 'normal', 'hard']) {
    const rnd = mulberry32(11); let gold = 0; const N = 6000;
    for (let i = 0; i < N; i++) if (newPiece(rnd, DIFFICULTY[d].goldRate).kind === 'gld') gold++;
    assert.ok(Math.abs(gold / N - DIFFICULTY[d].goldRate) < 0.03, d + ' gold ' + gold / N);
  }
  // 各難度打完整局，步數 = 回合數 × 3（或放不下提前結束）
  for (const d of ['easy', 'hard']) {
    const rnd = mulberry32(5), st = createGame(rnd, d); let g = 0;
    while (!st.over && g++ < 200) { outer: for (let s = 0; s < 3; s++) { if (!st.hand[s]) continue; for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (play(st, s, r, c, rnd)) break outer; } }
    assert.ok(st.over); assert.ok(st.moves <= st.rounds * 3);
  }
}
// 完美消除：消除後棋盤全空 → 額外 3 個黃金箱；還有剩的不算
{
  const rnd = mulberry32(2);
  const mkSt = () => { const st = createGame(rnd, 'normal'); st.hand = [{ shape: shape('s1'), kind: 'red' }, { shape: shape('s1'), kind: 'red' }, { shape: shape('s1'), kind: 'red' }]; return st; };
  let st = mkSt();
  for (let c = 0; c < 4; c++) st.board[0][c] = 'wht';
  let res = play(st, 0, 0, 4, rnd);
  assert.ok(res.perfect, '全清');
  assert.strictEqual(st.normal, 5); assert.strictEqual(st.gold, 3); assert.strictEqual(st.perfects, 1);
  assert.strictEqual(totalBoxes(st), 8);
  st = mkSt();
  for (let c = 0; c < 4; c++) st.board[0][c] = 'wht';
  st.board[3][3] = 'grn';
  res = play(st, 0, 0, 4, rnd);
  assert.ok(!res.perfect, '還有剩的不算'); assert.strictEqual(st.gold, 0); assert.strictEqual(st.perfects, 0);
  st = mkSt();
  res = play(st, 0, 2, 2, rnd);
  assert.ok(!res.perfect, '沒消除不算（單格放在空盤）');
  // 黃金格全清：5 + 3
  st = mkSt();
  for (let c = 0; c < 4; c++) st.board[1][c] = 'gld';
  res = play(st, 0, 1, 4, rnd);
  assert.ok(res.perfect); assert.strictEqual(st.gold, 3 + 4 * 5);
}
console.log('giftwrap-logic: all passed');
