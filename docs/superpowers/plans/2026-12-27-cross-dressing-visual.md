# 換裝遊戲視覺改版 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `games/crossDressing/` 的畫面改到接近參考頁「迷你更衣室」：專用擴充色票、大鏡框場景、縮圖卡片衣櫃、圖層面板、房間傢俱，並重畫帶陰影與表情的小人與款式。

**Architecture:** 新增 `palette.js`（`CD_PAL` 色票與色階分組、換裝專用繪製函式）、`scene.js`（純美術函式，回傳 `PX.G` 格子：背景、面板、按鈕、圖示、場景、傢俱）；`items.js` 重畫（角色字母擴充為 `1`–`5`，加陰影）；`index.html` 依新版面重寫。引擎玩法規則不變。共用的 `shared/pixel.js` 與其他遊戲完全不改。

**Tech Stack:** 原生 HTML/CSS/JS（一般 script，`file://` 可開）、`shared/pixel.js` 的 `PX.G` 格子工具（只讀，不改）、node（只跑 `tests/`）。

**Spec:** `docs/superpowers/specs/2026-12-26-cross-dressing-visual-redesign.md`（追加於 `2026-12-26-cross-dressing-design.md`）。

## Global Constraints

- 換裝遊戲用自己的擴充色票 `CD_PAL`（約 48–60 色，單字元鍵，薰衣草紫＋奶油色基調）；**不得修改** `games/shared/pixel.js`、`games/fishing/`、`games/catching/`；`games/index.html` 只保留既有的換裝卡片，不再動。
- 無半透明、漸層、反鋸齒；像素以整數倍率最近鄰放大。
- 小人 18×24 格不變；8 方向、站／走／跑、畫格 2／6／8、圖層順序 `skin, eyes, bottom, shoes, top, hair, acc`、輪廓線等引擎規則不變。
- 倍率：舞台內小人用獨立整數倍率，**上限 8**；其餘介面倍率上限 5（`PX.pickScale` 後把根 `--s` 設為封頂值）。
- 無外部圖檔／字型／網址；中文用系統字型；一般 script、`file://` 可開。
- 範圍外：視角切換、貓狗、隨機大廳、金幣、頁面切換列、資訊鈕、關卡計分。
- `tests/crossdressing-engine.test.js`、`tests/crossdressing-items.test.js`、`tests/catching-logic.test.js` 全程須通過。
- 手機直式 320×568 與桌機 1280×720 都要排得下。
- 不得 push `prd`、`uat`、`master`；commit 步驟只在使用者核准後執行（本次已核准執行），每個 agent 只 `git add` 自己負責的檔案，commit 訊息結尾加 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`。

## Review Focus

- 所有格子（款式、場景、傢俱、圖示）用到的字母都必須存在於 `CD_PAL`，否則畫出 `undefined` 色（Task 1、2、3 測）。
- 某層選「無」時衣櫃縮圖與圖層面板縮圖不拋錯、顯示空白格（Task 4 瀏覽器驗證）。
- 其他遊戲未受影響：`git diff --stat 3e1ef89..HEAD -- games/shared games/fishing games/catching` 必須為空（Task 5）。
- 視窗縮放與 320×568 直式：面板不重疊、小人與衣櫃都看得到；縮圖快取不會隨縮放無限增長（Task 4 驗證）。
- 款式陰影與表情在 8 個方向（尤其背面 N／NE）不出現正面特徵、不漏出雜點（Task 2 測＋視覺檢查）。

## 檔案結構與任務分工

| 檔案 | 責任 | 任務 |
|---|---|---|
| `games/crossDressing/palette.js` | `CD_PAL`、`CD_TONES`、`CD.paint`／`CD.toCanvas` | Task 1 |
| `games/crossDressing/items.js` | 重畫款式（角色字母 `1`–`5`） | Task 2 |
| `games/crossDressing/scene.js` | 純美術函式 `CD_ART`（背景、面板、按鈕、圖示、場景、傢俱） | Task 3 |
| `games/crossDressing/index.html` | 新版面與行為 | Task 4 |
| `tests/crossdressing-palette.test.js` | 色票與繪製測試 | Task 1 |
| `tests/crossdressing-items.test.js` | 改驗證 `CD_PAL`、字母 `.12345` | Task 1 起、Task 2 擴充 |
| `tests/crossdressing-art.test.js` | `CD_ART` 格子驗證 | Task 3 |

任務依序做（Task 1 → 2 → 3 → 4 → 5），不平行：後一任務依賴前一任務的介面。

---

### Task 1: 專用色票與繪製

**Files:**
- Create: `games/crossDressing/palette.js`
- Test: `tests/crossdressing-palette.test.js`
- Modify: `tests/crossdressing-items.test.js`（改驗證 `CD_PAL`，載入 `palette.js`）、`tests/crossdressing-engine.test.js`（只在載入檔案清單加 `palette.js`，若需要）

**Interfaces:**
- Consumes: `PX.G`（格子結構 `{w,h,p}`）。
- Produces（`palette.js` 全域，並 `if (typeof module !== 'undefined')` 匯出）：
  - `var CD_PAL = {[key: string]: '#rrggbb'}`：鍵皆為單一字元；**必含**原 16 個鍵（`K W R O Y G D A C B P V T S E M`，色值可改成新基調，使既有款式不改字母也能顯示）；總數 48–60；含至少 4 種膚色色階、4 種髮色色階、薰衣草紫與奶油色基調各至少 3 階。
  - `var CD_TONES = {skin:[...], hair:[...], cloth:[...]}`：每項 `{name: string, keys: [亮, 中, 暗]}`（三個 `CD_PAL` 鍵，名稱為繁體中文，例如「桃膚」）；`skin`、`hair` 各至少 4 項，`cloth` 至少 8 項。
  - `CD.paint(cv: HTMLCanvasElement, g: Grid) -> HTMLCanvasElement`：與 `PX.G.paint` 同行為（設寬高、關平滑、逐列合併相同色畫 `fillRect`、加 `class="px"` 與 `--w`／`--h`），但色值查 `CD_PAL`；未知字母丟 `Error('unknown color: <c>')`。因 `CD` 由 `engine.js` 定義，`palette.js` 必須在 `engine.js` **之後**載入並以 `CD.paint = …`、`CD.toCanvas = …` 掛上。
  - `CD.toCanvas(g: Grid) -> HTMLCanvasElement`。
  - `CD.cssVars()`：把 `CD_PAL` 每色寫成根元素 CSS 變數 `--cd-<key>`（CSS 變數名大小寫有區分，直接用原字元；鍵若為數字或符號則僅允許英數字元，色票鍵一律用英文字母與數字）。

- [ ] **Step 1: 寫失敗測試 `tests/crossdressing-palette.test.js`**（`vm` 載入 `pixel.js`、`engine.js`、`palette.js`）。斷言：`Object.keys(CD_PAL).length` 在 48–60；每個鍵長度 1、值符合 `/^#[0-9a-f]{6}$/`；含原 16 個鍵；`CD_TONES.skin.length>=4`、`hair>=4`、`cloth>=8`；每個 `keys` 長度 3 且全在 `CD_PAL`；`name` 非空；`CD.paint` 以假 canvas（記錄 `fillRect` 呼叫的簡易物件，`getContext` 回傳之）畫 2×1 格 `['AB']` 會依序呼叫 `fillStyle` 為 `CD_PAL.A`、`CD_PAL.B`；未知字母拋 `unknown color`。
- [ ] **Step 2: 跑測試確認失敗**：`node tests/crossdressing-palette.test.js`，預期失敗於找不到 `palette.js`。
- [ ] **Step 3: 實作 `palette.js`**，色值自訂：基調薰衣草紫（背景、標題牌）＋奶油（面板）＋木色（鏡框、地板）；每色階明度由亮到暗遞減。原 16 鍵保留字母語意（`K` 仍為最深的輪廓色，`W` 為近白，`S`、`E` 為淺膚與暗膚）。
- [ ] **Step 4: 改 `tests/crossdressing-items.test.js`**：載入 `palette.js`；「palette 值為 PAL 鍵」改驗證 `CD_PAL`。其餘不動。
- [ ] **Step 5: 跑全部換裝測試確認通過**：`node tests/crossdressing-palette.test.js && node tests/crossdressing-items.test.js && node tests/crossdressing-engine.test.js`，預期結束碼 0。
- [ ] **Step 6: Commit**：`git add games/crossDressing/palette.js tests/crossdressing-palette.test.js tests/crossdressing-items.test.js tests/crossdressing-engine.test.js && git commit`（訊息：`feat: 換裝遊戲專用擴充色票與繪製`）。

---

### Task 2: 小人與款式重畫

**Files:**
- Modify: `games/crossDressing/items.js`
- Modify: `tests/crossdressing-items.test.js`（允許字母改為 `.12345`；新增陰影／表情／背面斷言）

**Interfaces:**
- Consumes: Task 1 的 `CD_PAL`、`CD_TONES`；引擎格式不變（`compose`、`PART_SIZE`、5 個朝向）。
- Produces：`CD_ITEMS` 仍為同格式，但角色字母擴為 `1`（主色）`2`（暗部）`3`（輪廓／深點綴）`4`（亮部）`5`（點綴色）；`palettes[i]` 映到 `CD_PAL` 鍵（可用 `CD_TONES` 的色階）。款式 `id`、`layer`、`name` **全部保持不變**（含 Task 之前的 25 款），可新增款式。`skin` 款的 `palettes` 至少 5 組，取自 `CD_TONES.skin`；其中臉部嘴、腮紅用 `3`、`5` 角色字母畫在 `skin` 的 `head` 部位；`eyes` 款式需帶高光（`4`）。每款每色 `palettes` 至少 6 組（`skin` 5）。

- [ ] **Step 1: 改測試（失敗）**：`tests/crossdressing-items.test.js` 允許字母改為 `.12345`；新增斷言：① `skin` 每組 palette 有 key `1 2 3 4 5` 且值在 `CD_PAL`；② 每款 palette 對其 art 實際用到的角色字母都有對應；③ 正面 `S` 的 `skin.head` 含嘴與腮紅字母（`3` 與 `5` 各至少 1 格）；④ 背面 `N`、`NE` 的 `skin.head` 不含 `3`、`5`（無五官）；⑤ 每款在 8 方向 × 全部 palette 疊在預設身體上 `compose` 不拋錯，且輸出格內不出現 `1`–`5` 殘留（所有格子字母皆在 `CD_PAL`）。
- [ ] **Step 2: 跑測試確認失敗**：`node tests/crossdressing-items.test.js`，預期失敗於 ③ 或 palette 數量。
- [ ] **Step 3: 重畫 `items.js`**：每款用 `1`–`5` 加上亮暗部與表情；修正第一版頭部左上的白色斜線雜點（原因：`acc_headband` 或髮型部位在某朝向出現孤立亮格）；各髮型輪廓清楚、各衣服能一眼區分。
- [ ] **Step 4: 目視檢查**：用 node 腳本把 `CD.compose` 輸出以 `CD_PAL` 色值轉成 PNG 或彩色文字，檢查 S、E、N 三個朝向的預設搭配與每款各一張，確認無雜點、背面無五官。把檢查結論寫進報告。
- [ ] **Step 5: 跑測試確認通過**：`node tests/crossdressing-items.test.js && node tests/crossdressing-engine.test.js && node tests/crossdressing-palette.test.js`，預期結束碼 0。
- [ ] **Step 6: Commit**：`git add games/crossDressing/items.js tests/crossdressing-items.test.js && git commit`（訊息：`feat: 換裝遊戲小人與款式重畫（陰影與表情）`）。

---

### Task 3: 場景與介面美術（純函式）

**Files:**
- Create: `games/crossDressing/scene.js`
- Test: `tests/crossdressing-art.test.js`

**Interfaces:**
- Consumes: `PX.G.make/rect/set/blit/rows/text/textGrid`、`CD_PAL`。
- Produces（`scene.js` 全域 `var CD_ART = {...}`，並 node 匯出；每個函式回傳 `PX.G` 格子，所有字母皆在 `CD_PAL`，尺寸寫在檔頭註解並由測試鎖定）：
  - `CD_ART.bgTile() -> Grid`：16×16 薰衣草紫底，含小十字星點，可平鋪。
  - `CD_ART.panel(w:number, h:number, kind:'cream'|'plate'|'frame') -> Grid`：圓角缺角像素面板，`cream`＝奶油底深色邊（面板）、`plate`＝紫褐色標題牌、`frame`＝金黃鏡框（中間透明，可疊場景）；各帶 1 格深色立體底。
  - `CD_ART.button(w:number, h:number, state:'normal'|'on'|'down') -> Grid`：立體像素按鈕（`on`＝黃色高亮）。
  - `CD_ART.icon(name) -> Grid`，10×10，`name ∈ {'skin','eyes','top','bottom','shoes','hair','acc','home','sound','mute','left','right','motion','dice','rotate','outline','slow','check'}`。
  - `CD_ART.scene(w:number, h:number) -> Grid`：鏡框內房間場景——牆（壁紙花紋）、兩側簾幕、窗景、木地板、中央小台；小人站立基準線以 `CD_ART.sceneFloorY(h) -> number`（小台上緣 y）給出。
  - `CD_ART.shelf(w:number) -> Grid`：木架，上有窗戶、吊燈、植物、小貓、書。
  - `CD_ART.furniture() -> Grid`：一排傢俱（矮凳＋盆栽、行李箱、衣架掛衣服、立鏡）與地板線；寬高固定且寫在檔頭註解。
  - `CD_ART.tag(w:number) -> Grid`：方向標籤底（紫褐色小牌）。

- [ ] **Step 1: 寫失敗測試 `tests/crossdressing-art.test.js`**（`vm` 載入 `pixel.js`、`engine.js`、`palette.js`、`scene.js`）。斷言：`bgTile()` 為 16×16；`panel(40,24,k)` 對三種 `kind` 尺寸為 40×24，且 `frame` 中心格為 `.`；`button(30,14,s)` 三種 state 尺寸正確且 `on` 與 `normal` 不同；`icon(n)` 對全部 18 個名稱皆為 10×10 且不拋錯；`scene(60,44)` 尺寸 60×44，`sceneFloorY(44)` 為 0…43 的整數；`shelf(80)` 寬 80；`furniture()` 尺寸等於檔頭註解宣告值（測試硬編碼該值）；上述所有函式的輸出格，每個非 `.` 字母皆在 `CD_PAL`（遍歷全部）。
- [ ] **Step 2: 跑測試確認失敗**：`node tests/crossdressing-art.test.js`，預期失敗於找不到 `scene.js`。
- [ ] **Step 3: 實作 `scene.js`**，風格對照參考頁（薰衣草紫、奶油、木色、金黃鏡框、柔和小物），不新增色票（缺色在 Task 1 的 `palette.js` 補，見 Step 4）。
- [ ] **Step 4: 若缺色：** 只允許在 `palette.js` **追加**新鍵（不改既有鍵、總數仍在 48–60），並確認 `tests/crossdressing-palette.test.js` 仍通過；於報告說明追加了什麼。
- [ ] **Step 5: 輸出預覽**：用 node 腳本把 `scene(60,44)`、`furniture()`、`shelf(80)`、各 `icon` 轉成 PNG 檔（放在暫存資料夾，不入庫），目視檢查；結論寫進報告。
- [ ] **Step 6: 跑全部換裝測試**：`for t in tests/crossdressing-*.test.js; do node $t || exit 1; done`，預期結束碼 0。
- [ ] **Step 7: Commit**：`git add games/crossDressing/scene.js games/crossDressing/palette.js tests/crossdressing-art.test.js && git commit`（訊息：`feat: 換裝遊戲場景與介面像素美術`）。

---

### Task 4: 頁面改版

**Files:**
- Modify（整個重寫）: `games/crossDressing/index.html`

**Interfaces:**
- Consumes: Task 1–3 的 `CD_PAL`、`CD_TONES`、`CD.paint/toCanvas/cssVars`、`CD_ART.*`、引擎 `CD.compose/turn/dirView/MOTIONS/randomOutfit/layersFor/LAYERS`、`CD_ITEMS`。載入順序：`../shared/pixel.js`、`engine.js`、`palette.js`、`items.js`、`scene.js`。靜音沿用既有 localStorage 鍵 `crossDressingMuted`。
- Produces：頁面行為（無被引用的 API）：
  - 頁面背景：`CD_ART.bgTile()` 平鋪。
  - 標題牌「換裝遊戲」（`CD_ART.panel(..,'plate')` 上疊 HTML 文字）＋英文小字 `DRESSING ROOM`；旁邊 `CD_ART.shelf`。
  - 「試穿鏡」面板：鏡框 `panel(..,'frame')` 疊 `scene(..)`，小人以獨立整數倍率（**上限 8**）畫在 `sceneFloorY` 上；左右轉向箭頭鈕；框下方方向標籤（文字：正面、右前、右側、右後、背面、左後、左側、左前，對應方向 0–7）。
  - 控制列：「動作」（站／走／跑）與「其他」（隨機、自動轉、輪廓線、慢動作），選中為 `on` 狀態；行為與第一版相同（`CD.turn`、自動旋轉 600ms、慢動作 ×3、`CD.randomOutfit(Math.random, CD_ITEMS)`、reduced-motion 停用自動旋轉與走跑）。
  - 「衣櫃」面板：頁籤（膚色、眼睛、上衣、下身、鞋、頭髮、配件，含 `CD_ART.icon`）；款式為縮圖卡片（`CD.compose` 以目前搭配但只替換該層、朝 `S`、站姿畫格 0、不加輪廓，裁到內容範圍後放大顯示），選中為黃底加 `check` 圖示，「無」卡顯示空白格與文字；下方一行「顏色：<名稱>」與色票列（`CD_TONES` 或款式 `palettes` 對應的中間色階）。縮圖以 `id|color|layer` 為鍵快取，視窗縮放不重建。
  - 「圖層」面板：由下往上顯示 7 層各自單獨 `compose` 的縮圖，之間用「＋」，下方標層名（膚色、眼睛、下身、鞋、上衣、頭髮、配件；選「無」顯示空白格）。
  - 房間擺設帶：`CD_ART.furniture()` 放在衣櫃面板下方，底部是地板線。
  - 頁尾說明列：「← → 轉動角色」「隨機」等簡短提示（純文字加小圖示）。
  - 回首頁、靜音鈕：用新風格 `button` 與 `icon`；鍵盤可操作（`click`）、修飾鍵不攔截方向鍵、`aria-label` 為繁體中文。
  - 版面：桌機橫式左右兩欄；窄螢幕（寬 < 約 720）改上下排；`resize` 時重算倍率（介面上限 5、舞台上限 8）並重畫背景與靜態美術。

- [ ] **Step 1: 骨架與背景**：載入全部腳本、鋪背景、標題牌、木架、`CD.cssVars()`。瀏覽器（本機 http server）開啟確認無 console 錯誤、版面出現。
- [ ] **Step 2: 試穿鏡面板與小人**：鏡框＋場景＋小人、轉向鈕與方向標籤、動作與其他控制列、動畫迴圈（沿用第一版邏輯：單一 rAF、依 `CD.MOTIONS[m].ms`）。確認 8 方向、站／走／跑、四個開關。
- [ ] **Step 3: 衣櫃縮圖卡片與色票列**：頁籤、縮圖、勾勾、顏色名稱與色票；選「無」、全部可選層同時為無、連點隨機 50 次不拋錯。
- [ ] **Step 4: 圖層面板、房間擺設、頁尾列、回首頁與靜音鈕**。
- [ ] **Step 5: 版面驗證**：視窗 1280×720、1920×1000、320×568、640×360 各截圖，確認面板不重疊、小人與衣櫃可見、根 `--s` ≤ 5、舞台倍率 ≤ 8、縮放後縮圖不重建（以 console 計數驗證）。
- [ ] **Step 6: 與參考頁比較**：以相同視窗寬度分別截圖參考頁與本頁，列出剩餘落差（寫進報告，不要求完全一致）。
- [ ] **Step 7: Commit**：`git add games/crossDressing/index.html && git commit`（訊息：`feat: 換裝遊戲畫面改版（場景、縮圖衣櫃、圖層面板）`）。

---

### Task 5: 整合驗證

**Files:** 無新增（只修整合問題）。

- [ ] **Step 1: 跑全部測試**：`for t in tests/*.test.js; do node $t || exit 1; done`，預期結束碼 0。
- [ ] **Step 2: 確認未動其他遊戲**：`git diff --stat 3e1ef89..HEAD -- games/shared games/fishing games/catching` 輸出為空；`games/index.html` 相對 `main` 只多換裝遊戲的卡片與圖示。
- [ ] **Step 3: 瀏覽器走一遍**：每層每款各選一次、8 方向 × 3 動作各看一次，確認縮圖與實際小人一致、無雜點、背面無五官。
- [ ] **Step 4: 針對上述 Review Focus 五項逐一確認**，有問題就修並補測。
