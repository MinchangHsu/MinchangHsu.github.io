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
  var BASE = 11.5, VMIN = 0.5, VMAX = 1.4, ACC = 12, BRAKE = 36, VY = 2;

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
      items.push({ x: 0, y: y, yMin: bands.sMin[i] + b - py, yMax: bands.sMax[i] + b - py, yt: y, vy: 0,
        pMin: bands.sMin[i], pMax: bands.sMax[i] + bands.len[i],           // 牌帶 [pMin, pMax)（牌頂含浮動都要落在裡面）
        face: 1, dir: 1, sp: tgt, tgt: tgt, ph: rnd() * 6.283, tS: 3 + 5 * rnd(), tT: 8 + 12 * rnd(), tW: 1 + 3 * rnd(), nTurn: 0, nSpd: 0 });
    }
    var best = null, bestCost = 1e18;
    function cost() {
      var c = 0, p, q;
      for (p = 0; p < n; p++) for (q = p + 1; q < n; q++) if (items[p].face === items[q].face) {
        if (conflict(geoms[p], items[p], geoms[q], items[q], 2)) c += 1;
      }
      return c;
    }
    for (t = 0; t < 600 && bestCost > 0; t++) {
      var idx = [];
      for (i = 0; i < n; i++) idx.push(i);
      for (i = n - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); var tmp = idx[i]; idx[i] = idx[j]; idx[j] = tmp; }
      var nR = Math.floor(n / 2) + ((n % 2 && rnd() < .5) ? 1 : 0);
      for (i = 0; i < n; i++) {
        var it = items[idx[i]]; it.face = it.dir = i < nR ? 1 : -1;
        it.x = Math.floor(rnd() * (env.Lw - geoms[idx[i]].w + 1));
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
    for (i = 0; i < n; i++) {
      var g = geoms[i], it = its[i];
      if (!reduce) {                                                     // 隨機換速／轉向／換垂直目標
        it.tS -= dt; if (it.tS <= 0) { it.tgt = BASE * (VMIN + (VMAX - VMIN) * rnd()); it.tS = 3 + 5 * rnd(); it.nSpd++; }
        it.tT -= dt; if (it.tT <= 0) { if (it.dir === it.face) it.dir = -it.dir; it.tT = 8 + 12 * rnd(); }
        it.tW -= dt; if (it.tW <= 0) { it.yt = it.yMin + Math.floor(rnd() * (it.yMax - it.yMin + 1)); it.tW = 4 + 6 * rnd(); }
      }
      var stop = it.sp * it.sp / (2 * A) * 1.3 + 1;                       // 碰邊前就開始轉向（提早減速）
      if (it.dir === it.face) {
        if (it.face > 0 && env.Lw - g.w - it.x <= stop) it.dir = -1;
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
      if (want > it.sp) it.sp = Math.min(want, it.sp + A * dt);
      else it.sp = Math.max(want, it.sp - (capped ? BRAKE : A) * dt);
      it.x += it.face * it.sp * dt;
      var xmax = env.Lw - g.w;
      if (it.x < 0) { it.x = 0; it.sp = 0; } else if (it.x > xmax) { it.x = xmax; it.sp = 0; }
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
        if (!okf) {                                                      // 擋太久（例如三隻以上互相卡住）：不在牆邊的就取消這次轉向，沿原方向游開，解開僵局
          it.wait = (it.wait || 0) + dt;
          var nearWall = it.x < 12 || env.Lw - geoms[i].w - it.x < 12;
          if (it.wait > 1.0 && !nearWall) { it.dir = it.face; it.wait = 0; it.tT = 4 + 4 * rnd(); it.sp = 0; }
        }
        if (okf) { it.wait = 0; it.face = nf; it.nTurn++; for (q = 0; q < B.length; q++) { its[B[q]].face = its[B[q]].dir; its[B[q]].sp = 0; its[B[q]].nTurn++; } }
      }
      if (!reduce) {                                                     // 垂直：慢慢飄向目標（最大 VY 格/秒，平滑加減速）
        var vt = Math.max(-VY, Math.min(VY, (it.yt - it.y) * 0.8));
        it.vy += Math.max(-4 * dt, Math.min(4 * dt, vt - it.vy));
        it.y = Math.max(it.yMin, Math.min(it.yMax, it.y + it.vy * dt));
      }
    }
    // 硬性檢查：同向魚若身體會重疊（含 1 格安全邊）→ 兩隻都退回上一格（上一格彼此安全），直到沒有重疊
    for (var pass = 0; pass < n; pass++) {
      var bad = false;
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) if (its[i].face === its[j].face) {
        var oi = { x: oldPos[i].x, y: oldPos[i].y, face: its[i].face }, oj = { x: oldPos[j].x, y: oldPos[j].y, face: its[j].face };
        var lenient = (its[i].stall > 2 || its[j].stall > 2);             // 卡住超過 2 秒（輪廓咬合）：改用「實際像素」判斷，仍不允許真的重疊
        var amt = lenient ? function (a, ia, b, ib) { return Swim_exact(a, ia, b, ib, t2, reduce); } : function (a, ia, b, ib) { return conflictAmt(a, ia, b, ib, 1); };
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
