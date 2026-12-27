// 執行：node tests/crossdressing-art.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert');

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console });
['games/shared/pixel.js', 'games/crossDressing/engine.js', 'games/crossDressing/palette.js', 'games/crossDressing/scene.js'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
});
const ART = vm.runInContext('CD_ART', ctx);
const PAL = vm.runInContext('CD_PAL', ctx);

const grids = [];
function check(name, g, w, h) {
  assert.ok(g && Array.isArray(g.p), `${name} 不是格子`);
  if (w !== undefined) assert.strictEqual(g.w, w, `${name} 寬 ${g.w} != ${w}`);
  if (h !== undefined) assert.strictEqual(g.h, h, `${name} 高 ${g.h} != ${h}`);
  assert.strictEqual(g.p.length, g.h, `${name} 列數 != h`);
  g.p.forEach((row, y) => assert.strictEqual(row.length, g.w, `${name} 第 ${y} 列長度 != w`));
  grids.push([name, g]);
  return g;
}
const str = (g) => g.p.map((r) => r.join('')).join('\n');

// 背景磚
check('bgTile', ART.bgTile(), 16, 16);

// 面板三種；frame 中心透明
['cream', 'plate', 'frame'].forEach((k) => check('panel ' + k, ART.panel(40, 24, k), 40, 24));
const fr = ART.panel(40, 24, 'frame');
assert.strictEqual(fr.p[12][20], '.', 'frame 中心應透明');
assert.notStrictEqual(ART.panel(40, 24, 'cream').p[12][20], '.', 'cream 中心不應透明');

// 按鈕三態；on 與 normal 不同
['normal', 'on', 'down'].forEach((s) => check('button ' + s, ART.button(30, 14, s), 30, 14));
assert.notStrictEqual(str(ART.button(30, 14, 'on')), str(ART.button(30, 14, 'normal')), 'on 與 normal 相同');
assert.notStrictEqual(str(ART.button(30, 14, 'down')), str(ART.button(30, 14, 'normal')), 'down 與 normal 相同');

// 圖示 18 個，10×10，互不相同且非空
const ICONS = ['skin', 'eyes', 'top', 'bottom', 'shoes', 'hair', 'acc', 'home', 'sound', 'mute',
  'left', 'right', 'motion', 'dice', 'rotate', 'outline', 'slow', 'check'];
const seen = new Map();
ICONS.forEach((n) => {
  const g = check('icon ' + n, ART.icon(n), 10, 10);
  assert.ok(g.p.some((r) => r.some((c) => c !== '.')), `icon ${n} 是空的`);
  const s = str(g);
  assert.ok(!seen.has(s), `icon ${n} 與 ${seen.get(s)} 相同`);
  seen.set(s, n);
});
assert.throws(() => ART.icon('nope'), /nope/, '未知圖示應拋錯');

// 場景與站立基準線
check('scene', ART.scene(60, 44), 60, 44);
const fy = ART.sceneFloorY(44);
assert.ok(Number.isInteger(fy) && fy >= 0 && fy <= 43, `sceneFloorY(44)=${fy}`);
check('scene 大', ART.scene(96, 70), 96, 70);

// 木架
check('shelf', ART.shelf(80));
assert.strictEqual(ART.shelf(80).w, 80, 'shelf 寬');
check('shelf 寬', ART.shelf(140), 140);

// 傢俱帶：尺寸鎖定（與 scene.js 檔頭註解一致）
check('furniture', ART.furniture(), 128, 44);

// 方向標籤
check('tag', ART.tag(36), 36);

// 每個非 '.' 字母皆在 CD_PAL
grids.forEach(([name, g]) => g.p.forEach((row, y) => row.forEach((c, x) => {
  if (c !== '.') assert.ok(Object.prototype.hasOwnProperty.call(PAL, c), `${name} (${x},${y}) 字母 ${c} 不在 CD_PAL`);
})));

// 純函式：同參數輸出相同
assert.strictEqual(str(ART.scene(60, 44)), str(ART.scene(60, 44)), 'scene 非決定性');
assert.strictEqual(str(ART.furniture()), str(ART.furniture()), 'furniture 非決定性');

console.log('crossdressing-art: ok');
