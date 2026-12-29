// 執行：node tests/firecat-art.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert');

const read = f => fs.readFileSync(path.join(__dirname, '../games', f), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(read('shared/pixel.js') + ';' + read('fireCat/art.js') + ';this.FA = FA; this.PX = PX;', ctx);
const { FA, PX } = ctx;
const letters = Object.keys(PX.PAL).concat('.');

assert.strictEqual(FA.catBack().w, 16); assert.strictEqual(FA.catBack().h, 18);
assert.strictEqual(FA.catCheer().w, 16);
assert.ok(FA.cushion().w >= 16);
assert.deepStrictEqual([FA.starEmpty().w, FA.starEmpty().h], [PX.G.star().w, PX.G.star().h]);
const t = FA.truck(0.5, false, false);
assert.deepStrictEqual([t.w, t.h], [FA.TW, FA.TH]);

// 所有精靈都能建立（列寬不一致會丟錯），且只用色票內的字母
const grids = [
  FA.catBack(), FA.dog(), FA.catCit(), FA.bubble(), FA.hydrant(), FA.arrow(), FA.warn(), FA.cushion(), FA.catCheer(), FA.starEmpty(),
  FA.catBackGray(), FA.catFrontJump(), FA.catReceptionist(), FA.catRoof(), FA.catRoofCheer(), FA.catRoof('W'), FA.catRoofCheer('Y'), FA.flame(8, 0), FA.flame(16, 1), FA.puff(4, true), FA.reticle('R'), FA.truck(0.2, true, true)
];
grids.forEach((g, i) => g.p.forEach(row => row.forEach(c => assert.ok(letters.includes(c), 'sprite ' + i + ' 用了色票外的字母 ' + c))));


// 序幕新精靈
assert.deepStrictEqual([FA.catBackGray().w, FA.catBackGray().h], [16, 18]);
assert.deepStrictEqual([FA.catFrontJump().w, FA.catFrontJump().h], [16, 19]);
assert.deepStrictEqual([FA.catReceptionist().w, FA.catReceptionist().h], [16, 24]);
{
  const a = FA.catBack(), b = FA.catBackGray(), flat = g => [].concat.apply([], g.p);
  a.p.forEach((row, y) => row.forEach((c, x) => assert.strictEqual(c === '.', b.p[y][x] === '.', '灰貓輪廓與橘貓背面不同 ' + x + ',' + y)));
  assert.ok(!flat(b).includes('O'), '灰貓不應有橘色');
  assert.ok(flat(b).includes('M') && flat(b).includes('B'), '灰貓應有灰毛與藍帽');
}

// 樓頂待救貓：兩姿勢同大小（腳底對齊），歡呼姿勢手舉高（最上排有毛色）
assert.deepStrictEqual([FA.catRoof().w, FA.catRoof().h], [12, 10]);
assert.deepStrictEqual([FA.catRoofCheer().w, FA.catRoofCheer().h], [12, 10]);
{
  const flat = g => [].concat.apply([], g.p);
  assert.ok(FA.catRoof('W').p.some(r => r.includes('W')) && !flat(FA.catRoof('W')).includes('O'), '換色貓不應殘留橘色');
  const up = g => g.p.filter(r => r[1] === 'O').length;  // 最外側（手臂）那欄的毛色格數
  assert.ok(up(FA.catRoofCheer()) > up(FA.catRoof()), '歡呼貓的手要舉得比待救貓高');
}

console.log('firecat-art: ok');
