// 執行：node tests/farm-art.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert');

const read = f => fs.readFileSync(path.join(__dirname, '../games', f), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(read('shared/pixel.js') + ';' + read('farm/art.js') + ';this.FM = FM; this.PX = PX;', ctx);
const { FM, PX } = ctx;
const letters = Object.keys(PX.PAL).concat('.');
const count = g => g.p.reduce((n, r) => n + r.filter(c => c !== '.').length, 0);
const check = (g, name, w, h) => {
  assert.strictEqual(g.w, w, name + ' width'); assert.strictEqual(g.h, h, name + ' height');
  g.p.forEach(r => r.forEach(c => assert.ok(letters.includes(c), name + ' bad letter ' + c)));
};

assert.strictEqual(FM.ORDER.join(), 'carrot,tomato,corn,radish,strawberry,apple,orange,cherry');
FM.ORDER.forEach(id => { for (let s = 0; s < 4; s++) check(FM.crop(id, s), id + s, 16, 16); });
check(FM.grass(3), 'grass', 16, 16);
check(FM.soil(false), 'soil', 16, 16);
check(FM.soil(true), 'wet soil', 16, 16);
check(FM.farmerFront(), 'front', 16, 16);
check(FM.farmerBack(), 'back', 16, 16);
check(FM.farmerSide(), 'side', 16, 16);

check(FM.ring(0), 'ring0', 16, 16); check(FM.ring(0.5), 'ring.5', 16, 16); check(FM.ring(1), 'ring1', 16, 16);
assert.strictEqual(count(FM.ring(0)), 0);
assert.ok(count(FM.ring(1)) > 0);
assert.ok(count(FM.ring(0.5)) > 0 && count(FM.ring(0.5)) < count(FM.ring(1)));
assert.strictEqual(count(FM.ring(-1)), 0, 'progress clamps low');
assert.strictEqual(count(FM.ring(5)), count(FM.ring(1)), 'progress clamps high');

assert.strictEqual(FM.drop().w, 8);
check(FM.drop(), 'drop', 8, 8);
console.log('farm-art: ok');
