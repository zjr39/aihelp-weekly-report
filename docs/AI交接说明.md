# AI 交接說明

> 給「下一個接手這個專案的 AI」看的。
> 人類讀者請看 [README](../README.md)；踩過的坑在 [技术笔记](技术笔记.md)（29 條）。

**最後更新**：2026-12（對應提交 `a68b590`）

---

## 0. 先讀這段：你就在這台電腦上

**你不需要 `git clone`。** 這個專案就在本機，而且**你的工作目錄就是專案根目錄**
（不確定就 `pwd` 或 `git rev-parse --show-toplevel` 確認）。

而且**本地有一批沒進版控的資產**（歷史採集資料、已產出的報表、設定檔），
這是這個專案最有價值的部分 —— 善用它，你可以在**完全不碰 AIHelp 的情況下**
驗證任何摘要或版面改動。

### 30 秒認識專案

一個 **Windows 桌面小工具**：從 AIHelp 客服後台自動抓取客訴資料，
算出「有效／無效客訴」，產出一份堆疊版面的 Excel 週報，
並用 LLM 為每個標籤寫一句「具體內容」摘要。

| 項目 | 值 |
|---|---|
| 語言／執行環境 | Node.js ≥ 18（**零依賴**，不需要 `npm install`） |
| 平台 | **僅 Windows**（用到 `.cmd` / `.vbs` / PowerShell） |
| 倉庫 | <https://github.com/zjr39/aihelp-weekly-report> |
| 授權 | MIT |
| 目前分支 | `main` |
| 版控檔案數 | 64 個（不含 `_archive/`，那是本機暫存，不進版控） |

**使用者是誰**：客服團隊的非技術人員。他們要的是「雙擊 → 填網址 → 按開始 → 下載 Excel」。
任何需要開終端機的改動都會被視為退步。

### 目前狀態（2026-12）

- 工具已交付並**實際使用中**：2026-10 起持續每週產出，本地累積 14 個期間的採集資料
- 最近 5 週的摘要品質檢查（`tools/check-summary.mjs`）都是 **0 違規**
- 最新的需求調整是「異常類不加主語／諮詢建議類保留主語／盡量補充後續」

---

## 1. 本地可直接使用的資源

這些都在專案資料夾裡、都被 `.gitignore` 排除，**不會也不能提交**。

| 位置 | 內容 | 對你的用途 |
|---|---|---|
| `config.json` | 已設定好（AIHelp 站台、模型 `deepseek-flash`、API Key） | **不用重新設定**，直接能跑 |
| `raw/` | **14 個期間**的完整採集資料（15 MB，含每筆客訴的對話；其中 10 個是完整週次） | ⭐ **改摘要 prompt 的黃金資料**，完全不必重新採集 |
| `data/` | 上述期間拆解後的 `_app.json` / `_tag_<gameId>.json` | 檢查「上一次產出的摘要長什麼樣」 |
| `report/` | 13 份已產出的 Excel 週報 | 對比格式改動前後、給甲方看效果 |
| `_archive/debug/` | 我開發時期的 67 支探索腳本 | 找思路、重跑當初的診斷 |
| `_archive/config.backup.json` | 舊設定備份 | 設定搞砸時的救命索 |
| Chrome 專用 profile | `%LOCALAPPDATA%\AIHelp-Auto\profile`（已存在） | 跑採集用；但**登入可能已過期**，要重新登入 |

### 最有價值的用法：用歷史資料做回歸測試

改摘要 prompt 時，**不要只測一個週次**。本地有 14 個期間的真實資料，可以這樣驗證：

```bash
# 對 3~4 個不同週次分別產生摘要（每個約 3 分鐘、一點 API 費用）
node tools/make-report.mjs "raw/202612_2026-12-04_2026-12-10.json" "12月4-12月10"
node tools/make-report.mjs "raw/202611_2026-11-20_2026-11-26.json" "11月20-11月26"

# 全部檢查
node tools/check-summary.mjs 202612_2026-12-04
node tools/check-summary.mjs 202611_2026-11-20
```

> 我在這個 session 裡只測了 1~2 個週次就交給甲方，結果被退回 4 次。
> **多測幾個週次能提前發現「規則在某類資料上失效」**，這是最省時間的做法。

### 絕對不要做的事

- ❌ 不要把 `config.json`、`raw/`、`data/`、`report/`、`_archive/` 提交上去
  （裡面有**真實客戶資料**和 **API Key**）
- ❌ 不要在程式碼、文件、commit message 裡寫出真實的公司域名（`config.json` 裡那個）
  或 API Key —— 公開場合一律用 `YOUR-COMPANY.aihelp.net`
- 提交前一定跑 `node tools/verify-publish.mjs`，它會檢查這些

---

## 2. 三條絕對不能違反的約束

這三條是整個專案的地基，改動時最容易不小心破壞。

### 約束 1：零依賴

`package.json` 的 `dependencies` 必須永遠是空的。

不可引入 axios、cheerio、exceljs、puppeteer、playwright……任何東西。
Excel 是自己手寫的 zip + OOXML（`lib/xlsx.mjs`），ICO 是自己手寫的（`tools/make-icon.mjs`），
HTTP 用內建 `fetch`／`http`，壓縮用內建 `zlib`。

> 為什麼：使用者是客服同事，不能要求他們跑 `npm install`（可能沒有網路、可能裝不起來）。
> 「下載 ZIP → 雙擊 `start.cmd`」是產品承諾。

### 約束 2：AIHelp 的簽章綁定請求參數，**不能自己組 HTTP 請求**

AIHelp 網關要求 `appkey / nonce / timestamp / sign / X-Page-Code / fingerprintId` 等標頭。
實測：**原樣重放 → 200；只要改任何一個參數（例如換 `ticketId`）→ 403。**

所以所有 API 呼叫都必須**驅動頁面自己發**：

```js
// 統計頁：用頁面元件的搜尋方法
page.vue.$options.methods.homeSearch()      // 見 lib/collectCore.mjs

// 客訴列表：用元件的 axios 包裝
nc.$api.ticket.ticketHomeSearchNew(params)  // 見 lib/collectCore.mjs

// 客訴對話：同上
nc.$api.chat.queryMessagePagination({...})  // 見 lib/conversations.mjs
```

不要去 `fetch('/console/api/...')`，一定會 403。

### 約束 3：不要寫死任何公司資訊

程式碼、文件、config 範例裡都**不可以**出現真實的公司域名、帳號、API Key。

- 佔位符統一用 `YOUR-COMPANY.aihelp.net`（`lib/config.mjs` 的 `PLACEHOLDER_HOST`）
- `config.json` 已列入 `.gitignore`

---

## 3. 資料流

```
① collect（lib/collectCore.mjs）
   ├─ 統計頁：應用視角 11 個指標 → raw.xxx.json 的 appView
   ├─ 統計頁：一級／二級標籤 → raw 的 tagLevel1ByGame / tagLevel2ByGame
   ├─ 客訴列表頁：逐筆客訴（含 tagList）→ raw 的 ticketDetails
   ├─ 客訴列表頁：逐筆對話 → raw 的 conversations
   │                  （$api.chat.queryMessagePagination，見約束 2）
   └─ 客訴列表頁：指定客訴的備註 → raw 的 notes
                      （$api.chat.getNotes，見 lib/notes.mjs；只有 insights 規則指定的才抓）
        ↓
② summarize（lib/summarize.mjs + lib/llm.mjs）
   ├─ prepareSummaryGroups()（在 pipeline.mjs）把客訴按「二級標籤」分組
   │   ← 關鍵：用標籤樹把葉節點捲到 L2（見技术笔记 #14）
   ├─ 每組把「玩家發言 + 客服回覆」送給 LLM
   └─ 產出 { 遊戲名: { 標籤名: 一句摘要 } }
        ↓
③ transform（lib/pipeline.mjs）
   拆成 data/xxx_app.json 與 data/xxx_tag_<gameId>.json
   同時算「備註細分」→ tag JSON 的 insights（computeInsights）
        ↓
④ buildXlsxReport（lib/pipeline.mjs + lib/xlsx.mjs）
   產出 report/客訴周報_<期間>.xlsx（5 欄堆疊版面）
   └─ 在對應的一級標籤底下多一列淺黃底的「▸ 鑽商（依備註） N」
```

> **備註細分**（2026-12 新增）：規則在 `lib/insights.mjs` 的 `NOTE_INSIGHTS`。
> 目前只有一條：王國W（gameId 25637）的「處罰問題」→ 備註含「鑽商」的客訴有幾筆。
> 要加新規則就在那個陣列加一筆；改完跑 `node tools/test-insights.mjs`（14 項）。

---

## 4. 檔案地圖

### 核心（`lib/`）

| 檔案 | 行數 | 負責什麼 | 改動風險 |
|---|---|---|---|
| `collectCore.mjs` | 790 | 採集主流程、頁面控制、等待邏輯 | 🔴 高 |
| `pipeline.mjs` | 457 | 摘要分組、資料轉換、Excel 版面、備註細分 | 🔴 高 |
| `summarize.mjs` | 309 | **LLM prompt、摘要清洗**（甲方最常改的地方） | 🔴 高 |
| `xlsx.mjs` | 301 | 手寫 Excel 產生器、樣式表 | 🟡 中 |
| `config.mjs` | 234 | 設定載入、瀏覽器探測、深合併存檔 | 🟡 中 |
| `llm.mjs` | 221 | OpenAI 相容客戶端、截斷自動重試、模型清單 | 🟡 中 |
| `conversations.mjs` | 151 | 抓客訴對話（`$api.chat.queryMessagePagination`） | 🟡 中 |
| `report.mjs` | 143 | 有效／無效客訴的計算與對帳 | 🟡 中 |
| `cdp.mjs` | 115 | Chrome DevTools Protocol 客戶端 | 🟢 低 |
| `notes.mjs` | 97 | 抓客訴備註（`$api.chat.getNotes`） | 🟡 中 |
| `insights.mjs` | 35 | **備註細分規則**（例：處罰問題 → 鑽商） | 🟢 低 |
| `pages.mjs` | 17 | 頁面／API 路徑集中管理 | 🟢 低 |
| `log.mjs` | 22 | 輸出與進度回報 | 🟢 低 |

### 入口（`bin/`）

| 檔案 | 負責什麼 |
|---|---|
| `gui.mjs` | 本機 HTTP 伺服器 + 儀表板 API + 執行流程（818 行） |
| `gui/index.html` `app.js` `style.css` | 前端（無框架，純 JS） |
| `setup.mjs` | 命令列設定精靈（給工程師用；一般使用者走網頁設定） |
| `run-weekly.mjs` | 算出「上週五～本週四」並一鍵跑完 |
| `collect-v3.mjs` | 只做採集（CLI，驗證時最常用） |
| `chrome-up.mjs` | 啟動／檢查專用 Chrome |
| `install-launcher.ps1` | 建立桌面捷徑 |
| `launch-hidden.vbs` / `stop-hidden.vbs` | 背景啟動／停止（隱藏黑窗） |

### 工具（`tools/`）

| 檔案 | 什麼時候用 |
|---|---|
| `verify-publish.mjs` | **提交前必跑**：42 項發佈前檢查 |
| `make-report.mjs` | **改完摘要用這支驗證**：從既有 raw 重跑「摘要→資料→Excel」 |
| `check-summary.mjs` | 檢查摘要是否符合和甲方談定的規則（第 5 節） |
| `test-insights.mjs` | 「備註細分」（處罰問題 → 鑽商）的單元測試，14 項、不需網路 |
| `dump-xlsx.mjs` | 把 Excel 印成文字表格，驗證版面最快的方法 |
| `gui-smoke.mjs` | 煙霧測試（需要 GUI 在跑） |
| `test-settings-modal.mjs` | 設定對話窗 12 項（需要 GUI + Chrome） |
| `test-setup-guard.mjs` | 首次設定／損壞設定的行為（9 項，自帶啟動，會暫時改 `config.json`） |
| `test-first-run.mjs` | 首次設定流程 12 項（**會清空 `config.json`，小心**） |
| `mock-llm.mjs` | 本機模擬 LLM，測摘要流程不花錢 |
| `compare-timefilter.mjs` | 比較「創建時間 / 指標時間」兩種統計基準 |

---

## 5. 摘要 prompt：這是甲方最常改的地方

`lib/summarize.mjs` 的 `SYSTEM_PROMPT` + `EXAMPLE`（few-shot）。
**已經被甲方改了 4 輪**，每一輪的教訓都在技术笔记 #21～#29。改之前務必先讀。

### 目前的規則（2026-12 定版）

| 客訴類型 | 寫法 | 例子 |
|---|---|---|
| **諮詢**（玩家在問） | **加主語** | `玩家咨询新版本内容` |
| **建議**（玩家提意見） | **加主語** | `玩家建议开放角色删除功能` |
| **異常**（產品出問題） | **不加主語，直接陳述** | `已付款项目因账号未联动未到账` |

四條鐵律：

1. 異常類**不准**寫「玩家反饋／玩家反映」
2. 諮詢類**不准**寫成「XX 未公布／不明確」（會像官方公告）
3. **不准**寫玩家情緒（退游、不滿、生氣、投訴、催促）
4. 句末盡量補**後續處理結果**：`（已解答）（已反馈记录）（经确认为地形限制）（未提供对应信息）`
   —— 但**只看客服回覆，沒依據就不准編**

### 改 prompt 的標準流程

```bash
# 1. 直接拿本地的 raw（不用重新採集）
node tools/make-report.mjs "raw/202611_2026-11-06_2026-11-12.json" "11月6-11月12"

# 2. 檢查是否符合規則（0 違規才算通過）
node tools/check-summary.mjs 202611_2026-11-06

# 3. 看實際產出
node tools/dump-xlsx.mjs "report/客诉周报_11月6-11月12.xlsx"

# 4. 再測另一個週次，確認規則沒有只在某一類資料上成立
node tools/make-report.mjs "raw/202612_2026-12-04_2026-12-10.json" "12月4-12月10"
node tools/check-summary.mjs 202612_2026-12-04
```

`make-report.mjs` 加 `--skip-summary` 可以沿用 `data/` 裡既有的摘要、只重建 Excel，
**不呼叫模型**（適合只調版面時用）。

### 幾個容易改壞的細節

- **few-shot 範例的用字會被模型 100% 照抄**，包括簡繁。範例寫繁體，輸出就會混繁體（#22、#27）。
- **模型只回單個物件**（不是陣列）時不要丟掉（#23）。
- **推理模型的 `max_tokens` 要很大**，而且會回「有值但不完整」的 JSON（#17）。
- **長度截斷會切掉句末括號**——而括號是最有價值的資訊。`sanitizeSummary()` 已特別處理。
- **個資一定要洗掉**：電話、Email、UID、角色名（#24）。實測真的發生過把玩家電話寫進報表。

### `check-summary.mjs` 有兩個「刻意不抓」的誤判

改檢查規則前先看這段，否則會把正常的摘要判成違規：

| 看起來像違規 | 其實是合法的 | 所以檢查器不抓 |
|---|---|---|
| `（已感谢支持）` | 這是**客服的處理動作**，不是玩家情緒 | 情緒清單不含「感谢」 |
| `因不清楚传承规则而误买…` | 「因不清楚」是合理描述，不是「XX 不明確」 | 模糊清單不含「不清楚」 |

實測：這兩個詞一放進檢查器就會各誤報一則，其餘 5 週都是 0 違規。

---

## 6. 開發環境

### 需要什麼

| 項目 | 說明 |
|---|---|
| Node.js ≥ 18 | 唯一依賴（本機已裝） |
| Google Chrome 或 Edge | 會被自動探測（本機已裝） |
| 一個 AIHelp 帳號 | 抓資料用；首次要手動登入一次 |

### 專用瀏覽器

工具會開一個**獨立 profile** 的 Chrome（`%LOCALAPPDATA%\AIHelp-Auto\profile`），
並開 `--remote-debugging-port=9222`。

**登入狀態會因為 Chrome 重啟／電腦重開而失效**，要重新登入。這是預期行為。
跑採集前先確認：`node tools/check-login.mjs`。

### 常用指令

```bash
npm start                     # 啟動網頁界面（http://127.0.0.1:8791）
npm run setup                 # 命令列設定精靈（一般使用者不需要）
npm run weekly                # 算出上週五～本週四並一鍵跑完
npm run collect               # 只做採集（要自己給 --start/--end）
node tools/verify-publish.mjs # 提交前必跑
```

### 驗證清單（改完東西至少跑這些）

```bash
node tools/verify-publish.mjs      # 42 項，不需要 GUI
node tools/gui-smoke.mjs           # 13 項，需要 GUI 在跑
node tools/test-settings-modal.mjs # 12 項，需要 GUI + Chrome
node tools/test-setup-guard.mjs    #  9 項，自帶啟動（會暫時改 config.json）
```

---

## 7. 已知脆弱點（改這裡要特別小心）

| 位置 | 為什麼脆弱 | 怎麼確認還正常 |
|---|---|---|
| **元件名稱** | `lib/collectCore.mjs` 依賴 AIHelp 前端的 Vue 元件名（`SearchView`、`AiDatePicker`、`NewChats`）。AIHelp 改版就會壞。 | 跑一次採集，看 `[2/4]` 有沒有過 |
| **`.cmd` 換行** | 必須 CRLF + 純 ASCII。`core.autocrlf=input` 會把它轉成 LF 導致閃退。已用 `.gitattributes` 標 `-text` 鎖住。 | `verify-publish` 會檢查 |
| **`.vbs` 編碼** | 必須 UTF-16LE + BOM，否則 WSH 解析中文會報「無效字元」。改完要跑 `tools/vbs-to-utf16.mjs`。 | `verify-publish` 會檢查 |
| **統計頁 vs 客訴列表的標籤** | 兩邊的標籤體系不同；客訴帶的是**葉節點**，統計頁彙總到 L2。必須用標籤樹捲上去（#14）。 | 對照筆數是否與統計頁一致 |
| **`data/` 會累積舊檔** | 不同週次的 `_tag_*.json` 混在一起；`check-summary.mjs` 不給參數時會檢查全部，把舊 prompt 的產出也算進去。**一定要帶期間前綴**。 | 看輸出的「檢查 N 則」數量對不對 |
| **背景程式會被回收** | 在 agent 環境裡用背景工作跑 `gui.mjs`，工作階段結束就會被砍（表現為 exit code 1、無錯誤訊息）。**不是 bug**。 | 使用者實際是雙擊 `start.cmd`，不受影響 |
| **設定存檔** | 必須**深合併**，否則只傳 `{baseUrl, model}` 會把 `apiKey` 洗掉（#20）。 | `test-settings-modal` + 手動看 `config.json` |

---

## 8. 常見任務怎麼做

### 「甲方要改摘要風格」

1. 只改 `lib/summarize.mjs` 的 `SYSTEM_PROMPT` 和 `EXAMPLE`
2. **先問清楚要的是什麼類型**（諮詢／建議／異常的寫法不同）
3. 用第 5 節的流程重跑，**至少測 2 個週次**
4. 把實際產出貼給甲方確認
5. 確認後才改 `README.md` 的範例段落和 `docs/技术笔记.md`

> 教訓：不要一次改太多變數。前幾輪就是同時改了「要不要主語」「要不要陳述」
> 「範例用簡體還繁體」，結果改壞了兩次。

### 「AIHelp 改版，採集壞了」

1. 先跑 `node tools/check-login.mjs` 確認還能登入
2. 用 CDP 打開客訴列表頁，列出所有 Vue 元件名：
   ```js
   [...document.querySelectorAll('*')].map(e => e.__vue__?.$options?.name).filter(Boolean)
   ```
3. 比對 `lib/collectCore.mjs` 裡用的元件名，更新之
4. 重點檢查 `lib/pages.mjs` 的路徑有沒有變

### 「要加一個新指標／新欄位」

1. `lib/report.mjs` 的 `METRICS` 陣列加一項
2. `lib/pipeline.mjs` 的 `transform()` 對應 API 欄位名
3. `lib/pipeline.mjs` 的 `buildXlsxReport()` 調整欄位與樣式
4. `lib/xlsx.mjs` 的 `STYLES` 加樣式（注意只支援 `size/bold/color/fill/align/valign/wrap/border/pad`）

---

## 9. 提交前檢查清單

```
[ ] node tools/verify-publish.mjs        → 42/42
[ ] node tools/gui-smoke.mjs             → 13/13
[ ] 如果改了摘要 prompt：
      · node tools/check-summary.mjs <期間前綴>  → 0 違規
      · 至少測過 2 個不同週次
[ ] git status 乾淨
[ ] 沒有把 config.json / raw / data / report / _archive 提交進去
[ ] 沒有寫死公司域名或 API Key
[ ] 如果改了摘要 prompt：實際跑一次並看過產出
[ ] 如果改了 .cmd / .vbs / .ps1：確認換行與編碼（verify-publish 會檢查）
[ ] commit message 用中文，說明「為什麼改」而不只是「改了什麼」
```

推送時如果遇到 `Recv failure` 或 `SSL/TLS handshake failed`，是網路問題，**重試 5 次以內通常會成功**。

---

## 10. 與甲方溝通時要注意

- 甲方是**客戶方**，回饋通常是「這樣看不出重點」這種感覺描述，不是規格。
  要主動問「能不能給一句你想要的寫法」，然後**照著那句話改範例**——
  比講十條規則有效。
- 甲方的回饋**可能彼此矛盾**（先說「不要復述玩家」，後說「要加玩家反饋主語」）。
  遇到時**按類型拆解**，不要當成矛盾硬改（#28 就是這樣解開的）。
- 每次改完**把實際產出貼給對方看**，不要只說「改好了」。

---

## 11. 快速接手：現在就能開始

```bash
cd "$(git rev-parse --show-toplevel)"   # 專案根目錄（你應該已經在這裡）

# 不需要 npm install（零依賴）
# 不需要改設定（config.json 已設好）
# 不需要採集（raw/ 有 14 個期間的資料）

# 想先看看成品長什麼樣：
node tools/dump-xlsx.mjs "report/客诉周报_12月4-12月10.xlsx"

# 想改摘要 prompt：
#   1. 改 lib/summarize.mjs
#   2. node tools/make-report.mjs "raw/202612_2026-12-04_2026-12-10.json" "12月4-12月10"
#   3. node tools/check-summary.mjs 202612_2026-12-04
#   4. node tools/dump-xlsx.mjs "report/客诉周报_12月4-12月10.xlsx"

# 想跑真實採集（需要 Chrome 已登入）：
node tools/check-login.mjs
node bin/collect-v3.mjs --start "2026-12-11 00:00:00" --end "2026-12-17 23:59:59" \
  --label "12月11-12月17" --out "raw/202612_2026-12-11_2026-12-17"
```
