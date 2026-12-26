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
  const S = new Function('PX', extract('sprites') + '\nreturn { buildBall, buildCup, buildCupBroken };')(PX);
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
  // 兩位數字牌必須放得進杯寬
  assert.ok(S.buildCup(20).back.w >= 28, 'cup wide enough for plate');
  [0, 1, 2].forEach((i) => assert.ok(filled(S.buildCupBroken(i)) > 0, 'broken frame ' + i));
}

console.log('ok');
