/*
 * audio.js — 遊戲樂園共用音量（一般 script，非 ES module，file:// 可用）
 * 四款遊戲的音效都用這裡的三個等級，不再各自寫死數字：
 *   SFX.MELODY 旋律／獎勵琶音　SFX.MAIN 主要音效　SFX.SOFT 點擊／提示短音
 * sfxOut(ctx)：所有音效經同一個壓縮器再輸出，疊音時不破音。
 */
var SFX = { MELODY: 0.15, MAIN: 0.12, SOFT: 0.08 };
function sfxOut(ctx) {
  if (!ctx.__sfxOut) { var c = ctx.createDynamicsCompressor(); c.connect(ctx.destination); ctx.__sfxOut = c; }
  return ctx.__sfxOut;
}
