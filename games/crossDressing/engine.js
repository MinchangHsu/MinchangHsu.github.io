/*
 * engine.js — 換裝遊戲引擎（一般 script，非 ES module；node 下可 require）
 * 依賴 pixel.js 的全域 PX（只在呼叫時取用）。
 *
 * 畫格 18×24；只畫 5 個朝向 S/SE/E/NE/N，左向 = 整張 G.flipX。
 * 部位（head/torso/armL/armR/legL/legR）各自疊好所有層，再依 partPose 放進畫格。
 * 層順序固定：skin, eyes, bottom, shoes, top, hair, acc。
 */
var CD = (function () {
  'use strict';

  var W = 18, H = 24;
  var DIR_COUNT = 8;
  // 逆時針一圈：S, SE, E, NE, N, NW, W, SW
  var VIEWS = [
    { face: 'S', flip: false }, { face: 'SE', flip: false }, { face: 'E', flip: false }, { face: 'NE', flip: false },
    { face: 'N', flip: false }, { face: 'NE', flip: true }, { face: 'E', flip: true }, { face: 'SE', flip: true }
  ];
  var MOTIONS = {
    stand: { frames: 2, ms: 500 },
    walk: { frames: 6, ms: 110 },
    run: { frames: 8, ms: 80 }
  };
  var PART_SIZE = { head: [10, 9], torso: [8, 7], arm: [3, 7], leg: [3, 6] };
  var PARTS = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'];
  var LAYERS = ['skin', 'eyes', 'bottom', 'shoes', 'top', 'hair', 'acc'];

  function turn(dir, step) { return (((dir + step) % DIR_COUNT) + DIR_COUNT) % DIR_COUNT; }
  function dirView(dir) { var v = VIEWS[((dir % DIR_COUNT) + DIR_COUNT) % DIR_COUNT]; return { face: v.face, flip: v.flip }; }

  function bob(motion, frame) {
    var n = MOTIONS[motion].frames, f = ((frame % n) + n) % n;
    if (motion === 'walk') return f % 3 === 0 ? 0 : 1;
    if (motion === 'run') { var q = f % 4; return q === 0 ? 0 : (q === 2 ? 2 : 1); }
    return f % 2; // stand
  }

  function layersFor(face) {
    return LAYERS.filter(function (l) { return !(l === 'eyes' && (face === 'N' || face === 'NE')); });
  }

  function sizeOf(part) { return PART_SIZE[part.replace(/[LR]$/, '')]; }

  // 擺動量 -amp..amp：畫格 0 為最大、畫格 frames/2 為反向最大（腿 0 與 3 位置不同）
  function swing(motion, face, frame) {
    if (motion === 'stand') return 0;
    var amp;
    if (face === 'E') amp = motion === 'run' ? 3 : 2;
    else if (face === 'S' || face === 'N') amp = 1;
    else amp = motion === 'run' ? 2 : 1;
    var n = MOTIONS[motion].frames;
    return (Math.round(Math.cos(2 * Math.PI * (((frame % n) + n) % n) / n) * amp)) || 0;
  }

  // 部位左上角；已含 bob 與手腳擺動。側面：x 擺；正／背面：y 擺（腿一抬一放）
  function partPose(part, face, motion, frame) {
    var b = bob(motion, frame), s = swing(motion, face, frame), front = face === 'S' || face === 'N';
    var x, y, k;
    switch (part) {
      case 'head': return { x: 4, y: 1 + b };
      case 'torso': return { x: 5, y: 10 + b };
      case 'armL': case 'armR':
        k = part === 'armL' ? 1 : -1; // 手與同側腿反相
        y = 10 + b;
        if (front) { x = part === 'armL' ? 2 : 13; y += k * s; }
        else if (face === 'E') x = 7 + k * s;
        else x = (part === 'armL' ? 4 : 11) + k * s;
        return { x: x, y: y };
      default: // legL / legR
        k = part === 'legL' ? -1 : 1;
        y = 17;
        if (front) { x = part === 'legL' ? 5 : 10; y += k * s; }
        else if (face === 'E') x = 7 + k * s;
        else x = (part === 'legL' ? 6 : 9) + k * s;
        return { x: x, y: y };
    }
  }

  // 疊放順序：S/N 先腿、身、手、頭；側面先遠側（L）手腳，再身、近側腿手、頭
  function partOrder(face) {
    if (face === 'S' || face === 'N') return ['legL', 'legR', 'torso', 'armL', 'armR', 'head'];
    return ['legL', 'armL', 'torso', 'legR', 'armR', 'head'];
  }

  function findItem(items, id) {
    for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i];
    return null;
  }

  function buildPart(part, face, sel, items) {
    var size = sizeOf(part), g = PX.G.make(size[0], size[1]);
    layersFor(face).forEach(function (layer) {
      var s = sel && sel[layer];
      if (!s || s.id === null || s.id === undefined) return;
      var it = findItem(items, s.id);
      if (!it || it.layer !== layer) return;
      var rows = it.art && it.art[face] && it.art[face][part];
      if (!rows) return;
      var map = it.palettes[s.color] || it.palettes[0] || {};
      PX.G.blit(g, PX.G.rows(rows, map), 0, 0);
    });
    return g;
  }

  function compose(sel, items, dir, motion, frame, outline) {
    var v = dirView(dir), g = PX.G.make(W, H);
    partOrder(v.face).forEach(function (part) {
      var p = partPose(part, v.face, motion, frame);
      PX.G.blit(g, buildPart(part, v.face, sel, items), p.x, p.y);
    });
    if (v.flip) g = PX.G.flipX(g);
    return outline ? PX.G.outlined(g, 'K') : g;
  }

  function randomOutfit(rnd, items) {
    var sel = {};
    LAYERS.forEach(function (layer) {
      var list = items.filter(function (i) { return i.layer === layer; });
      if (!list.length || (layer === 'acc' && rnd() < 0.5)) { sel[layer] = { id: null, color: 0 }; return; }
      var it = list[Math.floor(rnd() * list.length)];
      sel[layer] = { id: it.id, color: Math.floor(rnd() * it.palettes.length) };
    });
    return sel;
  }

  return {
    DIR_COUNT: DIR_COUNT, MOTIONS: MOTIONS, PART_SIZE: PART_SIZE, PARTS: PARTS, LAYERS: LAYERS,
    turn: turn, dirView: dirView, bob: bob, layersFor: layersFor, partPose: partPose,
    compose: compose, randomOutfit: randomOutfit
  };
})();
if (typeof module !== 'undefined') module.exports = CD;
