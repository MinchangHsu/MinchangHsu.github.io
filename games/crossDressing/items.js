/*
 * items.js — 換裝款式資料（全域 CD_ITEMS）
 * 每筆 {id, layer, name, palettes:[map,...], art:{[face]:{[part]:string[]}}}
 * 列字串：'.' 透明；角色字母 '1' 主色、'2' 暗部、'3' 輪廓／深點綴、'4' 亮部、'5' 點綴色。
 * palettes[i] 把角色字母映到 CD_PAL（palette.js）的鍵；色階同 CD_TONES（亮／中／暗）。
 * 光源在左上：亮部放左上緣、暗部放右緣與下緣。
 * 尺寸：head 10×9、torso 8×7、arm 3×7、leg 3×6。只畫 S/SE/E/NE/N，左向由引擎整張鏡像。
 */
var CD_ITEMS = (function () {
  'use strict';
  var FACES = ['S', 'SE', 'E', 'NE', 'N'];
  var SIZE = { head: [10, 9], torso: [8, 7], arm: [3, 7], leg: [3, 6] };
  function dim(part) { return SIZE[part.replace(/[LR]$/, '')]; }

  // ---- 格子工具：a 為 a[y][x] 字元陣列 ----
  function blank(part) {
    var d = dim(part), a = [];
    for (var y = 0; y < d[1]; y++) { var r = []; for (var x = 0; x < d[0]; x++) r.push('.'); a.push(r); }
    return a;
  }
  function parse(rows) { return rows.map(function (r) { return r.split(''); }); }
  function out(a) { return a.map(function (r) { return r.join(''); }); }
  function put(a, x, y, c) { if (y >= 0 && y < a.length && x >= 0 && x < a[0].length) a[y][x] = c; }
  // 疊字串圖：'.' 不覆蓋
  function over(a, rows) {
    for (var y = 0; y < rows.length; y++) for (var x = 0; x < rows[y].length; x++) if (rows[y][x] !== '.') a[y][x] = rows[y][x];
    return a;
  }
  // 每個朝向：fn(face, part) 回傳 rows 或 null
  function art(parts, fn) {
    var o = {};
    FACES.forEach(function (f) {
      o[f] = {};
      parts.forEach(function (p) {
        var rows = fn(f, p);
        if (rows) o[f][p] = rows;
      });
    });
    return o;
  }
  // 依朝向取表；NE 沿用 SE、N 沿用 S（身體位置相同）
  function byFace(t, f) { return t[f] || t[{ NE: 'SE', N: 'S' }[f]]; }

  // ---- 身體輪廓（'1' 為有肉的格）----
  var BODY = {
    S: {
      torso: ['11111111', '11111111', '.111111.', '.111111.', '.111111.', '.111111.', '.111111.'],
      armL: ['.11', '.11', '.11', '.11', '.11', '.11', '.11'],
      armR: ['11.', '11.', '11.', '11.', '11.', '11.', '11.'],
      legL: ['.11', '.11', '.11', '.11', '.11', '.11'],
      legR: ['11.', '11.', '11.', '11.', '11.', '11.']
    },
    SE: {
      torso: ['.111111.', '.111111.', '.111111.', '.111111.', '.111111.', '.111111.', '.111111.'],
      armL: ['.11', '.11', '.11', '.11', '.11', '.11', '.11'],
      armR: ['.11', '.11', '.11', '.11', '.11', '.11', '.11'],
      legL: ['11.', '11.', '11.', '11.', '11.', '111'],
      legR: ['11.', '11.', '11.', '11.', '11.', '111']
    },
    E: {
      torso: ['..1111..', '..1111..', '..1111..', '..1111..', '..1111..', '..1111..', '..1111..'],
      armL: ['.11', '.11', '.11', '.11', '.11', '.11', '.11'],
      armR: ['.11', '.11', '.11', '.11', '.11', '.11', '.11'],
      legL: ['11.', '11.', '11.', '11.', '11.', '111'],
      legR: ['11.', '11.', '11.', '11.', '11.', '111']
    }
  };
  function mask(f, part) { return byFace(BODY, f)[part]; }
  function span(row) {
    var xs = [];
    for (var x = 0; x < row.length; x++) if (row[x] !== '.') xs.push(x);
    return xs;
  }
  // 依身體輪廓上色 y0..y1 列：左緣亮部（夠寬時）、右緣暗部、opt.hem 時最後一列暗部
  // opt.grow：每列左右各外擴 n 格（裙擺）
  function fill(f, part, y0, y1, opt) {
    opt = opt || {};
    var m = mask(f, part), a = blank(part);
    for (var y = y0; y <= y1; y++) {
      var xs = span(m[y]);
      if (!xs.length) continue;
      var g = opt.grow ? opt.grow(y) : 0, lo = Math.max(0, xs[0] - g), hi = Math.min(m[y].length - 1, xs[xs.length - 1] + g);
      for (var x = lo; x <= hi; x++) {
        var c = '1';
        if (x === hi && hi > lo) c = '2';
        else if (x === lo && hi - lo >= 3 && opt.hl !== false && y - y0 < 3) c = '4';
        if (opt.hem && y === y1) c = x === lo && hi - lo >= 3 ? '1' : '2';
        a[y][x] = c;
      }
    }
    return a;
  }

  // 色階（同 CD_TONES.cloth；亮／中／暗）
  var CLOTH = {
    lav: ['m', 'n', 'o'], cream: ['q', 'r', 's'], wood: ['v', 'w', 'x'], peach: ['j', 'R', 'k'], orange: ['p', 'O', 't'],
    green: ['u', 'G', 'D'], sky: ['A', 'C', 'B'], navy: ['C', 'B', 'y'], grape: ['z', 'V', 'U'], gray: ['N', 'M', 'L']
  };
  // 衣料 palette：4 亮、1 中、2 暗、3 深點綴、5 點綴
  function cp(tone, deep, accent) {
    var k = CLOTH[tone];
    return { 4: k[0], 1: k[1], 2: k[2], 3: deep || k[2], 5: accent || 'W' };
  }
  function pals(list) { return list.map(function (l) { return cp(l[0], l[1], l[2]); }); }

  // ======== 膚色（身體＋臉部嘴、腮紅）========
  var SKIN_HEAD = {
    S: [
      '..111111..',
      '.11111111.',
      '1111111112',
      '1111111112',
      '1111111112',
      '1111111112',
      '1551111552',
      '.11133112.',
      '..122222..'
    ],
    SE: [
      '..111111..',
      '.11111111.',
      '1111111111',
      '1111111112',
      '1211111112',
      '1211111112',
      '1115111152',
      '.11111312.',
      '..122222..'
    ],
    E: [
      '..111111..',
      '.11111111.',
      '111111111.',
      '111111111.',
      '1112111111',
      '1112111111',
      '111111551.',
      '.11111131.',
      '..12222...'
    ],
    NE: [
      '..111111..',
      '.11111111.',
      '1111111111',
      '1111111111',
      '1111111211',
      '1111111211',
      '1111111112',
      '.11111112.',
      '..122222..'
    ],
    N: [
      '..111111..',
      '.11111111.',
      '1111111111',
      '1111111111',
      '2111111112',
      '2111111112',
      '1111111112',
      '.11111112.',
      '..122222..'
    ]
  };
  var skin = {
    id: 'skin', layer: 'skin', name: '身體',
    // 色階取自 CD_TONES.skin；3 嘴、5 腮紅
    palettes: [
      { 4: '0', 1: 'F', 2: 'H', 3: 'i', 5: 'j' },
      { 4: 'S', 1: 'I', 2: 'J', 3: 'i', 5: 'j' },
      { 4: '0', 1: 'S', 2: 'I', 3: 'i', 5: 'j' },
      { 4: 'Q', 1: '6', 2: 'E', 3: 'k', 5: 'R' },
      { 4: '7', 1: '8', 2: '9', 3: 'k', 5: 'R' }
    ],
    art: art(['head', 'torso', 'armL', 'armR', 'legL', 'legR'], function (f, p) {
      if (p === 'head') return SKIN_HEAD[f];
      var d = dim(p);
      return out(fill(f, p, 0, d[1] - 1, { hl: false }));
    })
  };

  // ======== 眼睛（N、NE 不畫）========
  // 每個朝向的眼睛左上角 x；y 固定 4
  var EYE_X = { S: [2, 6], SE: [3, 7], E: [6] };
  function eyeArt(draw) {
    return art(['head'], function (f) {
      var xs = EYE_X[f];
      if (!xs) return null;
      var a = blank('head');
      xs.forEach(function (x, i) { draw(a, x, f, i); });
      return out(a);
    });
  }
  // 3 深色、1 瞳色、4 高光
  var PAL_EYES = [
    { 1: 'b', 3: 'K', 4: 'W' }, { 1: 'B', 3: 'y', 4: 'W' }, { 1: 'D', 3: 'K', 4: 'W' },
    { 1: 'V', 3: 'U', 4: 'W' }, { 1: 'k', 3: 'K', 4: 'W' }, { 1: 'd', 3: 'e', 4: 'W' }
  ];
  var eyes = {
    id: 'eyes', layer: 'eyes', name: '眼睛', palettes: PAL_EYES,
    art: eyeArt(function (a, x) {
      put(a, x, 4, '3'); put(a, x + 1, 4, '4');
      put(a, x, 5, '1'); put(a, x + 1, 5, '1');
    })
  };
  var eyesRound = {
    id: 'eyes_round', layer: 'eyes', name: '大眼睛', palettes: PAL_EYES,
    art: eyeArt(function (a, x, f, i) {
      put(a, x, 3, '3'); put(a, x + 1, 3, '3');
      put(a, x, 4, '4'); put(a, x + 1, 4, '1');
      put(a, x, 5, '1'); put(a, x + 1, 5, '1');
      // 外側睫毛
      if (f === 'S') put(a, i === 0 ? x - 1 : x + 2, 3, '3');
      else if (i === (EYE_X[f].length - 1)) put(a, x + 2, 3, '3');
    })
  };
  var eyesHappy = {
    id: 'eyes_happy', layer: 'eyes', name: '笑眼睛', palettes: PAL_EYES,
    art: eyeArt(function (a, x, f, i) {
      // ^ ^ 彎月（3 寬，中心靠外側一格），彎內一格高光
      var c = x + (i === 0 ? 0 : 1);
      put(a, c, 4, '3'); put(a, c - 1, 5, '3'); put(a, c + 1, 5, '3');
      put(a, c, 5, '4');
    })
  };

  // ======== 髮型 ========
  // 4 亮、1 中、2 暗、5 髮飾點綴（色階同 CD_TONES.hair，另加三組）
  var PAL_HAIR = [
    { 4: 'a', 1: 'T', 2: 'b', 5: 'R' },
    { 4: 'c', 1: 'd', 2: 'e', 5: 'P' },
    { 4: 'f', 1: 'Y', 2: 'g', 5: 'B' },
    { 4: 'h', 1: 'P', 2: 'i', 5: 'W' },
    { 4: 'z', 1: 'V', 2: 'U', 5: 'Y' },
    { 4: 'C', 1: 'B', 2: 'y', 5: 'W' },
    { 4: 'p', 1: 'O', 2: 't', 5: 'G' }
  ];
  function hairItem(id, name, t) {
    return {
      id: id, layer: 'hair', name: name, palettes: PAL_HAIR,
      art: art(['head', 'torso'], function (f, p) { return t[p] && t[p][f] ? t[p][f] : null; })
    };
  }
  var hair = hairItem('hair_short', '短髮', {
    head: {
      S: [
        '..441111..',
        '.44111112.',
        '4411111122',
        '4111..1112',
        '1........2',
        '..........',
        '..........',
        '..........',
        '..........'
      ],
      SE: [
        '..441111..',
        '.44111111.',
        '4411111112',
        '41111..112',
        '12........',
        '12........',
        '..........',
        '..........',
        '..........'
      ],
      E: [
        '..441111..',
        '.441111111',
        '4411111112',
        '41111.11..',
        '112.......',
        '122.......',
        '12........',
        '..........',
        '..........'
      ],
      NE: [
        '..441111..',
        '.44111111.',
        '4411111112',
        '4111111112',
        '4111111.22',
        '1111111..2',
        '11212121..',
        '..........',
        '..........'
      ],
      N: [
        '..441111..',
        '.44111112.',
        '4411111122',
        '4111111122',
        '4111111122',
        '1111111122',
        '1212121222',
        '..........',
        '..........'
      ]
    }
  });
  var hairLong = hairItem('hair_long', '長髮', {
    head: {
      S: [
        '..441111..',
        '.44111112.',
        '4411111122',
        '4111..1122',
        '41......12',
        '41......12',
        '41......12',
        '41......12',
        '41......22'
      ],
      SE: [
        '..441111..',
        '.44111111.',
        '4411111112',
        '41111..112',
        '412.......',
        '412.......',
        '412.......',
        '412.......',
        '412.......'
      ],
      E: [
        '..441111..',
        '.441111111',
        '4411111112',
        '41111.11..',
        '4112......',
        '4122......',
        '4122......',
        '4122......',
        '4122......'
      ],
      NE: [
        '..441111..',
        '.44111111.',
        '4411111112',
        '4111111112',
        '4111111.22',
        '4111111..2',
        '41111112..',
        '41111112..',
        '41111122..'
      ],
      N: [
        '..441111..',
        '.44111112.',
        '4411111122',
        '4111111122',
        '4111111122',
        '4111111122',
        '4111111122',
        '4111111122',
        '4111111122'
      ]
    },
    torso: {
      S: ['1......2', '1......2', '2......2', '........', '........', '........', '........'],
      SE: ['12......', '12......', '22......', '........', '........', '........', '........'],
      E: ['.122....', '.122....', '.222....', '........', '........', '........', '........'],
      NE: ['.111112.', '.111112.', '.211122.', '..2222..', '........', '........', '........'],
      N: ['.411112.', '.411112.', '.211112.', '..2222..', '........', '........', '........']
    }
  });
  var hairTwin = hairItem('hair_twin', '雙馬尾', {
    head: {
      S: [
        '..441111..',
        '.44111112.',
        '4411111122',
        '5511..1155',
        '41......12',
        '1........2',
        '1........2',
        '4........2',
        '1........2'
      ],
      SE: [
        '..441111..',
        '.44111111.',
        '4411111112',
        '55111..115',
        '41.......2',
        '1.........',
        '1.........',
        '4.........',
        '1.........'
      ],
      E: [
        '..441111..',
        '.441111111',
        '4411111112',
        '55111.11..',
        '412.......',
        '12........',
        '12........',
        '42........',
        '12........'
      ],
      NE: [
        '..441111..',
        '.44111111.',
        '4411111112',
        '5511111155',
        '41111112.2',
        '4112112..2',
        '41.......2',
        '41.......2',
        '.1.......2'
      ],
      N: [
        '..441111..',
        '.44111112.',
        '4411111122',
        '5511111155',
        '4111111122',
        '4112112112',
        '41......12',
        '41......12',
        '.1......2.'
      ]
    },
    torso: {
      S: ['1......2', '1......2', '2......2', '........', '........', '........', '........'],
      SE: ['1.......', '1.......', '2.......', '........', '........', '........', '........'],
      E: ['12......', '12......', '.2......', '........', '........', '........', '........'],
      NE: ['1......2', '1......2', '2.......', '........', '........', '........', '........'],
      N: ['1......2', '1......2', '2......2', '........', '........', '........', '........']
    }
  });
  var hairAfro = hairItem('hair_afro', '蓬蓬頭', {
    head: {
      S: [
        '.4441112..',
        '4441111122',
        '4412111212',
        '4121112112',
        '41......12',
        '12......22',
        '12......22',
        '..........',
        '..........'
      ],
      SE: [
        '.4441112..',
        '4441111121',
        '4412111212',
        '41211..112',
        '412.......',
        '122.......',
        '12........',
        '..........',
        '..........'
      ],
      E: [
        '.4441112..',
        '4441111121',
        '4412111212',
        '412112....',
        '41212.....',
        '12122.....',
        '2222......',
        '..........',
        '..........'
      ],
      NE: [
        '.4441112..',
        '4441111122',
        '4412111212',
        '4121112112',
        '41121121.2',
        '1211211..2',
        '22222222..',
        '..........',
        '..........'
      ],
      N: [
        '.4441112..',
        '4441111122',
        '4412111212',
        '4121112112',
        '4112112122',
        '1211211222',
        '2222222222',
        '..........',
        '..........'
      ]
    }
  });
  // 頭頂以明暗交錯表現尖刺，兩側與瀏海用缺口做鋸齒
  var hairSpiky = hairItem('hair_spiky', '刺蝟頭', {
    head: {
      S: [
        '4.412121.2',
        '4411111122',
        '4411111122',
        '4.11..11.2',
        '1........2',
        '..........',
        '..........',
        '..........',
        '..........'
      ],
      SE: [
        '4.412121.2',
        '4411111112',
        '4411111112',
        '41.11..11.',
        '12........',
        '..........',
        '..........',
        '..........',
        '..........'
      ],
      E: [
        '4.412121..',
        '4411111112',
        '4411111112',
        '4111.111..',
        '4112......',
        '.12.......',
        '..2.......',
        '..........',
        '..........'
      ],
      NE: [
        '4.412121.2',
        '4411111112',
        '4411111112',
        '4111111112',
        '4111111.22',
        '1212121..2',
        '22.2.2....',
        '..........',
        '..........'
      ],
      N: [
        '4.412121.2',
        '4411111122',
        '4411111122',
        '4111111122',
        '4111111122',
        '1212121212',
        '22.2.2.2..',
        '..........',
        '..........'
      ]
    }
  });

  // ======== 上衣 ========
  function torsoTop(f, y1, opt) { return fill(f, 'torso', 0, y1, opt); }
  function sleeveArt(f, p, n, cuff) {
    var a = fill(f, p, 0, n - 1, { hl: false });
    if (cuff) span(mask(f, p)[n - 1]).forEach(function (x) { a[n - 1][x] = cuff; });
    return out(a);
  }
  // 正面領口（列 0 中間兩格露出皮膚）
  function neck(a, f) { if (f !== 'N' && f !== 'NE') { var c = f === 'E' ? [5] : (f === 'SE' ? [4, 5] : [3, 4]); c.forEach(function (x) { a[0][x] = '.'; }); } }

  var top = {
    id: 'top_tee', layer: 'top', name: 'T 恤',
    palettes: pals([['peach', 'k', 'W'], ['sky', 'y', 'W'], ['green', 'D', 'Y'], ['orange', 't', 'W'], ['lav', 'o', 'Y'], ['cream', 's', 'R'], ['navy', 'y', 'Y']]),
    art: art(['torso', 'armL', 'armR'], function (f, p) {
      if (p !== 'torso') return sleeveArt(f, p, 3, '2');
      var a = torsoTop(f, 4, { hem: true });
      neck(a, f);
      // 胸前小星星印花
      if (f === 'S') { put(a, 4, 2, '5'); }
      else if (f === 'SE') { put(a, 5, 2, '5'); }
      return out(a);
    })
  };
  var topHoodie = {
    id: 'top_hoodie', layer: 'top', name: '連帽衫',
    palettes: pals([['sky', 'y', 'W'], ['peach', 'k', 'W'], ['green', 'D', 'W'], ['grape', 'U', 'W'], ['gray', 'L', 'R'], ['orange', 't', 'W'], ['lav', 'o', 'W']]),
    art: art(['torso', 'armL', 'armR'], function (f, p) {
      if (p !== 'torso') return sleeveArt(f, p, 6, '2');
      var a = torsoTop(f, 5, { hem: true });
      if (f === 'S') {
        over(a, ['.22..22.', '..5..5..', '........', '........', '..2222..']);
        a[0][3] = '3'; a[0][4] = '3';
      } else if (f === 'SE') {
        over(a, ['..22.22.', '...5.5..', '........', '........', '...222..']);
        a[0][4] = '3'; a[0][5] = '3';
      } else if (f === 'E') {
        over(a, ['..2.....', '..32....', '........', '........', '....22..']);
        a[0][5] = '3';
      } else {
        // 背面帽兜
        over(a, ['.322223.', '.322223.', '..3223..', '...33...']);
      }
      return out(a);
    })
  };
  var topDress = {
    id: 'top_dress', layer: 'top', name: '連身裙',
    palettes: pals([['peach', 'k', 'W'], ['grape', 'U', 'W'], ['sky', 'y', 'W'], ['orange', 't', 'W'], ['green', 'D', 'W'], ['lav', 'o', 'Y'], ['cream', 's', 'R']]),
    art: art(['torso', 'armL', 'armR'], function (f, p) {
      if (p !== 'torso') return sleeveArt(f, p, 2, '5');
      var a = fill(f, 'torso', 0, 6, { hem: true, grow: function (y) { return y >= 4 ? 1 : 0; } });
      neck(a, f);
      // 腰帶（2 列）＋蝴蝶結
      span(a[2]).forEach(function (x) { a[2][x] = '3'; });
      if (f === 'S') { a[2][3] = '4'; a[2][4] = '4'; }
      else if (f === 'SE') { a[2][4] = '4'; a[2][5] = '4'; }
      else if (f === 'N' || f === 'NE') { a[2][f === 'N' ? 3 : 2] = '4'; a[2][f === 'N' ? 4 : 3] = '4'; }
      // 裙褶
      span(a[6]).forEach(function (x, i) { if (i % 2 === 1) a[6][x] = '1'; });
      return out(a);
    })
  };
  var topStripe = {
    id: 'top_stripe', layer: 'top', name: '條紋衫',
    palettes: pals([['navy', 'y', 'W'], ['peach', 'k', 'W'], ['green', 'D', 'q'], ['grape', 'U', 'q'], ['orange', 't', 'q'], ['gray', 'L', 'W'], ['wood', 'x', 'q']]),
    art: art(['torso', 'armL', 'armR'], function (f, p) {
      var a;
      if (p !== 'torso') {
        a = fill(f, p, 0, 5, { hl: false });
        [1, 3].forEach(function (y) { span(a[y]).forEach(function (x) { a[y][x] = '5'; }); });
        span(a[5]).forEach(function (x) { a[5][x] = '2'; });
        return out(a);
      }
      a = torsoTop(f, 5, { hem: true });
      neck(a, f);
      // 條紋（最右一格留暗部）
      [1, 3].forEach(function (y) {
        var xs = span(a[y]);
        xs.forEach(function (x, i) { if (i < xs.length - 1) a[y][x] = '5'; });
      });
      return out(a);
    })
  };
  var topTank = {
    id: 'top_tank', layer: 'top', name: '背心',
    palettes: pals([['orange', 't', 'W'], ['cream', 's', 'R'], ['peach', 'k', 'W'], ['sky', 'y', 'W'], ['green', 'D', 'W'], ['grape', 'U', 'W'], ['gray', 'L', 'Y']]),
    art: art(['torso'], function (f) {
      var a = torsoTop(f, 4, { hem: true });
      var m = mask(f, 'torso')[0], xs = span(m);
      // 肩帶：只留左右各一格
      xs.forEach(function (x, i) { if (i !== 0 && i !== xs.length - 1 && !(f === 'N' && (i === 1 || i === xs.length - 2))) a[0][x] = '.'; });
      if (f === 'S') { a[1][3] = '.'; a[1][4] = '.'; a[2][4] = '5'; }
      else if (f === 'SE') { a[1][4] = '.'; a[1][5] = '.'; }
      else if (f === 'E') { a[1][5] = '.'; }
      return out(a);
    })
  };

  // ======== 下著 ========
  var PAL_BOTTOM = pals([['sky', 'y', 'W'], ['wood', 'x', 'Y'], ['gray', 'L', 'W'], ['green', 'D', 'W'], ['navy', 'y', 'C'], ['peach', 'k', 'W'], ['grape', 'U', 'W']]);
  // 腰部：torso 列 4..6；3 為褲頭
  function waist(f, opt) {
    var a = fill(f, 'torso', 4, 6, opt);
    span(a[4]).forEach(function (x) { a[4][x] = '3'; });
    return a;
  }
  // 褲管：左右腿中間縫線（正面）
  function legsOf(f, p, n, cuff) {
    var a = fill(f, p, 0, n - 1, { hl: false });
    if (cuff) span(a[n - 1]).forEach(function (x) { a[n - 1][x] = '2'; });
    return out(a);
  }
  var bottom = {
    id: 'bottom_shorts', layer: 'bottom', name: '短褲', palettes: PAL_BOTTOM,
    art: art(['torso', 'legL', 'legR'], function (f, p) {
      if (p === 'torso') {
        var a = waist(f);
        if (f === 'S' || f === 'N') { a[6][3] = '2'; a[6][4] = '2'; }
        return out(a);
      }
      return legsOf(f, p, 2, true);
    })
  };
  var bottomPants = {
    id: 'bottom_pants', layer: 'bottom', name: '長褲', palettes: PAL_BOTTOM,
    art: art(['torso', 'legL', 'legR'], function (f, p) {
      if (p === 'torso') {
        var a = waist(f);
        if (f === 'S' || f === 'N') { a[6][3] = '2'; a[6][4] = '2'; }
        if (f === 'S') a[5][2] = '5';
        return out(a);
      }
      return legsOf(f, p, 4, true);
    })
  };
  var bottomSkirt = {
    id: 'bottom_skirt', layer: 'bottom', name: '裙子', palettes: PAL_BOTTOM,
    art: art(['torso'], function (f) {
      var a = fill(f, 'torso', 4, 6, { hem: true, grow: function (y) { return y >= 5 ? 1 : 0; } });
      span(a[4]).forEach(function (x) { a[4][x] = '3'; });
      // 百褶
      span(a[5]).forEach(function (x, i, xs) { if (i % 2 === 1 && i < xs.length - 1) a[5][x] = '2'; });
      span(a[6]).forEach(function (x, i) { if (i % 2 === 0) a[6][x] = '1'; });
      return out(a);
    })
  };
  var bottomCapri = {
    id: 'bottom_capri', layer: 'bottom', name: '七分褲', palettes: PAL_BOTTOM,
    art: art(['torso', 'legL', 'legR'], function (f, p) {
      if (p === 'torso') {
        var a = waist(f);
        if (f === 'S' || f === 'N') { a[6][3] = '2'; a[6][4] = '2'; }
        return out(a);
      }
      return legsOf(f, p, 3, true);
    })
  };

  // ======== 鞋子（腳在 leg 列 4..5）========
  var PAL_SHOES = pals([['peach', 'k', 'W'], ['sky', 'y', 'W'], ['wood', 'x', 'q'], ['gray', 'L', 'W'], ['green', 'D', 'W'], ['grape', 'U', 'W'], ['orange', 't', 'q']]);
  function foot(f, p, y0) { return fill(f, p, y0, 5, { hl: false }); }
  var shoes = {
    id: 'shoes_sneaker', layer: 'shoes', name: '運動鞋', palettes: PAL_SHOES,
    art: art(['legL', 'legR'], function (f, p) {
      var a = foot(f, p, 4);
      span(a[5]).forEach(function (x) { a[5][x] = '5'; });
      var xs = span(a[4]); a[4][xs[0]] = '4';
      return out(a);
    })
  };
  var shoesBoots = {
    id: 'shoes_boots', layer: 'shoes', name: '長靴', palettes: PAL_SHOES,
    art: art(['legL', 'legR'], function (f, p) {
      var a = foot(f, p, 2);
      span(a[2]).forEach(function (x) { a[2][x] = '4'; });
      span(a[5]).forEach(function (x) { a[5][x] = '3'; });
      return out(a);
    })
  };
  var shoesSandal = {
    id: 'shoes_sandal', layer: 'shoes', name: '涼鞋', palettes: PAL_SHOES,
    art: art(['legL', 'legR'], function (f, p) {
      var a = blank(p), xs = span(mask(f, p)[5]);
      xs.forEach(function (x) { a[5][x] = '2'; });
      a[4][xs[0]] = '1';
      return out(a);
    })
  };

  // ======== 配件 ========
  var PAL_ACC = pals([['peach', 'k', 'Y'], ['orange', 't', 'Y'], ['grape', 'U', 'Y'], ['sky', 'y', 'Y'], ['green', 'D', 'Y'], ['cream', 's', 'R'], ['navy', 'y', 'Y']]);
  var acc = {
    id: 'acc_headband', layer: 'acc', name: '髮帶', palettes: PAL_ACC,
    art: art(['head'], function (f) {
      var a = blank('head'), row = { S: [1, 8], SE: [1, 9], E: [1, 8], NE: [0, 9], N: [0, 9] }[f];
      for (var x = row[0]; x <= row[1]; x++) a[2][x] = x === row[1] ? '2' : (x - row[0] < 2 ? '4' : '1');
      // 蝴蝶結（右上）
      if (f === 'S') over(a, ['......4.1.', '......131.']);
      else if (f === 'SE' || f === 'E') over(a, ['.....4.1..', '.....131..']);
      else over(a, ['...4.1....', '...131....']);
      return out(a);
    })
  };
  var accCap = {
    id: 'acc_cap', layer: 'acc', name: '鴨舌帽', palettes: PAL_ACC,
    art: art(['head'], function (f) {
      var t = {
        S: ['..441112..', '.44411112.', '4411111112', '.33333333.'],
        SE: ['..441112..', '.44111112.', '4411111112', '..32222222'],
        E: ['..441112..', '.441111122', '4411111112', '....122222'],
        NE: ['..441112..', '.44111112.', '4411111112', '.......222'],
        N: ['..445112..', '.44111112.', '4411111112', '.11135111.']
      }[f];
      return out(over(blank('head'), t));
    })
  };
  var accGlasses = {
    id: 'acc_glasses', layer: 'acc', name: '眼鏡',
    // 3 鏡框（鏡片中間留給眼睛）
    palettes: [{ 3: 'k' }, { 3: 'K' }, { 3: 'y' }, { 3: 'x' }, { 3: 'i' }, { 3: 'g' }, { 3: 'U' }],
    art: art(['head'], function (f) {
      var t = {
        S: ['..........', '..........', '..........', '..33..33..', '33..33..33', '.3..33..3.', '..33..33..'],
        SE: ['..........', '..........', '..........', '...33..33.', '333..33..3', '..3..33..3', '...33..33.'],
        E: ['..........', '..........', '..........', '.....3333.', '333333..3.', '.....3..3.', '......33..'],
        NE: ['..........', '..........', '..........', '..........', '......3333'],
        N: ['..........', '..........', '..........', '..........', '3........3']
      }[f];
      return out(over(blank('head'), t));
    })
  };
  var accBackpack = {
    id: 'acc_backpack', layer: 'acc', name: '背包', palettes: PAL_ACC,
    art: art(['torso'], function (f) {
      var t = {
        S: ['.3....3.', '.3....3.', '.3....3.', '.3....3.', '.3....3.'],
        SE: ['3..3....', '12.3....', '12.3....', '22.3....', '22.3....', '.2......'],
        E: ['.1.3....', '412.....', '412.....', '452.....', '412.....', '.22.....'],
        NE: ['.4111.3.', '.4111.3.', '.1551.3.', '.4111...', '.1112...', '.2222...'],
        N: ['3.4112.3', '.411112.', '.433332.', '.415512.', '.411112.', '.222222.']
      }[f];
      return out(over(blank('torso'), t));
    })
  };

  return [
    skin,
    eyes, eyesRound, eyesHappy,
    hair, hairLong, hairTwin, hairAfro, hairSpiky,
    top, topHoodie, topDress, topStripe, topTank,
    bottom, bottomPants, bottomSkirt, bottomCapri,
    shoes, shoesBoots, shoesSandal,
    acc, accCap, accGlasses, accBackpack
  ];
})();
