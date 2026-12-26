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
    palettes: [{ 1: 'S', 2: 'E' }, { 1: 'E', 2: 'T' }, { 1: 'T', 2: 'K' }],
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
    palettes: [{ 1: 'K' }, { 1: 'B' }, { 1: 'T' }],
    art: art(['head'], function (f) {
      var cols = { S: [2, 7], SE: [4, 8], E: [7] }[f];
      if (!cols) return null;
      return make(10, 9, function (x, y) { return (y === 4 || y === 5) && cols.indexOf(x) >= 0 ? '1' : '.'; });
    })
  };

  // ---- 髮型 ----
  var hair = {
    id: 'hair_short', layer: 'hair', name: '短髮',
    palettes: [{ 1: 'T', 2: 'E' }, { 1: 'K', 2: 'M' }, { 1: 'Y', 2: 'O' }, { 1: 'P', 2: 'R' }],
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
    palettes: [{ 1: 'R', 2: 'W' }, { 1: 'B', 2: 'A' }, { 1: 'G', 2: 'D' }],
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
    palettes: [{ 1: 'B', 2: 'V' }, { 1: 'T', 2: 'E' }, { 1: 'M', 2: 'K' }],
    art: art(['torso', 'legL', 'legR'], function (f, p) {
      if (p === 'torso') return make(8, 7, function (x, y) { return y >= 4 ? (y === 4 ? '2' : '1') : '.'; });
      return make(3, 6, function (x, y) { return y < 3 ? '1' : '.'; });
    })
  };

  // ---- 鞋子 ----
  var shoes = {
    id: 'shoes_sneaker', layer: 'shoes', name: '運動鞋',
    palettes: [{ 1: 'W', 2: 'M' }, { 1: 'T', 2: 'K' }, { 1: 'R', 2: 'W' }],
    art: art(['legL', 'legR'], function () {
      return make(3, 6, function (x, y) { return y === 4 ? '1' : (y === 5 ? '2' : '.'); });
    })
  };

  // ---- 配件 ----
  var acc = {
    id: 'acc_headband', layer: 'acc', name: '髮帶',
    palettes: [{ 1: 'R' }, { 1: 'Y' }, { 1: 'V' }],
    art: art(['head'], function () {
      return make(10, 9, function (x, y) { return y === 2 ? '1' : '.'; });
    })
  };

  return [skin, eyes, hair, top, bottom, shoes, acc];
})();
