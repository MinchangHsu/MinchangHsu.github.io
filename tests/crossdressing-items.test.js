// 執行：node tests/crossdressing-items.test.js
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
const CD_PAL = vm.runInContext('CD_PAL', ctx);
const items = JSON.parse(JSON.stringify(vm.runInContext('CD_ITEMS', ctx)));
const FACES = ['S', 'SE', 'E', 'NE', 'N'];

// 每層款式數下限、每款色數下限
const MIN_STYLES = { skin: 1, eyes: 3, hair: 5, top: 5, bottom: 4, shoes: 3, acc: 4 };
const MIN_COLORS = { skin: 5, eyes: 6, hair: 6, top: 6, bottom: 6, shoes: 6, acc: 6 };
CD.LAYERS.forEach((layer) => {
  const n = items.filter((i) => i.layer === layer).length;
  assert.ok(n >= MIN_STYLES[layer], `${layer} 款式數 ${n} < ${MIN_STYLES[layer]}`);
});

// id 全域唯一、屬於已知層、有名稱
const ids = new Set();
items.forEach((it) => {
  assert.ok(!ids.has(it.id), `id 重複：${it.id}`);
  ids.add(it.id);
  assert.ok(CD.LAYERS.includes(it.layer), `${it.id} 層未知：${it.layer}`);
  assert.ok(typeof it.name === 'string' && it.name.length > 0 && it.name.length <= 6, `${it.id} 名稱需 1~6 字`);
  assert.ok(it.id === it.layer || it.id.indexOf(it.layer + '_') === 0, `${it.id} 應以 ${it.layer} 或 ${it.layer}_ 開頭`);
});
// Task 1 既有款式不改 id／名稱
[['skin', '身體'], ['eyes', '眼睛'], ['hair_short', '短髮'], ['top_tee', 'T 恤'],
  ['bottom_shorts', '短褲'], ['shoes_sneaker', '運動鞋'], ['acc_headband', '髮帶']].forEach(([id, name]) => {
  const it = items.find((i) => i.id === id);
  assert.ok(it && it.name === name, `既有款式 ${id} 被改動`);
});

items.forEach((it) => {
  const tag = it.id;
  // 色票
  assert.ok(it.palettes.length >= MIN_COLORS[it.layer], `${tag} 色數 ${it.palettes.length} < ${MIN_COLORS[it.layer]}`);
  it.palettes.forEach((pal, i) => {
    Object.keys(pal).forEach((k) => {
      assert.ok(['1', '2', '3', '4', '5'].includes(k), `${tag} palettes[${i}] 鍵 ${k} 非 1–5`);
      assert.ok(Object.prototype.hasOwnProperty.call(CD_PAL, pal[k]), `${tag} palettes[${i}][${k}]=${pal[k]} 不在 CD_PAL`);
    });
  });

  // 圖
  const used = new Set();
  Object.keys(it.art).forEach((f) => assert.ok(FACES.includes(f), `${tag} 未知朝向 ${f}`));
  FACES.forEach((f) => {
    const parts = it.art[f];
    if (it.layer === 'eyes' && (f === 'N' || f === 'NE')) return; // 背面看不到眼睛，引擎也不畫
    assert.ok(parts && Object.keys(parts).length > 0, `${tag} 朝向 ${f} 沒有任何部位圖`);
    Object.keys(parts).forEach((p) => {
      assert.ok(CD.PARTS.includes(p), `${tag} 未知部位 ${p}`);
      const size = CD.PART_SIZE[p.replace(/[LR]$/, '')];
      const rows = parts[p];
      assert.strictEqual(rows.length, size[1], `${tag} ${f}/${p} 列數`);
      rows.forEach((r, y) => {
        assert.strictEqual(r.length, size[0], `${tag} ${f}/${p} 第 ${y} 列長度`);
        assert.ok(/^[.12345]+$/.test(r), `${tag} ${f}/${p} 第 ${y} 列含非法字元：${r}`);
        for (const c of r) if (c !== '.') used.add(c);
      });
    });
  });
  // 用到的角色字母，每個 palette 都要有對應
  it.palettes.forEach((pal, i) => used.forEach((c) => {
    assert.ok(pal[c] !== undefined, `${tag} palettes[${i}] 缺字母 ${c}`);
  }));

  // 穿在預設身體上：8 方向 × 每色 × 各動作不拋錯，輸出格字母皆在 CD_PAL（無 1–5 殘留）
  for (let ci = 0; ci < it.palettes.length; ci++) {
    const sel = {};
    CD.LAYERS.forEach((l) => { sel[l] = { id: null, color: 0 }; });
    sel.skin = { id: 'skin', color: 0 };
    sel[it.layer] = { id: it.id, color: ci };
    for (let d = 0; d < CD.DIR_COUNT; d++) {
      Object.keys(CD.MOTIONS).forEach((m) => {
        const g = CD.compose(sel, items, d, m, 0, false);
        assert.strictEqual(g.w, 18);
        assert.strictEqual(g.h, 24);
        g.p.forEach((row, y) => row.forEach((c, x) => {
          assert.ok(c === '.' || (Object.prototype.hasOwnProperty.call(CD_PAL, c) && !'12345'.includes(c)),
            `${tag} 色 ${ci} 方向 ${d} ${m} (${x},${y}) 字母 ${c} 不在 CD_PAL 或為角色字母殘留`);
        }));
      });
    }
  }
});

// 膚色：每組 palette 有 1–5，值在 CD_PAL
{
  const skin = items.find((i) => i.id === 'skin');
  skin.palettes.forEach((pal, i) => ['1', '2', '3', '4', '5'].forEach((k) => {
    assert.ok(pal[k] !== undefined, `skin palettes[${i}] 缺 ${k}`);
    assert.ok(Object.prototype.hasOwnProperty.call(CD_PAL, pal[k]) && !'12345'.includes(pal[k]), `skin palettes[${i}][${k}]=${pal[k]} 不在 CD_PAL`);
  }));
  const countIn = (rows, ch) => rows.join('').split(ch).length - 1;
  // 正面有嘴（3）與腮紅（5）
  ['3', '5'].forEach((ch) => assert.ok(countIn(skin.art.S.head, ch) >= 1, `skin S 頭部缺 ${ch}`));
  // 背面無五官
  ['N', 'NE'].forEach((f) => ['3', '5'].forEach((ch) => {
    assert.strictEqual(countIn(skin.art[f].head, ch), 0, `skin ${f} 頭部不應有 ${ch}`);
  }));
}

// 眼睛：每款都有高光（4）
items.filter((i) => i.layer === 'eyes').forEach((it) => {
  const n = (it.art.S.head || []).join('').split('4').length - 1;
  assert.ok(n >= 1, `${it.id} 正面眼睛缺高光 4`);
});

// 雜點：每款每朝向每部位，不得有四鄰（同部位格內）全為 '.' 的孤立格
// 允許清單（刻意的單格）：目前無
const LONE_OK = new Set([]);
items.forEach((it) => Object.keys(it.art).forEach((f) => Object.keys(it.art[f]).forEach((p) => {
  const rows = it.art[f][p];
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (c === '.') return;
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const row = rows[y + dy];
      return row !== undefined && row[x + dx] !== undefined && row[x + dx] !== '.';
    });
    assert.ok(nb || LONE_OK.has(`${it.id}/${f}/${p}/${x},${y}`), `${it.id} ${f}/${p} (${x},${y}) 孤立格 ${c}`);
  }));
})));

console.log('crossdressing-items OK（' + items.length + ' 款）');
