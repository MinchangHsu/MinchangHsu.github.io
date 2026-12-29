# 貓咪消防員 水槍調整 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 水柱縮為 30 格；用大水槍圖案（B 消防噴嘴型）取代黃圈；水線永遠接在水槍底部接口。

**Architecture:** 邏輯常數與抓取圓心改變（純函式、可測）；`art.js` 新增 `FA.nozzle(kind)`（A／B／C 三款，回傳圖案與接口座標）；畫面層用 B 畫水槍與水線。

**Tech Stack:** 原生 JS（ES5 風格）、`shared/pixel.js`、node `assert` 測試。

**Spec:** `docs/superpowers/specs/2026-12-29-fire-cat-nozzle-tune-design.md`

## Global Constraints

- 常數：`FC.REACH = 30`、`FC.NOZ_Y = [44, 132]`、`FC.NOZZLE = { x: 64, y: 112 }`（基準＝槍口）、`FC.GRAB_DY = 8`、`FC.GRAB_R = 9`；`NOZ_X` 不變。
- 座標一律整數；只用 16 色；不改抓取流程、補水、火勢、救援、難度、序幕、樓頂貓咪。
- 三款水槍圖案都保留在 `art.js`；遊戲目前只用 `'b'`。圖案以 `games/fireCat/nozzle-preview.html` 的 `GUNS`（含 `ax`、`ay` 接口座標）為準，逐格搬進 `art.js`。
- 提交訊息繁體中文 `feat:`／`fix:`，結尾 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`；`git add` 只加指定檔；不 push、不 merge，除非使用者要求。

## Review Focus

- 四排窗在新範圍下都打得到：槍口 y 取 44 與 132 時，落點分別是 14 與 102，各涵蓋最上與最下排窗中心。
- 抓取圓心在水槍圖案中心：按槍口上方空白處不抓，按圖案身上抓得到；按在貓頭、貓身下方、消防栓不抓（消防栓＝補水）。
- 水線接口在拖動、回彈途中、序幕走位時都貼著水槍底部，不斷線、不飄在槍旁；整數座標。
- 待命時水槍晃動 1 格不影響抓取判定（判定用待命基準，不用晃動後的位置）。
- 水槍擋到消防栓或灰貓時，按消防栓仍是補水。

---

### Task 1: 常數、抓取圓心與水槍圖案

**Files:**
- Modify: `games/fireCat/index.html`（`<script id="logic">`：`FC`、`makePointer`）
- Modify: `games/fireCat/art.js`
- Modify: `tests/firecat-logic.test.js`、`tests/firecat-art.test.js`

**Interfaces:**
- Produces：`FC.REACH = 30`、`FC.NOZ_Y = [44, 132]`、`FC.NOZZLE = {64, 112}`、`FC.GRAB_DY = 8`、`FC.GRAB_R = 9`。
  - `makePointer(p, noz)`：抓取距離改為「`p` 到 `(noz.x, noz.y + FC.GRAB_DY)`」；其餘（`dx`、`dy` 仍是 `noz - p`、消防栓優先）不變。
  - `FA.nozzle(kind): { g: grid, ax: number, ay: number }`，`kind ∈ 'a' | 'b' | 'c'`；`g` 為含外框的圖案，`(ax, ay)` 為接口在 `g` 內的座標。

- [ ] **Step 1: 寫失敗測試**
  - 邏輯：`FC.REACH === 30`；`inputFrom` 的落點用新 `REACH`（沿用現有測試，數值由 `FC.REACH` 取得）；槍口 y 取 `FC.NOZ_Y[0]`、`FC.NOZ_Y[1]` 時落點 y 分別是 `14`、`102`，且 `windowIndexAt(82, 14 + 10) >= 0` 與 `windowIndexAt(82, 94) >= 0`（最上、最下排可及）。
  - 抓取：`makePointer({x:64, y:112 + 8}, FC.NOZZLE).mode === 'spray'`（圓心）；`{x:64, y:112 - 5}`（槍口上方）回 `null`；`{x:64, y:112 + 8 + 9}` 回 `spray`、`+ 9.5` 回 `null`；`{x:58, y:135}`（貓身下方）回 `null`；消防栓 `{x:100, y:130}` 仍 `refill`。
  - 美術：`FA.nozzle('a' | 'b' | 'c')` 的 `g` 只用色票內字母；`(ax, ay)` 在 `g` 範圍內且該格非透明（`'.'` 以外）；`b` 的 `g` 寬 14、高 17；三款互不相同。

- [ ] **Step 2: 跑測試確認失敗**
  Run: `node tests/firecat-logic.test.js; node tests/firecat-art.test.js`
  Expected: FAIL（常數不符、`FA.nozzle is not a function`）

- [ ] **Step 3: 實作**：改 `FC` 常數與 `makePointer`；`art.js` 新增 `nozzle(kind)`，三款圖案與接口座標取自預覽頁 `GUNS`（`ax`／`ay` 以含外框座標為準，必要時以測試的「非透明」條件校正）。

- [ ] **Step 4: 跑測試確認通過**
  Run: `for f in tests/*.test.js; do node $f || break; done`
  Expected: 8 個測試檔皆通過

- [ ] **Step 5: Commit**
  ```bash
  git add games/fireCat/index.html games/fireCat/art.js tests/firecat-logic.test.js tests/firecat-art.test.js
  git commit -m "feat: 水柱縮為 30 格、新增三款水槍圖案、抓取圓心改為水槍中心"
  ```

---

### Task 2: 畫面（水槍、水線、待命提示）

**Files:**
- Modify: `games/fireCat/index.html`（`<script id="main">`）
- Delete: `games/fireCat/nozzle-preview.html`（未追蹤，直接 `rm`）

**Interfaces:**
- Consumes：Task 1 的 `FA.nozzle('b')`、新常數與 `makePointer`。

- [ ] **Step 1: 畫水槍與水線**：`drawScene` 中移除舊的小方塊水槍與「離開待命位置才畫的第二段水管」；改為：以 `nozzlePos`（槍口，加序幕走位位移 `dx, dy`，皆整數）為基準，把 `FA.nozzle('b').g` 畫在 `(槍口.x - floor(w/2), 槍口.y)`；水線從貓手 `(cr.ox + 2, cr.oy + 9)` 拉到 `(gx + ax, gy + ay)`，`sag` 下垂約 4。待命、拖動、回彈、序幕都畫；水槍畫在貓上面。
- [ ] **Step 2: 水柱起點**：`drawSpray` 水柱與水花起點改為槍口（`nozzlePos`），長度 `FC.REACH`；不畫舊的準星。
- [ ] **Step 3: 待命提示**：移除 `drawGrabHint` 與其呼叫；待命時（`nozzlePos` 在 `FC.NOZZLE` 且未抓住）水槍繪製 y 加 `Math.floor(T * 3) % 2` 的晃動，抓取判定不受影響。
- [ ] **Step 4: 手動驗證**（`cd games && python3 -m http.server 8765`，`http://localhost:8765/fireCat/index.html`；可用 `orca browser eval` 對 `#cv` 派發 PointerEvent；結束 `pkill -f "http.server 8765"`）
  - 待命：大水槍在貓肩上輕晃，水線連到貓手；按水槍身上可抓、按貓身下方不抓。
  - 抓住拖動：水線一直連在水槍底部；水柱約 30 格，把水槍移到各排窗下方都打得到；放手後水槍飛回、水線跟著收回、無斷線。
  - 序幕走位時水槍跟橘貓一起移動；補水、通關不受影響；無 console 錯誤。
- [ ] **Step 5: 跑全部測試、刪預覽頁**
  Run: `rm games/fireCat/nozzle-preview.html; for f in tests/*.test.js; do node $f || break; done`
  Expected: 8 個測試檔皆通過
- [ ] **Step 6: Commit**
  ```bash
  git add games/fireCat/index.html
  git commit -m "feat: 水槍改用消防噴嘴圖案、水線接在水槍上、移除黃圈"
  ```
