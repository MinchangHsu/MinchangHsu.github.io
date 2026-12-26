# 換裝遊戲 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `games/crossDressing/` 新增像素風換裝遊戲：18×24 像素小人、7 層圖層、8 方向、站／走／跑，整頁是試衣間。

**Architecture:** 三個檔案分責：`engine.js`（純函式：朝向、畫格、部位偏移、圖層疊合、輪廓、隨機搭配，可在 node 測）、`items.js`（款式資料，只有資料）、`index.html`（試衣間背景、衣櫃 UI、控制、動畫迴圈）。圖層由程式依「朝向＋動作＋畫格」參數把各部位小圖擺位後疊合；向左的方向由向右整張鏡射。重用 `games/shared/pixel.js`。

**Tech Stack:** 原生 HTML/CSS/JS（一般 script，非 module，`file://` 可開）、`shared/pixel.js`（`PX.G`、`PX.pickScale`、`PX.rng`、色票）、Web Audio、node（只跑 `tests/`）。

**Spec:** `docs/superpowers/specs/2026-12-26-cross-dressing-design.md`

## Global Constraints

- 靜態頁面，無建置、無後端、無外部圖檔／字型／網址。
- 只用 `pixel.js` 現有 16 色色票；無半透明、漸層、反鋸齒；像素以整數倍率最近鄰放大，倍率上限 5（沿用接球杯子）。
- 小人 18×24 格；疊圖層順序（下到上）固定：`skin, eyes, bottom, shoes, top, hair, acc`。
- 8 方向，左側方向由右側鏡射，只生成 5 個朝向：`S, SE, E, NE, N`。
- 動作畫格數固定：站立 2、走路 6、跑步 8；頭部起伏走路 1 格、跑步 2 格，直接算進各部位偏移，疊圖不再位移。
- 輪廓線：疊完後整個剪影往上下左右各偏 1 格塗 `K`，可開關。
- 範圍外（不得做）：視角切換、貓狗、隨機大廳、關卡計分、新色票。
- 試衣間背景在 `games/crossDressing/index.html` 本身；首頁 `games/index.html` 加一張卡片與圖示。
- 介面繁體中文；回首頁、靜音鈕同 fishing／catching；`prefers-reduced-motion` 時停用自動旋轉並停在站姿。
- 不得 push `prd`、`uat`、`master`；commit 步驟只在使用者核准本計畫後執行，每個 agent 只 `git add` 自己負責的檔案。

## Review Focus

- 所有可選層（`shoes`、`acc`、`top`、`bottom`、`hair`）皆選「無」時仍能完整渲染不報錯（Task 1、Task 3 測）。
- 向左轉從方向 0 到 7、向右轉從 7 到 0 要環繞，不得出現 `undefined` 方向（Task 1 測）。
- 面朝後方（`N`、`NE`）時不畫眼睛層，頭髮與配件蓋住頭部（Task 1 測）。
- 任一款式資料列長度不一致、用到色票外字母、或尺寸與 `PART_SIZE` 不符，要在測試就被抓到（Task 2 測）。
- 手機直式 320×568 與桌機橫式 1280×720 都看得到小人與衣櫃；視窗縮放後重算倍率（Task 3 瀏覽器驗證）。

## 檔案結構與任務分工

| 檔案 | 責任 | 任務 |
|---|---|---|
| `games/crossDressing/engine.js` | 純函式與常數（含最小款式集，見 Task 1） | Task 1 |
| `games/crossDressing/items.js` | 款式資料 `CD_ITEMS`（Task 1 先建每層 1–2 款的最小集） | Task 1 建立、Task 2 擴充 |
| `games/crossDressing/index.html` | 試衣間背景、衣櫃、控制、動畫 | Task 3 |
| `games/index.html` | 首頁加卡片與圖示 | Task 3 |
| `tests/crossdressing-engine.test.js` | 引擎測試 | Task 1 |
| `tests/crossdressing-items.test.js` | 款式資料驗證測試 | Task 2 |

**是否拆多個 agent：** Task 1 先單獨做（定義全部介面）。Task 1 完成後，**Task 2（`items.js`＋其測試）與 Task 3（`index.html`＋`games/index.html`）檔案互不重疊，可平行**，各用一個 agent。Task 4（整合驗證）在兩者完成後做。平行時兩者共用同一工作樹，只改自己的檔案。

---

### Task 1: 引擎與最小款式集

**Files:**
- Create: `games/crossDressing/engine.js`, `games/crossDressing/items.js`
- Test: `tests/crossdressing-engine.test.js`

**Interfaces:**
- Consumes: `PX.G.make/blit/flipX/rect/outline`、`PX.rng`（`games/shared/pixel.js`）。
- Produces（`engine.js` 以全域 `var CD = {...}` 匯出，另加 `if (typeof module !== 'undefined') module.exports = CD;`）：
  - `CD.DIR_COUNT = 8`；`CD.turn(dir, step) -> number`（環繞，step 為 ±1）。
  - `CD.dirView(dir) -> {face: 'S'|'SE'|'E'|'NE'|'N', flip: boolean}`；對應固定為（逆時針轉一圈）：0:S/false、1:SE/false、2:E/false、3:NE/false、4:N/false、5:NE/true（西北）、6:E/true（西）、7:SE/true（西南）。
  - `CD.MOTIONS = {stand:{frames:2, ms:500}, walk:{frames:6, ms:110}, run:{frames:8, ms:80}}`。
  - `CD.bob(motion, frame) -> 0|1|2`（`stand`≤1、`walk`≤1、`run`≤2；frame 以 `frames` 取模）。
  - `CD.PART_SIZE = {head:[10,9], torso:[8,7], arm:[3,7], leg:[3,6]}`（`[寬,高]`）。
  - `CD.PARTS = ['head','torso','armL','armR','legL','legR']`；款式資料中 `armL/armR` 用 `arm` 尺寸、`legL/legR` 用 `leg` 尺寸。
  - `CD.LAYERS = ['skin','eyes','bottom','shoes','top','hair','acc']`；`CD.layersFor(face) -> string[]`（`N`、`NE` 不含 `eyes`）。
  - `CD.partPose(part, face, motion, frame) -> {x:number, y:number}`：部位左上角在 18×24 內的位置，已含 bob 與手腳擺動。
  - `CD.compose(sel, items, dir, motion, frame, outline) -> Grid`：回傳 `PX.G` 格子；`outline=true` 時為 20×26（四周多 1 格），否則 18×24。
  - `CD.randomOutfit(rnd, items) -> sel`（`rnd` 為 `() => [0,1)`；同一個 `rnd` 序列結果相同）。
  - `sel` 型別：`{[layer]: {id: string|null, color: number}}`，缺的層視為 `{id:null,color:0}`。
- 款式資料格式（`items.js` 全域 `var CD_ITEMS = [...]`）：每筆 `{id, layer, name, palettes:[map,...], art:{[face]:{[part]:string[]}}}`。`art` 的列字串字母：`.` 透明，`1 2 3` 為角色字母，`palettes[i]` 把 `1 2 3` 映到色票字母；`skin` 層 `palettes` 為膚色組；`art` 缺的 face／part 表示該處不畫。`name` 為繁體中文。

- [ ] **Step 1: 寫失敗測試 `tests/crossdressing-engine.test.js`**。用 `vm` 依序載入 `pixel.js`、`engine.js`、`items.js` 到同一個 context（參考 `tests/catching-logic.test.js` 的 `node:assert` 風格）。斷言：
  - `turn(0,-1)===7`、`turn(7,1)===0`。
  - `dirView(5)` 等於 `{face:'NE',flip:true}`、`dirView(6)` 為 `{face:'E',flip:true}`、`dirView(2)` 為 `{face:'E',flip:false}`。
  - `MOTIONS.stand.frames===2`、`walk.frames===6`、`run.frames===8`；對三種動作所有 frame，`bob` 不超過 1／1／2 且為整數。
  - `layersFor('N')` 與 `layersFor('NE')` 不含 `'eyes'`；`layersFor('S')` 等於 `LAYERS`。
  - 對 8 方向 × 3 動作 × 全部 frame × 6 部位，`partPose` 回傳的矩形（含 `PART_SIZE`）完全落在 18×24 內。
  - 走路畫格 0 與畫格 3 的腿位置不同，且 `legL`、`legR` 在同一畫格 y／x 偏移方向相反。
  - `compose` 在 `sel` 全部 `id:null`（除 `skin`）時不拋錯且回傳尺寸 18×24（`outline=false`）／20×26（`true`）。
  - `compose(sel,items,6,'stand',0,false)` 等於 `PX.G.flipX(compose(sel,items,2,'stand',0,false))`（逐格 `deepStrictEqual` `p`）。
  - `compose(...,'N',...)` 與 `'S'` 對同一 `sel` 結果不同，且 `N` 時眼睛字母不出現（用只含眼睛的 `sel` 驗證）。
  - `randomOutfit` 用 `PX.rng(7)` 兩次結果 `deepStrictEqual`；每個 `id` 皆存在於 `items` 或為 `null`；`color` 在該款 `palettes` 範圍內。
- [ ] **Step 2: 跑測試確認失敗**：`node tests/crossdressing-engine.test.js`，預期失敗於找不到 `engine.js`。
- [ ] **Step 3: 實作 `engine.js` 上列所有介面**。部位疊放順序依朝向決定（`S`/`N` 先腿、身、手、頭；側面先遠側手腳）；只先畫右向與正／背面，左向用整張 `G.flipX`；輪廓用 `G.outlined(grid,'K')`。實作者自定 `partPose` 的錨點與擺動幅度，須通過上列範圍與反相測試。
- [ ] **Step 4: 建立最小 `items.js`**：每層至少 1 款，`hair`、`top`、`bottom`、`shoes`、`acc` 各 1 款，`skin` 與 `eyes` 各 1 款（皆含 5 個朝向的全部相關部位，可粗略但須符合 `PART_SIZE`），讓 Step 1 的測試與 Task 3 可跑。
- [ ] **Step 5: 跑測試確認通過**：`node tests/crossdressing-engine.test.js`，預期輸出無 assertion 錯誤、結束碼 0。
- [ ] **Step 6: Commit**：`git add games/crossDressing/engine.js games/crossDressing/items.js tests/crossdressing-engine.test.js && git commit -m "feat: 換裝遊戲引擎與最小款式集"`

---

### Task 2: 款式資料擴充（可與 Task 3 平行）

**Files:**
- Modify: `games/crossDressing/items.js`
- Test: `tests/crossdressing-items.test.js`

**Interfaces:**
- Consumes: Task 1 的 `CD.PART_SIZE`、`CD.PARTS`、`CD.LAYERS`、款式資料格式、`PX.PAL`。
- Produces: `CD_ITEMS` 擴充為：`skin` 4 款色（以 `palettes` 區分，算 1 款 4 色即可）、`eyes` 3 款、`hair` 5 款、`top` 5 款、`bottom` 4 款、`shoes` 3 款、`acc` 4 款（含帽子、眼鏡、背包等），每款至少 6 色 `palettes`（`skin` 至少 4 色）。款式 `id` 全域唯一、命名 `<layer>-<序號>`。`id` 與名稱在 Task 1 已建的款式保持不變。

- [ ] **Step 1: 寫失敗測試 `tests/crossdressing-items.test.js`**。載入 `pixel.js`、`engine.js`、`items.js`。斷言：
  - 每層款式數量達上列下限，`id` 全域唯一。
  - 每款每個 `art[face][part]`：列數與列長等於 `PART_SIZE`（`armL/armR` 用 `arm`、`legL/legR` 用 `leg`）；只含字母 `. 1 2 3`；`part` 在 `CD.PARTS` 內、`face` 在 `S SE E NE N` 內。
  - 每個 `palettes[i]` 的值皆為 `PX.PAL` 的鍵；`palettes` 數量達下限。
  - 每款每個 face 至少有一個 part 有圖。
  - 對每款、每個 `palettes` 索引、8 方向，`CD.compose` 單獨穿這一款都不拋錯。
- [ ] **Step 2: 跑測試確認失敗**：`node tests/crossdressing-items.test.js`，預期失敗於款式數量不足。
- [ ] **Step 3: 在 `items.js` 新增款式資料**，只有資料不寫邏輯。配件中的帽子要蓋住 `hair`（`acc` 疊在 `hair` 之上，帽簷部位大小須在 `head` 的 10×9 內）。先用 `node` 腳本把每款依 5 個朝向用 `G.toRGBA` 或文字輸出目視檢查輪廓合理。
- [ ] **Step 4: 跑測試確認通過**：`node tests/crossdressing-items.test.js && node tests/crossdressing-engine.test.js`，預期結束碼 0。
- [ ] **Step 5: Commit**：`git add games/crossDressing/items.js tests/crossdressing-items.test.js && git commit -m "feat: 換裝遊戲款式資料擴充"`

---

### Task 3: 試衣間頁面與首頁卡片（可與 Task 2 平行）

**Files:**
- Create: `games/crossDressing/index.html`
- Modify: `games/index.html`（`ICONS` 加 `crossDressing`、卡片區加 `<a class="card" href="crossDressing/index.html">`，標題「換裝遊戲」加注音 ruby，照其他卡片寫法）

**Interfaces:**
- Consumes: Task 1 的全部 `CD.*`、`CD_ITEMS`；`PX.G.paint/panel/button/iconHome/iconSpeaker/text`、`PX.pickScale`。靜音偏好 localStorage 鍵與音效寫法請照 `games/catching/index.html` 既有做法。
- Produces: 頁面行為（無被引用的 API）：
  - 試衣間背景：簾幕、鏡子、木地板、中間小台，皆用 `PX.G` 畫在 canvas、只用現有色票。
  - 小人置於台上，`requestAnimationFrame` 依 `CD.MOTIONS[motion].ms`（慢動作開啟時 ×3）推進畫格，用 `CD.compose` 重畫；`outline` 開關決定第六個參數。
  - 控制：◀ ▶ 轉向（`CD.turn`）與鍵盤 ← →；動作鈕「站／走／跑」；開關「輪廓線」「慢動作」「自動旋轉」（每 600ms 轉一步）；「隨機」鈕（`CD.randomOutfit(Math.random, CD_ITEMS)`）。
  - 衣櫃：分頁「髮、臉、上衣、下身、鞋、配件」（`臉` 對應 `eyes`，`skin` 以膚色調色列放在「臉」頁）；每頁款式格（含「無」，`skin`、`eyes` 除外）與該款調色列；點選即時更新小人。
  - `prefers-reduced-motion`：不自動旋轉、動作固定為站。
  - 直式與橫式版面都要看得到小人與衣櫃；`resize` 時重算 `PX.pickScale`（倍率上限 5）並重畫背景。

- [ ] **Step 1: 建立 `index.html` 骨架與試衣間背景**，引入 `../shared/pixel.js`、`engine.js`、`items.js`，小人以預設搭配顯示於台上。瀏覽器開啟確認背景與小人出現、無 console 錯誤。
- [ ] **Step 2: 加入轉向、動作、三個開關、動畫迴圈**。瀏覽器確認：8 方向環繞；站／走／跑畫格推進；左向為右向鏡射；輪廓線開關有效；慢動作變慢；自動旋轉有效。
- [ ] **Step 3: 加入衣櫃與隨機鈕**。瀏覽器確認：每頁選款與換色即時生效；選「無」不報錯（含所有可選層同時為無）；連點隨機 50 下不拋錯。
- [ ] **Step 4: 加入回首頁、靜音鈕、`prefers-reduced-motion`**。確認：靜音狀態重新整理仍保留（沿用既有鍵）；用瀏覽器開發者工具模擬 reduced motion 時不自動旋轉。
- [ ] **Step 5: 修改 `games/index.html`**：新增 `crossDressing` 圖示與卡片。瀏覽器確認首頁出現三張卡、點擊能進入。
- [ ] **Step 6: 版面驗證**：視窗 320×568 與 1280×720 各截圖確認小人與衣櫃都在畫面內、按鈕不重疊；拖動視窗大小後倍率重算。
- [ ] **Step 7: Commit**：`git add games/crossDressing/index.html games/index.html && git commit -m "feat: 換裝遊戲試衣間頁面與首頁卡片"`

---

### Task 4: 整合驗證

**Files:** 無新增（只修整合問題）。

- [ ] **Step 1: 跑全部測試**：`node tests/crossdressing-engine.test.js && node tests/crossdressing-items.test.js && node tests/catching-logic.test.js`，預期結束碼 0。
- [ ] **Step 2: 瀏覽器走一遍**：每層每款各換一次、8 方向 × 3 動作各看一次，確認帽子蓋髮、背面無眼睛、輪廓線貼合、無破圖。
- [ ] **Step 3: 針對上述 Review Focus 五項逐一確認**，有問題就修並補測。
- [ ] **Step 4: 檢查 `git status` 與 `git diff --stat main...HEAD`**，確認只動到本計畫列出的檔案。
