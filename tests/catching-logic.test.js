// 執行：node tests/catching-logic.test.js
const fs = require('fs');
const path = require('path');
const assert = require('node:assert');

const html = fs.readFileSync(path.join(__dirname, '../games/catching/index.html'), 'utf8');
function extract(id) {
  const m = html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'));
  assert.ok(m, 'missing <script id="' + id + '">');
  return m[1];
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const L = new Function(extract('logic') + '\nreturn { CATCH, makeRound, catchResult, isCaught: typeof isCaught === "function" ? isCaught : null };')();
const { CATCH, makeRound, catchResult } = L;
const L2 = new Function(extract('logic') + '\nreturn { nextStreak: typeof nextStreak === "function" ? nextStreak : null, fxLevelFor: typeof fxLevelFor === "function" ? fxLevelFor : null };')();

// makeRound：基本形狀
{
  const rnd = mulberry32(1);
  for (let i = 0; i < 500; i++) {
    const r = makeRound(5, rnd);
    assert.ok(r.n >= 1 && r.n <= 5, 'n in range');
    assert.ok(r.balls.length === r.n + 2 || r.balls.length === r.n + 3, 'ball count n+2/n+3');
    assert.strictEqual(r.balls[0].at, 0, 'first ball at 0');
    r.balls.forEach((b, k) => {
      assert.ok(b.x >= 0.08 && b.x <= 0.92, 'x in range');
      if (k > 0) assert.ok(b.at > r.balls[k - 1].at, 'at strictly increasing');
    });
  }
}
// makeRound：相鄰球可達（任意跳過球後仍可達）
{
  const rnd = mulberry32(2);
  for (let i = 0; i < 500; i++) {
    const r = makeRound(20, rnd);
    for (let k = 1; k < r.balls.length; k++) {
      const need = Math.abs(r.balls[k].x - r.balls[k - 1].x) / CATCH.CUP_SPEED * 1000;
      assert.ok(need <= r.balls[k].at - r.balls[k - 1].at + 1e-6, 'reachable');
    }
  }
}
// makeRound：N = 1
{
  const rnd = mulberry32(3);
  for (let i = 0; i < 500; i++) {
    const r = makeRound(1, rnd);
    assert.strictEqual(r.n, 1);
    assert.ok(r.balls.length === 3 || r.balls.length === 4);
  }
}
// 特殊球：N ≤ 10 全是 1 分球；N > 10 一定有特殊球（3/5/7/9），且存在一組球總分剛好 N
{
  const rnd = mulberry32(7);
  const reachableSum = (vals, target) => { const dp = new Set([0]); vals.forEach((v) => [...dp].forEach((t) => { if (t + v <= target) dp.add(t + v); })); return dp.has(target); };
  let sawBig = 0, sawSmall = 0;
  for (let i = 0; i < 2000; i++) {
    const r = makeRound(20, rnd);
    r.balls.forEach((b) => assert.ok([1, 3, 5, 7, 9].includes(b.v), 'ball value in set'));
    const vals = r.balls.map((b) => b.v);
    assert.ok(reachableSum(vals, r.n), 'exact sum n=' + r.n + ' vals=' + vals);
    if (r.n <= 10) {
      sawSmall++;
      assert.ok(vals.every((v) => v === 1), 'n<=10 all value 1');
      assert.ok(vals.length === r.n + 2 || vals.length === r.n + 3);
    } else {
      sawBig++;
      assert.ok(vals.some((v) => v > 1), 'n>10 has special ball, n=' + r.n);
      assert.ok(vals.length <= 10, 'n>10 ball count stays small, got ' + vals.length);
    }
  }
  assert.ok(sawBig > 0 && sawSmall > 0);
  // 相鄰球可達性在新出題下仍成立
  const rnd2 = mulberry32(8);
  for (let i = 0; i < 500; i++) {
    const r = makeRound(20, rnd2);
    for (let k = 1; k < r.balls.length; k++) {
      assert.ok(Math.abs(r.balls[k].x - r.balls[k - 1].x) / CATCH.CUP_SPEED * 1000 <= r.balls[k].at - r.balls[k - 1].at + 1e-6);
    }
  }
}

// catchResult
assert.strictEqual(catchResult(5, 6, 6, 8), 'break');
assert.strictEqual(catchResult(5, 5, 8, 8), 'win');
assert.strictEqual(catchResult(5, 5, 6, 8), 'playing');
assert.strictEqual(catchResult(5, 4, 8, 8), 'short');
assert.strictEqual(catchResult(5, 4, 6, 8), 'playing');

// isCaught（Task 3）
{
  const { isCaught } = L;
  assert.ok(isCaught, 'isCaught defined');
  assert.strictEqual(isCaught(0.5, 0.5, 0.1), true);
  assert.strictEqual(isCaught(0.6, 0.5, 0.1), true, 'boundary inclusive');
  assert.strictEqual(isCaught(0.61, 0.5, 0.1), false);
  assert.strictEqual(isCaught(0.39, 0.5, 0.1), false);
  assert.strictEqual(isCaught(0.4, 0.5, 0.1), isCaught(0.4, 0.5, 0.1), 'pure');
}

// 精靈（Task 2）
{
  const PX = new Function(fs.readFileSync(path.join(__dirname, '../games/shared/pixel.js'), 'utf8') + '\nreturn PX;')();
  const S = new Function('PX', extract('sprites') + '\nreturn { buildBall, buildCup, buildCupBroken, buildTarget, cupLayout, ballSize };')(PX);
  const filled = (g) => g.p.reduce((a, r) => a + r.filter((c) => c !== '.').length, 0);
  assert.ok(filled(S.buildBall()) > 0, 'ball non-empty');
  [1, 5, 10, 20].forEach((n) => {
    const c = S.buildCup(n);
    assert.ok(filled(c.back) > 0 && filled(c.front) > 0, 'cup layers non-empty n=' + n);
    assert.ok(c.inner.w > 0 && c.inner.h > 0, 'inner size');
    assert.ok(c.inner.x >= 0 && c.inner.y >= 0 && c.inner.x + c.inner.w <= c.back.w && c.inner.y + c.inner.h <= c.back.h, 'inner inside cup n=' + n);
    assert.strictEqual(c.back.w, c.front.w);
    assert.strictEqual(c.back.h, c.front.h);
  });
  // 目標數字改顯示在畫面最上方（#target），杯子本身不再帶數字牌，高度因此縮短
  assert.ok(S.buildCup(5).back.h <= 50, 'cup has no plate area');
  assert.ok(S.buildTarget(7).w > 0 && S.buildTarget(20).w > S.buildTarget(7).w, 'target plate grows with digits');
  [0, 1, 2].forEach((i) => assert.ok(filled(S.buildCupBroken(i)) > 0, 'broken frame ' + i));
  // 特殊球：1 分 7×7，其餘 11×11 且每種分值畫法不同
  assert.strictEqual(S.buildBall(1).w, 7);
  [3, 5, 7, 9].forEach((v) => assert.strictEqual(S.buildBall(v).w, 11, 'special ball size ' + v));
  assert.notStrictEqual(JSON.stringify(S.buildBall(3).p), JSON.stringify(S.buildBall(5).p));
  assert.strictEqual(S.ballSize(1), 7); assert.strictEqual(S.ballSize(9), 11);
  // 杯內排列：每顆都在杯內寬度範圍內，且位置互不相同
  const inner = S.buildCup().inner;
  const lay = S.cupLayout([9, 9, 7, 5, 3, 1, 1, 1, 9, 9]);
  assert.strictEqual(lay.length, 10);
  lay.forEach((q) => assert.ok(q.x >= inner.x && q.x + q.s <= inner.x + inner.w, 'layout inside cup width'));
  assert.strictEqual(new Set(lay.map((q) => q.x + ',' + q.y)).size, lay.length, 'unique positions');
  assert.deepStrictEqual(S.cupLayout([1, 1]), S.cupLayout([1, 1, 3]).slice(0, 2), 'prefix stable');
}

// 連勝與煙火等級（比照 fishing：連續過關越多煙火越大，上限 5 級）
{
  const { nextStreak, fxLevelFor } = L2;
  assert.ok(nextStreak && fxLevelFor, 'streak helpers defined');
  assert.strictEqual(nextStreak(0, 'win'), 1);
  assert.strictEqual(nextStreak(4, 'win'), 5);
  assert.strictEqual(nextStreak(4, 'break'), 0);
  assert.strictEqual(nextStreak(4, 'short'), 0);
  assert.strictEqual(fxLevelFor(1), 1);
  assert.strictEqual(fxLevelFor(5), 5);
  assert.strictEqual(fxLevelFor(9), 5, 'capped at 5');
}
// shared/fx.js：煙火粒子
{
  const PX = new Function(fs.readFileSync(path.join(__dirname, '../games/shared/pixel.js'), 'utf8') + '\nreturn PX;')();
  const F = new Function('PX', fs.readFileSync(path.join(__dirname, '../games/shared/fx.js'), 'utf8') + '\nreturn { FX_LEVELS, fxPieces, fxPos };')(PX);
  assert.strictEqual(F.FX_LEVELS.length, 5);
  assert.strictEqual(F.fxPieces(1, Math.random, 160, 100).length, 18, 'level 1 = 18 pieces');
  assert.ok(F.fxPieces(5, Math.random, 160, 100).length > F.fxPieces(2, Math.random, 160, 100).length);
  const pos = F.fxPos(F.fxPieces(3, Math.random, 160, 100)[0], 0.5);
  assert.ok(isFinite(pos.x) && isFinite(pos.y));
}

console.log('ok');
