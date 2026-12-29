# 貓咪消防員 拖動水槍 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 玩家必須抓住貓手上的水槍頭拖動才能噴水；水柱從槍頭垂直往上，落點在槍頭正上方；放手後水槍飛回貓手。

**Architecture:** 邏輯（`<script id="logic">`）新增常數與純函式：抓取判定、槍頭位置、落點、回彈；`step` 命中判定改用落點。畫面（`<script id="main">`）維護 `nozzlePos`，負責畫槍頭、水管、水柱、水花、待命小圈。

**Tech Stack:** 原生 JS（ES5 風格）、`shared/pixel.js`（`PX.G`）、node 內建 `assert` 測試。

**Spec:** `docs/superpowers/specs/2026-12-29-fire-cat-nozzle-design.md`

## Global Constraints

- 一般 script、不用 ES module、不引用外部資源、只用 16 色；沿用現有 `ptr`／`inputFrom` 資料流，`inputFrom` 回傳形狀仍為 `{ spray, aim, refill }`。
- 常數（暫定）：`FC.REACH = 60`、`FC.GRAB_R = 10`、`FC.NOZ_X = [6, 104]`、`FC.NOZ_Y = [80, 148]`、回彈約 0.25 秒；`FC.NOZZLE = {64, 116}` 為待命位置。
- 刪除不再使用的 `FC.RANGE`、`FC.AIM_OFFSET`、`sprayEnd`（及其測試）。
- 不改：補水、水量與紅閃、火勢、救援、難度、星星、序幕。
- 提交訊息用繁體中文 `feat:`／`fix:`，結尾加 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`；`git add` 只加指定檔案。不 push、不 merge，除非使用者要求。

## Review Focus

- 手指按在水槍頭以外的地方（含貓身上、窗上、空白處）不噴水、不產生 `ptr`；按在消防栓仍是補水。
- 抓住後把槍頭拖出夾限範圍、拖到消防栓上、拖出畫面外再放手：槍頭位置被夾住、仍會回到待命位置，不殘留 `ptr`。
- 槍頭回彈途中再次抓取：相對位移以「當下槍頭位置」計算，不跳位。
- 通關（`win`）、分頁隱藏、視窗失焦時抓住水槍：放手後同樣回彈，不卡在半路。
- 序幕期間水槍固定在待命位置（跟著橘貓走位），序幕結束後第一次抓取正常。
- 水用完時仍可拖動槍頭，不出水、水流音效不播。

---

### Task 1: 抓取、槍頭位置、落點、回彈（純邏輯）

**Files:**
- Modify: `games/fireCat/index.html`（`<script id="logic">`：`FC`、`step`、`sprayEnd`、`makePointer`、`inputFrom`、新增函式）
- Modify: `tests/firecat-logic.test.js`

**Interfaces:**
- Produces（logic script 全域）：
  - `FC.REACH`、`FC.GRAB_R`、`FC.NOZ_X`、`FC.NOZ_Y`（見 Global Constraints）
  - `makePointer(p, noz): ptr | null`：`inHydrant(p)` → `{ mode: 'refill', x, y }`；否則若 `dist(p, noz) <= FC.GRAB_R` → `{ mode: 'spray', x, y, dx: noz.x - p.x, dy: noz.y - p.y }`；其餘回 `null`。
  - `nozzleFrom(ptr): {x, y}`：`ptr.mode === 'spray'` 時回 `(ptr.x + ptr.dx, ptr.y + ptr.dy)` 夾在 `FC.NOZ_X`、`FC.NOZ_Y`。
  - `inputFrom(ptr)`：`spray` → `{ spray: true, aim: { x: n.x, y: n.y - FC.REACH }, refill: false }`（`n = nozzleFrom(ptr)`）；`refill`、`null` 與現行相同。
  - `nozzleStep(cur, dt): {x, y}`：從 `cur` 往 `FC.NOZZLE` 指數趨近（約 0.25 秒到位）；距離小於 0.5 時直接回 `FC.NOZZLE` 的副本；不過衝。
  - `step`：噴水命中改為 `windowIndexAt(input.aim.x, input.aim.y)`，不再呼叫 `sprayEnd`。

- [ ] **Step 1: 寫失敗測試**（`tests/firecat-logic.test.js`；載入清單加入 `nozzleFrom, nozzleStep`、移除 `sprayEnd`；刪除原 `sprayEnd` 區塊與 `RANGE` 斷言；更新原 `makePointer / inputFrom` 區塊）
  - `makePointer({x:100,y:130}, FC.NOZZLE).mode === 'refill'`（消防栓優先）。
  - 抓取：`makePointer({x:64,y:116}, FC.NOZZLE)` 與距離恰為 `GRAB_R`（如 `{x:74,y:116}`）都回 `mode: 'spray'`；距離略大（`{x:74.5,y:116}`）、`{x:30,y:60}` 回 `null`。
  - 相對位移：`makePointer({x:60,y:120}, {x:64,y:116})` 的 `dx = 4`、`dy = -4`；`nozzleFrom` 在手指移到 `(30, 100)` 時回 `(34, 96)`。
  - 夾限：`nozzleFrom` 在手指到 `(-50, 0)` 回 `(FC.NOZ_X[0], FC.NOZ_Y[0])`；到 `(500, 500)` 回 `(FC.NOZ_X[1], FC.NOZ_Y[1])`。
  - `inputFrom`：`spray` ptr（手指 `(60,120)`、`dx 4`、`dy -4`，即槍頭 `(64,116)`）回 `{ spray: true, aim: { x: 64, y: 116 - FC.REACH }, refill: false }`；`refill` 與 `null` 同舊測試。
  - 手指拖到消防栓上時 `inputFrom(p).spray` 仍為 true、`refill` 為 false（保留原有斷言，座標改為 spray 模式 ptr）。
  - `nozzleStep`：從 `(100, 148)` 以 `dt = 0.05` 反覆呼叫，至多 8 次（0.4 秒）內等於 `FC.NOZZLE`；每一步到 `FC.NOZZLE` 的距離單調遞減、不過衝（x 不低於 64、y 不低於 116 的方向反轉）；從 `FC.NOZZLE` 出發一步後仍等於 `FC.NOZZLE`；回傳是新物件，不是 `FC.NOZZLE` 本身。
  - `step`：落點 `aim = {x:55, y:46}`（原測試用的點）仍命中同一扇窗；`aim` 在原本會被射程夾住的位置（如 `{x:104, y:20}`）也能命中最上排右欄的窗（`windowIndexAt` 該點索引），驗證不再夾射程。
  - 既有其他測試（起火、補水、通關模擬）維持通過；通關模擬裡的 `aim` 直接給窗中心，不需改。

- [ ] **Step 2: 跑測試確認失敗**
  Run: `node tests/firecat-logic.test.js`
  Expected: FAIL（`nozzleFrom is not defined` 之類）

- [ ] **Step 3: 實作上列 Interfaces**；常數加進 `FC`，刪除 `RANGE`、`AIM_OFFSET`、`sprayEnd`；`nozzleStep` 用 `k = 1 - Math.exp(-dt / 0.06)` 之類的指數趨近。

- [ ] **Step 4: 跑測試確認通過**
  Run: `node tests/firecat-logic.test.js`
  Expected: `firecat-logic: ok`

- [ ] **Step 5: Commit**
  ```bash
  git add games/fireCat/index.html tests/firecat-logic.test.js
  git commit -m "feat: 貓咪消防員水槍抓取、槍頭位置、落點與回彈邏輯"
  ```

---

### Task 2: 畫面與操作（抓取、水管、水柱、小圈）

**Files:**
- Modify: `games/fireCat/index.html`（`<script id="main">`）

**Interfaces:**
- Consumes：Task 1 的 `makePointer(p, noz)`、`nozzleFrom`、`nozzleStep`、`inputFrom`、`FC.REACH`、`FC.NOZZLE`。
- Produces（main script 內部）：`var nozzlePos = { x: FC.NOZZLE.x, y: FC.NOZZLE.y }`；每幀更新：`screen === 'play'` 且 `ptr && ptr.mode === 'spray'` 時 `nozzlePos = nozzleFrom(ptr)`，否則 `nozzlePos = nozzleStep(nozzlePos, dt)`；`startIntro()` 與 `beginPlay()` 重設為待命位置。

- [ ] **Step 1: 操作**：`pointerdown` 改為 `ptr = makePointer(p, nozzlePos)`，回傳 `null` 就直接 `return`（不 `preventDefault`、不 `setPointerCapture`）；其餘（`id`、capture）照舊。`pointermove` 只更新 `ptr.x/y`。

- [ ] **Step 2: 畫槍頭與水管**（`drawScene`）：槍頭（目前畫在 `FC.NOZZLE + (dx, dy)` 的黑底小方塊與黃色水管短棒）改畫在 `nozzlePos + (dx, dy)`；槍頭離開待命位置超過 1.5 格時，多畫一段水管：從貓手 `(cr.ox + 2, cr.oy + 9)` 到槍頭下緣，`sag` 下垂深度 4、黃色粗 2；待命時維持現有外觀。

- [ ] **Step 3: 水柱與水花**（`drawSpray`）：`ptr.mode === 'spray'` 時，起點為 `nozzlePos`，終點為 `inputFrom(ptr).aim`；沿用現有虛線水流迴圈但弧度設為 0（直線）；水量用完時不畫水柱；終點畫一圈白色水花（沿用現有 `W` 點繞圈做法，半徑 3）；移除紅色準星 `FA.reticle` 的呼叫。

- [ ] **Step 4: 待命小圈**：新增 `drawGrabHint(g, T)`：`screen === 'play'`、`!ptr`、`!st.over`、水槍在待命位置（距離 < 1.5）時，在 `FC.NOZZLE` 周圍畫黃色像素圈（半徑約 7），每 `Math.floor(T * 6) % 2` 閃爍；在 `render` 中 `drawScene` 之後呼叫。

- [ ] **Step 5: 重設**：`startIntro()`、`beginPlay()`、`toStart()` 把 `nozzlePos` 重設為待命位置；`ptr = null` 時（通關、blur、visibilitychange、pointercancel）下一幀自然開始回彈，不需額外處理。

- [ ] **Step 6: 手動驗證**（`cd games && python3 -m http.server 8765`，開 `http://localhost:8765/fireCat/index.html`；Orca 不載入 `file://` 子腳本；結束後 `pkill -f "http.server 8765"`）
  - 按「遊玩」並略過序幕：水槍待命處有黃色小圈閃爍。
  - 在窗上、空白處、貓身上按下：不噴水。按在槍頭：水柱從槍頭往上，落點有水花，水槍跟著手指、不跳位。
  - 把槍頭移到某扇著火的窗正下方 60 格處：該窗火勢下降；左右、上下移動落點跟著動。
  - 放手：水停，水槍在約 0.25 秒內飛回貓手，水管收回，小圈再出現。
  - 按住消防栓仍是補水，灰貓壓水不變；水用完時槍頭可拖、不出水。
  - 玩到通關結算不卡住；無 console 錯誤。

- [ ] **Step 7: 跑全部測試並收尾**
  Run: `for f in tests/*.test.js; do node $f || break; done`
  Expected: 8 個測試檔皆通過

- [ ] **Step 8: Commit**
  ```bash
  git add games/fireCat/index.html
  git commit -m "feat: 貓咪消防員改為抓住水槍拖動噴水，放手回到貓手"
  ```
