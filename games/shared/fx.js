/*
 * fx.js — 勝利煙火（獎勵）共用：5 級，一律整數格（釣魚比大小、接球杯子共用）
 * 一般 script，需先載入 pixel.js。提供全域：FX_LEVELS、FX_COLS、FX_FLY、fxDot、fxPieces、fxPos
 */
// ---- 煙火（獎勵）：5 級，一律整數格 ----
// 1 級 = 原本的 18 個星星／火花／爆點（從畫面中心噴出）；2 級起另外加「圓環爆」：n 顆方塊從爆心往外擴散到半徑 R（整數格）
// R 半徑、n 每次顆數、sz 方塊邊長（格）、cols 色數、bursts 連發次數、notes 上行琶音音數
var FX_LEVELS = [
  { R: 0, n: 0, sz: 2, cols: 4, bursts: 0, notes: 4 },
  { R: 22, n: 24, sz: 2, cols: 5, bursts: 1, notes: 5 },
  { R: 30, n: 36, sz: 3, cols: 7, bursts: 1, notes: 6 },
  { R: 38, n: 44, sz: 3, cols: 8, bursts: 2, notes: 7 },
  { R: 46, n: 56, sz: 4, cols: 9, bursts: 3, notes: 8 }
];
var FX_COLS = ['R', 'Y', 'P', 'C', 'W', 'O', 'G', 'V', 'A'];
var FX_FLY = 0.9;                                    // 圓環爆擴散到最大半徑要的秒數
function fxDot(c, sz) {                              // 方塊粒子；sz ≥ 3 時左上角一格白色高光
  var g = PX.G.make(sz, sz); PX.G.rect(g, 0, 0, sz, sz, c); if (sz >= 3 && c !== 'W') PX.G.set(g, 0, 0, 'W'); return g;
}
// 產生一次慶祝的所有粒子定義（rnd = 亂數函式）。p.kind：0 星星／1 火花／2 定點爆點（原本的）；3 圓環粒子
function fxPieces(level, rnd, Lw, Lh) {
  var L = FX_LEVELS[Math.max(1, Math.min(5, level)) - 1], out = [], i, b, cx = Lw / 2, cy = Lh / 2;
  var grids = [PX.G.star(), PX.G.spark(), PX.G.burst()];
  for (i = 0; i < 18; i++) {                         // 原本的 18 個（1 級就只有這些）
    var kind = i % 3, gr = grids[kind], a = rnd() * 6.283, sp = 14 + rnd() * 26;
    var p = { kind: kind, g: gr, t: -rnd() * (kind === 2 ? 0.6 : 0.1), life: 1.7 };
    if (kind === 2) { p.x = 10 + rnd() * (Lw - 30); p.y = 8 + rnd() * (Lh * 0.6); p.vx = 0; p.vy = 0; }
    else { p.x = cx - gr.w / 2; p.y = cy - gr.h / 2; p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - 18; }
    out.push(p);
  }
  for (b = 0; b < L.bursts; b++) {                   // 圓環爆（2 級起）：每發的爆心在畫面上半部隨機，連發間隔 0.35 秒
    var bx = Lw * (0.28 + 0.44 * rnd()), by = Lh * (0.2 + 0.24 * rnd());
    for (i = 0; i < L.n; i++) {
      var ang = (i + rnd() * 0.5) / L.n * 6.283, c = FX_COLS[(i + b) % L.cols];
      out.push({ kind: 3, g: fxDot(c, L.sz), cx: bx, cy: by, ux: Math.cos(ang), uy: Math.sin(ang), R: L.R * (i % 2 ? 1 : 0.72), t: -b * 0.35, life: 1.5, c: c });
    }
  }
  return out;
}
// 粒子在 t 秒的位置（左上角，整數前的實數）。圓環粒子：往外減速擴散 + 一點點重力
function fxPos(p, t) {
  if (p.kind === 3) {
    var u = Math.max(0, Math.min(1, t / FX_FLY)), e = 1 - (1 - u) * (1 - u), w = p.g.w;
    return { x: p.cx + p.ux * p.R * e - w / 2, y: p.cy + p.uy * p.R * e + 8 * t * t - w / 2 };
  }
  if (p.kind === 2) return { x: p.x, y: p.y };
  var vy = p.vy + 30 * t;                            // 與舊版逐格積分等價的解析式：x = x0 + vx t，y = y0 + vy0 t + 15 t²
  return { x: p.x + p.vx * t, y: p.y + p.vy * t + 15 * t * t };
}
