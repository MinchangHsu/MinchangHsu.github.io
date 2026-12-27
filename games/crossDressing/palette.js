/*
 * palette.js — 換裝遊戲專用色票與繪製（一般 script；須在 engine.js 之後載入）
 * CD_PAL 為 pixel.js PAL 的超集：保留原 16 個字母（語意不變、色值改成柔和新基調），
 * 另加膚／髮／衣料色階與薰衣草紫、奶油、木色基調。每組色階由亮到暗。
 * 不修改 games/shared/pixel.js；繪製函式掛在既有全域 CD 上。
 */
var CD_PAL = {
  // ---- 原 16 鍵（K 最深輪廓、W 近白、S/E 淺/暗膚）----
  K: '#2a2238', W: '#fffaf0', R: '#e87a7a', O: '#f0a868', Y: '#f4d77a', G: '#8fcf9c',
  D: '#4f9a7a', A: '#d6ecf5', C: '#8fcfe0', B: '#5a95c8', P: '#f2a9c4', V: '#a894d8',
  T: '#8a6044', S: '#f5dcc0', E: '#b9805a', M: '#a9a6b8',
  // ---- 膚色：桃 [0 F H]、淺 [S I J]、蜜 [Q 6 E]、深 [7 8 9] ----
  0: '#fbe8d8', F: '#f4cdb0', H: '#dba88a',
  I: '#e8bf98', J: '#d09c74',
  Q: '#dcae86', 6: '#c8946c',
  7: '#a8704c', 8: '#8a5a3c', 9: '#6a4230',
  // ---- 髮色：棕 [a T b]、黑 [c d e]、金 [f Y g]、粉 [h P i] ----
  a: '#b08460', b: '#5e3f2e',
  c: '#6b6378', d: '#4a4260', e: '#36304a',
  f: '#fcecb8', g: '#d9ae4e',
  h: '#f8c4d8', i: '#d4809f',
  // ---- 薰衣草紫基調（背景、標題牌）----
  l: '#e4dcf0', m: '#c8b8d8', n: '#a894c0', o: '#7e6a9e',
  // ---- 奶油基調（面板）----
  q: '#fcf7ea', r: '#f4ead0', s: '#e4d6b4',
  // ---- 木色基調（鏡框、地板）----
  v: '#c9a074', w: '#a67c52', x: '#7e5a3a',
  // ---- 衣料色階補色 ----
  j: '#f7b0aa', k: '#b85560',
  p: '#f8c898', t: '#c27a3c',
  u: '#c4ecc8',
  y: '#3a6a9a',
  z: '#c8bcee', U: '#7a64b0',
  N: '#d8d6e2', L: '#76738a',
  // ---- 紫褐基調（標題牌、場景／介面輪廓；Task 3 追加）----
  X: '#9c6478', Z: '#5e3c4e'
};

var CD_TONES = {
  skin: [
    { name: '桃膚', keys: ['0', 'F', 'H'] },
    { name: '淺膚', keys: ['S', 'I', 'J'] },
    { name: '蜜膚', keys: ['Q', '6', 'E'] },
    { name: '深膚', keys: ['7', '8', '9'] }
  ],
  hair: [
    { name: '栗棕', keys: ['a', 'T', 'b'] },
    { name: '墨黑', keys: ['c', 'd', 'e'] },
    { name: '奶金', keys: ['f', 'Y', 'g'] },
    { name: '櫻粉', keys: ['h', 'P', 'i'] }
  ],
  cloth: [
    { name: '薰衣草', keys: ['m', 'n', 'o'] },
    { name: '奶油', keys: ['q', 'r', 's'] },
    { name: '原木', keys: ['v', 'w', 'x'] },
    { name: '蜜桃紅', keys: ['j', 'R', 'k'] },
    { name: '柑橘', keys: ['p', 'O', 't'] },
    { name: '嫩綠', keys: ['u', 'G', 'D'] },
    { name: '天藍', keys: ['A', 'C', 'B'] },
    { name: '海藍', keys: ['C', 'B', 'y'] },
    { name: '葡萄紫', keys: ['z', 'V', 'U'] },
    { name: '霧灰', keys: ['N', 'M', 'L'] }
  ]
};

(function () {
  'use strict';
  if (typeof CD === 'undefined') return; // 純 node require 時無 CD（engine.js 未載入）

  CD.paint = function (cv, g) {
    cv.width = g.w; cv.height = g.h;
    var ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, g.w, g.h);
    for (var y = 0; y < g.h; y++) {
      var x = 0;
      while (x < g.w) {
        var c = g.p[y][x];
        if (c === '.') { x++; continue; }
        var col = CD_PAL[c];
        if (col === undefined) throw new Error('unknown color: ' + c);
        var x2 = x; while (x2 + 1 < g.w && g.p[y][x2 + 1] === c) x2++;
        ctx.fillStyle = col; ctx.fillRect(x, y, x2 - x + 1, 1); x = x2 + 1;
      }
    }
    cv.className = 'px';
    cv.style.setProperty('--w', g.w); cv.style.setProperty('--h', g.h);
    return cv;
  };
  CD.toCanvas = function (g) { return CD.paint(document.createElement('canvas'), g); };

  // 色票寫成根元素 CSS 變數 --cd-<key>
  CD.cssVars = function () {
    if (typeof document === 'undefined' || !document.documentElement) return;
    for (var k in CD_PAL) document.documentElement.style.setProperty('--cd-' + k, CD_PAL[k]);
  };
})();
if (typeof module !== 'undefined') module.exports = { CD_PAL: CD_PAL, CD_TONES: CD_TONES };
