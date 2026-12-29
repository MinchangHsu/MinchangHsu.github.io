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
  FA.flame(8, 0), FA.flame(16, 1), FA.puff(4, true), FA.reticle('R'), FA.truck(0.2, true, true)
];
grids.forEach((g, i) => g.p.forEach(row => row.forEach(c => assert.ok(letters.includes(c), 'sprite ' + i + ' 用了色票外的字母 ' + c))));

console.log('firecat-art: ok');
