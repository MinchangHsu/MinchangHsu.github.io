/*
 * swim.js — 釣魚遊戲的游動模型（純函式，不碰 DOM；瀏覽器用 <script src>，node 用 require，兩邊同一份程式）
 *
 * 狀態機：Swim.init(geoms, rnd, env) → state；Swim.step(state, geoms, dt, rnd) → 新 state（不改動傳入的 state，隨機數全由 rnd 注入）；
 * Swim.pose(state, geoms, i) → 這一格的整數位置；Swim.remove(state, i) → 釣起後把該隻移出。
 *
 * 保證：
 *  1) 牌帶（plate band）：每隻魚分到一條互不相交的水平帶，牌只在自己帶內上下漂，所以任何時刻牌都不重疊；牌畫在所有魚身之上。
 *  2) 水平：每隻魚有自己的目標速度（隔 3–8 秒隨機重選，0.5×–1.4× 基準，加減速限制 → 約 1 秒內漸變）；隨機（8–20 秒）或碰邊時
 *     「減速到近乎 0 → 翻面 → 反向加速」，永遠不會穿出水區、不會瞬移。垂直：在帶內慢慢飄（≤2 格/秒），整數格顯示。
 *  3) 同方向（同一個朝向 face）的兩隻魚永遠不會身體重疊：後面那隻依前面那隻的距離限速（含 1 格安全邊）、必要時煞車；
 *     翻面前先檢查翻面後會不會與同向魚重疊，會就先停著等；最後還有一道硬性檢查，同向魚若會重疊就把兩隻退回上一格（上一格必安全）。
 *     反方向的魚可以互相穿越。
 *  釣起的魚用 remove 拿掉，其餘不受影響。
 * reduced-motion（env.reduce）：不隨機換速、不隨機轉向、不垂直漂；水平仍是舊速度的一半，只在碰邊時轉向。
 *
 * 座標：邏輯像素，原點 = 水區（#sea）左上角。
 * geom = { w, h, plate:[x,y], bob, mask:[row][col]→0/1 }（由 creatureGeom 提供，含輪廓；遮罩是所有游泳幀的聯集）
 */
var Swim = (function () {
  'use strict';
  var PW = 21, PH = 11;

  function prep(g) {
    if (g.x0) return g;
    g.x0 = []; g.x1 = []; g.area = 0; g.ex0 = 1e9; g.ex1 = -1; g.r0 = -1; g.r1 = -1;
    for (var r = 0; r < g.h; r++) {
      var a = -1, b = -1;
      for (var c = 0; c < g.w; c++) if (g.mask[r][c]) { if (a < 0) a = c; b = c; g.area++; }
      g.x0.push(a); g.x1.push(b);
      if (a >= 0) { g.ex0 = Math.min(g.ex0, a); g.ex1 = Math.max(g.ex1, b); if (g.r0 < 0) g.r0 = r; g.r1 = r; }
    }
    return g;
  }
  function mod(a, m) { return ((a % m) + m) % m; }

  // 身體重疊格數。ax/ay/bx/by 為整數；exact=false 時以每列最左最右範圍估算（可加 pad 格安全邊）；exact=true 逐格比對；early 時遇到就回傳 1
  function overlapCells(A, ax, ay, af, B, bx, by, bf, exact, pad, early) {
    var y0 = Math.max(ay, by), y1 = Math.min(ay + A.h, by + B.h), cnt = 0, y, x;
    pad = pad || 0;
    for (y = y0; y < y1; y++) {
      var ra = y - ay, rb = y - by, a0 = A.x0[ra], b0 = B.x0[rb];
      if (a0 < 0 || b0 < 0) continue;
      var sa0 = af ? A.w - 1 - A.x1[ra] : a0, sa1 = af ? A.w - 1 - a0 : A.x1[ra];
      var sb0 = bf ? B.w - 1 - B.x1[rb] : b0, sb1 = bf ? B.w - 1 - b0 : B.x1[rb];
      if (!exact) {
        var lo = Math.max(ax + sa0 - pad, bx + sb0 - pad), hi = Math.min(ax + sa1 + pad, bx + sb1 + pad);
        if (hi >= lo) { cnt += hi - lo + 1; if (early) return 1; }
        continue;
      }
      var l2 = Math.max(ax + sa0, bx + sb0), h2 = Math.min(ax + sa1, bx + sb1);
      for (x = l2; x <= h2; x++) {
        var ca = x - ax, cb = x - bx;
        if (A.mask[ra][af ? A.w - 1 - ca : ca] && B.mask[rb][bf ? B.w - 1 - cb : cb]) { cnt++; if (early) return 1; }
      }
    }
    return cnt;
  }
  // 某格 (x,y)（絕對座標）是否落在生物的非透明像素上
  function pixelAt(g, gx, gy, flip, x, y) {
    var c = x - gx, r = y - gy;
    if (r < 0 || r >= g.h || c < 0 || c >= g.w) return false;
    return !!g.mask[r][flip ? g.w - 1 - c : c];
  }

  function perms(n) {
    var out = [], a = [], used = [], i;
    for (i = 0; i < n; i++) used.push(false);
    (function rec() {
      if (a.length === n) { out.push(a.slice()); return; }
      for (var k = 0; k < n; k++) if (!used[k]) { used[k] = true; a.push(k); rec(); a.pop(); used[k] = false; }
    })();
    return out;
  }

  // 排牌帶：回傳每隻魚牌帶起點的可動範圍 [sMin, sMax]（帶起點，牌頂 = 起點 + 浮動邊界）與初始起點。ok=false 表示視窗太矮、放不下
  function planBands(geoms, rnd, env) {
    var n = geoms.length, lo = [], hi = [], len = [], i;
    for (i = 0; i < n; i++) {
      var g = geoms[i], b = g.bob ? 1 : 0, py = g.plate[1];
      len.push(PH + 1 + 2 * b);                                          // 牌高 + 1 格間隔 + 浮動空間
      lo.push(2 + py);                                                   // 帶頂（身體頂 ≥ 2 格）
      var yp = Math.min(env.Lh - 47 - PH - b, env.Lh - 38 - g.h + py - b);   // 牌底不碰前排水草、身體底最多沒入沙 6 格
      hi.push(yp - b);
    }
    var good = [], all = perms(n), pi, k, o, e, l, prev, okp, nxt;
    for (pi = 0; pi < all.length; pi++) {
      o = all[pi]; e = []; l = []; prev = -1e9; okp = true;
      for (k = 0; k < n; k++) { e[k] = Math.max(lo[o[k]], prev); prev = e[k] + len[o[k]]; }
      nxt = 1e9;
      for (k = n - 1; k >= 0; k--) { l[k] = Math.min(hi[o[k]], nxt - len[o[k]]); nxt = l[k]; if (e[k] > l[k]) { okp = false; break; } }
      if (okp) good.push({ o: o, l: l });
    }
    var S0 = [], sMin = [], sMax = [];
    if (!good.length) {                                                  // 放不下：均勻分布、不能漂（牌可能重疊）
      var order = geoms.map(function (_, j) { return j; }).sort(function (a, b) { return hi[a] - hi[b]; });
      order.forEach(function (j, r) { var s = Math.round(lo[j] + (hi[j] - lo[j]) * (n > 1 ? r / (n - 1) : 0)); S0[j] = s; sMin[j] = s; sMax[j] = s; });
      return { ok: false, S0: S0, sMin: sMin, sMax: sMax, len: len };
    }
    var pick = good[Math.floor(rnd() * good.length)], prevEnd = -1e9, starts = [];
    for (k = 0; k < n; k++) {                                            // 剩餘空隙大致平均分給每條帶，讓每隻魚都有一點上下漂的空間
      var j = pick.o[k], from = Math.max(lo[j], prevEnd), R = pick.l[k] - from;
      starts[k] = from + Math.floor(R * (0.5 + 0.5 * rnd()) / (n - k));
      prevEnd = starts[k] + len[j];
    }
    for (k = 0; k < n; k++) {
      var jj = pick.o[k];
      S0[jj] = starts[k];
      sMin[jj] = k === 0 ? lo[jj] : starts[k];
      sMax[jj] = k === n - 1 ? hi[jj] : Math.min(hi[jj], starts[k + 1] - len[jj]);
    }
    return { ok: true, S0: S0, sMin: sMin, sMax: sMax, len: len };
  }

  // ---- 運動常數（邏輯像素／秒）----
  var ESC_T = 1.5, BASE = 11.5, VMIN = 0.5, VMAX = 1.4, ACC = 12, BRAKE = 36, AY = 6, VYR = 0.45;

  function ext(g, x, flip) { return flip ? [x + g.w - 1 - g.ex1, x + g.w - 1 - g.ex0] : [x + g.ex0, x + g.ex1]; }
  function bobOf(g, it, t, reduce) { return (g.bob && !reduce) ? Math.round(Math.sin(it.ph + 4 * t)) : 0; }
  function ipos(g, it, t, reduce) { return { x: Math.round(it.x), y: Math.round(it.y) + bobOf(g, it, t, reduce), flip: it.face < 0 }; }

  // i 與同向魚 j 的最小水平間隙（只看「j 在該列比 i 更前面」的列）；沒有任何這樣的列回傳 null
  function rowGap(gi, iti, gj, itj, face) {
    var xi = Math.round(iti.x), yi = Math.round(iti.y), xj = Math.round(itj.x), yj = Math.round(itj.y), fl = face < 0, best = null, ra, dy;
    for (ra = gi.r0; ra <= gi.r1; ra++) {
      var a0 = gi.x0[ra]; if (a0 < 0) continue;
      var ia0 = xi + (fl ? gi.w - 1 - gi.x1[ra] : a0), ia1 = xi + (fl ? gi.w - 1 - a0 : gi.x1[ra]);
      for (dy = -1; dy <= 1; dy++) {
        var rb = yi + ra + dy - yj;
        if (rb < 0 || rb >= gj.h || gj.x0[rb] < 0) continue;
        var jb0 = xj + (fl ? gj.w - 1 - gj.x1[rb] : gj.x0[rb]), jb1 = xj + (fl ? gj.w - 1 - gj.x0[rb] : gj.x1[rb]);
        var gp;
        if (face > 0) { if (jb0 <= ia0) continue; gp = jb0 - ia1 - 1; } else { if (jb1 >= ia1) continue; gp = ia0 - jb1 - 1; }
        if (best === null || gp < best) best = gp;
      }
    }
    return best;
  }

  // 保守的重疊判斷（含 pad 格安全邊）：水母有 ±1 格浮動，所以兩邊的浮動相位都試過，任何相位會重疊就算會重疊
  function conflict(ga, ita, gb, itb, pad) {
    var ax = Math.round(ita.x), ay = Math.round(ita.y), bx = Math.round(itb.x), by = Math.round(itb.y), fa = ita.face < 0, fb = itb.face < 0;
    var oa = ga.bob ? [-1, 0, 1] : [0], ob = gb.bob ? [-1, 0, 1] : [0], p, q;
    for (p = 0; p < oa.length; p++) for (q = 0; q < ob.length; q++)
      if (overlapCells(ga, ax, ay + oa[p], fa, gb, bx, by + ob[q], fb, false, pad, true)) return true;
    return false;
  }

  // 同上，但回傳「重疊格數」（各浮動相位加總），用來判斷一步移動是「新造成／加深」重疊，還是原本就貼著
  function conflictAmt(ga, ita, gb, itb, pad) {
    var ax = Math.round(ita.x), ay = Math.round(ita.y), bx = Math.round(itb.x), by = Math.round(itb.y), fa = ita.face < 0, fb = itb.face < 0;
    var oa = ga.bob ? [-1, 0, 1] : [0], ob = gb.bob ? [-1, 0, 1] : [0], p, q, c = 0;
    for (p = 0; p < oa.length; p++) for (q = 0; q < ob.length; q++) c += overlapCells(ga, ax, ay + oa[p], fa, gb, bx, by + ob[q], fb, false, pad, false);
    return c;
  }

  // 牌與牌的間隔（至少 m 格）：回傳「違反量」（>0 = 太近／重疊），水母的牌上下多算 1 格浮動
  function plateAmt(ga, ax, ay, fa, gb, bx, by, fb, m) {
    var apx = Math.round(ax) + (fa ? ga.w - ga.plate[0] - PW : ga.plate[0]), apy = Math.round(ay) + ga.plate[1], ba = ga.bob ? 1 : 0;
    var bpx = Math.round(bx) + (fb ? gb.w - gb.plate[0] - PW : gb.plate[0]), bpy = Math.round(by) + gb.plate[1], bb = gb.bob ? 1 : 0;
    var ox = Math.min(apx + PW + m, bpx + PW + m) - Math.max(apx, bpx);
    var oy = Math.min(apy + PH + ba + m, bpy + PH + bb + m) - Math.max(apy - ba, bpy - bb);
    return (ox > 0 && oy > 0) ? ox * oy : 0;
  }

  // 脫困用的放寬牌規則：牌可以貼到 0 格間隔，重疊也只准在兩軸都 ≤ 2 格（數字還看得清楚）；回傳違反量
  function plateRel(ga, ax, ay, fa, gb, bx, by, fb) {
    var apx = Math.round(ax) + (fa ? ga.w - ga.plate[0] - PW : ga.plate[0]), apy = Math.round(ay) + ga.plate[1], ba = ga.bob ? 1 : 0;
    var bpx = Math.round(bx) + (fb ? gb.w - gb.plate[0] - PW : gb.plate[0]), bpy = Math.round(by) + gb.plate[1], bb = gb.bob ? 1 : 0;
    var ox = Math.min(apx + PW, bpx + PW) - Math.max(apx, bpx), oy = Math.min(apy + PH + ba, bpy + PH + bb) - Math.max(apy - ba, bpy - bb);
    return (ox > 0 && oy > 0 && (ox > 2 || oy > 2)) ? ox * oy : 0;
  }

  // 水平右界：一般 = 水區右緣。reduced-motion 魚不能上下游，若牌的列範圍跟水桶重疊，整隻只能待在水桶左邊（不然會卡在桶邊）
  function xLimit(env, g, y) {
    var b = env.block;
    if (b && env.reduce) {
      var py = Math.round(y) + g.plate[1];
      if (py + PH + 1 > b.y && py - 1 < b.y + b.h) return Math.min(env.Lw - g.w, b.x - g.w);
    }
    return env.Lw - g.w;
  }

  // 牌與「障礙矩形」env.block（水桶：{x,y,w,h}，水區座標，已含安全邊）的重疊量；沒有障礙回 0
  function blockAmt(env, g, x, y, fl) {
    var b = env.block; if (!b) return 0;
    var px = Math.round(x) + (fl ? g.w - g.plate[0] - PW : g.plate[0]), py = Math.round(y) + g.plate[1], bb = g.bob ? 1 : 0;
    var ox = Math.min(px + PW, b.x + b.w) - Math.max(px, b.x), oy = Math.min(py + PH + bb, b.y + b.h) - Math.max(py - bb, b.y);
    return (ox > 0 && oy > 0) ? ox * oy : 0;
  }

  // 實際像素重疊格數（含水母當下的浮動相位）
  function Swim_exact(ga, ita, gb, itb, t, reduce) {
    var a = ipos(ga, ita, t, reduce), b = ipos(gb, itb, t, reduce);
    return overlapCells(ga, a.x, a.y, a.flip, gb, b.x, b.y, b.flip, true, 0, false);
  }

  // 出題時建立整局的初始狀態：牌帶、每隻魚的朝向／速度／位置；同向魚一開始就互不重疊
  // env = { Lw, Lh, speed(倍率；reduced-motion 用 0.5), reduce }
  function init(geoms, rnd, env) {
    var n = geoms.length, i, j, t, sc = env.speed || 1;
    geoms.forEach(prep);
    var bands = planBands(geoms, rnd, env), items = [];
    for (i = 0; i < n; i++) {
      var g = geoms[i], b = g.bob ? 1 : 0, py = g.plate[1];
      var y = bands.S0[i] + b - py, tgt = env.reduce ? (10 + rnd() * 3) * sc : BASE * sc * (VMIN + (VMAX - VMIN) * rnd());
      var yLo = 2 + b, yHi = Math.min(env.Lh - 38 - g.h, env.Lh - 47 - PH - py) - b;   // 身體頂：水面下 2 格～身體底最多沒入沙 6 格、牌底不碰前排水草
      items.push({ x: 0, y: y, yMin: env.reduce ? y : yLo, yMax: env.reduce ? y : Math.max(yLo, yHi), vy: 0, vyT: 0, R: 0, tV: 1 + 3 * rnd(),
        face: 1, dir: 1, sp: tgt, tgt: tgt, ph: rnd() * 6.283, tS: 3 + 5 * rnd(), tT: 8 + 12 * rnd(), nTurn: 0, nSpd: 0, nVy: 0 });
    }
    var best = null, bestCost = 1e18;
    function cost() {
      var c = 0, p, q;
      for (p = 0; p < n; p++) for (q = p + 1; q < n; q++) if (items[p].face === items[q].face) {
        if (conflict(geoms[p], items[p], geoms[q], items[q], 2)) c += 1;
      }
      for (p = 0; p < n; p++) if (blockAmt(env, geoms[p], items[p].x, items[p].y, items[p].face < 0) > 0) c += 1;
      return c;
    }
    for (t = 0; t < 600 && bestCost > 0; t++) {
      var idx = [];
      for (i = 0; i < n; i++) idx.push(i);
      for (i = n - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); var tmp = idx[i]; idx[i] = idx[j]; idx[j] = tmp; }
      var nR = Math.floor(n / 2) + ((n % 2 && rnd() < .5) ? 1 : 0);
      for (i = 0; i < n; i++) {
        var it = items[idx[i]]; it.face = it.dir = i < nR ? 1 : -1;
        it.x = Math.floor(rnd() * (xLimit(env, geoms[idx[i]], items[idx[i]].y) + 1));
      }
      var c = cost();
      if (c < bestCost) { bestCost = c; best = items.map(function (q) { return { x: q.x, face: q.face }; }); }
    }
    for (i = 0; i < n; i++) { items[i].x = best[i].x; items[i].face = items[i].dir = best[i].face; }
    return { env: env, t: 0, ok: bands.ok, initCost: bestCost, items: items };
  }

  function remove(state, i) {
    var its = state.items.slice(); its.splice(i, 1);
    return { env: state.env, t: state.t, ok: state.ok, initCost: state.initCost, items: its };
  }

  // 前進 dt 秒（deterministic：隨機數只來自 rnd）。回傳新 state
  function step(state, geoms, dt, rnd) {
    var env = state.env, reduce = !!env.reduce, n = state.items.length, old = state.items, i, j, t2 = state.t + dt, A = ACC * (env.speed || 1) / (reduce ? .5 : 1) * (reduce ? .5 : 1);
    var its = old.map(function (it) { var c = {}; for (var k in it) c[k] = it[k]; return c; });
    var oldPos = old.map(function (it, q) { return { x: it.x, y: it.y, sp: it.sp }; });
    function blockers(i, nf) {                                           // 若 i 翻成 nf 朝向，會跟哪些「目前就是 nf 朝向」的魚身體重疊（含 1 格安全邊）
      var out = [], me = { x: its[i].x, y: its[i].y, face: nf }, j;
      for (j = 0; j < n; j++) if (j !== i && its[j].face === nf && conflict(geoms[i], me, geoms[j], its[j], 1)) out.push(j);
      return out;
    }
    // 預測：若 i 以水平速度 spc、垂直速度 vyc 走 0.4／0.8 秒，會不會（牌太近）或（同向身體重疊）撞上其他魚（別人以目前速度前進）。回傳第一隻撞上的 j+1，沒有回 0
    function ramp(v0, v1, a, t) {                                        // 速度從 v0 以加速度 a 靠近 v1，t 秒內走的距離
      var d = v1 - v0, tr = Math.abs(d) / a;
      return tr >= t ? v0 * t + 0.5 * (d > 0 ? a : -a) * t * t : v0 * tr + 0.5 * d * tr + v1 * (t - tr);
    }
    function planBad(i, spc, vyc) {
      var a = old[i], gi = geoms[i], ti, j, xi, yi, xj, yj;
      for (ti = 0.05; ti < 1; ti = (ti < 0.1 ? 0.4 : ti + 0.4)) {
        xi = Math.max(0, Math.min(env.Lw - gi.w, a.x + a.face * ramp(a.sp, spc, A, ti))); yi = Math.max(a.yMin, Math.min(a.yMax, a.y + ramp(a.vy, vyc, AY, ti)));
        if (blockAmt(env, gi, xi, yi, a.face < 0) > 0) return -1;
        for (j = 0; j < n; j++) {
          if (j === i) continue;
          var b = old[j], gj = geoms[j];
          xj = Math.max(0, Math.min(env.Lw - gj.w, b.x + b.face * b.sp * ti)); yj = Math.max(b.yMin, Math.min(b.yMax, b.y + b.vy * ti));
          if (plateAmt(gi, xi, yi, a.face < 0, gj, xj, yj, b.face < 0, 1) > 0) return j + 1;
          if (a.face === b.face && Math.abs(xi - xj) < (gi.w + gj.w) / 2 + 6 && Math.abs(yi - yj) < (gi.h + gj.h) / 2 + 3 &&
              conflict(gi, { x: xi, y: yi, face: a.face }, gj, { x: xj, y: yj, face: b.face }, 1)) return j + 1;
        }
      }
      return 0;
    }
    function canFlip(i) {                                                // 現在就能翻面嗎（沒有同向身體擋、牌不撞）？
      var nf = -its[i].face, q;
      if (blockers(i, nf).length || blockAmt(env, geoms[i], its[i].x, its[i].y, nf < 0) > 0) return false;
      for (q = 0; q < n; q++) if (q !== i && plateAmt(geoms[i], its[i].x, its[i].y, nf < 0, geoms[q], its[q].x, its[q].y, its[q].face < 0, 1) > 0) return false;
      return true;
    }
    // ---- 脫困（停滯 > 2 秒）：1 級＝找沒有衝突的方向推出去；2 級＝放寬牌（貼到 0 格、重疊 ≤ 2 格）與同向身體（每次最多 1 秒）；3 級＝以 ≤ 速度上限慢慢移到最近的空位 ----
    function escOk(i, x, y, face, relax, vx, vy, ti) {                  // 魚 i 在 (x,y)（朝 face）是否沒有衝突；別人用「目前速度」推到 ti 秒後
      var gi = geoms[i], j, b, gj, xj, yj;
      if (x < 0 || x > xLimit(env, gi, y) || y < old[i].yMin || y > old[i].yMax) return false;
      if (blockAmt(env, gi, x, y, face < 0) > 0) return false;
      for (j = 0; j < n; j++) {
        if (j === i) continue;
        b = old[j]; gj = geoms[j];
        xj = Math.max(0, Math.min(env.Lw - gj.w, b.x + b.face * b.sp * ti)); yj = Math.max(b.yMin, Math.min(b.yMax, b.y + b.vy * ti));
        if (relax ? plateRel(gi, x, y, face < 0, gj, xj, yj, b.face < 0) > 0 : plateAmt(gi, x, y, face < 0, gj, xj, yj, b.face < 0, 1) > 0) return false;
        if (!relax && face === b.face && Math.abs(x - xj) < (gi.w + gj.w) / 2 + 6 && Math.abs(y - yj) < (gi.h + gj.h) / 2 + 3 &&
            conflict(gi, { x: x, y: y, face: face }, gj, { x: xj, y: yj, face: b.face }, 1)) return false;
      }
      return true;
    }
    function escPick(i, relax) {                                         // 8 個方向（reduced-motion 只有前後），最「遠離最近那隻」的優先；回傳 [vx,vy] 或 null
      var a = old[i], j, best = -1, bd = 1e9, ax = 0, ay = 0, cands = [], k, V = 7;
      for (j = 0; j < n; j++) if (j !== i) { var d = Math.abs(old[j].x - a.x) + Math.abs(old[j].y - a.y); if (d < bd) { bd = d; best = j; } }
      if (best >= 0) { ax = a.x - old[best].x; ay = a.y - old[best].y; var l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l; }
      for (k = 0; k < 8; k++) {
        var an = k * Math.PI / 4, cx = Math.cos(an), cy = Math.sin(an);
        if (reduce && Math.abs(cy) > 0.01) continue;
        cands.push([cx * V, cy * V, cx * ax + cy * ay]);
      }
      cands.sort(function (p, q) { return q[2] - p[2]; });
      for (k = 0; k < cands.length; k++) {
        var c = cands[k], ok = true, ti;
        for (ti = 0.05; ti < 1 && ok; ti = (ti < 0.1 ? 0.4 : ti + 0.4)) ok = escOk(i, a.x + c[0] * ti, a.y + c[1] * ti, a.face, relax, c[0], c[1], ti);
        if (ok) return [c[0], c[1]];
      }
      return null;
    }
    function bodyPath(i, x, y) {                                         // 在 (x,y) 會不會跟同向魚的身體（無安全邊）重疊
      for (var q = 0; q < n; q++) if (q !== i && old[q].face === old[i].face && conflictAmt(geoms[i], { x: x, y: y, face: old[i].face }, geoms[q], old[q], 0) > 0) return true;
      return false;
    }
    function escSlot(i) {                                                // 最近的「牌＋身體都放得下」的位置（以 3 格為間隔向外找），沒有回 null
      var a = old[i], r, k, K = reduce ? 2 : 16;
      for (r = 3; r <= 90; r += 3) for (k = 0; k < K; k++) {
        var an = reduce ? k * Math.PI : k * 2 * Math.PI / K, x = a.x + Math.cos(an) * r, y = reduce ? a.y : a.y + Math.sin(an) * r;
        if (!escOk(i, x, y, a.face, false, 0, 0, 0)) continue;
        var pathOk = true, f;
        for (f = 0.25; f < 1 && pathOk; f += 0.25) pathOk = escOk(i, a.x + (x - a.x) * f, a.y + (y - a.y) * f, a.face, true, 0, 0, 0) && !(bodyPath(i, a.x + (x - a.x) * f, a.y + (y - a.y) * f));   // 路上不能穿過別的同向魚身體
        if (pathOk) return { x: x, y: y };
      }
      return null;
    }
    function bodyClear(i) {                                              // 目前沒有跟任何同向魚身體重疊
      for (var q = 0; q < n; q++) if (q !== i && its[q].face === its[i].face && conflictAmt(geoms[i], its[i], geoms[q], its[q], 0) > 0) return false;
      return true;
    }
    for (i = 0; i < n; i++) {
      var g = geoms[i], it = its[i];
      if (it.immune > 0) it.immune -= dt;
      var spd = Math.hypot(it.sp, it.vy || 0);
      if (!it.esc) {
        if (spd < 0.3) it.stopT = (it.stopT || 0) + dt; else it.stopT = 0;
        if (it.stopT > ESC_T) { it.esc = 1; it.escT = 0; it.escBody = 0; it.escV = null; it.escMoved = 0; it.nE1 = (it.nE1 || 0) + 1; }
      }
      if (it.esc) {                                                       // 脫困模式：這隻魚這一步不走一般的移動規則
        it.escT += dt;
        var tot = ESC_T + it.escT, lvNow = it.esc;
        if ((tot > 3.5 || it.escBody >= 1) && lvNow < 3) { it.esc = 3; it.escV = null; it.slot = null; it.nE3 = (it.nE3 || 0) + 1; }
        if (it.esc === 3) {
          if (!it.slot || (it.escT * 2) % 1 < dt * 2) it.slot = escSlot(i);
          if (it.slot) {
            var ddx = it.slot.x - it.x, ddy = it.slot.y - it.y, dd = Math.hypot(ddx, ddy), mv = Math.min(dd, 14 * dt);   // 速度 ≤ 14 < 上限 16.1；每步 ≤ 0.5 格（< 2 格）
            if (dd > 0.3) { it.x += ddx / dd * mv; it.y += ddy / dd * mv; it.sp = Math.abs(ddx / dd * 14); it.vy = ddy / dd * 14; }
            else if (bodyClear(i)) { it.esc = 0; it.stopT = 0; it.immune = 1; it.sp = 3; it.vy = 0; continue; }
          } else {                                                       // 找不到空位：沿著「遠離重疊對象」的水平方向慢慢退出來（再多的重疊由硬性檢查擋住，不會加深）
            var pj = -1, q2;
            for (q2 = 0; q2 < n && pj < 0; q2++) if (q2 !== i && its[q2].face === it.face && conflictAmt(geoms[i], it, geoms[q2], its[q2], 0) > 0) pj = q2;
            if (pj < 0) for (q2 = 0; q2 < n && pj < 0; q2++) if (q2 !== i) pj = q2;
            var dxs = pj >= 0 ? (it.x >= its[pj].x ? 1 : -1) : 1;
            it.x = Math.max(0, Math.min(xLimit(env, g, it.y), it.x + dxs * 5 * dt)); it.sp = 5; it.vy = 0;
          }
          if (it.escT > 8 && bodyClear(i)) { it.esc = 0; it.stopT = 0; it.immune = 1; }   // 保險：8 秒還沒好就交回一般規則
          continue;
        }
        if (!it.escV) {
          var pk = escPick(i, false);
          if (!pk && it.escT > 0.05) { pk = escPick(i, true); if (pk && it.esc === 1) { it.esc = 2; it.nE2 = (it.nE2 || 0) + 1; } }
          if (pk) { it.escV = pk; it.escMoved = 0; it.escT0 = it.escT; }
        }
        if (it.escV) {
          var ex0 = it.x, ey0 = it.y;
          it.x = Math.max(0, Math.min(xLimit(env, g, it.y), it.x + it.escV[0] * dt)); it.y = Math.max(it.yMin, Math.min(it.yMax, it.y + it.escV[1] * dt));
          it.sp = Math.abs(it.escV[0]); it.vy = it.escV[1]; it.escMoved += Math.hypot(it.x - ex0, it.y - ey0);
          if ((it.escMoved > 5 || it.escT - it.escT0 > 1.2) && bodyClear(i)) { it.esc = 0; it.stopT = 0; it.immune = 1; it.escV = null; }
        } else { it.sp = 0; it.vy = 0; }
        continue;
      }
      if (!reduce) {                                                     // 隨機換速／轉向／換垂直航向（垂直速度 = R × 水平速度，R 在 ±0.45 內，也可能是 0）
        it.tS -= dt; if (it.tS <= 0) { it.tgt = BASE * (VMIN + (VMAX - VMIN) * rnd()); it.tS = 3 + 5 * rnd(); it.nSpd++; }
        it.tT -= dt; if (it.tT <= 0 && it.immune > 0) it.tT = 0.3; else if (it.tT <= 0) { if (it.dir !== it.face) it.tT = 8 + 12 * rnd(); else if (canFlip(i)) { it.dir = -it.dir; it.tT = 8 + 12 * rnd(); } else it.tT = 0.4; }
        it.tV -= dt; if (it.tV <= 0) { it.R = rnd() < 0.2 ? 0 : (rnd() < 0.5 ? -1 : 1) * (0.15 + 0.3 * rnd()); it.tV = 2 + 4 * rnd(); }
      }
      var stop = it.sp * it.sp / (2 * A) * 1.3 + 1;                       // 碰邊前就開始轉向（提早減速）
      if (it.dir === it.face) {
        if (it.face > 0 && xLimit(env, g, it.y) - it.x <= stop) it.dir = -1;
        else if (it.face < 0 && it.x <= stop) it.dir = 1;
      }
      var want = it.dir === it.face ? it.tgt : 0, cap = 1e9, capped = false;
      for (j = 0; j < n; j++) {                                          // 同向避讓：逐列比對，「在那一列比我更前面」的同向魚才限制我（上下各多看 1 列當安全邊）
        if (j === i || old[j].face !== it.face) continue;
        var cj = old[j].x + geoms[j].w / 2, ci = old[i].x + g.w / 2;
        if (it.face > 0 ? cj <= ci : cj >= ci) continue;                  // 整體重心比我更後面的魚不限制我（互相咬合時只讓「重心在後」的那隻讓路，避免互卡）
        var gap = rowGap(g, old[i], geoms[j], old[j], it.face);
        if (gap === null) continue;
        var c = gap < 4 ? Math.max(0, old[j].sp - 5) : (gap < 10 ? old[j].sp : 1e9);
        if (c < cap) { cap = c; capped = true; }
      }
      if (it.dir === it.face && it.sp < 0.3 && want > 0.5) it.stall = (it.stall || 0) + dt; else it.stall = 0;
      if (it.stall > 1) cap = 1e9;                                      // 被限速卡住超過 1 秒（互相咬合的輪廓）：不理限速慢慢走，真的會撞上由下面的硬性檢查擋
      if (want > cap) want = cap;
      if (!reduce) {
        // 垂直航向 + 牆：靠近上下邊界時反向或歸零（平滑，不撞牆）
        var spReach = it.sp + Math.max(-A * 0.8, Math.min(A * 0.4, want - it.sp));                      // 這 0.8 秒內實際可能達到的水平速度（含加減速）
        var spPlan = Math.max(spReach, 0), vRef = Math.max(it.sp, want, it.dir !== it.face ? 7 : 3), stopY = it.vy * it.vy / (2 * AY) + 0.8;
        it.vyT = it.R * vRef;
        if ((it.vyT < 0 || it.vy < 0) && it.y - it.yMin <= stopY) { it.R = rnd() < 0.5 ? 0 : Math.abs(it.R); it.vyT = it.R * vRef; }
        else if ((it.vyT > 0 || it.vy > 0) && it.yMax - it.y <= stopY) { it.R = rnd() < 0.5 ? 0 : -Math.abs(it.R); it.vyT = it.R * vRef; }
        // 轉向（steer）優先於停下來：預測會撞（牌太近／同向身體）→ 先換垂直航向遠離對方，再試減速，最後才停
        var bad = planBad(i, spPlan, it.vyT);
        if (bad) {
          var jo = bad > 0 ? old[bad - 1] : { y: env.block.y + env.block.h / 2 }, away = old[i].y < jo.y ? -1 : (old[i].y > jo.y ? 1 : (i < bad - 1 ? -1 : 1)), vm = VYR * vRef, found = false, sc, ci2, cands = [away * vm, 0, -away * vm, away * vm * 0.5];
          var sc2 = [1, 0.5, 0.25, 0];
          for (var si = 0; si < sc2.length && !found; si++) for (ci2 = 0; ci2 < cands.length; ci2++) {
            sc = sc2[si];
            if (cands[ci2] < 0 && it.y - it.yMin < 1.5 || cands[ci2] > 0 && it.yMax - it.y < 1.5) continue;
            if (!planBad(i, spPlan * sc, cands[ci2])) { it.vyT = cands[ci2]; want = Math.min(want, want * sc); found = true; break; }
          }
          if (found && want < 0.5 && Math.abs(it.vyT) < 0.3) { it.jam = (it.jam || 0) + dt; if (it.jam > 1.2 && it.dir === it.face && canFlip(i)) { it.dir = -it.face; it.jam = 0; it.nJam = (it.nJam || 0) + 1; } }   // 頂頭僵持太久：能掉頭才掉頭
          else it.jam = 0;
          if (found) { it.R = it.vyT / vRef; it.tV = 1 + rnd() * 1.5; it.nSteer = (it.nSteer || 0) + 1; }
          else {                                                         // 最後手段：水平停下，但仍往遠離對方的方向垂直移動（不卡死）
            it.jam = (it.jam || 0) + dt; if (it.jam > 1.2 && it.dir === it.face && canFlip(i)) { it.dir = -it.face; it.jam = 0; it.nJam = (it.nJam || 0) + 1; }
            want = 0; it.vyT = (away < 0 && it.y - it.yMin < 1.5) || (away > 0 && it.yMax - it.y < 1.5) ? 0 : away * vm; it.R = it.vyT / vRef; it.nStop = (it.nStop || 0) + 1;
          }
        }
      }
      if (want > it.sp) it.sp = Math.min(want, it.sp + A * dt);
      else it.sp = Math.max(want, it.sp - (capped ? BRAKE : A) * dt);
      it.x += it.face * it.sp * dt;
      var xmax = xLimit(env, g, it.y);
      if (it.x < 0) { it.x = 0; it.sp = 0; } else if (it.x > xmax) { it.x = xmax; it.sp = 0; }
      if (!reduce) {                                                     // 垂直速度平滑追上目標；整數格顯示，邊界內
        var pvy = it.vy;
        it.vy += Math.max(-AY * dt, Math.min(AY * dt, it.vyT - it.vy));
        it.y += it.vy * dt;
        if (it.y < it.yMin) { it.y = it.yMin; it.vy = 0; } else if (it.y > it.yMax) { it.y = it.yMax; it.vy = 0; }
        if ((pvy > 0.5 && it.vy <= 0.5 && it.vyT < 0) || (pvy < -0.5 && it.vy >= -0.5 && it.vyT > 0)) it.nVy++;   // 上下方向改變次數
      }
      if (it.dir !== it.face && it.sp <= 0.3) {                          // 速度近 0：翻面。翻面後若會跟同向魚重疊就先停著等；
        it.sp = 0;                                                       // 若擋住的魚也正在等翻面（互相卡住），兩隻同一格一起翻，之後就變成反向
        var nf = it.dir, B = blockers(i, nf), okf = true, q;
        for (q = 0; q < B.length; q++) {
          var o = its[B[q]];
          if (!(o.dir !== o.face && o.sp <= 0.3 && o.dir !== nf)) { okf = false; break; }
          var Bo = blockers(B[q], o.dir);
          if (Bo.length > 1 || (Bo.length === 1 && Bo[0] !== i)) { okf = false; break; }
        }
        for (q = 0; q < B.length && okf; q++) for (var q2 = q + 1; q2 < B.length; q2++)       // 一起翻的幾隻，翻完彼此也不能重疊（鏡射後輪廓位置會變）
          if (conflict(geoms[B[q]], { x: its[B[q]].x, y: its[B[q]].y, face: its[B[q]].dir }, geoms[B[q2]], { x: its[B[q2]].x, y: its[B[q2]].y, face: its[B[q2]].dir }, 1)) okf = false;
        var blk = B.length ? B[0] : -1;
        if (okf && blockAmt(env, geoms[i], its[i].x, its[i].y, nf < 0) > 0) okf = false;
        if (okf) for (q = 0; q < n; q++) if (q !== i && plateAmt(geoms[i], its[i].x, its[i].y, nf < 0, geoms[q], its[q].x, its[q].y, its[q].face < 0, 1) > 0) { okf = false; blk = q; break; }   // 翻面後牌的位置會鏡射，不能撞到別人的牌
        if (!okf) {                                                      // 擋太久（例如三隻以上互相卡住）：不在牆邊的就取消這次轉向，沿原方向游開，解開僵局
          it.wait = (it.wait || 0) + dt;
          if (!reduce && blk >= 0 && it.tV < 1.2) { it.R = (it.y <= its[blk].y ? -1 : 1) * VYR; it.tV = 1.5; }          // 等翻面被擋：往遠離擋路者的上下方向游開（斜著走出去）
          var nearWall = it.face < 0 ? it.x < 12 : xLimit(env, geoms[i], it.y) - it.x < 12;      // 只有「面向的那面牆」很近才必須翻面
          if (it.wait > 1.0 && !nearWall) { it.dir = it.face; it.wait = 0; it.tT = 4 + 4 * rnd(); it.sp = 0; }
        }
        if (okf) { it.wait = 0; it.face = nf; it.nTurn++; for (q = 0; q < B.length; q++) { its[B[q]].face = its[B[q]].dir; its[B[q]].sp = 0; its[B[q]].nTurn++; } }
      }
    }
    // 硬性檢查：同向魚若身體會重疊（含 1 格安全邊）→ 兩隻都退回上一格（上一格彼此安全），直到沒有重疊
    for (var pass = 0; pass < n; pass++) {
      var bad = false;
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
        var oi = { x: oldPos[i].x, y: oldPos[i].y, face: its[i].face }, oj = { x: oldPos[j].x, y: oldPos[j].y, face: its[j].face };
        var lenient = (its[i].stall > 2 || its[j].stall > 2);             // 卡住超過 2 秒（輪廓咬合）：改用「實際像素」判斷，仍不允許真的重疊
        var rel = (its[i].esc >= 2 || its[j].esc >= 2), bodyOk = rel && ((its[i].esc >= 2 && its[i].escBody < 1) || (its[j].esc >= 2 && its[j].escBody < 1));
        var amt = function (a, ia, b, ib) {
          var pl = (rel ? plateRel(a, ia.x, ia.y, ia.face < 0, b, ib.x, ib.y, ib.face < 0) : plateAmt(a, ia.x, ia.y, ia.face < 0, b, ib.x, ib.y, ib.face < 0, 1)) * 4;   // 牌與牌（任何朝向）
          if (ia.face !== ib.face || bodyOk) return pl;
          return pl + (lenient ? Swim_exact(a, ia, b, ib, t2, reduce) : conflictAmt(a, ia, b, ib, 1));             // 同向的身體
        };
        var cNew = amt(geoms[i], its[i], geoms[j], its[j]);
        if (cNew > 0 && cNew > amt(geoms[i], oi, geoms[j], oj)) {      // 這一步「新造成或加深」重疊才擋（原本就貼著的，允許往外移）
          // 找出是誰「走進去」的：新的 i + 舊的 j 變糟 → i 退回；新的 j + 舊的 i 變糟 → j 退回；都不是就兩隻都退
          var c0 = amt(geoms[i], oi, geoms[j], oj);
          var ri = amt(geoms[i], its[i], geoms[j], oj) > c0, rj = amt(geoms[i], oi, geoms[j], its[j]) > c0;
          var who = (ri && !rj) ? [i] : ((rj && !ri) ? [j] : [i, j]);
          who.forEach(function (q) { its[q].y = oldPos[q].y; its[q].vy = 0; });        // 先只退回垂直（上下飄造成的不必讓魚停下來）
          if (amt(geoms[i], its[i], geoms[j], its[j]) > c0) who.forEach(function (q) { its[q].x = oldPos[q].x; its[q].sp = 0; });   // 還是變糟才連水平一起退
          bad = true;
        }
      }
      if (!bad) break;
    }
    for (i = 0; i < n; i++) if (its[i].esc >= 2) for (j = 0; j < n; j++)       // 脫困中的魚與同向魚身體重疊的時間累計（滿 1 秒就不再放寬）
      if (j !== i && its[j].face === its[i].face && conflictAmt(geoms[i], its[i], geoms[j], its[j], 0) > 0) { its[i].escBody += dt; break; }
    if (env.block) for (i = 0; i < n; i++) {                              // 牌不准進水桶範圍：這一步新造成／加深才退回
      var cb = blockAmt(env, geoms[i], its[i].x, its[i].y, its[i].face < 0);
      if (cb > 0 && cb > blockAmt(env, geoms[i], oldPos[i].x, oldPos[i].y, its[i].face < 0)) {
        its[i].y = oldPos[i].y; its[i].vy = 0;
        if (blockAmt(env, geoms[i], its[i].x, its[i].y, its[i].face < 0) > blockAmt(env, geoms[i], oldPos[i].x, oldPos[i].y, its[i].face < 0)) { its[i].x = oldPos[i].x; its[i].sp = 0; }
      }
    }
    return { env: env, t: t2, ok: state.ok, initCost: state.initCost, items: its };
  }

  // 第 i 隻魚目前的位置（整數格）；水母 ±1 格整數浮動，reduced-motion 時不浮動
  function pose(state, geoms, i) {
    var it = state.items[i], g = geoms[i], p = ipos(g, it, state.t, state.env.reduce);
    return { x: p.x, y: p.y, flip: p.flip, px: p.x + (p.flip ? g.w - g.plate[0] - PW : g.plate[0]), py: p.y + g.plate[1] };
  }

  // 點擊判定：list = [{g, x, y, flip}]（陣列順序 = 由下到上的繪製順序），(X,Y) 為邏輯座標（可小數）
  // 1) 先看數字牌（最上面的先）；2) 再看最上面一隻「該格有像素」的魚；3) 都沒中：牌的點擊區補到至少 minCells 格見方，選牌心最近的
  function hit(list, X, Y, minCells) {
    var i, cx0 = Math.floor(X), cy0 = Math.floor(Y);
    for (i = list.length - 1; i >= 0; i--) {
      var f = list[i], px = f.x + (f.flip ? f.g.w - f.g.plate[0] - PW : f.g.plate[0]), py = f.y + f.g.plate[1];
      if (X >= px && X < px + PW && Y >= py && Y < py + PH) {
        var lx = Math.floor(X - px), ly = Math.floor(Y - py);
        if (!((lx === 0 || lx === PW - 1) && (ly === 0 || ly === PH - 1))) return i;
      }
    }
    for (i = list.length - 1; i >= 0; i--) if (pixelAt(list[i].g, list[i].x, list[i].y, list[i].flip, cx0, cy0)) return i;
    var bestI = -1, bestD = 1e18;
    for (i = list.length - 1; i >= 0; i--) {
      var h = list[i], qx = h.x + (h.flip ? h.g.w - h.g.plate[0] - PW : h.g.plate[0]), qy = h.y + h.g.plate[1];
      var cx = qx + PW / 2, cy = qy + PH / 2, half = Math.max(PW, minCells || 0) / 2, halfY = Math.max(PH, minCells || 0) / 2;
      if (Math.abs(X - cx) <= half && Math.abs(Y - cy) <= halfY) {
        var d = (X - cx) * (X - cx) + (Y - cy) * (Y - cy);
        if (d < bestD) { bestD = d; bestI = i; }
      }
    }
    return bestI;
  }

  return { PW: PW, PH: PH, BASE: BASE, VMIN: VMIN, VMAX: VMAX, prep: prep, init: init, step: step, pose: pose, remove: remove, overlapCells: overlapCells, pixelAt: pixelAt, hit: hit };
})();
if (typeof module !== 'undefined') module.exports = Swim;
