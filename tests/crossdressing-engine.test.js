// 執行：node tests/crossdressing-engine.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert');

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console });
['games/shared/pixel.js', 'games/crossDressing/engine.js', 'games/crossDressing/items.js', 'games/crossDressing/palette.js'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
});
const CD = vm.runInContext('CD', ctx);
const PX = vm.runInContext('PX', ctx);
const items = vm.runInContext('CD_ITEMS', ctx);
const plain = (o) => JSON.parse(JSON.stringify(o)); // 跨 vm context 比對用

// turn
assert.strictEqual(CD.DIR_COUNT, 8);
assert.strictEqual(CD.turn(0, -1), 7);
assert.strictEqual(CD.turn(7, 1), 0);
assert.strictEqual(CD.turn(3, 1), 4);

// dirView
assert.deepStrictEqual(plain(CD.dirView(5)), { face: 'NE', flip: true });
assert.deepStrictEqual(plain(CD.dirView(6)), { face: 'E', flip: true });
assert.deepStrictEqual(plain(CD.dirView(2)), { face: 'E', flip: false });
assert.deepStrictEqual(plain(CD.dirView(0)), { face: 'S', flip: false });
assert.deepStrictEqual(plain(CD.dirView(7)), { face: 'SE', flip: true });
assert.deepStrictEqual(plain(CD.dirView(4)), { face: 'N', flip: false });

// motions / bob
assert.strictEqual(CD.MOTIONS.stand.frames, 2);
assert.strictEqual(CD.MOTIONS.walk.frames, 6);
assert.strictEqual(CD.MOTIONS.run.frames, 8);
assert.strictEqual(CD.MOTIONS.stand.ms, 500);
assert.strictEqual(CD.MOTIONS.walk.ms, 110);
assert.strictEqual(CD.MOTIONS.run.ms, 80);
const bobMax = { stand: 1, walk: 1, run: 2 };
Object.keys(bobMax).forEach((m) => {
  for (let f = 0; f < CD.MOTIONS[m].frames; f++) {
    const b = CD.bob(m, f);
    assert.ok(Number.isInteger(b) && b >= 0 && b <= bobMax[m], m + ' bob ' + f + ' = ' + b);
  }
});

// layers
assert.ok(!CD.layersFor('N').includes('eyes'));
assert.ok(!CD.layersFor('NE').includes('eyes'));
assert.deepStrictEqual(plain(CD.layersFor('S')), plain(CD.LAYERS));
assert.deepStrictEqual(plain(CD.LAYERS), ['skin', 'eyes', 'bottom', 'shoes', 'top', 'hair', 'acc']);

// partPose 範圍
const sizeOf = (part) => CD.PART_SIZE[part.replace(/[LR]$/, '')];
for (let d = 0; d < 8; d++) {
  const face = CD.dirView(d).face;
  Object.keys(CD.MOTIONS).forEach((m) => {
    for (let f = 0; f < CD.MOTIONS[m].frames; f++) {
      CD.PARTS.forEach((part) => {
        const p = CD.partPose(part, face, m, f), s = sizeOf(part);
        assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y), 'integer pose');
        assert.ok(p.x >= 0 && p.y >= 0 && p.x + s[0] <= 18 && p.y + s[1] <= 24, [part, face, m, f, p.x, p.y].join(' ') + ' out of bounds');
      });
    }
  });
}

// 腿擺動：側面 x 反相、正面 y 反相
['E', 'SE', 'NE'].forEach((face) => {
  const a0 = CD.partPose('legL', face, 'walk', 0), a3 = CD.partPose('legL', face, 'walk', 3);
  assert.notStrictEqual(a0.x, a3.x, face + ' legL 畫格0 與 3 位置應不同');
  [0, 1, 2, 3, 4, 5].forEach((f) => {
    const l = CD.partPose('legL', face, 'walk', f), r = CD.partPose('legR', face, 'walk', f);
    const base = CD.partPose('legL', face, 'stand', 0).x + CD.partPose('legR', face, 'stand', 0).x;
    assert.strictEqual(l.x + r.x, base, face + ' 左右腿 x 偏移應相反 f' + f);
    assert.strictEqual(l.y, r.y);
  });
});
['S', 'N'].forEach((face) => {
  const a0 = CD.partPose('legL', face, 'walk', 0), a3 = CD.partPose('legL', face, 'walk', 3);
  assert.notStrictEqual(a0.y, a3.y, face + ' legL 畫格0 與 3 位置應不同');
  [0, 1, 2, 3, 4, 5].forEach((f) => {
    const l = CD.partPose('legL', face, 'walk', f), r = CD.partPose('legR', face, 'walk', f);
    assert.strictEqual(l.y + r.y, 2 * CD.partPose('legL', face, 'stand', 0).y, face + ' 左右腿 y 偏移應相反 f' + f);
    assert.strictEqual(l.x, CD.partPose('legL', face, 'stand', 0).x);
  });
});

// compose
const bare = {};
CD.LAYERS.forEach((l) => { bare[l] = { id: null, color: 0 }; });
const skinItem = items.find((i) => i.layer === 'skin');
const eyesItem = items.find((i) => i.layer === 'eyes');
assert.ok(skinItem && eyesItem, 'need skin and eyes item');
const sel0 = Object.assign({}, bare, { skin: { id: skinItem.id, color: 0 } });
for (let d = 0; d < 8; d++) {
  Object.keys(CD.MOTIONS).forEach((m) => {
    for (let f = 0; f < CD.MOTIONS[m].frames; f++) {
      const g = CD.compose(sel0, items, d, m, f, false), o = CD.compose(sel0, items, d, m, f, true);
      assert.strictEqual(g.w, 18); assert.strictEqual(g.h, 24);
      assert.strictEqual(o.w, 20); assert.strictEqual(o.h, 26);
    }
  });
}
// 缺的層視為空；全空 sel 不拋錯
assert.doesNotThrow(() => CD.compose({}, items, 0, 'stand', 0, false));

// 左向 = 右向整張 flipX
{
  const sel = CD.randomOutfit(PX.rng(3), items);
  [[6, 2], [5, 3], [7, 1]].forEach(([l, r]) => {
    const a = CD.compose(sel, items, l, 'walk', 2, false);
    const b = PX.G.flipX(CD.compose(sel, items, r, 'walk', 2, false));
    assert.deepStrictEqual(plain(a.p), plain(b.p));
  });
  const a = CD.compose(sel0, items, 6, 'stand', 0, false);
  const b = PX.G.flipX(CD.compose(sel0, items, 2, 'stand', 0, false));
  assert.deepStrictEqual(plain(a.p), plain(b.p));
}

// N 無眼睛、S 有
{
  const eyesOnly = Object.assign({}, bare, { eyes: { id: eyesItem.id, color: 0 } });
  const count = (g) => g.p.reduce((n, row) => n + row.filter((c) => c !== '.').length, 0);
  assert.ok(count(CD.compose(eyesOnly, items, 0, 'stand', 0, false)) > 0, 'S 應有眼睛');
  assert.strictEqual(count(CD.compose(eyesOnly, items, 4, 'stand', 0, false)), 0, 'N 不應有眼睛');
  assert.strictEqual(count(CD.compose(eyesOnly, items, 3, 'stand', 0, false)), 0, 'NE 不應有眼睛');
  const s = CD.compose(sel0, items, 0, 'stand', 0, false), n = CD.compose(sel0, items, 4, 'stand', 0, false);
  const withEyes = Object.assign({}, sel0, { eyes: eyesOnly.eyes });
  assert.notDeepStrictEqual(plain(CD.compose(withEyes, items, 0, 'stand', 0, false).p), plain(s.p));
  assert.deepStrictEqual(plain(CD.compose(withEyes, items, 4, 'stand', 0, false).p), plain(n.p));
  // S 與 N 對同一 sel（含眼睛）結果不同
  assert.notDeepStrictEqual(plain(CD.compose(withEyes, items, 0, 'stand', 0, false).p), plain(CD.compose(withEyes, items, 4, 'stand', 0, false).p));
}

// 只用 16 色色票
{
  const sel = CD.randomOutfit(PX.rng(11), items);
  const g = CD.compose(sel, items, 1, 'run', 3, true);
  g.p.forEach((row) => row.forEach((c) => assert.ok(c === '.' || vm.runInContext('CD_PAL', ctx)[c], 'bad colour ' + c)));
}

// randomOutfit
{
  const a = CD.randomOutfit(PX.rng(7), items), b = CD.randomOutfit(PX.rng(7), items);
  assert.deepStrictEqual(plain(a), plain(b));
  for (let seed = 1; seed < 60; seed++) {
    const s = CD.randomOutfit(PX.rng(seed), items);
    CD.LAYERS.forEach((l) => {
      const e = s[l];
      assert.ok(e, 'layer ' + l);
      if (e.id === null) return;
      const it = items.find((i) => i.id === e.id);
      assert.ok(it, 'id exists ' + e.id);
      assert.strictEqual(it.layer, l);
      assert.ok(Number.isInteger(e.color) && e.color >= 0 && e.color < it.palettes.length);
    });
    assert.ok(s.skin.id !== null);
  }
}

// 款式資料完整性：5 朝向、尺寸符合 PART_SIZE
items.forEach((it) => {
  assert.ok(it.id && it.name && it.palettes.length >= 1, it.id);
  Object.keys(it.art).forEach((face) => {
    assert.ok(['S', 'SE', 'E', 'NE', 'N'].includes(face), it.id + ' face ' + face);
    Object.keys(it.art[face]).forEach((part) => {
      assert.ok(CD.PARTS.includes(part), it.id + ' part ' + part);
      const s = sizeOf(part), rows = it.art[face][part];
      assert.strictEqual(rows.length, s[1], it.id + ' ' + face + ' ' + part + ' height');
      rows.forEach((r) => assert.strictEqual(r.length, s[0], it.id + ' ' + face + ' ' + part + ' width'));
    });
  });
});
['skin', 'hair', 'top', 'bottom', 'shoes', 'acc', 'eyes'].forEach((l) => assert.ok(items.some((i) => i.layer === l), 'layer ' + l));

console.log('crossdressing-engine tests passed');
