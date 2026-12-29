# 貓咪消防員 出動序幕 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 按「遊玩」後先播放 B 版四格漫畫分鏡（接線員打字、警報／出動閃爍）→ 倒數 3、2、1 → 消防車駛入、兩名消防員下車分工 → 「GO！」→ 開放灌救。

**Architecture:** 序幕仍在 `games/fireCat/index.html` 內，新增 `screen = 'intro'`；時間軸與狀態判斷是 `<script id="logic">` 裡的純函式（可用 node 測），畫面與音效在 `<script id="main">`。精靈放 `art.js`。美術基準是 `games/fireCat/intro-preview.html`（實作完成後刪除）。

**Tech Stack:** 原生 JS（ES5 風格、非 module）、`shared/pixel.js`（`PX.G`）、`shared/audio.js`（`SFX`）、node 內建 `assert` 測試。

**Spec:** `docs/superpowers/specs/2026-12-29-fire-cat-intro-design.md`（延伸 `2026-12-29-fire-cat-design.md`）

## Global Constraints

- 一般 script，不用 ES module，`file://` 可開；不引用外部資源；只用 `pixel.js` 的 16 色、黑色輪廓、無漸層、無半透明。
- 既有函式簽名與既有測試不改；既有起火、噴水、補水、救援、星星規則與參數不改。
- 時間軸（秒）：分鏡彈出 0／0.8／1.6／2.4；倒數 2.4～4.8（每個 0.8）；駛入 4.8～6.2；車門 6.2～6.6；走位 6.6～8.0；「GO！」8.0～8.8；8.8 起開放操作。
- 遊戲時鐘 `st.t` 從 8.8 才開始走；序幕不計入星星。第一場火預先起（占配額第 1 次、`f = 1`），`nextIgnite = igniteEvery`（從 GO 起算）。
- 序幕期間忽略 pointer 輸入（回首頁、靜音、略過鈕除外）。「略過」每次都顯示、不記偏好，跳到 `INTRO.walkEnd`。
- 版位（邏輯格）：分鏡四格為 `{x6,y6,w98,h46}`、`{x6,y57,w47,h46}`、`{x57,y57,w47,h46}`、`{x6,y108,w98,h48}`；格子沒有編號。
- 角色位置：橘貓 `CAT = {51,121}`、灰貓 `GRAY = {80,121}`、車 `TRUCK = {2,121}`、`FC.TRUCK_X = 2`；抵達動畫最後停在這些位置，不跳位。
- 靜音時序幕無聲；音量只用 `SFX` 三級。提交訊息用繁體中文 `feat:`／`fix:`，結尾加 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`；`git add` 只加指定檔案。

## Review Focus

- 序幕任一時刻按「略過」（含已在「GO！」階段、連點兩次），結果都是同一個正確狀態，不會多播音效或重複起火。
- 序幕中觸碰畫面（含按住不放進入「GO！」）不噴水、不補水；開放操作後沒有殘留的 pointer。
- 分頁隱藏後回來（dt 很大）不會讓序幕瞬間跳到結尾或讓遊戲時鐘暴衝；序幕計時用 `MAX_DT` 夾住。
- 預先起的第一場火正確占用配額與市民序號 0；之後起火時機從「GO！」起算，不會在 GO 瞬間連起兩場。
- 「再玩一次」與「回首頁再遊玩」會重播序幕並重置所有序幕狀態（計時、打字進度、車位置、略過狀態）。
- 灰貓在序幕後的補水演出：按住消防栓時動作與水管同步、放開即停；不補水時站姿固定。

---

### Task 1: 序幕時間軸與起火銜接（純邏輯）

**Files:**
- Modify: `games/fireCat/index.html`（`<script id="logic">`：`FC`、`step` 內起火、新增函式；回傳測試用符號的清單在測試檔）
- Modify: `tests/firecat-logic.test.js`

**Interfaces:**
- Produces（皆為 logic script 全域）：
  - `INTRO = { panelAt: [0, 0.8, 1.6, 2.4], typeStart: 0.15, typeStep: 0.1, countStart: 2.4, countStep: 0.8, countEnd: 4.8, driveEnd: 6.2, doorEnd: 6.6, walkEnd: 8.0, goEnd: 8.8 }`
  - `FC.TRUCK_X = 2`
  - `introPhase(t): 'panels'|'count'|'drive'|'doors'|'walk'|'go'|'done'`
  - `introPanels(t): number`（0～4，已彈出的格數）
  - `introCount(t): number`（倒數期間回 3／2／1，其餘回 0）
  - `introTyped(t, len): number`（對話框已顯示字數，0～len；從 `typeStart` 起每 `typeStep` 秒多一字）
  - `introCursor(t, len): boolean`（打字中與打完後 0.4 秒內，依 `floor(t * 8) % 2` 閃爍為 true）
  - `alarmPhase(t, at): 'white'|'red'|'dark'|null`（彈出 `at` 起 0.125 秒為 `white`，之後每 0.125 秒 `red`、`dark` 交替；`t >= countStart` 回 `null`）
  - `introSkip(t): number`（`t < walkEnd` 回 `walkEnd`，否則原值）
  - `truckX(t): number`（`t <= countEnd` 為 -50，到 `driveEnd` 以 ease-out 到 `FC.TRUCK_X` 並停住）
  - `crewWalk(t): number`（`doorEnd` 前 0，到 `walkEnd` 線性 0→1）
  - `igniteOne(st, rnd): event | null`（抽出 `step` 內現有起火那一段：成功回 `{type:'ignite', idx, citizen}` 並更新 `ignited/lastIgnited/nextIgnite`，沒有空窗回 `null` 且不耗配額）
  - `preIgnite(st, rnd): event | null`（呼叫 `igniteOne`；成功後 `st.nextIgnite = st.cfg.igniteEvery`）

- [ ] **Step 1: 寫失敗測試**（`tests/firecat-logic.test.js`，並把新符號加進載入清單）
  - `introPhase`：t = 0、2.39、2.4、4.79、4.8、6.19、6.2、6.59、6.6、7.99、8.0、8.79、8.8 的相位依序為 `panels, panels, count, count, drive, drive, doors, doors, walk, walk, go, go, done`。
  - `introPanels`：0→1、0.79→1、0.8→2、1.6→3、2.4→4、9→4；`t < 0` 回 0。
  - `introCount`：2.4→3、3.19→3、3.2→2、4.0→1、4.79→1、4.8→0、1→0。
  - `introTyped(t, 5)`：0.1→0、0.15→0、0.26→1、0.65→5、5→5；`len = 0` 回 0。
  - `introCursor(0.3, 5)` 與 `introCursor(0.3 + 0.125, 5)` 一真一假；`introCursor(2, 5)` 為 false。
  - `alarmPhase(0.82, 0.8)` 為 `'white'`；`alarmPhase(0.95, 0.8)` 為 `'red'`，`alarmPhase(1.08, 0.8)` 為 `'dark'`；`alarmPhase(2.4, 0.8)` 為 `null`。
  - `introSkip(3)` 為 8.0、`introSkip(8.4)` 為 8.4、`introSkip(introSkip(1))` 為 8.0（冪等）。
  - `truckX(0)` 與 `truckX(4.8)` 為 -50；`truckX(6.2)` 與 `truckX(99)` 為 `FC.TRUCK_X`；中間值單調遞增且嚴格介於兩者之間（取 5.5）。
  - `crewWalk(6.6)` 為 0、`crewWalk(7.3)` 約 0.5、`crewWalk(8.0)` 為 1、`crewWalk(99)` 為 1。
  - `preIgnite`（三種難度、`mulberry32` 種子）：`ignited === 1`、恰有一扇窗 `f === 1`、`st.t === 0`、`nextIgnite === cfg.igniteEvery`、`citizenAt[0]` 存在時該窗 `c` 等於它；之後 `step` 累計到 `igniteEvery - 0.01` 秒不會再起火、到 `igniteEvery` 才起第 2 場（`ignited === 2`）。
  - 既有「起火配額」類測試維持原樣通過（驗證 `igniteOne` 抽取沒改行為）。

- [ ] **Step 2: 跑測試確認失敗**
  Run: `node tests/firecat-logic.test.js`
  Expected: FAIL（`introPhase is not defined` 之類的符號缺失錯誤）

- [ ] **Step 3: 實作上列 Interfaces**；`step` 內起火段改呼叫 `igniteOne` 並把事件推進 `evs`（行為不變，`RETRY` 重試邏輯留在 `step`）。`INTRO` 的 ease 用 `1 - (1 - u) * (1 - u)`。

- [ ] **Step 4: 跑測試確認通過**
  Run: `node tests/firecat-logic.test.js`
  Expected: 全部通過、無輸出錯誤

- [ ] **Step 5: Commit**
  ```bash
  git add games/fireCat/index.html tests/firecat-logic.test.js
  git commit -m "feat: 貓咪消防員序幕時間軸與預先起火邏輯"
  ```

---

### Task 2: 新精靈（灰貓、接線員、跳起的消防貓）

**Files:**
- Modify: `games/fireCat/art.js`
- Modify: `tests/firecat-art.test.js`

**Interfaces:**
- Produces（`FA` 新增）：
  - `FA.catBackGray(): grid`（16×18；由 `catBack` 以 `{O:'M', R:'B', M:'W'}` 換色，輪廓與 `catBack` 相同）
  - `FA.catFrontJump(): grid`（16×19；正面、雙手舉高、雙腳張開）
  - `FA.catReceptionist(): grid`（16×24；白貓、耳機、藍色制服，坐姿，下半身被桌子遮住）
  - 三者建構方式以 `games/fireCat/intro-preview.html` 的 `grayBack`、`jumpCat`、`recep` 為準，搬進 `art.js` 並保持逐格相同。

- [ ] **Step 1: 寫失敗測試**（加進 `tests/firecat-art.test.js`）
  - 尺寸：`catBackGray` 16×18、`catFrontJump` 16×19、`catReceptionist` 16×24。
  - 三者都加進現有 `grids` 清單，驗證只用色票內字母、列寬一致。
  - `catBackGray` 與 `catBack` 的「透明格位置」完全相同（輪廓一致）；且 `catBackGray` 不含橘色字母 `O`、含 `M`（灰）與 `B`（藍）。

- [ ] **Step 2: 跑測試確認失敗**
  Run: `node tests/firecat-art.test.js`
  Expected: FAIL（`FA.catBackGray is not a function`）

- [ ] **Step 3: 在 `art.js` 實作三個精靈並匯出到 `FA`**（從預覽頁搬，不重新設計）。

- [ ] **Step 4: 跑測試確認通過**
  Run: `node tests/firecat-art.test.js`
  Expected: 全部通過

- [ ] **Step 5: Commit**
  ```bash
  git add games/fireCat/art.js tests/firecat-art.test.js
  git commit -m "feat: 新增灰貓消防員、接線員與跳起消防貓精靈"
  ```

---

### Task 3: 分鏡、倒數、略過（`screen = 'intro'` 前半）

**Files:**
- Modify: `games/fireCat/index.html`（`<script id="main">` 與 DOM／CSS）

**Interfaces:**
- Consumes：Task 1 的 `INTRO`、`introPhase`、`introPanels`、`introCount`、`introTyped`、`introCursor`、`alarmPhase`、`introSkip`；Task 2 的 `FA.catReceptionist`、`FA.catFrontJump`。
- Produces（main script 內部）：`var it = 0`（序幕計時秒）；`startIntro()`（取代 `startGame` 被「遊玩」與「再玩一次」呼叫：`resetRun()`、`st = createGame(...)`、`it = 0`、`screen = 'intro'`、`ptr = null`、`hideAll()`、`ensureAudio()`）；`skipIntro()`（`it = introSkip(it)`，冪等）；`drawIntro(g, it, now)`（分鏡與倒數；Task 4 擴充抵達段）；`updateIntroText(it)`（DOM 疊字）。

- [ ] **Step 1: 實作畫面**：把 `intro-preview.html` 的 `CT.A / CT.B / CT.C / CT.D`、`siren`、`LAYOUTS.b`、`drawPanel`（含彈出抖動、`alarmPhase` 的邊框白閃／紅黑交替與黃色速度線）、`drawCount` 搬進 `index.html`，只保留 B 版式；時間一律由 `INTRO` 與 Task 1 函式決定，不複製預覽頁的 `TL` 常數與 `t`。
- [ ] **Step 2: DOM 疊字**：對話框文字依 `introTyped(it, 5)` 逐字顯示並在尾端加 `▌`（`introCursor` 為 true 時）；「警報！」「出動！」依 `alarmPhase` 在紅（`#e2725b`）與黃（`#f0d37a`）間交替、`white` 階段隱藏、非 `dark`／`red` 階段放大 1.12 倍；`it >= INTRO.countStart` 時三者維持最終樣式不再閃。
- [ ] **Step 3: 音效**：新格彈出時短音（`tone` 400 Hz、`SFX.SOFT`）；每多一個字一聲輕點（1200 Hz、0.02 秒）；「警報！」彈出時兩聲 880 Hz 方波（沿用 `sfxWarn`）；倒數每個數字一聲（3、2 用 520 Hz，1 用 780 Hz）。同一個音效在 `it` 跨過其時間點的那一幀只播一次（記錄上一幀的 `it`）。靜音時全部不播。
- [ ] **Step 4: 略過鈕**：右下角 DOM 按鈕「略過 ▶▶」，尺寸至少 44×44 CSS px，只在 `screen === 'intro'` 顯示；`pointerdown` 呼叫 `skipIntro()` 並 `stopPropagation`，不讓事件落到 canvas。
- [ ] **Step 5: 時間推進與輸入保護**：`frame` 內 `screen === 'intro'` 時 `it += dt`（`dt` 已被 `MAX_DT` 夾住）；`pointerdown` 在 `screen !== 'play'` 時已會 return，確認回首頁與靜音鈕在序幕仍可用。`it >= INTRO.goEnd`（Task 4 才會到達）前，Task 3 先讓 `it` 超過 `countEnd` 時停在 `countEnd`，方便獨立驗證。
- [ ] **Step 6: 手動驗證**（用 `cd games && python3 -m http.server 8765`，開 `http://localhost:8765/fireCat/index.html`；Orca 內建瀏覽器不載入 `file://` 子腳本）
  - 按「遊玩」→ 四格依序彈出、沒有數字編號；對話框逐字出現；「警報！」「出動！」邊框與文字閃爍；2.4 秒後閃爍停止並開始倒數 3、2、1。
  - 序幕中拖曳或按住畫面不噴水；回首頁與靜音鈕有用；按「略過」後停在倒數結束的畫面。
  - 無 console 錯誤。
- [ ] **Step 7: 跑全部測試**
  Run: `for f in tests/*.test.js; do node $f || break; done`
  Expected: 8 個測試檔皆通過
- [ ] **Step 8: Commit**
  ```bash
  git add games/fireCat/index.html
  git commit -m "feat: 貓咪消防員漫畫分鏡、打字與閃爍效果、倒數與略過"
  ```

---

### Task 4: 抵達動畫、灰貓、GO！與開放操作

**Files:**
- Modify: `games/fireCat/index.html`（`<script id="main">`）

**Interfaces:**
- Consumes：Task 1 的 `truckX`、`crewWalk`、`preIgnite`、`introPhase`、`FC.TRUCK_X`；Task 2 的 `FA.catBackGray`。
- Produces：`GRAY = { x: 80, y: 121 }`；`beginPlay()`（`it >= INTRO.goEnd` 時呼叫一次：`screen = 'play'`、`ptr = null`、`st.t = 0`、`wasLow = false`）。

- [ ] **Step 1: 進入序幕時預先起火**：`startIntro()` 在 `createGame` 之後呼叫 `preIgnite(st, Math.random)`，並把產生的事件交給既有的 `onEvents`（讓起火音與市民彈出動畫維持一致，但序幕前段不播起火音：以 `it < INTRO.walkEnd` 時抑制該音效）。序幕期間不呼叫 `step`，所以火不會成長。
- [ ] **Step 2: 抵達段畫面**（以預覽頁 `drawArrival` 為準）：場景用正式 `drawScene`；水車位置用 `truckX(it)`，駛入時警示燈閃紅；`doors` 階段車門開、兩名消防員出現在車門；`walk` 階段依 `crewWalk(it)` 讓橘貓走到 `CAT`、灰貓走到 `GRAY`（行走時上下 1 格擺動）；水線從水車拉到消防栓，灰貓走到定位後水管接上；噴嘴水管接到橘貓手上。`walk` 結束時所有位置與正式遊戲場景完全一致。
- [ ] **Step 3: 正式場景加入灰貓**：`drawScene` 無論是否序幕，灰貓固定站在 `GRAY`；補水（`inputFrom(ptr).refill` 為 true）期間灰貓手臂與水管以每 0.1 秒一格上下 1 格抖動（「壓水」），沒補水時站姿固定。
- [ ] **Step 4: GO！**：`go` 階段顯示「GO！」DOM 疊字（沿用標題描邊風格）並播 GO 音（880 Hz）；`it >= INTRO.goEnd` 時呼叫 `beginPlay()`、隱藏略過鈕與 GO 字。`it` 的上限不再停在 `countEnd`（移除 Task 3 的暫時限制）。
- [ ] **Step 5: 重置與重播**：`startIntro()` 重置 `it`、音效記錄用的上一幀 `it`、GO 字與略過鈕狀態；結算面板的「再玩一次」與開始畫面的「遊玩」都走 `startIntro()`；`toStart()` 也把序幕相關 DOM 隱藏。
- [ ] **Step 6: 手動驗證**
  - 序幕從頭看完：消防車駛入 → 車門開 → 兩名消防員下車 → 橘貓到灌救位、灰貓到消防栓 → GO！→ 可操作；GO 前一刻與 GO 之後橘貓、灰貓、水車位置無跳動。
  - 開放操作時大樓已有一處著火；`st.t` 從 0 開始（通關時間從 GO 起算）；一個 `igniteEvery` 之後才起第二場火。
  - 按「略過」（分鏡中、倒數中、駛入中、走位中各試一次）都直接進到「GO！」前一刻畫面：消防員在位、火在燒，隨後 GO！→ 開放操作。
  - 序幕結束後按住消防栓：灰貓壓水抖動、水量上升；放開即停。
  - 玩到通關 → 「再玩一次」→ 再度播放序幕且狀態乾淨。
  - 無 console 錯誤。
- [ ] **Step 7: 跑全部測試**
  Run: `for f in tests/*.test.js; do node $f || break; done`
  Expected: 8 個測試檔皆通過
- [ ] **Step 8: Commit**
  ```bash
  git add games/fireCat/index.html
  git commit -m "feat: 貓咪消防員抵達火場動畫、灰貓補水演出與 GO！開局"
  ```

---

### Task 5: 收尾

**Files:**
- Delete: `games/fireCat/intro-preview.html`
- Modify: `docs/superpowers/specs/2026-12-29-fire-cat-intro-design.md`（狀態改為「已實作」，若實作調整了秒數或位置，同步更新表格）

- [ ] **Step 1: 刪除預覽頁並確認沒有其他檔案引用它**
  Run: `git rm -f games/fireCat/intro-preview.html 2>/dev/null || rm games/fireCat/intro-preview.html; grep -rn "intro-preview" --include=*.html --include=*.js --include=*.md . | grep -v node_modules`
  Expected: 沒有任何引用（設計文件裡的路徑說明改成「已刪除，美術見 `art.js` 與 `index.html`」）
- [ ] **Step 2: 跑全部測試**
  Run: `for f in tests/*.test.js; do node $f || break; done`
  Expected: 8 個測試檔皆通過
- [ ] **Step 3: 手機尺寸驗證**：用瀏覽器縮到 375×667 與 768×1024，序幕的分鏡、略過鈕、GO！都完整可見、略過鈕可按。
- [ ] **Step 4: Commit**
  ```bash
  git add games/fireCat docs/superpowers/specs/2026-12-29-fire-cat-intro-design.md
  git commit -m "feat: 移除序幕預覽頁並更新設計文件狀態"
  ```
