/*
 * art.js — 悠閒農場美術
 * 沿用 shared/pixel.js 的 16 色色票與格子工具；一般 script，需先載入 pixel.js。
 * 一格地磚 = 16×16 邏輯像素；作物、人物都畫在 16×16 內（含 1 格輪廓）。
 */
var FM = (function () {
  'use strict';
  var G = PX.G, T = 16;

  // 小圖（不含輪廓）→ 加輪廓 → 水平置中、貼底，放進 16×16
  function sprite(rows, gap) {
    var w = 0; rows.forEach(function (r) { if (r.length > w) w = r.length; });
    var g = G.outlined(G.rows(rows.map(function (r) { return r + new Array(w - r.length + 1).join('.'); })));
    var o = G.make(T, T);
    G.blit(o, g, Math.floor((T - g.w) / 2), T - g.h - (gap === undefined ? 1 : gap));
    return o;
  }

  // ---- 地磚（沒有翻土這一步，田格一開始就是可播種的土）----
  function grass(seed) {
    var g = G.make(T, T), r = PX.rng(seed || 1), i;
    G.rect(g, 0, 0, T, T, 'G');
    for (i = 0; i < 5; i++) { var x = Math.floor(r() * 14), y = 1 + Math.floor(r() * 13); G.set(g, x, y, 'D'); G.set(g, x, y - 1, 'D'); }
    return g;
  }
  function soil(wet) { // 田土：一道一道的畦
    var g = G.make(T, T), y, x;
    G.rect(g, 0, 0, T, T, wet ? 'K' : 'T');
    for (y = 0; y < T; y++) for (x = 0; x < T; x++) {
      var furrow = (y % 4) === 3;
      g.p[y][x] = wet ? (furrow ? 'K' : 'T') : (furrow ? 'T' : (((x + y) % 5 === 0) ? 'E' : 'E'));
    }
    if (wet) { // 澆過水：土色變深，加幾個水亮點
      for (y = 0; y < T; y++) for (x = 0; x < T; x++) if ((y % 4) !== 3) g.p[y][x] = 'T';
      G.set(g, 3, 1, 'B'); G.set(g, 10, 5, 'B'); G.set(g, 6, 9, 'B'); G.set(g, 13, 13, 'B'); G.set(g, 2, 13, 'B');
    }
    return g;
  }
  // ---- 作物（4 階段：種子、發芽、長大、成熟）----
  var CROPS = {
    carrot: { name: '紅蘿蔔', kind: 'veg', stages: [
      ['E..E', '.E..'],
      ['G.G', '.G.', '.G.'],
      ['G.G.G', '.GDG.', '.GDG.', '..D..'],
      ['..G.D.G..', '.GDGDGDG.', 'G.GDGDG.G', '..GDGDG..', '...OOOO...', '....OO....']
    ] },
    tomato: { name: '番茄', kind: 'veg', stages: [
      ['E..E', '.E..'],
      ['G.G', '.G.', '.T.'],
      ['.G.G.', 'GGDGG', '.GDG.', '..T..', '..T..'],
      ['.G.G.G.', 'GGRGGRG', 'GDGDRGD', '.RGDGR.', '.GGTGG.', '...T...', '...T...']
    ] },
    corn: { name: '玉米', kind: 'veg', stages: [
      ['E..E', '.E..'],
      ['G.G', '.G.', '.G.'],
      ['..G..', '.GGG.', 'G.G.G', '..D..', '..D..', '..D..'],
      ['..GYG..', '.GGYGG.', 'G.GYG.G', '.GGYYG.', '..GYYG.', '..DGG..', '..D....', '..D....']
    ] },
    radish: { name: '白蘿蔔', kind: 'veg', stages: [
      ['E..E', '.E..'],
      ['G.G', '.G.', '.G.'],
      ['G.G.G', '.GDG.', '.GDG.', '..W..'],
      ['.G.DG.G.', 'GDGDGDG.', '.GDGDG..', '..PWWP..', '..WWWW..', '...WW...']
    ] },
    strawberry: { name: '草莓', kind: 'veg', stages: [
      ['E..E', '.E..'],
      ['G.G', '.G.', '.G.'],
      ['.GGDGG.', 'GGGGGGG', '.GGDGG.'],
      ['.GGDGG.', 'GRGGGRG', 'GGGRGGG', '.GRGGRG.', '..G..G..']
    ] },
    apple: { name: '蘋果', kind: 'tree', fruit: 'R' },
    orange: { name: '橘子', kind: 'tree', fruit: 'O' },
    cherry: { name: '櫻桃', kind: 'tree', fruit: 'P' }
  };
  var ORDER = ['carrot', 'tomato', 'corn', 'radish', 'strawberry', 'apple', 'orange', 'cherry'];

  // 果樹四階段：樹苗、小樹、大樹、結果
  function tree(fruit, stage) {
    var canopy = [
      '..GGGGGG..',
      '.GGGGDGGG.',
      'GGDGGGGGGG',
      'GGGGGGDGGG',
      '.GGGGGGGG.',
      '..GGDGGG..'
    ], trunk = ['....TT....', '....TT....', '....TT....'];
    if (stage === 0) return sprite(['.G.', 'GDG', '.T.', '.T.']);
    if (stage === 1) return sprite(['.GGG.', 'GGDGG', '.GGG.', '..T..', '..T..']);
    var rows = canopy.concat(trunk);
    if (stage === 3) {
      var spots = [[2, 1], [7, 1], [1, 3], [5, 3], [8, 4], [3, 5], [6, 2]];
      rows = rows.map(function (r, y) {
        var a = r.split('');
        spots.forEach(function (s) { if (s[1] === y && a[s[0]] === 'G') a[s[0]] = fruit; });
        return a.join('');
      });
      if (fruit === 'P') rows = rows.map(function (r) { return r.replace(/P/g, 'R'); }); // 櫻桃紅
    }
    return sprite(rows, 0);
  }

  var cache = {};
  function crop(id, stage) {
    var k = id + stage; if (cache[k]) return cache[k];
    var c = CROPS[id];
    cache[k] = c.kind === 'tree' ? tree(c.fruit, stage) : sprite(c.stages[stage]);
    return cache[k];
  }

  // 剪影（收藏庫還沒收集到時）：所有非透明格塗成 K 或 M
  function silhouette(g, c) {
    var o = G.make(g.w, g.h);
    for (var y = 0; y < g.h; y++) for (var x = 0; x < g.w; x++) if (g.p[y][x] !== '.') o.p[y][x] = c || 'M';
    return o;
  }

  // ---- 農夫（草帽）----
  var HAT = ['....YYYYYY....', '..YYYYYYYYYY..'];
  function farmerFront() {
    return sprite(HAT.concat([
      '....SSSSSS....', '....SKSSKS....', '....SSSSSS....', '.....SSSS.....',
      '...WWWWWWWW...', '..SWWWWWWWWS..', '..SWBBBBBBWS..', '...BBBBBBBB...', '...BBBBBBBB...',
      '....BB..BB....', '....TT..TT....'
    ]), 0);
  }
  function farmerBack() {
    return sprite(HAT.concat([
      '....YYYYYY....', '....SSSSSS....', '....SSSSSS....', '.....SSSS.....',
      '...WWWWWWWW...', '..SWWWWWWWWS..', '..SWBBBBBBWS..', '...BBBBBBBB...', '...BBBBBBBB...',
      '....BB..BB....', '....TT..TT....'
    ]), 0);
  }
  function farmerSide() { // 朝右；朝左用 flipX
    return sprite([
      '....YYYYYY...', '..YYYYYYYYYYY.', '....SSSSSS....', '....SSSSKS....', '....SSSSSS....', '.....SSSS.....',
      '....WWWWWW....', '....WWWWWWS...', '....WBBBBWS...', '....BBBBBB....', '....BBBBBB....',
      '.....BBBB.....', '.....TTTT.....'
    ], 0);
  }

  // ---- 工具圖示（12×12，給選單用）----
  function toolCan() {
    return G.outlined(G.rows([
      '..MM......', '.M..M..BB.', 'MMMMMMMBBB', 'MBBBBBMBB.', 'MBBBBBM...', 'MBBBBBM...', '.MMMMM....'
    ]));
  }
  function toolSeed() {
    return G.outlined(G.rows([
      '.TTTTTT.', 'TTYYYYTT', 'TTYGGYTT', 'TTYYYYTT', 'TTTTTTTT', 'TTTTTTTT', '.TTTTTT.'
    ]));
  }


  // ---- 長按挖除的進度圈（16×16）：沿 12×12 方框邊緣，從上方中間順時針畫 round(progress × 44) 格 ----
  var RING = (function () {
    var pts = [], x, y;
    for (x = 8; x <= 13; x++) pts.push([x, 2]);
    for (y = 3; y <= 13; y++) pts.push([13, y]);
    for (x = 12; x >= 2; x--) pts.push([x, 13]);
    for (y = 12; y >= 2; y--) pts.push([2, y]);
    for (x = 3; x <= 7; x++) pts.push([x, 2]);
    return pts;
  })();
  function ring(progress) {
    var g = G.make(T, T), n = Math.round(Math.max(0, Math.min(1, progress)) * RING.length);
    for (var i = 0; i < n; i++) G.set(g, RING[i][0], RING[i][1], 'W');
    return n ? G.outline(g, 'K') : g;
  }

  // ---- 澆水小水滴（8×8）----
  function drop() {
    return G.outlined(G.rows(['..BB..', '..BB..', '.BBBB.', 'BBWBBB', 'BBBBBB', '.BBBB.']));
  }

  return {
    ring: ring, drop: drop, T: T, CROPS: CROPS, ORDER: ORDER,
    grass: grass, soil: soil, crop: crop, silhouette: silhouette,
    farmerFront: farmerFront, farmerBack: farmerBack, farmerSide: farmerSide,
    toolCan: toolCan, toolSeed: toolSeed
  };
})();
