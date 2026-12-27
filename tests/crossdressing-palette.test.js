// 執行：node tests/crossdressing-palette.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert');

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console });
['games/shared/pixel.js', 'games/crossDressing/engine.js', 'games/crossDressing/palette.js'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
});
const CD = vm.runInContext('CD', ctx);
const PAL = JSON.parse(JSON.stringify(vm.runInContext('CD_PAL', ctx)));
const TONES = JSON.parse(JSON.stringify(vm.runInContext('CD_TONES', ctx)));

const keys = Object.keys(PAL);
assert.ok(keys.length >= 48 && keys.length <= 60, `色數 ${keys.length} 不在 48–60`);
keys.forEach((k) => {
  assert.strictEqual(k.length, 1, `鍵 ${k} 長度不為 1`);
  assert.ok(/^[A-Za-z0-9]$/.test(k), `鍵 ${k} 非英數`);
  // 1–5 與 '.' 是款式的角色字母／透明，不可當色票鍵（否則缺角色字母會被默默當成有效色）
  assert.ok(!/[1-5.]/.test(k), `鍵 ${k} 與款式角色字母衝突`);
  assert.ok(/^#[0-9a-f]{6}$/.test(PAL[k]), `${k} 色值不合法：${PAL[k]}`);
});
'KWROYGDACBPVTSEM'.split('').forEach((k) => assert.ok(PAL[k], `缺原鍵 ${k}`));

const lum = (h) => {
  const n = parseInt(h.slice(1), 16);
  return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
};
// K 為最深
keys.forEach((k) => { if (k !== 'K') assert.ok(lum(PAL.K) < lum(PAL[k]), `K 不是最深：${k}`); });
assert.ok(lum(PAL.W) > 240, 'W 應近白');
assert.ok(lum(PAL.S) > lum(PAL.E), 'S 應比 E 亮');

assert.ok(TONES.skin.length >= 4 && TONES.hair.length >= 4 && TONES.cloth.length >= 8, '色階項數不足');
['skin', 'hair', 'cloth'].forEach((g) => TONES[g].forEach((t) => {
  assert.ok(typeof t.name === 'string' && t.name, `${g} 缺名稱`);
  assert.strictEqual(t.keys.length, 3, `${t.name} keys 長度`);
  t.keys.forEach((k) => assert.ok(PAL[k], `${t.name} 鍵 ${k} 不在 CD_PAL`));
  assert.ok(lum(PAL[t.keys[0]]) > lum(PAL[t.keys[1]]) && lum(PAL[t.keys[1]]) > lum(PAL[t.keys[2]]), `${t.name} 非亮→暗`);
}));

// 基調：薰衣草紫、奶油各至少 3 階（由亮到暗）
[['lavender', 'lmno'], ['cream', 'qrs']].forEach(([n, ks]) => {
  const l = ks.split('').map((k) => lum(PAL[k]));
  for (let i = 1; i < l.length; i++) assert.ok(l[i - 1] > l[i], `${n} 階非遞減`);
});

// CD.paint
const calls = [];
const cv = {
  style: { setProperty() {} },
  getContext() { return { clearRect() {}, set fillStyle(v) { calls.push(v); }, fillRect() {} }; }
};
const out = CD.paint(cv, { w: 2, h: 1, p: ['AB'] });
assert.strictEqual(out, cv);
assert.deepStrictEqual(calls, [PAL.A, PAL.B]);
assert.strictEqual(cv.width, 2);
assert.strictEqual(cv.className, 'px');
assert.throws(() => CD.paint(cv, { w: 1, h: 1, p: ['!'] }), /unknown color/);
assert.strictEqual(typeof CD.toCanvas, 'function');
assert.strictEqual(typeof CD.cssVars, 'function');
console.log('crossdressing-palette ok');
