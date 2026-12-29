/*
 * art.js — 貓咪消防員「美術預覽」用的精靈（預覽階段，可丟棄）
 * 沿用 shared/pixel.js 的 16 色色票與格子工具；一般 script，需先載入 pixel.js。
 */
var FA = (function () {
  'use strict';
  var G = PX.G, R = G.rows;
  var cache = {};

  // 消防貓（朝右）：橘貓＋紅安全帽＋黃色防火衣
  function catFF() {
    return G.outlined(R([
      '..O........O..',
      '.OOO.RRRR.OOO.',
      '.OO.RRYYRR.OO.',
      '..RRRRRRRRRR..',
      '..OOOOOOOOOO..',
      '..OKOOOOOKOO..',
      '..OOOOWWOOOO..',
      '..OOOWPPWOOO..',
      '...OOOOOOOO...',
      '..YYYYYYYYYY..',
      '.YYMMMMMMMMYY.',
      '.YYYYYYYYYYYY.',
      '.OYYYMMMMYYYO.',
      '..YYYYYYYYYY..',
      '..YYYYYYYYYY..',
      '...YYY..YYY...',
      '...KKK..KKK...'
    ]));
  }

  // 消防貓（背面，背對玩家面向大樓）：安全帽後側、反光條背心、尾巴；噴嘴由 preview 另外畫在右肩上方
  function catBack() {
    return G.outlined(R([
      '..O........O..',
      '.OOO.RRRR.OOO.',
      '.OO.RRRRRR.OO.',
      '..RRRRRRRRRR..',
      '..RRRRRRRRRR..',
      '..OOOOOOOOOO..',
      '...OOOOOOOO...',
      'OYYYYYYYYYYYYO',
      'YYYYYYYYYYYYYY',
      'YYMMMMMMMMMMYY',
      'YYYYYYYYYYYYYY',
      'YYMMMMMMMMMMYY',
      '.YYYYYYYYYYYYO',
      '..YYYYYYYYYYOO',
      '...YYY..YYY.OO',
      '...KKK..KKK...'
    ]));
  }

  // 消防貓歡呼（背面，雙手舉高）：通關時上下跳用；比 catBack 高 2 格
  function catCheer() {
    return G.outlined(R([
      'O............O',
      'Y............Y',
      'Y.O........O.Y',
      'YOOO.RRRR.OOOY',
      'YOO.RRRRRR.OOY',
      '.YRRRRRRRRRRY.',
      '..RRRRRRRRRR..',
      '..OOOOOOOOOO..',
      '...OOOOOOOO...',
      '.YYYYYYYYYYYY.',
      'YYYYYYYYYYYYYY',
      'YYMMMMMMMMMMYY',
      'YYYYYYYYYYYYYY',
      'YYMMMMMMMMMMYY',
      '.YYYYYYYYYYYYO',
      '..YYYYYYYYYYOO',
      '...YYY..YYY.OO',
      '...KKK..KKK...'
    ]));
  }

  // 救生墊：市民從窗口跳下的落點
  function cushion() {
    var g = G.panel(20, 6, 'Y', 0, false);
    G.rect(g, 1, 3, 18, 2, 'R');
    return g;
  }

  // 空星（結算面板用）：與實心星同尺寸，灰色
  function starEmpty() {
    return G.star().p.reduce(function (g, row, y) {
      row.forEach(function (c, x) { g.p[y][x] = c === 'Y' ? 'M' : (c === 'W' ? 'A' : c); });
      return g;
    }, G.make(G.star().w, G.star().h));
  }

  // 汪汪市民：棕色垂耳狗
  function dog() {
    return G.outlined(R([
      '...EEEEEE...',
      '.TEEEEEEEET.',
      'TTEKEEEEKETT',
      'TTEEEEEEEETT',
      'TTEEEKKEEETT',
      '.TEEEWWEEET.',
      '..EEEPPEEE..',
      '..EEEPPEEE..',
      '...EEEEEE...'
    ]));
  }

  // 貓咪市民：白貓
  function catCit() {
    return G.outlined(R([
      '.WW......WW.',
      '.WPW....WPW.',
      '.WWWWWWWWWW.',
      'WWWWWWWWWWWW',
      'WWKWWWWWWKWW',
      'WWWWWWWWWWWW',
      'WWWWWPPWWWWW',
      'WMMWWKKWWMMW',
      '.WWWWWWWWWW.',
      '..WWWWWWWW..'
    ]));
  }

  // 求救泡泡 "!"
  function bubble() {
    var g = G.panel(7, 9, 'W', 0, false);
    G.rect(g, 3, 2, 1, 3, 'R'); G.set(g, 3, 6, 'R');
    return g;
  }

  // 火焰：size = 邊長（格），frame 0/1 兩幀搖曳；三層 紅／橘／黃，外加黑輪廓
  function flame(size, frame) {
    var key = 'f' + size + ':' + frame;
    if (cache[key]) return cache[key];
    var g = G.make(size, size), x, k;
    for (x = 0; x < size; x++) {
      var u = (x + 0.5) / size, env = 1 - Math.pow(Math.abs(2 * u - 1), 1.6);
      var wob = 0.82 + 0.18 * Math.sin(x * 1.9 + frame * Math.PI + (x % 3));
      var ch = Math.max(1, Math.round(size * (0.3 + 0.7 * env) * wob));
      for (k = 0; k < ch; k++) {
        var s = k / ch + (1 - env) * 0.45;
        g.p[size - 1 - k][x] = s < 0.28 ? 'Y' : (s < 0.62 ? 'O' : 'R');
      }
    }
    return (cache[key] = G.outlined(g));
  }

  // 煙團：圓形灰塊＋左上白高光；fade 用棋盤格鏤空（像素風不用半透明）
  function puff(r, fade) {
    var key = 'p' + r + ':' + (fade ? 1 : 0);
    if (cache[key]) return cache[key];
    var d = 2 * r + 1, g = G.make(d, d), x, y;
    for (y = 0; y < d; y++) for (x = 0; x < d; x++) {
      var dx = x - r, dy = y - r;
      if (dx * dx + dy * dy <= r * r + 1) {
        if (fade && (x + y) % 2) continue;
        g.p[y][x] = (dx + dy < -r * 0.6) ? 'W' : 'M';
      }
    }
    return (cache[key] = g);
  }

  // 消防栓（含輪廓）
  function hydrant() {
    return G.outlined(R([
      '...WWWW...',
      '..RRRRRR..',
      '..RRWRRR..',
      '.YYRRRRYY.',
      '.YYRRRRYY.',
      '..RRRRRR..',
      '..RRRRRR..',
      '.RRRRRRRR.',
      '.RRRRRRRR.'
    ]));
  }

  // 提示箭頭（水量低時，在消防栓上方彈跳）
  function arrow() {
    return G.outlined(R([
      '..YYY..',
      '..YYY..',
      'YYYYYYY',
      '.YYYYY.',
      '..YYY..'
    ]));
  }

  // 警告三角（水量低時出現在水車上方）
  function warn() {
    return G.outlined(R([
      '....Y....',
      '...YYY...',
      '...YKY...',
      '..YYKYY..',
      '..YYKYY..',
      '.YYYYYYY.',
      '.YYYKYYY.',
      'YYYYYYYYY'
    ]));
  }

  // 水車外框光暈：紅閃時在車身外圍畫一圈黃框，和紅車身、灰馬路都拉開對比
  function halo(g, x, y, w, h) {
    for (var i = -2; i < w + 2; i++) { G.set(g, x + i, y - 2, 'Y'); G.set(g, x + i, y - 3, 'K'); G.set(g, x + i, y + h + 1, 'Y'); G.set(g, x + i, y + h + 2, 'K'); }
    for (var j = -2; j < h + 2; j++) { G.set(g, x - 2, y + j, 'Y'); G.set(g, x - 3, y + j, 'K'); G.set(g, x + w + 1, y + j, 'Y'); G.set(g, x + w + 2, y + j, 'K'); }
  }

  // 準星
  function reticle(color) {
    return G.outlined(R([
      '.WWW.',
      'W...W',
      'W.' + color + '.W',
      'W...W',
      '.WWW.'
    ]));
  }

  // 水車：白車身＋紅線；水量以車身水箱的「水量條」顯示（level 0~1），不用數字
  // flash = true：整台車身改紅色（水量見底的紅閃）；siren = true：警示燈亮紅
  var TW = 46, TH = 26;
  function truck(level, flash, siren) {
    var g = G.make(TW, TH), oy = 2, x, y;
    var body = flash ? 'R' : 'W', stripe = flash ? 'W' : 'R';
    // 梯子
    G.rect(g, 2, 1 + oy, 24, 4, 'K');
    G.rect(g, 3, 2 + oy, 22, 1, 'M');
    for (x = 3; x < 25; x++) g.p[3 + oy][x] = (x % 4 === 0) ? 'K' : 'M';
    // 車身
    G.rect(g, 0, 5 + oy, 46, 15, 'K'); G.rect(g, 1, 6 + oy, 44, 13, body);
    // 駕駛艙
    G.rect(g, 28, 1 + oy, 18, 19, 'K'); G.rect(g, 29, 2 + oy, 16, 17, body);
    G.rect(g, 35, 4 + oy, 9, 7, 'K'); G.rect(g, 36, 5 + oy, 7, 5, 'A');
    G.set(g, 37, 6 + oy, 'W'); G.set(g, 38, 6 + oy, 'W'); G.set(g, 37, 7 + oy, 'W');
    G.rect(g, 32, 12 + oy, 1, 6, 'K'); G.rect(g, 33, 14 + oy, 2, 1, 'M');
    G.rect(g, 44, 14 + oy, 2, 2, 'Y');
    // 紅線
    G.rect(g, 1, 16 + oy, 27, 2, stripe); G.rect(g, 29, 16 + oy, 16, 2, stripe);
    // 警示燈
    G.rect(g, 35, 1, 6, 2, 'K'); G.rect(g, 36, 1, 4, 1, siren ? 'R' : 'M');
    if (siren) { G.set(g, 34, 0, 'R'); G.set(g, 41, 0, 'R'); }
    // 水量條（水箱）
    G.rect(g, 3, 7 + oy, 22, 12, 'K'); G.rect(g, 4, 8 + oy, 20, 10, 'W');
    var wh = Math.round(10 * Math.max(0, Math.min(1, level)));
    if (wh > 0) {
      G.rect(g, 4, 8 + oy + 10 - wh, 20, wh, flash ? 'R' : 'C');   // 紅閃時水量條也轉紅
      if (wh >= 2) G.rect(g, 4, 8 + oy + 10 - wh, 20, 1, flash ? 'P' : 'A');
      if (wh >= 4) { G.set(g, 8, 8 + oy + 10 - wh + 2, 'A'); G.set(g, 9, 8 + oy + 10 - wh + 2, 'A'); }
    }
    // 刻度：75% / 50% / 25%（25% 為紅色警戒線）
    G.rect(g, 4, 8 + oy + 2, 3, 1, 'K'); G.rect(g, 4, 8 + oy + 5, 3, 1, 'K'); G.rect(g, 4, 8 + oy + 7, 3, 1, 'R');
    // 水管接口
    G.rect(g, 45, 17 + oy, 2, 2, 'Y');
    // 輪子
    [10, 36].forEach(function (cx) {
      for (y = 0; y < 9; y++) for (x = 0; x < 9; x++) {
        var dx = x - 4, dy = y - 4, r2 = dx * dx + dy * dy;
        var c = r2 <= 18 ? (r2 <= 4 ? (r2 <= 1 ? 'K' : 'M') : 'K') : '.';
        if (c !== '.') G.set(g, cx - 4 + x, 17 + oy + y, c);
      }
    });
    return g;
  }

  // 灰貓消防員（背面）：橘貓背面換色——毛灰、帽藍、反光條白
  function catBackGray() { var g = G.make(16, 18); G.blit(g, catBack(), 0, 0, { O: 'M', R: 'B', M: 'W' }); return g; }
  // 跳起的消防貓（正面、雙手舉高、腳張開）
  function catFrontJump() {
    return G.outlined(R([
      'O............O', 'Y............Y', 'Y.O........O.Y', 'YOOO.RRRR.OOOY', 'YOO.RRYYRR.OOY', '.YRRRRRRRRRRY.',
      '..OOOOOOOOOO..', '..OKOOOOOKOO..', '..OOOOWWOOOO..', '..OOOWPPWOOO..', '...OOOOOOOO...', '.YYYYYYYYYYYY.',
      '.YYMMMMMMMMYY.', '..YYYYYYYYYY..', '..YYYYYYYYYY..', '..YYY....YYY..', '..KKK....KKK..'
    ]));
  }
  // 貓咪接線員（正面白貓＋耳機＋藍制服）
  function catReceptionist() {
    var g = G.make(16, 24);
    G.rect(g, 1, 12, 14, 12, 'K'); G.rect(g, 2, 13, 12, 11, 'B');
    G.rect(g, 6, 12, 4, 2, 'W'); G.set(g, 7, 14, 'W'); G.set(g, 8, 14, 'W');
    G.blit(g, catCit(), 1, 0);
    G.rect(g, 4, 2, 8, 1, 'K');
    G.rect(g, 0, 6, 2, 4, 'K'); G.rect(g, 14, 6, 2, 4, 'K');
    G.rect(g, 0, 7, 1, 2, 'R'); G.rect(g, 15, 7, 1, 2, 'R');
    G.rect(g, 1, 10, 1, 3, 'K'); G.rect(g, 2, 12, 4, 1, 'K'); G.set(g, 6, 12, 'R');
    return g;
  }

  // 樓頂待救貓（正面、坐姿）：body = 毛色字母；待救＝手放下，歡呼＝雙手舉高。兩者同大小、腳底對齊
  function catRoof(body) {
    var g = G.make(12, 10);
    G.blit(g, G.outlined(R([
      '.OO....OO.', '.OOOOOOOO.', '.OKOOOOKO.', '.OOOPPOOO.', '..OOOOOO..', '.OOOOOOOO.', '.OOOOOOOO.', '.OO....OO.'
    ])), 0, 0, body ? { O: body } : undefined);
    return g;
  }
  function catRoofCheer(body) {
    var g = G.make(12, 10);
    G.blit(g, G.outlined(R([
      'O........O', 'OO.OOOO.OO', 'OOOOOOOOOO', '.OKOOOOKO.', '.OOORROOO.', '..OOOOOO..', '.OOOOOOOO.', '.OO....OO.'
    ])), 0, 0, body ? { O: body } : undefined);
    return g;
  }

  // 水槍（槍口朝上，三款備用）：{ g: 含外框圖案, ax, ay: 水線接口（水槍底部）在圖內的座標 }
  function nozzle(kind) {
    if (kind === 'a') return { ax: 4, ay: 15, g: G.outlined(R([
      '.....BBBB.....', '.....BBBB.....', '.....MMMM.....', '.....MMMM.....', '....MMMMMM....',
      '.RRRRRRRRRRRR.', '.RRWWRRRRRRRR.', '.RRWRRRRRRRRR.', '.RRRRRRRRRRRR.', '.RRRRRRRRRRRR.',
      '..YYY.........', '..YYY.........', '..YYY.........', '..MMM.........'])) };
    if (kind === 'c') return { ax: 9, ay: 15, g: G.outlined(R([
      '......MMMM......', '......MMMM......', '......MMMM......', '..BBBBBBBBBBBB..',
      '.BCCCCCCCCCCCCB.', '.BCCCWWCCCCCCCB.', '.BCCCWCCCCCCCCB.', '.BCCCCCCCCCCCCB.', '.BCCCCCCCCCCCCB.',
      '..BBBBBBYYBBBB..', '........YY......', '........YY......', '.......RRRR.....', '.......MMMM.....'])) };
    return { ax: 7, ay: 16, g: G.outlined(R([
      '...BBBBBB...', '...BBBBBB...', '...YYYYYY...', '...YWWYYY...', '....YYYY....', '....YYYY....',
      '...RRRRRR...', '..RRRRRRRR..', '..RRWRRRRR..', '..RRRRRRRR..', '...RRRRRR...',
      '....YYYY....', '....YYYY....', '...MMMMMM...', '...MMMMMM...'])) };
  }

  return {
    TW: TW, TH: TH,
    catFF: catFF, catBack: catBack, catCheer: catCheer, cushion: cushion, starEmpty: starEmpty, dog: dog, catCit: catCit, bubble: bubble, flame: flame, puff: puff,
    hydrant: hydrant, arrow: arrow, warn: warn, halo: halo, reticle: reticle, truck: truck,
    nozzle: nozzle, catBackGray: catBackGray, catFrontJump: catFrontJump, catReceptionist: catReceptionist, catRoof: catRoof, catRoofCheer: catRoofCheer
  };
})();
