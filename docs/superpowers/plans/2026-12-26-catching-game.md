# 接球杯子 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `games/catching/` 新增像素風接球遊戲：杯上數字 N，剛好接 N 顆才過關，第 N+1 顆杯子破掉。

**Architecture:** 單一靜態 `games/catching/index.html`，結構照 `games/fishing/index.html`：`<script id="logic">` 放純函式（可在 node 測）、`<script id="sprites">` 放點陣精靈、主程式用 `requestAnimationFrame` 更新 DOM 精靈的 `transform`。重用 `games/shared/pixel.js`（`PX.G`、`PX.pickScale`、色票），不新增色票。

**Tech Stack:** 原生 HTML/CSS/JS、`shared/pixel.js`、Web Audio、localStorage、node（僅跑邏輯測試）。

**Spec:** `docs/superpowers/specs/2026-12-26-catching-game-design.md`

## Global Constraints

- 靜態頁面，無建置步驟、無後端、無外部依賴。
- 只用 `pixel.js` 現有色票；像素以整數倍率 `--s` 最近鄰放大（同 fishing 的 `.px` 樣式）。
- 難度四檔 N 範圍：1–5、1–10、1–15、1–20；localStorage 鍵 `catchingMax`。
- 每回合球數 = N + 2～3；失敗兩種：接到第 N+1 顆（破杯）、球落完卻接不滿 N 顆（不夠）。過關 = 球全部落完、剛好接 N 顆、杯沒破。
- 球無數字；杯子透明、杯上顯示 N、杯內顯示已接的球。
- 操作：指標拖曳或鍵盤左右鍵；杯子限制在畫面內。
- 介面：回首頁、選難度、靜音鈕，同 fishing；`prefers-reduced-motion` 縮短動畫。
- 繁體中文介面；不得 push `prd`、`uat`、`master`；commit 前先問使用者。

## Review Focus

- N = 1（最小）：回合仍有 3～4 顆球，接第 2 顆就破。測試於 Task 1。
- 球落點位於畫面左右極端：杯子要在落下時間內到得了。測試於 Task 1（可達性）。
- 兩顆球幾乎同時同位置落下：判定用球落到杯口當下的位置，不得重複計數。測試於 Task 2。
- 杯子破掉／過關後使用者連點或繼續按左右鍵：不得再計數或再觸發結算。於 Task 3 手動驗證。
- 視窗縮放、手機直立／橫放：杯子位置與球落點以比例儲存，resize 後不得跑出畫面。於 Task 3 手動驗證。

---

### Task 1: 出題純函式與 node 測試

**Files:**
- Create: `tests/catching-logic.test.js`
- Create: `games/catching/index.html`（先只放 `<script id="logic">`，其餘 Task 2 補）

**Interfaces:**
- Produces（`<script id="logic">` 內的全域函式與常數）：
  - `var CATCH = { FALL_MS: 2200, CUP_SPEED: 0.55, GAP_MIN_MS: 500, GAP_MAX_MS: 1100 }`（`CUP_SPEED` 單位：畫面寬比例／秒；球 x 為 0~1 比例）
  - `makeRound(max: number, rnd?: () => number): { n: number, balls: { x: number, at: number }[] }`
    - `n` 在 [1, max] 均勻抽取；`balls.length` 為 `n + 2` 或 `n + 3`；`at` 為生成時間（ms，第一顆為 0，嚴格遞增）；`x` 在 [0.08, 0.92]。
    - 保證可達：相鄰兩球 `|x_i − x_{i−1}| / CATCH.CUP_SPEED * 1000 <= at_i − at_{i−1}`（由三角不等式，任意跳過球後仍可達）。
  - `catchResult(n: number, caught: number, fallen: number, total: number): 'playing' | 'break' | 'win' | 'short'`
    - `caught > n` → `'break'`；`fallen === total` 且 `caught === n` → `'win'`；`fallen === total` 且 `caught < n` → `'short'`；其餘 `'playing'`。

- [ ] **Step 1: 寫失敗測試** `tests/catching-logic.test.js`：用 `fs` 讀 `games/catching/index.html`，以正規式取出 `<script id="logic">` 內文，`new Function` 執行並取回 `makeRound`、`catchResult`、`CATCH`。測試（`node:assert`，種子隨機函式固定）：
  - `makeRound(5, rnd)` 跑 500 次：`n ∈ [1,5]`、`balls.length ∈ {n+2, n+3}`、`x ∈ [0.08,0.92]`、`at` 嚴格遞增且首顆為 0。
  - 同 500 次逐一驗證相鄰球可達不等式。
  - `makeRound(1, rnd)` 500 次：`n === 1`、球數 3 或 4。
  - `catchResult(5, 6, 6, 8) === 'break'`；`catchResult(5, 5, 8, 8) === 'win'`；`catchResult(5, 5, 6, 8) === 'playing'`；`catchResult(5, 4, 8, 8) === 'short'`；`catchResult(5, 5, 8, 8)` 在 `fallen < total` 時為 `'playing'`。
- [ ] **Step 2: 執行確認失敗** — `node tests/catching-logic.test.js`，預期：找不到檔案或函式未定義而失敗。
- [ ] **Step 3: 實作** 建立 `games/catching/index.html` 的 `<script id="logic">`（含上述簽名）。`at` 間隔取 `max(GAP_MIN_MS, 可達所需時間)` 再加隨機至 `GAP_MAX_MS` 以內；若所需時間超過 `GAP_MAX_MS`，改縮小 `x` 變化量（把新 `x` 夾在前一顆 ± `CUP_SPEED * GAP_MAX_MS / 1000`）。
- [ ] **Step 4: 執行確認通過** — `node tests/catching-logic.test.js`，預期輸出無例外、結尾印 `ok`。

### Task 2: 頁面骨架、精靈、開始畫面、首頁卡片

**Files:**
- Modify: `games/catching/index.html`（加 `<style>`、DOM、`<script id="sprites">`、開始畫面）
- Modify: `games/index.html`（新增卡片與 `ICONS.catching`，位置在「★ 新增遊戲」註解處）

**Interfaces:**
- Consumes: `PX.G.make/rect/blit/outlined/panel/button/textGrid/numberPlate/paint/toCanvas/star`、`PX.pickScale`、`CATCH`、`makeRound`（Task 1）。
- Produces（`<script id="sprites">`，純函式，不碰 DOM）：
  - `buildBall(): Grid`（約 7×7 圓球，一種顏色即可，含黑輪廓）
  - `buildCup(n: number): { back: Grid, front: Grid, inner: { x: number, y: number, w: number, h: number } }`：`back`＝杯底與內側（透明玻璃感：只畫輪廓與淡色高光）、`front`＝杯前緣與杯上數字牌（用 `G.numberPlate(String(n), …)`），`inner` 為杯內可放球的矩形（單位：格）。
  - `buildCupBroken(frameIdx: 0 | 1 | 2): Grid`（裂痕→碎裂→碎片，共 3 幀）
- DOM id 約定（Task 3 使用）：`#bg`、`#sea` 改名 `#field`（接球區，pointer 事件範圍）、`#cup`（杯子容器，含 `#cupb`、`#cupf` 兩層 canvas）、`#balls`（球層）、`#start`、`#lvlrow`、`#home`、`#menu`、`#mute`、`#fxl`。

- [ ] **Step 1: 寫失敗測試** 於 `tests/catching-logic.test.js` 加一組：取出 `<script id="sprites">`，在帶有 `PX` 的環境（`require('../games/shared/pixel.js')` 的 node 相容輸出，若 `pixel.js` 非 CommonJS 則用 `new Function` 取其回傳值）執行，斷言 `buildBall()` 非空格數 > 0；`buildCup(5).inner` 的 `w,h > 0` 且在 `back` 範圍內；`buildCup(20)` 的 `front` 寬度能容納兩位數字；`buildCupBroken(0..2)` 皆非空。
- [ ] **Step 2: 執行確認失敗** — `node tests/catching-logic.test.js`，預期：`buildBall is not defined`。
- [ ] **Step 3: 實作精靈與頁面** 版面與 `<style>`（`.px`、`.btn`、`#start`、`.lvl`）直接沿用 `games/fishing/index.html` 的寫法；背景用 `G.bg(...)` 或自畫簡單天空＋地面，不新增色票。開始畫面用 `G.button(G.textGrid('1-' + d[0], 'K', 2), …)` 做四顆難度鈕，預選 `localStorage.catchingMax`（不在 `[5,10,15,20]` 則用 10），選中後存值並隱藏 `#start`。標題圖 `#hero` 畫一個杯子加兩顆球。
- [ ] **Step 4: 首頁卡片** 在 `games/index.html` 複製釣魚的 `<a class="card">`，`href="catching/index.html"`，標題「接球杯子」加注音 ruby（接ㄐㄧㄝ、球ㄑㄧㄡˊ、杯ㄅㄟ、子˙ㄗ，沿用現有 `ruby/rt` 寫法）；`ICONS.catching` 畫一個杯子加掉落的球，仿 `ICONS.fishing` 用 `G.panel(44, 26, 'C', 0, false)`。
- [ ] **Step 5: 執行測試與目視** — `node tests/catching-logic.test.js` 預期印 `ok`；用瀏覽器開 `games/index.html`，確認兩張卡片並排、點「接球杯子」進入開始畫面、四顆難度鈕可見、回首頁鈕可返回。

### Task 3: 遊戲迴圈（掉球、移杯、判定、結算）

**Files:**
- Modify: `games/catching/index.html`（主程式 IIFE）

**Interfaces:**
- Consumes: Task 1 的 `makeRound`、`catchResult`、`CATCH`；Task 2 的 `buildBall`、`buildCup`、`buildCupBroken` 與 DOM id。
- Produces（主程式內部）：
  - `newRound()`：以 `makeRound(max)` 建立回合、重畫杯子數字、清空球層與杯內球、杯子置中。
  - `tick(now: number)`：每幀依 `now − roundStart` 生成到時的球；球 y 由 `(t − at) / CATCH.FALL_MS` 線性插值到杯口高度；球到達杯口那一幀判定 `|ballX − cupX| <= cupHalfWidth` 為接到；否則續落到地面後移除。
  - `setCupX(ratio: number)`：把杯中心 x 夾在 [halfWidth, 1 − halfWidth]（比例），由指標與鍵盤共用。
  - 結算：每次 `caught` 或 `fallen` 變動後呼叫 `catchResult`；`'break'` 播 `buildCupBroken` 3 幀並顯示重玩提示；`'win'` 顯示星星與「下一題」；`'short'` 顯示「不夠」與重玩。進入任一終局後設旗標 `ending = true`，忽略後續輸入與計數。

- [ ] **Step 1: 寫失敗測試（判定邏輯）** 於 logic 區新增純函式 `isCaught(ballX: number, cupX: number, halfW: number): boolean`（`Math.abs(ballX - cupX) <= halfW`），並在測試檔加斷言：邊界相等為 true、超出為 false、同一顆球重複呼叫結果相同（純函式，無副作用）。
- [ ] **Step 2: 執行確認失敗** — `node tests/catching-logic.test.js`，預期：`isCaught is not defined`。
- [ ] **Step 3: 實作** `isCaught`，再實作主程式：`pointermove`／`pointerdown` 於 `#field` 用 `clientX / innerWidth` 呼叫 `setCupX`；`keydown` 左右鍵每次移 0.04（按住時以 `requestAnimationFrame` 連續移動）；球與杯位置以比例存，`resize` 時重新換算像素。接到時球移入杯內堆疊（用 `inner` 矩形，按 `caught` 順序由下往上排；放不下時縮小球間距，不得超出 `inner`）；終局用 `ending` 旗標擋住重複結算。
- [ ] **Step 4: 執行測試** — `node tests/catching-logic.test.js`，預期印 `ok`。
- [ ] **Step 5: 手動驗證（瀏覽器）** 逐項確認：
  - N=1 檔位：接第 2 顆即破杯；全閃躲 → 「不夠」；接 1 顆並閃開其餘 → 過關。
  - 過關／破杯後繼續連點與按左右鍵，計數與提示不再變動。
  - 縮放視窗與手機直立／橫放，杯子與球不跑出畫面。
  - 兩顆球落點相同時各自只計一次。

### Task 4: 音效、靜音、收尾

**Files:**
- Modify: `games/catching/index.html`

**Interfaces:**
- Consumes: 主程式 `ending`、結算分支（Task 3）。
- Produces: `ensureAudio()`、`tone(freq, t0, dur, type, vol, freqEnd)`（同 fishing 簽名，直接移植）、`drawMute()`、`sfx.catch()`／`sfx.break()`／`sfx.win()`／`sfx.short()`。

- [ ] **Step 1: 實作** 移植 fishing 的 `ensureAudio`、`tone`、靜音鈕（`G.iconSpeaker(muted)`）；接球／破杯／過關／不夠各配一個短音；`prefers-reduced-motion` 時把破杯與星星動畫縮短（同 fishing 的 media query 寫法）。首次 `pointerdown` 才建立 AudioContext。
- [ ] **Step 2: 手動驗證** 靜音後無聲、再按恢復；`選難度` 鈕可隨時回開始畫面；`localStorage.catchingMax` 重新整理後仍預選上次檔位。
- [ ] **Step 3: 全部測試與最終目視** — `node tests/catching-logic.test.js` 印 `ok`；瀏覽器完整玩過四檔各一次。
- [ ] **Step 4: 詢問使用者是否 commit**（依使用者規則，不自行 commit／push）。

---

## Self-Review 記錄

- Spec 覆蓋：玩法、四檔難度、N+2～3 球、兩種失敗、操作、介面、reduced-motion、首頁卡片、非目標皆有對應任務。
- 型別一致：`makeRound`／`catchResult`／`isCaught`／`CATCH` 於 Task 1、3 名稱與簽名一致；`buildCup(n).inner` 於 Task 2 定義、Task 3 使用。
- 比例：計畫以簽名、測試與驗證條件為主，未抄寫實作本體。
