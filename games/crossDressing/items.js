/*
 * items.js — 換裝款式資料（全域 CD_ITEMS）
 * 每筆 {id, layer, name, palettes:[map,...], art:{[face]:{[part]:string[]}}}
 * 列字串：'.' 透明、'1' '2' '3' 角色字母，palettes[i] 映到 pixel.js 色票字母。
 * 尺寸：head 10×9、torso 8×7、arm 3×7、leg 3×6。
 */
var CD_ITEMS = (function () {
  'use strict';
  var FACES = ['S', 'SE', 'E', 'NE', 'N'];

  // 產生 w×h 的列：fn(x,y) 回傳字母
  function make(w, h, fn) {
    var rows = [];
    for (var y = 0; y < h; y++) { var r = ''; for (var x = 0; x < w; x++) r += fn(x, y) || '.'; rows.push(r); }
    return rows;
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
  var SIZE = { head: [10, 9], torso: [8, 7], arm: [3, 7], leg: [3, 6] };
  function dim(part) { return SIZE[part.replace(/[LR]$/, '')]; }
  var ALL = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'];

  // ---- 膚色（身體）----
  var skin = {
    id: 'skin', layer: 'skin', name: '身體',
    palettes: [{ 1: 'S', 2: 'E' }, { 1: 'E', 2: 'T' }, { 1: 'T', 2: 'K' }, { 1: 'W', 2: 'S' }, { 1: 'G', 2: 'D' }],
    art: art(ALL, function (f, p) {
      var d = dim(p);
      return make(d[0], d[1], function (x, y) {
        if (p === 'head') {
          if ((y === 0 || y === 8) && (x === 0 || x === 9)) return '.';
          return y === 8 || (f !== 'S' && f !== 'N' && x < 2) ? '2' : '1';
        }
        return y === d[1] - 1 ? '2' : '1';
      });
    })
  };

  // ---- 眼睛（N、NE 不畫）----
  var eyes = {
    id: 'eyes', layer: 'eyes', name: '眼睛',
    palettes: [{ 1: 'K' }, { 1: 'B' }, { 1: 'T' }, { 1: 'D' }, { 1: 'V' }, { 1: 'R' }],
    art: art(['head'], function (f) {
      var cols = { S: [2, 7], SE: [4, 8], E: [7] }[f];
      if (!cols) return null;
      return make(10, 9, function (x, y) { return (y === 4 || y === 5) && cols.indexOf(x) >= 0 ? '1' : '.'; });
    })
  };

  // ---- 髮型 ----
  var hair = {
    id: 'hair_short', layer: 'hair', name: '短髮',
    palettes: [{ 1: 'T', 2: 'E' }, { 1: 'K', 2: 'M' }, { 1: 'Y', 2: 'O' }, { 1: 'P', 2: 'R' }, { 1: 'B', 2: 'C' }, { 1: 'V', 2: 'P' }],
    art: art(['head'], function (f) {
      var rows = { S: 3, SE: 3, E: 3, NE: 6, N: 8 }[f];
      return make(10, 9, function (x, y) {
        if (y === 0) return x === 0 || x === 9 ? '.' : '1';
        if (y < rows) return y === 1 && x % 3 === 1 ? '2' : '1';
        if (f === 'S') return y < 5 && (x < 2 || x > 7) ? '1' : '.';
        if (f === 'SE' || f === 'E') return y < 6 && x < (f === 'E' ? 4 : 3) ? '1' : '.';
        if (f === 'NE') return y < 8 && x < 4 ? '1' : '.';
        return '.';
      });
    })
  };

  // ---- 上衣 ----
  var top = {
    id: 'top_tee', layer: 'top', name: 'T 恤',
    palettes: [{ 1: 'R', 2: 'W' }, { 1: 'B', 2: 'A' }, { 1: 'G', 2: 'D' }, { 1: 'Y', 2: 'O' }, { 1: 'P', 2: 'R' }, { 1: 'V', 2: 'B' }],
    art: art(['torso', 'armL', 'armR'], function (f, p) {
      if (p === 'torso') {
        return make(8, 7, function (x, y) {
          if (y > 4) return '.';
          if (y === 0 && f !== 'N' && x >= 3 && x <= 4) return '.';
          return y === 4 ? '2' : '1';
        });
      }
      return make(3, 7, function (x, y) { return y < 3 ? '1' : (y === 3 ? '2' : '.'); });
    })
  };

  // ---- 下著 ----
  var bottom = {
    id: 'bottom_shorts', layer: 'bottom', name: '短褲',
    palettes: [{ 1: 'B', 2: 'V' }, { 1: 'T', 2: 'E' }, { 1: 'M', 2: 'K' }, { 1: 'D', 2: 'G' }, { 1: 'K', 2: 'M' }, { 1: 'R', 2: 'W' }],
    art: art(['torso', 'legL', 'legR'], function (f, p) {
      if (p === 'torso') return make(8, 7, function (x, y) { return y >= 4 ? (y === 4 ? '2' : '1') : '.'; });
      return make(3, 6, function (x, y) { return y < 3 ? '1' : '.'; });
    })
  };

  // ---- 鞋子 ----
  var shoes = {
    id: 'shoes_sneaker', layer: 'shoes', name: '運動鞋',
    palettes: [{ 1: 'W', 2: 'M' }, { 1: 'T', 2: 'K' }, { 1: 'R', 2: 'W' }, { 1: 'B', 2: 'W' }, { 1: 'Y', 2: 'T' }, { 1: 'P', 2: 'W' }],
    art: art(['legL', 'legR'], function () {
      return make(3, 6, function (x, y) { return y === 4 ? '1' : (y === 5 ? '2' : '.'); });
    })
  };

  // ---- 配件 ----
  var acc = {
    id: 'acc_headband', layer: 'acc', name: '髮帶',
    palettes: [{ 1: 'R' }, { 1: 'Y' }, { 1: 'V' }, { 1: 'B' }, { 1: 'P' }, { 1: 'W' }],
    art: art(['head'], function () {
      return make(10, 9, function (x, y) { return y === 2 ? '1' : '.'; });
    })
  };

  // ======== 擴充款式 ========
  var HEAD = [10, 9];
  function headCorner(x, y) { return (y === 0 || y === 8) && (x === 0 || x === 9); }

  // ---- 眼睛（續）----
  var eyesRound = {
    id: 'eyes_round', layer: 'eyes', name: '大眼睛',
    palettes: [{ 1: 'K', 2: 'W' }, { 1: 'B', 2: 'W' }, { 1: 'T', 2: 'W' }, { 1: 'D', 2: 'W' }, { 1: 'V', 2: 'W' }, { 1: 'R', 2: 'W' }],
    art: art(['head'], function (f) {
      var xs = { S: [2, 6], SE: [3, 7], E: [6] }[f];
      if (!xs) return null;
      return make(10, 9, function (x, y) {
        if (y !== 4 && y !== 5) return '.';
        for (var i = 0; i < xs.length; i++) if (x === xs[i] || x === xs[i] + 1) return (y === 4 && x === xs[i]) ? '2' : '1';
        return '.';
      });
    })
  };
  var eyesHappy = {
    id: 'eyes_happy', layer: 'eyes', name: '笑眼睛',
    palettes: [{ 1: 'K' }, { 1: 'B' }, { 1: 'T' }, { 1: 'D' }, { 1: 'V' }, { 1: 'R' }],
    art: art(['head'], function (f) {
      var cs = { S: [2, 7], SE: [4, 8], E: [7] }[f]; // 弧形中心
      if (!cs) return null;
      return make(10, 9, function (x, y) {
        for (var i = 0; i < cs.length; i++) {
          if (y === 4 && x === cs[i]) return '1';
          if (y === 5 && (x === cs[i] - 1 || x === cs[i] + 1)) return '1';
        }
        return '.';
      });
    })
  };

  // ---- 髮型（續）----
  // o: top 頂部整片列數；sw/s 正面兩側寬與列數；bx/b 側面後腦寬與列數；nb 背面列數；ns 背面兩側列數
  // fringe 瀏海鋸齒列；tie 髮圈列（正面兩側）
  function hairArt(o) {
    return art(['head'], function (f) {
      return make(10, 9, function (x, y) {
        if (headCorner(x, y)) return '.';
        var hl = y === 1 && x % 3 === 1 ? '2' : '1';
        if (y < o.top) return hl;
        if (o.fringe !== undefined && y === o.fringe && (f === 'S' || f === 'SE' || f === 'E') && x % 2 === 1 && x < (f === 'S' ? 10 : 8)) return '1';
        if (f === 'S') {
          if (y === o.tie && (x < o.sw || x > 9 - o.sw)) return '2';
          return (x < o.sw || x > 9 - o.sw) && y < o.s ? '1' : '.';
        }
        if (f === 'SE') return x < o.bx && y < o.b ? '1' : '.';
        if (f === 'E') return x < o.bx + 1 && y < o.b ? '1' : '.';
        if (f === 'NE') return x <= 7 && y < o.nb ? '1' : '.';
        return y < o.nb || ((x < 2 || x > 7) && y < o.ns) ? '1' : '.';
      });
    });
  }
  var PAL_HAIR = [{ 1: 'T', 2: 'E' }, { 1: 'K', 2: 'M' }, { 1: 'Y', 2: 'O' }, { 1: 'P', 2: 'R' }, { 1: 'B', 2: 'C' }, { 1: 'V', 2: 'P' }];
  var hairLong = { id: 'hair_long', layer: 'hair', name: '長髮', palettes: PAL_HAIR, art: hairArt({ top: 3, sw: 2, s: 9, bx: 3, b: 9, nb: 9, ns: 9 }) };
  var hairTwin = { id: 'hair_twin', layer: 'hair', name: '雙馬尾', palettes: PAL_HAIR, art: hairArt({ top: 3, sw: 2, s: 9, tie: 3, bx: 3, b: 8, nb: 5, ns: 8 }) };
  var hairAfro = { id: 'hair_afro', layer: 'hair', name: '蓬蓬頭', palettes: PAL_HAIR, art: hairArt({ top: 4, sw: 2, s: 6, bx: 4, b: 7, nb: 7, ns: 7 }) };
  var hairSpiky = { id: 'hair_spiky', layer: 'hair', name: '刺蝟頭', palettes: PAL_HAIR, art: hairArt({ top: 2, fringe: 2, sw: 1, s: 4, bx: 3, b: 5, nb: 6, ns: 6 }) };

  // ---- 上衣（續）----
  // 長袖：arm 列 0..n-1 為袖，最後一列為袖口
  function sleeve(n, stripes) {
    return make(3, 7, function (x, y) {
      if (y >= n) return '.';
      if (y === n - 1) return '2';
      return stripes && y % 2 === 1 ? '2' : '1';
    });
  }
  var topHoodie = {
    id: 'top_hoodie', layer: 'top', name: '連帽衫',
    palettes: [{ 1: 'B', 2: 'A' }, { 1: 'R', 2: 'W' }, { 1: 'G', 2: 'D' }, { 1: 'V', 2: 'B' }, { 1: 'M', 2: 'W' }, { 1: 'Y', 2: 'O' }],
    art: art(['torso', 'armL', 'armR'], function (f, p) {
      if (p !== 'torso') return sleeve(6, false);
      return make(8, 7, function (x, y) {
        if (y > 5) return '.';
        if (f === 'N') return y < 3 && x > 0 && x < 7 ? '2' : '1';
        if (y === 0) return x === 3 || x === 4 ? '.' : '2';
        if (f === 'S' && y < 3 && (x === 3 || x === 4)) return '2';
        return y === 5 || (y === 4 && x > 0 && x < 7) ? '2' : '1';
      });
    })
  };
  var topDress = {
    id: 'top_dress', layer: 'top', name: '連身裙',
    palettes: [{ 1: 'P', 2: 'R' }, { 1: 'V', 2: 'B' }, { 1: 'R', 2: 'W' }, { 1: 'Y', 2: 'O' }, { 1: 'G', 2: 'D' }, { 1: 'A', 2: 'C' }],
    art: art(['torso', 'armL', 'armR', 'legL', 'legR'], function (f, p) {
      if (p === 'torso') {
        return make(8, 7, function (x, y) {
          if (y === 0 && f !== 'N' && (x === 3 || x === 4)) return '.';
          return y === 3 ? '2' : '1';
        });
      }
      if (p === 'legL' || p === 'legR') return make(3, 6, function (x, y) { return y < 2 ? '1' : (y === 2 ? '2' : '.'); });
      return make(3, 7, function (x, y) { return y < 2 ? '1' : '.'; });
    })
  };
  var topStripe = {
    id: 'top_stripe', layer: 'top', name: '條紋衫',
    palettes: [{ 1: 'W', 2: 'B' }, { 1: 'W', 2: 'R' }, { 1: 'Y', 2: 'T' }, { 1: 'A', 2: 'V' }, { 1: 'W', 2: 'D' }, { 1: 'P', 2: 'W' }],
    art: art(['torso', 'armL', 'armR'], function (f, p) {
      if (p !== 'torso') return sleeve(6, true);
      return make(8, 7, function (x, y) {
        if (y > 5) return '.';
        if (y === 0 && f !== 'N' && (x === 3 || x === 4)) return '.';
        return y % 2 === 1 ? '2' : '1';
      });
    })
  };
  var topTank = {
    id: 'top_tank', layer: 'top', name: '背心',
    palettes: [{ 1: 'Y', 2: 'O' }, { 1: 'W', 2: 'M' }, { 1: 'R', 2: 'W' }, { 1: 'C', 2: 'B' }, { 1: 'G', 2: 'D' }, { 1: 'P', 2: 'R' }],
    art: art(['torso'], function (f) {
      return make(8, 7, function (x, y) {
        if (y === 0) return x === 1 || x === 2 || x === 5 || x === 6 ? '1' : '.';
        if (y > 4) return '.';
        if (y === 1 && f !== 'N' && (x === 3 || x === 4)) return '.';
        return y === 4 ? '2' : '1';
      });
    })
  };

  // ---- 下著（續）----
  function legsOf(n, hem) {
    return make(3, 6, function (x, y) { return y >= n ? '.' : (hem && y === n - 1 ? '2' : '1'); });
  }
  var PAL_BOTTOM = [{ 1: 'B', 2: 'V' }, { 1: 'T', 2: 'E' }, { 1: 'M', 2: 'K' }, { 1: 'D', 2: 'G' }, { 1: 'K', 2: 'M' }, { 1: 'R', 2: 'W' }];
  var bottomPants = {
    id: 'bottom_pants', layer: 'bottom', name: '長褲', palettes: PAL_BOTTOM,
    art: art(['torso', 'legL', 'legR'], function (f, p) {
      if (p === 'torso') return make(8, 7, function (x, y) { return y >= 4 ? (y === 4 ? '2' : '1') : '.'; });
      var seam = f === 'S' || f === 'N' ? (p === 'legL' ? 2 : 0) : 0;
      return make(3, 6, function (x, y) { return y === 0 ? '2' : (x === seam ? '2' : '1'); });
    })
  };
  var bottomSkirt = {
    id: 'bottom_skirt', layer: 'bottom', name: '裙子', palettes: PAL_BOTTOM,
    art: art(['torso', 'legL', 'legR'], function (f, p) {
      if (p === 'torso') return make(8, 7, function (x, y) { return y >= 4 ? (y === 4 ? '2' : '1') : '.'; });
      return legsOf(2, true);
    })
  };
  var bottomCapri = {
    id: 'bottom_capri', layer: 'bottom', name: '七分褲', palettes: PAL_BOTTOM,
    art: art(['torso', 'legL', 'legR'], function (f, p) {
      if (p === 'torso') return make(8, 7, function (x, y) { return y >= 4 ? (y === 4 ? '2' : '1') : '.'; });
      return legsOf(4, true);
    })
  };

  // ---- 鞋子（續）----
  var shoesBoots = {
    id: 'shoes_boots', layer: 'shoes', name: '長靴',
    palettes: [{ 1: 'T', 2: 'E', 3: 'K' }, { 1: 'K', 2: 'M', 3: 'K' }, { 1: 'R', 2: 'W', 3: 'K' }, { 1: 'B', 2: 'A', 3: 'K' }, { 1: 'Y', 2: 'O', 3: 'T' }, { 1: 'P', 2: 'W', 3: 'R' }],
    art: art(['legL', 'legR'], function () {
      return make(3, 6, function (x, y) { return y < 2 ? '.' : (y === 2 ? '2' : (y === 5 ? '3' : '1')); });
    })
  };
  var shoesSandal = {
    id: 'shoes_sandal', layer: 'shoes', name: '涼鞋',
    palettes: [{ 1: 'T', 2: 'Y' }, { 1: 'R', 2: 'W' }, { 1: 'B', 2: 'A' }, { 1: 'P', 2: 'W' }, { 1: 'G', 2: 'D' }, { 1: 'K', 2: 'M' }],
    art: art(['legL', 'legR'], function () {
      return make(3, 6, function (x, y) { return y === 5 ? '1' : (y === 4 && x === 1 ? '2' : '.'); });
    })
  };

  // ---- 配件（續）----
  var accCap = {
    id: 'acc_cap', layer: 'acc', name: '鴨舌帽',
    palettes: [{ 1: 'R', 2: 'W' }, { 1: 'B', 2: 'A' }, { 1: 'K', 2: 'M' }, { 1: 'Y', 2: 'O' }, { 1: 'G', 2: 'D' }, { 1: 'P', 2: 'R' }],
    art: art(['head'], function (f) {
      return make(10, 9, function (x, y) {
        if (headCorner(x, y)) return '.';
        if (y < 3) return '1';
        if (y !== 3) return '.';
        if (f === 'S') return x >= 1 && x <= 8 ? '2' : '.';
        if (f === 'SE') return x >= 3 ? '2' : '1';
        if (f === 'E') return x >= 6 ? '2' : '1';
        if (f === 'NE') return x >= 8 ? '2' : '1';
        return x >= 1 && x <= 8 ? '1' : '.';
      });
    })
  };
  var accGlasses = {
    id: 'acc_glasses', layer: 'acc', name: '眼鏡',
    palettes: [{ 1: 'K' }, { 1: 'R' }, { 1: 'B' }, { 1: 'P' }, { 1: 'Y' }, { 1: 'V' }],
    art: art(['head'], function (f) {
      var lens = { S: [1, 6], SE: [3, 7], E: [6] }[f]; // 鏡框左緣，框 3 寬 4 高，中間留給眼睛
      return make(10, 9, function (x, y) {
        if (!lens) return y === 4 && (f === 'NE' ? x >= 8 : (x === 0 || x === 9)) ? '1' : '.';
        for (var i = 0; i < lens.length; i++) {
          var dx = x - lens[i];
          if (dx >= 0 && dx < 3 && y >= 3 && y <= 6) return dx === 1 && (y === 4 || y === 5) ? '.' : '1';
        }
        if (y === 4) {
          if (f === 'S') return x === 4 || x === 5 || x === 0 || x === 9 ? '1' : '.';
          if (f === 'SE') return x === 6 || x === 2 ? '1' : '.';
          if (f === 'E') return x >= 1 && x <= 5 ? '1' : '.';
        }
        return '.';
      });
    })
  };
  var accBackpack = {
    id: 'acc_backpack', layer: 'acc', name: '背包',
    palettes: [{ 1: 'R', 2: 'W' }, { 1: 'B', 2: 'A' }, { 1: 'G', 2: 'D' }, { 1: 'Y', 2: 'O' }, { 1: 'V', 2: 'B' }, { 1: 'P', 2: 'R' }],
    art: art(['torso'], function (f) {
      return make(8, 7, function (x, y) {
        if (f === 'S') return (x === 1 || x === 6) && y < 5 ? '2' : '.';
        if (f === 'SE') return x === 3 && y < 5 ? '2' : (x < 2 && y >= 1 && y <= 5 ? '1' : '.');
        if (f === 'E') {
          if (x === 4 && y < 5) return '2';
          return x < 3 && y >= 1 && y <= 5 ? (y === 4 ? '2' : '1') : '.';
        }
        if (f === 'NE') {
          if (x === 6 && y < 3) return '2';
          return x < 6 && y >= 1 && y <= 5 ? (y === 4 ? '2' : '1') : '.';
        }
        if ((x === 0 || x === 7) && y < 4) return '2';
        if (x < 1 || x > 6 || y < 1 || y > 5) return '.';
        return y === 1 || y === 2 ? '2' : '1';
      });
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
