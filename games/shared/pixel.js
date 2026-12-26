/*
 * pixel.js — 遊戲樂園共用像素美術工具（一般 script，非 ES module，file:// 可用）
 *
 * ===== 美術規格 =====
 * 畫格   ：全部以「邏輯像素」格子繪製，一格 = 1 個邏輯像素；螢幕上 1 邏輯像素 = S 個 CSS px，
 *          S 為整數（PX.pickScale 依視窗大小挑選，視窗縮放後重算），全遊戲像素大小一致。
 *          顯示用 image-rendering: pixelated；canvas 一律 imageSmoothingEnabled = false。
 * 色票   ：全遊戲共用 16 色（下方 PAL），一格一色；不用漸層、不用半透明、不用反鋸齒。
 *          資料用字串陣列，每個字母對應一色，'.' = 透明。
 * 錨點   ：精靈左上角為 (0,0)；魚只畫朝右，朝左用 CSS scaleX(-1) 鏡射；數字另畫一層不鏡射。
 * 圖層   ：精靈拆成圖層（尾/鰭/身體/花紋/眼睛/標牌），用「角色字母 → 色票字母」的 map 換色衍生，
 *          共用同一套組合規則；輪廓線（K）最後統一加。
 * 繪製   ：場景由遠到近：天空 → 雲 → 水 → 沙 → 後排水草 → 魚 → 前排水草 → UI。
 * 字型   ：自製 5×7 點陣字（0-9 與 '-'），k 倍放大時每個字格 = k×k 邏輯像素（仍是同一種像素大小）。
 * 不引用任何外部圖檔、字型、網址。
 */
var PX = (function () {
  'use strict';

  // ---- 色票（16 色）----
  // 方案3「低飽和海洋」：16 個字母固定，新造型不得再加色
  var PAL = {
    K: '#1d2b3a', // 輪廓／深色字
    W: '#f7fbfc', // 白
    R: '#e2725b', // 紅（珊瑚紅）
    O: '#ec9a4e', // 橘
    Y: '#f0d37a', // 黃
    G: '#6fc29b', // 綠（淺水區不當魚的主體色，只作花紋）
    D: '#2f8f78', // 深綠
    A: '#cdeff2', // 天空淺藍
    C: '#7ccbd6', // 水（淺）
    B: '#3b8fb0', // 水（深）／藍
    P: '#ee9db5', // 粉紅
    V: '#9a8fd0', // 紫
    T: '#7b5a3c', // 棕
    S: '#f1deb0', // 沙
    E: '#d3b27c', // 深沙／淺棕
    M: '#a3b1bd'  // 灰
  };

  // ---- 5×7 點陣字 ----
  var FONT = {
    '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
    '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
    '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
    '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
    '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000']
  };

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- 格子（grid）：{w,h,p[y][x]}，p 內是色票字母或 '.' ----
  var G = {};
  G.make = function (w, h) {
    var p = [];
    for (var y = 0; y < h; y++) { var row = []; for (var x = 0; x < w; x++) row.push('.'); p.push(row); }
    return { w: w, h: h, p: p };
  };
  G.rows = function (rows, map) {
    var w = rows[0].length, g = G.make(w, rows.length);
    for (var y = 0; y < rows.length; y++) {
      if (rows[y].length !== w) throw new Error('row ' + y + ' length ' + rows[y].length + ' != ' + w);
      for (var x = 0; x < w; x++) { var c = rows[y].charAt(x); g.p[y][x] = (map && map[c]) || c; }
    }
    return g;
  };
  G.set = function (g, x, y, c) { if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.p[y][x] = c; };
  G.get = function (g, x, y) { return (x >= 0 && y >= 0 && x < g.w && y < g.h) ? g.p[y][x] : '.'; };
  G.rect = function (g, x, y, w, h, c) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) G.set(g, x + i, y + j, c); };
  G.blit = function (dst, src, x, y, map) {
    for (var j = 0; j < src.h; j++) for (var i = 0; i < src.w; i++) {
      var c = src.p[j][i];
      if (c !== '.') G.set(dst, x + i, y + j, (map && map[c]) || c);
    }
  };
  G.flipX = function (g) {
    var o = G.make(g.w, g.h);
    for (var y = 0; y < g.h; y++) for (var x = 0; x < g.w; x++) o.p[y][g.w - 1 - x] = g.p[y][x];
    return o;
  };
  // 輪廓線：與非透明格上下左右相鄰的透明格塗成 c（就地，圖四周需留 1 格空白）
  G.outline = function (g, c) {
    var snap = [], x, y;
    for (y = 0; y < g.h; y++) snap.push(g.p[y].slice());
    for (y = 0; y < g.h; y++) for (x = 0; x < g.w; x++) {
      if (snap[y][x] !== '.') continue;
      if ((y > 0 && snap[y - 1][x] !== '.') || (y < g.h - 1 && snap[y + 1][x] !== '.') ||
          (x > 0 && snap[y][x - 1] !== '.') || (x < g.w - 1 && snap[y][x + 1] !== '.')) g.p[y][x] = c;
    }
    return g;
  };
  // 外擴 1 格再加輪廓
  G.outlined = function (g, c) {
    var o = G.make(g.w + 2, g.h + 2);
    G.blit(o, g, 1, 1);
    return G.outline(o, c || 'K');
  };

  // ---- 點陣字 ----
  G.textSize = function (str, k) { return { w: str.length * 5 * k + (str.length - 1) * k, h: 7 * k }; };
  G.text = function (g, str, x, y, c, k) {
    k = k || 1;
    for (var n = 0; n < str.length; n++) {
      var f = FONT[str.charAt(n)]; if (!f) continue;
      var ox = x + n * 6 * k;
      for (var r = 0; r < 7; r++) for (var q = 0; q < 5; q++) {
        if (f[r].charAt(q) === '1') G.rect(g, ox + q * k, y + r * k, k, k, c);
      }
    }
  };
  G.textGrid = function (str, c, k) {
    k = k || 1; var s = G.textSize(str, k), g = G.make(s.w, s.h);
    G.text(g, str, 0, 0, c, k); return g;
  };

  // ---- 面板／按鈕／數字牌 ----
  // 圓角（缺角）像素面板：黑框 + 填色；shadow = 底部黑色厚度（立體感）；hl = 上緣白色高光
  G.panel = function (w, h, fill, shadow, hl) {
    shadow = shadow || 0;
    var g = G.make(w, h), bh = h - shadow;
    G.rect(g, 0, 0, w, bh, 'K');
    G.rect(g, 1, 1, w - 2, bh - 2, fill);
    G.set(g, 0, 0, '.'); G.set(g, w - 1, 0, '.'); G.set(g, 0, bh - 1, '.'); G.set(g, w - 1, bh - 1, '.');
    if (shadow) G.rect(g, 1, bh, w - 2, shadow, 'K');
    if (hl && fill !== 'W') G.rect(g, 2, 1, w - 4, 1, 'W');
    return g;
  };
  G.button = function (inner, fill, padX, padY, shadow) {
    shadow = (shadow === undefined) ? 2 : shadow;
    var w = inner.w + 2 * (padX + 1), bh = inner.h + 2 * (padY + 1);
    var g = G.panel(w, bh + shadow, fill, shadow, true);
    G.blit(g, inner, 1 + padX, 1 + padY);
    return g;
  };
  // 數字牌：淺色底 + 深色字
  G.numberPlate = function (str, k, fill, ink, padX, padY) {
    var t = G.textGrid(str, ink || 'K', k);
    var g = G.panel(t.w + 2 * (padX + 1), t.h + 2 * (padY + 1), fill || 'W', 0, false);
    G.blit(g, t, 1 + padX, 1 + padY);
    return g;
  };

  // ---- 共用圖示 ----
  G.iconHome = function () {
    return G.rows([
      '.....RR.....', '....RRRR....', '...RRRRRR...', '..RRRRRRRR..', '.RRRRRRRRRR.', 'RRRRRRRRRRRR',
      '..WWWWWWWW..', '..WWWWWWWW..', '..WWWTTWWW..', '..WWWTTWWW..', '..WWWTTWWW..', '..WWWTTWWW..'
    ]);
  };
  G.iconLevel = function () { // 「12」
    var g = G.make(12, 12); G.text(g, '12', 0, 3, 'W', 1); return g;
  };
  G.iconSpeaker = function (muted) {
    var g = G.rows([
      '............', '.....W...W..', '....WW....W.', '..WWWW..W..W', 'WWWWWW..W..W', 'WWWWWW..W..W',
      'WWWWWW..W..W', 'WWWWWW..W..W', '..WWWW..W..W', '....WW....W.', '.....W...W..', '............'
    ]);
    if (muted) { // 只留喇叭，右側改畫紅色 X
      G.rect(g, 6, 0, 6, 12, '.');
      [[7, 3], [8, 4], [9, 5], [10, 6], [11, 7], [11, 3], [10, 4], [8, 6], [7, 7]].forEach(function (p) { G.set(g, p[0], p[1], 'R'); });
    }
    return g;
  };
  G.iconFish = function () { // 小魚圖示（朝右，已加輪廓）
    return G.outlined(G.rows([
      '........YY........', '...YY..OOOOOO.....', '..YYYOOOOROOOOO...', '.YYYYOOOROOOOOOOO.',
      'YYYYYOOOROOOOWKOO.', 'YYYYYOOOROOOOOOOO.', '.YYYYOOOROOOOOOOO.', '..YYYOOOOROOOOO...',
      '...YY..OOOOOO.....', '........YY........'
    ]));
  };
  G.iconGamepad = function () {
    var g = G.panel(24, 14, 'V', 2, true);
    G.rect(g, 4, 6, 5, 1, 'W'); G.rect(g, 6, 4, 1, 5, 'W');   // 十字鍵
    G.rect(g, 15, 5, 2, 2, 'R'); G.rect(g, 18, 7, 2, 2, 'Y'); // 按鈕
    return g;
  };
  G.star = function () {
    var g = G.rows([
      '....Y....', '....Y....', '...YYY...', 'YYYYYYYYY', '.YYYYYYY.', '..YYYYY..', '..YYYYY..', '.YYY.YYY.', '.YY...YY.'
    ]);
    G.set(g, 3, 3, 'W'); G.set(g, 4, 2, 'W');
    return G.outlined(g);
  };
  G.spark = function () {
    var g = G.make(7, 7);
    G.rect(g, 3, 0, 1, 7, 'Y'); G.rect(g, 0, 3, 7, 1, 'Y'); G.rect(g, 2, 2, 3, 3, 'W');
    return G.outlined(g);
  };
  G.burst = function () {
    var g = G.make(15, 15), cols = ['R', 'Y', 'P', 'C', 'R', 'Y', 'P', 'C'];
    var dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    for (var i = 0; i < 8; i++) [3, 5].forEach(function (d) {
      var x = 7 + dirs[i][0] * d, y = 7 + dirs[i][1] * d;
      G.rect(g, x, y, 2, 2, cols[i]);
    });
    G.rect(g, 6, 6, 3, 3, 'W');
    return g;
  };
  G.cloud = function (cw) {
    cw = cw || 22;
    var h = 10, g = G.make(cw, h);
    var puffs = [[Math.round(cw * .28), 6, 5], [Math.round(cw * .52), 4, 4], [Math.round(cw * .74), 6, 4]];
    for (var y = 0; y < h; y++) for (var x = 0; x < cw; x++) {
      for (var i = 0; i < puffs.length; i++) {
        var dx = x - puffs[i][0], dy = y - puffs[i][1];
        if (dx * dx + dy * dy <= puffs[i][2] * puffs[i][2] && y <= 8) { g.p[y][x] = 'W'; break; }
      }
    }
    for (y = 0; y < h - 1; y++) for (x = 0; x < cw; x++) if (g.p[y][x] === 'W' && g.p[y + 1][x] === '.') g.p[y][x] = 'M';
    return g;
  };
  // 釣竿：竿（左上為竿尖，右下為握把）+ 釣線；浮標另外畫（可動畫）
  G.rodSprite = function (w, h, lineLen) {
    var H = Math.max(h, 2 + lineLen + 2), g = G.make(w, H);
    var tx = 2, ty = 2, bx = w - 3, by = h - 3, n = Math.max(bx - tx, by - ty);
    for (var t = 0; t <= n; t++) {
      var x = Math.round(tx + (bx - tx) * t / n), y = Math.round(ty + (by - ty) * t / n);
      var c = t > n * 0.75 ? 'R' : 'T';
      G.set(g, x, y, c); G.set(g, x + 1, y, c);
    }
    G.outline(g, 'K');
    G.rect(g, tx, ty + 1, 1, lineLen, 'W'); // 釣線（白，1 格寬）
    return g;
  };
  G.floatSprite = function () {
    var g = G.make(3, 4);
    G.rect(g, 0, 0, 3, 2, 'R'); G.rect(g, 0, 2, 3, 2, 'W');
    return G.outlined(g);
  };

  // ---- 背景：天空 + 雲 + 水 + 沙（釣魚與首頁共用）----
  G.bg = function (Lw, Lh, skyH, sandH, seed, nClouds) {
    var r = rng(seed || 7), g = G.make(Lw, Lh), x, y, i;
    G.rect(g, 0, 0, Lw, skyH, 'A');
    for (i = 0; i < nClouds; i++) {
      var cw = 18 + Math.floor(r() * 10), cx = Math.floor(r() * (Lw - cw)), cy = 2 + Math.floor(r() * Math.max(1, skyH - 16));
      G.blit(g, G.cloud(cw), cx, cy);
    }
    var sandTop = Lh - sandH, deep = skyH + Math.floor((sandTop - skyH) * 0.5);
    for (y = skyH; y < Lh; y++) for (x = 0; x < Lw; x++) {
      var c = 'C';
      if (y > deep + 1) c = 'B'; else if (y >= deep) c = ((x + y) % 2 === 0) ? 'B' : 'C'; // 兩色交錯當過渡，不用漸層
      g.p[y][x] = c;
    }
    for (i = 0; i < Math.floor(Lw * (sandTop - skyH) / 260); i++) { // 水中小亮紋
      x = Math.floor(r() * (Lw - 4)); y = skyH + 6 + Math.floor(r() * Math.max(1, deep - skyH - 8));
      G.rect(g, x, y, 3, 1, 'A');
    }
    for (x = 0; x < Lw; x++) {
      var top = sandTop + (Math.floor(x / 6) % 3 === 0 ? 0 : (Math.floor(x / 6) % 3 === 1 ? 1 : 2) - 1);
      for (y = top; y < Lh; y++) g.p[y][x] = 'S';
    }
    G.rect(g, 0, Lh - 3, Lw, 3, 'E');
    for (i = 0; i < Math.floor(Lw * sandH / 90); i++) {
      x = Math.floor(r() * (Lw - 2)); y = sandTop + 3 + Math.floor(r() * Math.max(1, sandH - 6));
      var q = r(); G.set(g, x, y, q < .7 ? 'E' : 'M'); if (q > .85) G.set(g, x + 1, y, 'M');
    }
    return g;
  };

  // ---- 輸出 ----
  G.toRGBA = function (g) { // 給 node 預覽用：回傳 Uint8Array RGBA（透明 = 0）
    var d = new Uint8Array(g.w * g.h * 4);
    for (var y = 0; y < g.h; y++) for (var x = 0; x < g.w; x++) {
      var c = g.p[y][x]; if (c === '.') continue;
      var hx = PAL[c], o = (y * g.w + x) * 4;
      d[o] = parseInt(hx.substr(1, 2), 16); d[o + 1] = parseInt(hx.substr(3, 2), 16); d[o + 2] = parseInt(hx.substr(5, 2), 16); d[o + 3] = 255;
    }
    return d;
  };
  G.paint = function (cv, g) {
    cv.width = g.w; cv.height = g.h;
    var ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, g.w, g.h);
    for (var y = 0; y < g.h; y++) {
      var x = 0;
      while (x < g.w) {
        var c = g.p[y][x];
        if (c === '.') { x++; continue; }
        var x2 = x; while (x2 + 1 < g.w && g.p[y][x2 + 1] === c) x2++;
        ctx.fillStyle = PAL[c]; ctx.fillRect(x, y, x2 - x + 1, 1); x = x2 + 1;
      }
    }
    cv.className = 'px';
    cv.style.setProperty('--w', g.w); cv.style.setProperty('--h', g.h);
    return cv;
  };
  G.toCanvas = function (g) { return G.paint(document.createElement('canvas'), g); };

  // 依視窗挑整數倍率：S = max(minS, floor(min(寬/wDiv, 高/hDiv)))
  function pickScale(minS, wDiv, hDiv) {
    var s = Math.max(minS, Math.floor(Math.min(window.innerWidth / wDiv, window.innerHeight / hDiv)));
    document.documentElement.style.setProperty('--s', s + 'px');
    return s;
  }

  // 把色票寫成 CSS 變數 --pal-K 等，CSS 不必寫死色碼（頁面載入此檔時立刻套用）
  function applyCssVars() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    for (var k in PAL) document.documentElement.style.setProperty('--pal-' + k, PAL[k]);
  }
  applyCssVars();

  return { PAL: PAL, FONT: FONT, G: G, rng: rng, pickScale: pickScale, applyCssVars: applyCssVars };
})();
