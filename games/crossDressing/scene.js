/*
 * scene.js — 換裝遊戲場景與介面像素美術（純函式；一般 script，須在 pixel.js、palette.js 之後載入）
 * 全域 CD_ART；每個函式回傳 PX.G 格子 {w,h,p}，字母皆為 CD_PAL 鍵，'.' = 透明。
 * 輪廓統一用紫褐 Z（不用 K 黑），配色：薰衣草 l/m/n、奶油 q/r/s、木 v/w/x、金 f/Y/g、紫褐 X/Z。
 *
 * 尺寸（測試鎖定）：
 *   bgTile()            16×16（可平鋪）
 *   panel(w,h,kind)     w×h；最後 1 列為深色立體底；frame 外框厚 CD_ART.FRAME_INSET（5）格，中間透明
 *   button(w,h,state)   w×h；normal/on 最後 1 列為立體底，down 整體下移 1 格、無立體底
 *   icon(name)          10×10
 *   scene(w,h)          w×h；要放小人時建議 ≥ 64×48（更小不拋錯，但窗與簾幕會擠在一起）
 *   sceneFloorY(h)      = ft + max(2, round((h - ft) * 0.42))，ft = round(h * 0.66)（地板上緣）；
 *                       只依 h 決定，例：sceneFloorY(44) = 35、sceneFloorY(48) = 39。
 *                       此列在小台台面內（台面外輪廓列為 sceneFloorY - 2）。
 *                       對齊規則（Task 4）：小人用 CD.compose(..., outline=true) 得 20×26 格子，其最低的非空列
 *                       （stand 姿勢為第 24 列，即腳底下方的輪廓列）放在場景的 sceneFloorY 列上，
 *                       同倍率時：小人格子左上角 y = sceneFloorY(h) - 24（場景格）。
 *                       不同倍率時（場景 Ss、小人 Sd，單位 CSS px）：讓小人第 24 列的下緣貼齊場景 sceneFloorY 列的下緣，
 *                       即 dollTop = sceneTop + (sceneFloorY(h) + 1) * Ss - 25 * Sd。
 *   shelf(w)            w×36（w ≥ 72；w < 85 時省略吊燈）
 *   furniture()         128×44
 *   tag(w)              w×11
 */
var CD_ART = (function () {
  'use strict';

  var FRAME_INSET = 5;
  var SHELF_H = 36;
  var FURN_W = 128, FURN_H = 44;
  var TAG_H = 11;

  function G() { return PX.G; }
  function make(w, h) { return G().make(w, h); }
  function set(g, x, y, c) { G().set(g, x, y, c); }
  function rect(g, x, y, w, h, c) { G().rect(g, x, y, w, h, c); }
  function rows(r, map) { return G().rows(r, map); }
  function blit(dst, src, x, y, map) { G().blit(dst, src, x, y, map); }
  function hline(g, x0, x1, y, c) { for (var x = x0; x <= x1; x++) set(g, x, y, c); }
  function vline(g, x, y0, y1, c) { for (var y = y0; y <= y1; y++) set(g, x, y, c); }
  // 小十字星：r = 臂長
  function plus(g, x, y, c, r) {
    r = r || 1; set(g, x, y, c);
    for (var i = 1; i <= r; i++) { set(g, x - i, y, c); set(g, x + i, y, c); set(g, x, y - i, c); set(g, x, y + i, c); }
  }

  // 缺角圓角方塊：line 外框、fill 內填；四角各缺 1 格
  function box(g, x, y, w, h, line, fill) {
    rect(g, x, y, w, h, line);
    if (fill) rect(g, x + 1, y + 1, w - 2, h - 2, fill);
    set(g, x, y, '.'); set(g, x + w - 1, y, '.'); set(g, x, y + h - 1, '.'); set(g, x + w - 1, y + h - 1, '.');
  }

  // 拱頂形：回傳第 j 列（0 起）、內縮 k 格時的 [左, 右]，不在形內回傳 null
  // prof = 由上而下每列左右縮排（拱頂），之後各列全寬
  function archSpan(w, h, prof, j, k) {
    var jj = j - k;
    if (jj < 0 || j > h - 1 - k) return null;
    var ind = jj < prof.length ? prof[jj] : 0;
    var l = ind + k, r = w - 1 - ind - k;
    return l <= r ? [l, r] : null;
  }
  function archFill(g, ox, oy, w, h, prof, k, c) {
    for (var j = 0; j < h; j++) {
      var s = archSpan(w, h, prof, j, k); if (!s) continue;
      hline(g, ox + s[0], ox + s[1], oy + j, c);
    }
  }

  // ---------------- 背景磚 ----------------
  function bgTile() {
    var g = make(16, 16);
    rect(g, 0, 0, 16, 16, 'm');
    plus(g, 4, 4, 'l', 1);
    set(g, 12, 11, 'l');
    return g;
  }

  // ---------------- 面板 ----------------
  function panel(w, h, kind) {
    var g = make(w, h), bh = h - 1;
    if (kind === 'frame') {
      box(g, 0, 0, w, bh, 'Z', 'Y');
      hline(g, 2, w - 3, 1, 'f'); vline(g, 1, 2, bh - 3, 'f');     // 上、左高光
      hline(g, 2, w - 3, bh - 2, 'g'); vline(g, w - 2, 2, bh - 3, 'g'); // 下、右暗面
      set(g, 1, 1, 'f'); set(g, w - 2, bh - 2, 'g');
      rect(g, 4, 4, w - 8, bh - 8, 'g');                            // 內緣暗金
      rect(g, FRAME_INSET - 1, FRAME_INSET - 1, w - 2 * FRAME_INSET + 2, bh - 2 * FRAME_INSET + 2, 'Z');
      rect(g, FRAME_INSET, FRAME_INSET, w - 2 * FRAME_INSET, bh - 2 * FRAME_INSET, '.');
      hline(g, 1, w - 2, bh, 'Z');
      return g;
    }
    if (kind === 'plate') {
      box(g, 0, 0, w, bh, 'Z', 'X');
      hline(g, 2, w - 3, 1, 'i');
      hline(g, 1, w - 2, bh, 'Z');
      return g;
    }
    // cream
    box(g, 0, 0, w, bh, 'Z', 'q');
    hline(g, 2, w - 3, 1, 'W');
    hline(g, 1, w - 2, bh - 2, 'r');
    hline(g, 1, w - 2, bh, 'Z');
    return g;
  }

  // ---------------- 按鈕 ----------------
  function button(w, h, state) {
    var g = make(w, h);
    if (state === 'down') {
      box(g, 0, 1, w, h - 1, 'Z', 'r');
      hline(g, 1, w - 2, 2, 's');
      return g;
    }
    var on = state === 'on', bh = h - 1;
    box(g, 0, 0, w, bh, 'Z', on ? 'Y' : 'W');
    hline(g, 2, w - 3, 1, on ? 'f' : 'W');
    hline(g, 1, w - 2, bh - 2, on ? 'g' : 's');
    hline(g, 1, w - 2, bh, 'Z');
    return g;
  }

  // ---------------- 圖示（10×10，Z 單色為主）----------------
  var ICONS = {
    skin: [
      '..ZZZZZZ..',
      '.ZZZZZZZZ.',
      'ZZZZZZZZZZ',
      'ZZ.ZZZZ.ZZ',
      'ZZ.ZZZZ.ZZ',
      'ZZZZZZZZZZ',
      'ZZZ....ZZZ',
      '.ZZZ..ZZZ.',
      '.ZZZZZZZZ.',
      '..ZZZZZZ..'],
    eyes: [
      '..........',
      '..........',
      '..ZZZZZZ..',
      '.ZZ....ZZ.',
      'ZZ..ZZ..ZZ',
      'ZZ..ZZ..ZZ',
      '.ZZ....ZZ.',
      '..ZZZZZZ..',
      '..........',
      '..........'],
    top: [
      '..ZZ..ZZ..',
      '.ZZZ..ZZZ.',
      'ZZZZZZZZZZ',
      'ZZZZZZZZZZ',
      'ZZ.ZZZZ.ZZ',
      '...ZZZZ...',
      '..ZZZZZZ..',
      '..ZZZZZZ..',
      '..ZZZZZZ..',
      '..........'],
    bottom: [
      '.ZZZZZZZZ.',
      '.ZZZZZZZZ.',
      '.ZZZZ.ZZZ.',
      '.ZZZZZZZZ.',
      '.ZZZ..ZZZ.',
      '.ZZZ..ZZZ.',
      'ZZZZ..ZZZZ',
      'ZZZ....ZZZ',
      'ZZZ....ZZZ',
      '..........'],
    shoes: [
      '..........',
      '.ZZZZ.....',
      '.ZZZZ.....',
      '.ZZZZ.....',
      '.ZZZZ.....',
      '.ZZZZZZZ..',
      '.ZZZZZZZZ.',
      'ZZZZZZZZZZ',
      'ZZZZZZZZZZ',
      '..........'],
    hair: [
      '..ZZZZZZ..',
      '.ZZZZZZZZ.',
      'ZZZZZZZZZZ',
      'ZZZ....ZZZ',
      'ZZ......ZZ',
      'ZZ......ZZ',
      'ZZ......ZZ',
      'ZZ......ZZ',
      '.Z......Z.',
      '..........'],
    acc: [
      '..........',
      'Z........Z',
      'ZZZ....ZZZ',
      'ZZZZ..ZZZZ',
      'ZZZZZZZZZZ',
      'ZZZZZZZZZZ',
      'ZZZZ..ZZZZ',
      'ZZZ....ZZZ',
      'Z........Z',
      '..........'],
    home: [
      '....ZZ....',
      '...ZZZZ...',
      '..ZZZZZZ..',
      '.ZZZZZZZZ.',
      'ZZZZZZZZZZ',
      '.ZZZZZZZZ.',
      '.ZZZZZZZZ.',
      '.ZZZ..ZZZ.',
      '.ZZZ..ZZZ.',
      '.ZZZ..ZZZ.'],
    sound: [
      '....Z.....',
      '...ZZ..Z..',
      '..ZZZ...Z.',
      'ZZZZZ.Z..Z',
      'ZZZZZ..Z.Z',
      'ZZZZZ..Z.Z',
      'ZZZZZ.Z..Z',
      '..ZZZ...Z.',
      '...ZZ..Z..',
      '....Z.....'],
    mute: [
      '....Z.....',
      '...ZZ.....',
      '..ZZZ.....',
      'ZZZZZ.R..R',
      'ZZZZZ..RR.',
      'ZZZZZ..RR.',
      'ZZZZZ.R..R',
      '..ZZZ.....',
      '...ZZ.....',
      '....Z.....'],
    left: [
      '......ZZ..',
      '.....ZZZ..',
      '....ZZZZ..',
      '...ZZZZZ..',
      '..ZZZZZZ..',
      '..ZZZZZZ..',
      '...ZZZZZ..',
      '....ZZZZ..',
      '.....ZZZ..',
      '......ZZ..'],
    motion: [
      '......ZZ..',
      '......ZZ..',
      '....ZZ..Z.',
      '...ZZZZZ..',
      '..Z.ZZ....',
      '.Z..ZZ....',
      '...ZZZZ...',
      '..ZZ..ZZ..',
      '.ZZ....ZZ.',
      'ZZ......Z.'],
    dice: [
      'ZZZZZZZZZZ',
      'Z........Z',
      'Z.ZZ..ZZ.Z',
      'Z.ZZ..ZZ.Z',
      'Z........Z',
      'Z........Z',
      'Z.ZZ..ZZ.Z',
      'Z.ZZ..ZZ.Z',
      'Z........Z',
      'ZZZZZZZZZZ'],
    rotate: [
      '..ZZZZ....',
      '.ZZZZZZ...',
      'ZZ....ZZ..',
      'ZZ...ZZZZZ',
      'ZZ....ZZZ.',
      'ZZ.....Z..',
      'ZZ........',
      '.ZZ...ZZ..',
      '..ZZZZZ...',
      '..........'],
    outline: [
      '..........',
      '.ZZ.ZZ.ZZ.',
      '.Z......Z.',
      '..........',
      '.Z......Z.',
      '.Z......Z.',
      '..........',
      '.Z......Z.',
      '.ZZ.ZZ.ZZ.',
      '..........'],
    slow: [
      'ZZZZZZZZZZ',
      '.Z......Z.',
      '.ZZ....ZZ.',
      '..ZZZZZZ..',
      '...ZZZZ...',
      '...Z..Z...',
      '..Z.ZZ.Z..',
      '.Z.ZZZZ.Z.',
      '.ZZZZZZZZ.',
      'ZZZZZZZZZZ'],
    check: [
      '..........',
      '........ZZ',
      '.......ZZZ',
      '......ZZZ.',
      'ZZ...ZZZ..',
      'ZZZ.ZZZ...',
      '.ZZZZZ....',
      '..ZZZ.....',
      '...Z......',
      '..........']
  };
  function icon(name) {
    if (name === 'right') return G().flipX(rows(ICONS.left));
    var r = ICONS[name];
    if (!r) throw new Error('unknown icon: ' + name);
    return rows(r);
  }

  // ---------------- 鏡框內房間場景 ----------------
  function floorTopOf(h) { return Math.round(h * 0.66); }
  function sceneFloorY(h) {
    var ft = floorTopOf(h);
    return ft + Math.max(2, Math.round((h - ft) * 0.42));
  }

  function scene(w, h) {
    var g = make(w, h), ft = floorTopOf(h), x, y, j;
    // 牆：薰衣草＋小花紋壁紙
    rect(g, 0, 0, w, ft, 'l');
    for (y = 3, j = 0; y < ft; y += 6, j++) {
      for (x = (j % 2) ? 3 : 0; x < w; x += 6) { set(g, x, y, 'm'); }
    }
    // 護牆板
    var wy = ft - Math.max(4, Math.round(h * 0.12));
    rect(g, 0, wy, w, ft - wy, 'r');
    hline(g, 0, w - 1, wy, 'W');
    hline(g, 0, w - 1, wy + 1, 'v');
    for (x = 3; x < w; x += 6) vline(g, x, wy + 3, ft - 3, 's');
    hline(g, 0, w - 1, ft - 2, 'v');
    hline(g, 0, w - 1, ft - 1, 'w');

    // 窗
    var ww = Math.max(14, Math.round(w * 0.44)) | 0, wh = Math.max(10, Math.round(wy * 0.66));
    if (ww % 2) ww++;
    var wx = Math.round((w - ww) / 2), wty = Math.max(4, Math.round(wy * 0.18));
    var prof = [Math.round(ww * 0.3), Math.round(ww * 0.15), Math.round(ww * 0.07), 1];
    archFill(g, wx, wty, ww, wh, prof, 0, 'Z');
    archFill(g, wx, wty, ww, wh, prof, 1, 'v');
    archFill(g, wx, wty, ww, wh, prof, 2, 'w');
    archFill(g, wx, wty, ww, wh, prof, 3, 'A');
    // 窗景：天空、雲、遠山
    var gy = wty + Math.round(wh * 0.62);
    for (y = gy; y < wty + wh - 3; y++) {
      var sp = archSpan(ww, wh, prof, y - wty, 3); if (!sp) continue;
      for (x = sp[0]; x <= sp[1]; x++) {
        var hill = Math.round(1.5 * Math.sin((x + 2) * 0.5) + 1.5 * Math.sin(x * 0.23));
        set(g, wx + x, y, (y - gy) > hill + 1 ? 'G' : ((y - gy) > hill ? 'u' : 'C'));
      }
    }
    hline(g, wx + 5, wx + 9, wty + 6, 'W'); hline(g, wx + 4, wx + 10, wty + 7, 'W');
    hline(g, wx + ww - 9, wx + ww - 6, wty + 9, 'W');
    // 窗櫺
    vline(g, wx + ww / 2 - 1, wty + 2, wty + wh - 3, 'w');
    vline(g, wx + ww / 2, wty + 2, wty + wh - 3, 'w');
    var my = wty + Math.round(wh * 0.5);
    var msp = archSpan(ww, wh, prof, my - wty, 3);
    if (msp) hline(g, wx + msp[0], wx + msp[1], my, 'w');
    // 窗台
    hline(g, wx - 2, wx + ww + 1, wty + wh, 'Z');
    hline(g, wx - 2, wx + ww + 1, wty + wh - 1, 'v');
    set(g, wx - 2, wty + wh - 1, 'Z'); set(g, wx + ww + 1, wty + wh - 1, 'Z');

    // 簾幕（兩側，綁帶收腰）＋頂部帷幔
    var cw = Math.max(6, Math.round(w * 0.16)), ty = Math.round(wy * 0.6);
    var fold = ['h', 'P', 'P', 'i'];
    [0, 1].forEach(function (side) {
      for (y = 2; y < ft - 1; y++) {
        var t = y < ty ? (y - 2) / (ty - 2) : (y - ty) / (ft - 2 - ty);
        var wdt = y < ty ? Math.round(cw - t * cw * 0.45) : Math.round(cw * 0.55 + t * cw * 0.35);
        for (var i = 0; i < wdt; i++) {
          var c = i === wdt - 1 ? 'i' : fold[i % 4];
          set(g, side ? w - 1 - i : i, y, c);
        }
        set(g, side ? w - 1 - wdt : wdt, y, 'Z');
      }
      var tx0 = side ? w - Math.round(cw * 0.6) - 1 : 0;
      rect(g, tx0, ty, Math.round(cw * 0.6) + 1, 2, 'Y');
      hline(g, tx0, tx0 + Math.round(cw * 0.6), ty + 1, 'g');
    });
    // 帷幔
    rect(g, 0, 0, w, 3, 'X');
    hline(g, 0, w - 1, 0, 'Z');
    // 下緣垂片：每 6 格一片，片中 2 格往下多垂 1 格；頂部金色鉚釘
    for (x = 0; x < w; x++) {
      var ph = x % 6, tip = ph === 2 || ph === 3;
      set(g, x, 3, tip ? 'X' : 'Z');
      if (tip) set(g, x, 4, 'Z');
      if (ph === 2) set(g, x, 1, 'Y');
    }

    // 木地板：3 列一塊長木板，接縫錯開
    for (y = ft; y < h; y++) {
      var row = y - ft, plank = Math.floor((row - 1) / 3);
      for (x = 0; x < w; x++) {
        var c2 = 'v';
        if (row === 0) c2 = 'x';
        else if ((row - 1) % 3 === 0) c2 = 'w';
        else if ((x + plank * 9) % 18 === 0) c2 = 'w';
        else if ((row - 1) % 3 === 1 && (x + plank * 9) % 18 > 2 && (x + plank * 9) % 18 < 7) c2 = 'p';
        set(g, x, y, c2);
      }
    }

    // 中央小台（橢圓台面＋紫褐側邊＋金邊）
    var fy = sceneFloorY(h), cx = (w - 1) / 2, hw = Math.max(8, Math.round(w * 0.24));
    var top = [0.62, 0.9, 1, 1, 0.92], tY = fy - 2;
    for (j = 0; j < top.length; j++) {
      var half = Math.round(hw * top[j]);
      var l = Math.round(cx - half), r = Math.round(cx + half);
      hline(g, l, r, tY + j, j === 0 ? 'Z' : 'q');
      set(g, l, tY + j, 'Z'); set(g, r, tY + j, 'Z');
    }
    hline(g, Math.round(cx - hw * 0.55), Math.round(cx + hw * 0.55), tY + 1, 'W');
    // 影子
    hline(g, Math.round(cx - hw * 0.35), Math.round(cx + hw * 0.35), fy + 1, 's');
    hline(g, Math.round(cx - hw * 0.5), Math.round(cx + hw * 0.5), fy, 's');
    var side2 = [['Y', 0.92], ['X', 0.9], ['X', 0.86], ['Z', 0.8]];
    for (j = 0; j < side2.length; j++) {
      var hf = Math.round(hw * side2[j][1]), yy = tY + top.length + j;
      var l2 = Math.round(cx - hf), r2 = Math.round(cx + hf);
      hline(g, l2, r2, yy, side2[j][0]);
      if (j < side2.length - 1) { set(g, l2, yy, 'Z'); set(g, r2, yy, 'Z'); }
    }
    return g;
  }

  // ---------------- 木架 ----------------
  var PLANT = [
    '.....ZZ.....',
    '.....ZZ.....',
    '.....ZZ.....',
    '...ZZZZZZ...',
    '..ZuGGuGGZ..',
    '.ZGGDGGGDGZ.',
    '.ZvvvvvvvvZ.',
    '.ZwvvvvvvwZ.',
    'ZGZwwwwwwZGZ',
    'ZGuZZZZZZGDZ',
    'ZDGGuGDGGuGZ',
    'ZGGDGGZGDGGZ',
    '.ZuGGZ.ZGuZ.',
    '.ZGDGZ.ZGDZ.',
    '.ZGGuZ.ZDGZ.',
    '..ZGGZ.ZGGZ.',
    '..ZDGZ.ZuZ..',
    '..ZGuZ.ZGZ..',
    '...ZGZ.ZDZ..',
    '...ZGZ..Z...',
    '...ZDZ......',
    '....Z.......'];
  var LAMP = [
    '.....Z.....',
    '.....Z.....',
    '.....Z.....',
    '.....Z.....',
    '....ZZZ....',
    '...ZfYYZ...',
    '..ZfYYYYZ..',
    '.ZfYYYYYgZ.',
    'ZYYYYYYYggZ',
    'ZZZZZZZZZZZ',
    '...fWWWf...',
    '....fWf....'];
  var CAT = [
    '.Z....Z..',
    'ZPZ..ZPZ.',
    'Z##ZZ##Z.',
    'Zp#####Z.',
    'Z#Z##Z#Z.',
    'Z###P##Z.',
    '.Z####Z.Z',
    '.Z#cc#ZZ#',
    '.Z#s#s#Z.',
    '.ZZZZZZZ.'];
  var BOOKS = [
    '.......ZZZ...',
    'ZZZ...ZuuZ...',
    'ZRZZZZZuuZZZ.',
    'ZRZBBZYuuZYZ.',
    'ZWZBBZYWWZYZ.',
    'ZRZBBZYuuZYZZ',
    'ZRZWWZYuuZXZZ',
    'ZRZBBZYuuZXZV',
    'ZRZBBZYuuZXZV',
    'ZWZBBZYWWZXZV',
    'ZRZBBZYuuZXZV',
    'ZZZZZZZZZZZZZ'];

  function shelfWindow(wn, hn) {
    var g = make(wn, hn), prof = [7, 4, 2, 1, 0];
    archFill(g, 0, 0, wn, hn, prof, 0, 'Z');
    archFill(g, 0, 0, wn, hn, prof, 1, 'w');
    archFill(g, 0, 0, wn, hn, prof, 2, 'A');
    var mid = Math.round(hn * 0.5), x, y;
    for (y = mid; y < hn - 2; y++) {
      var sp = archSpan(wn, hn, prof, y, 2); if (!sp) continue;
      for (x = sp[0]; x <= sp[1]; x++) set(g, x, y, 'C');
    }
    // 城市剪影＋燈窗
    var bld = [[2, 4, 4], [7, 7, 3], [13, 3, 5], [16, 6, 3]];
    bld.forEach(function (b) {
      for (y = hn - 3 - b[1] - 2; y < hn - 2; y++) for (x = b[0]; x < b[0] + b[2]; x++) {
        var sp2 = archSpan(wn, hn, prof, y, 2);
        if (sp2 && x >= sp2[0] && x <= sp2[1]) set(g, x, y, ((x - b[0]) % 2 === 1 && (y % 3) === 1 && y < hn - 3) ? 'Y' : (x === b[0] ? 'V' : 'z'));
      }
    });
    hline(g, 5, 8, 4, 'W'); hline(g, 4, 9, 5, 'W'); hline(g, wn - 8, wn - 5, 8, 'W');
    var c = Math.floor(wn / 2);
    vline(g, c, 1, hn - 2, 'w');
    var ms = archSpan(wn, hn, prof, mid - 1, 2);
    hline(g, ms[0], ms[1], mid - 1, 'w');
    hline(g, 1, wn - 2, hn - 2, 'v');
    return g;
  }

  function shelf(w) {
    var H = SHELF_H, g = make(w, H), by = H - 8, x;
    // 物件：[格子, 底對齊?]（吊掛物自頂端畫）
    var win = shelfWindow(24, 25);
    var white = rows(CAT, { '#': 'W', p: 'O', c: 'W', s: 'N' });
    var orange = rows(CAT, { '#': 'O', p: 't', c: 'W', s: 't' });
    var cats = make(19, 10); blit(cats, white, 0, 0); blit(cats, orange, 10, 0);
    var items = [
      { g: rows(PLANT), hang: true },
      { g: rows(LAMP), hang: true },
      { g: win },
      { g: cats },
      { g: rows(BOOKS) }
    ];
    function total() { return items.reduce(function (a, it) { return a + it.g.w; }, 0); }
    // 太窄時省略吊燈，確保每個間隔至少 1 格
    if (w - 4 - total() < items.length - 1) items.splice(1, 1);
    var free = w - 4 - total(), gap = Math.max(1, Math.floor(free / (items.length - 1)));
    var rem = Math.max(0, free - gap * (items.length - 1));
    x = 2 + Math.floor(rem / 2);
    items.forEach(function (it) {
      blit(g, it.g, x, it.hang ? 0 : by - it.g.h);
      if (it.g === win && gap >= 3) plus(g, x - Math.ceil(gap / 2), 5, 'Y', 1); // 窗邊金色小星
      x += it.g.w + gap;
    });
    // 木板
    hline(g, 0, w - 1, by, 'Z');
    hline(g, 0, w - 1, by + 1, 'p');
    hline(g, 0, w - 1, by + 2, 'v');
    hline(g, 0, w - 1, by + 3, 'w');
    hline(g, 0, w - 1, by + 4, 'Z');
    set(g, 0, by, '.'); set(g, w - 1, by, '.'); set(g, 0, by + 4, '.'); set(g, w - 1, by + 4, '.');
    vline(g, 0, by + 1, by + 3, 'Z'); vline(g, w - 1, by + 1, by + 3, 'Z');
    // 托架
    [4, w - 9].forEach(function (bx) {
      for (var j = 0; j < 3; j++) {
        hline(g, bx, bx + 4 - j, by + 5 + j, 'w');
        set(g, bx, by + 5 + j, 'Z'); set(g, bx + 5 - j, by + 5 + j, 'Z');
      }
      hline(g, bx, bx + 2, by + 8 - 1, 'Z');
    });
    return g;
  }

  // ---------------- 傢俱帶 128×44 ----------------
  function furniture() {
    var W = FURN_W, H = FURN_H, g = make(W, H), x, y, j;
    var fl = H - 10; // 地板上緣
    // 地板
    rect(g, 0, fl, W, H - fl, 's');
    hline(g, 0, W - 1, fl, 'q');
    hline(g, 0, W - 1, fl + 1, 'r');
    for (y = fl + 3; y < H - 1; y += 3) for (x = (y * 7) % 11; x < W; x += 23) hline(g, x, x + 6, y, 'r');
    hline(g, 0, W - 1, H - 1, 'v');
    var base = H - 3; // 傢俱腳底

    // 1) 矮凳＋盆栽（x 2..17）
    var sx = 2;
    // 影子
    hline(g, sx + 1, sx + 15, base + 1, 'v');
    box(g, sx, 26, 16, 4, 'Z', 'v');
    hline(g, sx + 1, sx + 14, 27, 'p');
    rect(g, sx + 2, 30, 2, base - 29, 'w'); vline(g, sx + 1, 30, base, 'Z'); vline(g, sx + 4, 30, base, 'Z');
    rect(g, sx + 12, 30, 2, base - 29, 'w'); vline(g, sx + 11, 30, base, 'Z'); vline(g, sx + 14, 30, base, 'Z');
    hline(g, sx + 5, sx + 10, 35, 'Z'); hline(g, sx + 5, sx + 10, 36, 'w'); hline(g, sx + 5, sx + 10, 37, 'Z');
    hline(g, sx + 1, sx + 4, base + 0, 'Z'); hline(g, sx + 11, sx + 14, base, 'Z');
    blit(g, rows([
      '...ZZZZZZ...',
      '..ZGWGGuGZ..',
      '.ZGYWGGWYGZ.',
      'ZGGWGDGGuGGZ',
      'ZDGGuGWGGDGZ',
      'ZGWYGGYWGGDZ',
      '.ZDGGDGGGDZ.',
      '..ZZZZZZZZ..',
      '..ZWqqqqsZ..',
      '..ZqqqqqsZ..',
      '...ZqqqsZ...',
      '...ZZZZZZ...']), sx + 2, 14);

    // 2) 行李箱（x 22..49）
    var tx = 22;
    hline(g, tx + 1, tx + 27, base + 1, 'v');
    box(g, tx, 26, 28, base - 26 + 1, 'Z', 'X');
    hline(g, tx + 1, tx + 26, 27, 'i');
    hline(g, tx + 1, tx + 26, base - 1, 'k');
    vline(g, tx + 6, 27, base - 1, 'Z'); vline(g, tx + 21, 27, base - 1, 'Z');
    rect(g, tx + 12, 30, 4, 4, 'Y'); box(g, tx + 11, 29, 6, 6, 'Z', 'Y'); set(g, tx + 13, 31, 'g'); set(g, tx + 14, 32, 'g');
    [[tx + 1, 27], [tx + 25, 27], [tx + 1, base - 2], [tx + 25, base - 2]].forEach(function (p) { rect(g, p[0], p[1], 2, 2, 'Y'); });
    // 上層小粉箱
    box(g, tx + 3, 17, 22, 10, 'Z', 'P');
    hline(g, tx + 4, tx + 23, 18, 'h');
    hline(g, tx + 4, tx + 23, 21, 'i');
    hline(g, tx + 4, tx + 23, 25, 'i');
    box(g, tx + 12, 20, 4, 4, 'Z', 'Y');
    // 提把
    hline(g, tx + 10, tx + 17, 14, 'Z'); set(g, tx + 10, 15, 'Z'); set(g, tx + 10, 16, 'Z'); set(g, tx + 17, 15, 'Z'); set(g, tx + 17, 16, 'Z');
    hline(g, tx + 11, tx + 16, 15, 'X');

    // 3) 衣架掛衣服（x 54..100）
    var rx = 54, rw = 46, bar = 9;
    // 粉地毯
    for (j = 0; j < 3; j++) hline(g, rx + 6 - j * 2, rx + rw - 6 + j * 2, base - 1 + j, j === 2 ? 'P' : 'h');
    for (x = rx + 3; x < rx + rw - 3; x += 3) set(g, x, base + 2, 'W');
    // 立柱
    rect(g, rx + 3, bar, 2, base - bar, 'w'); vline(g, rx + 2, bar, base - 1, 'Z'); vline(g, rx + 5, bar, base - 1, 'Z');
    rect(g, rx + rw - 5, bar, 2, base - bar, 'w'); vline(g, rx + rw - 6, bar, base - 1, 'Z'); vline(g, rx + rw - 3, bar, base - 1, 'Z');
    // 腳
    box(g, rx, base - 1, 8, 3, 'Z', 'w'); box(g, rx + rw - 8, base - 1, 8, 3, 'Z', 'w');
    // 下橫桿
    hline(g, rx + 6, rx + rw - 7, base - 6, 'Z'); hline(g, rx + 6, rx + rw - 7, base - 5, 'w'); hline(g, rx + 6, rx + rw - 7, base - 4, 'Z');
    // 上橫桿
    box(g, rx, bar - 1, rw + 2, 4, 'Z', 'v'); hline(g, rx + 1, rx + rw, bar, 'p');
    // 衣服 [x 偏移, 寬, 長, 亮, 中, 暗, 款式]
    var clothes = [
      [9, 9, 19, 'r', 's', 'v', 'coat'],
      [19, 9, 15, 'f', 'Y', 'g', 'cardigan'],
      [29, 8, 13, 'W', 'N', 'M', 'shirt'],
      [38, 9, 18, 'h', 'P', 'i', 'dress']
    ];
    clothes.forEach(function (c) {
      var cx0 = rx + c[0], cw2 = c[1], ch = c[2], top0 = bar + 4, k;
      set(g, cx0 + Math.floor(cw2 / 2), bar + 2, 'Z'); set(g, cx0 + Math.floor(cw2 / 2), bar + 3, 'Z');
      for (k = 0; k < ch; k++) {
        var yy = top0 + k, inset;
        if (c[6] === 'dress') inset = k === 0 ? 2 : (k < 6 ? 1 : Math.max(0, 2 - Math.floor((k - 6) / 3)));
        else inset = k === 0 ? 1 : 0;
        var l = cx0 + inset, r = cx0 + cw2 - 1 - inset;
        hline(g, l, r, yy, c[4]);
        set(g, l, yy, 'Z'); set(g, r, yy, 'Z');
        if (r - l > 2) { set(g, l + 1, yy, c[3]); set(g, r - 1, yy, c[5]); }
      }
      hline(g, cx0, cx0 + cw2 - 1, top0 + ch, 'Z');
      hline(g, cx0 + 1, cx0 + cw2 - 2, top0, 'Z');
      var mid = cx0 + Math.floor(cw2 / 2);
      if (c[6] === 'coat' || c[6] === 'cardigan' || c[6] === 'shirt') {
        vline(g, mid, top0 + 1, top0 + ch - 1, c[5]);
        for (k = 3; k < ch - 1; k += 3) set(g, mid + 1, top0 + k, c[6] === 'cardigan' ? 'W' : 'Z');
        set(g, mid - 1, top0 + 1, c[3]); set(g, mid + 1, top0 + 1, c[3]);
      }
      if (c[6] === 'coat') hline(g, cx0 + 1, cx0 + cw2 - 2, top0 + 8, c[5]);
      if (c[6] === 'dress') hline(g, cx0 + 2, cx0 + cw2 - 3, top0 + 5, 'R');
    });
    // 草帽掛在左柱頂
    blit(g, rows([
      '...ZZZZZ...',
      '..ZfYYYgZ..',
      '..ZRRRRRZ..',
      'ZZYYYYYYgZZ',
      'ZfYYYYYYYgZ',
      '.ZZZZZZZZZ.']), rx - 3, 2);
    // 小兔
    blit(g, rows([
      '.Z...Z...',
      'ZWZ.ZWZ..',
      'ZPZ.ZPZ..',
      'ZWZZZWZ..',
      'ZWWWWWWZ.',
      'ZWZWWZWZ.',
      'ZPWWWWPZ.',
      '.ZRRRRZ..',
      'ZWWRWWWZ.',
      'ZWWWWNWZZ',
      'ZNWWWWNZW',
      '.ZZZZZZZZ']), rx + 9, base - 10);

    // 4) 立鏡（x 106..125）
    var mx = 106, mw = 20, mh = 34, my = 2, prof = [6, 3, 2, 1];
    // 腳架
    for (j = 0; j < 9; j++) {
      set(g, mx + 1 - Math.floor(j / 3), base - 8 + j, 'w'); set(g, mx - Math.floor(j / 3), base - 8 + j, 'Z');
      set(g, mx + mw - 2 + Math.floor(j / 3), base - 8 + j, 'w'); set(g, mx + mw - 1 + Math.floor(j / 3), base - 8 + j, 'Z');
    }
    archFill(g, mx, my, mw, mh, prof, 0, 'Z');
    archFill(g, mx, my, mw, mh, prof, 1, 'Y');
    archFill(g, mx, my, mw, mh, prof, 2, 'g');
    archFill(g, mx, my, mw, mh, prof, 3, 'Z');
    archFill(g, mx, my, mw, mh, prof, 4, 'A');
    for (y = my + Math.round(mh * 0.55); y < my + mh - 4; y++) {
      var sp = archSpan(mw, mh, prof, y - my, 4); if (sp) hline(g, mx + sp[0], mx + sp[1], y, 'C');
    }
    for (j = 0; j < 16; j++) { set(g, mx + 13 - Math.floor(j / 2), my + 7 + j, 'W'); }
    for (j = 0; j < 8; j++) { set(g, mx + 14 - Math.floor(j / 2), my + 16 + j, 'W'); }
    set(g, mx + mw / 2 - 1, my + 1, 'R'); set(g, mx + mw / 2, my + 1, 'R');
    hline(g, mx + 2, mx + mw - 3, my + mh, 'Z');

    // 星點
    plus(g, 20, 6, 'Y', 1); plus(g, 52, 18, 'l', 1); plus(g, 102, 8, 'Y', 1); set(g, 12, 9, 'l'); set(g, 92, 3, 'Y');
    return g;
  }

  // ---------------- 方向標籤 ----------------
  function tag(w) { return panel(w, TAG_H, 'plate'); }

  return {
    FRAME_INSET: FRAME_INSET, SHELF_H: SHELF_H, FURN_W: FURN_W, FURN_H: FURN_H, TAG_H: TAG_H,
    bgTile: bgTile, panel: panel, button: button, icon: icon,
    scene: scene, sceneFloorY: sceneFloorY, shelf: shelf, furniture: furniture, tag: tag
  };
})();
if (typeof module !== 'undefined') module.exports = CD_ART;
