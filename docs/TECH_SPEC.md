# Pickle 邀請連結接力池 — 技術架構規格（TECH_SPEC）

## 1. 技術選型與分層
- **前端**：單頁靜態網頁（`index.html`、`styles.css`、`src/` 原生 ES Modules），無重型框架依賴，便於快速預覽與部署。
- **即時資料庫與匿名識別**：**Firebase Firestore** + **Firebase Anonymous Auth**（靜默匿名登入提供穩定 `uid`，支援去重回報與冷卻規則）。
- **儲存適配層（`poolStore` 介面，`src/store.js`）**：
  - `subscribeLinks(onUpdate, onError)`
  - `submitLink(normalizedUrl, urlHash)`
  - `reportInvalid(urlHash)`
  - 內建可立即驗證的 `localStorage` 預覽驅動與可插拔的 Firebase Firestore 驅動，生產站由 `src/firebaseConfig.js` 提供公開 Web 設定、`src/firebaseLoader.js` 載入固定版本 SDK；設定缺失時退回預覽驅動，不改動 UI 與 i18n。

## 2. 資料模型（Firestore）
以正規化 URL 的 **SHA-256 hex** 作為 `links` 文件 ID（`urlHash`），利用 `create` 語意實現原子級防重複。

### `links/{urlHash}`
| 欄位 | 型別 | 說明 |
|---|---|---|
| `url` | `string` | 正規化後的完整 `https://...` URL |
| `host` | `string` | 已驗證之小寫網域（`pickle.com` 或 `*.pickle.com`） |
| `createdAt` | `Timestamp` | `serverTimestamp()`，用於排序與今日統計 |
| `dayKey` | `string` | `YYYY-MM-DD`（UTC 備用統計欄位） |
| `reportCount` | `number` | 初始為 `0`；累積回報次數 |
| `status` | `'active' \| 'exhausted'` | `reportCount >= 3` 時轉為 `'exhausted'` |
| `lastReportedAt` | `Timestamp \| null` | 最近一次回報時間 |

### `links/{urlHash}/reports/{uid}`
- `createdAt`: `Timestamp`（每個匿名 `uid` 對同一連結只能建立 1 次）。

### `submitLogs/{uid}`
- `lastSubmittedAt`: `Timestamp`（距離下次 `links` 建立須 ≥ 60 秒）。

## 3. 連結提取、校驗與正規化規則（已鎖定 `pickle.com/i/xxx`）
1. **文字掃描**：
   - 使用含 `/i` 旗標的正則抓取候選 URL：`https?://[^\s<>"'\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]+`（相容 `Https://` 等首字母大寫輸入）。
   - 支援無協定純連結 `pickle.com/i/xxx`（前綴須為行首、空白或標點，防止誤抓 `evil-pickle.com/i/xxx`），自動補齊 `https://`。
   - 修剪尾端誤夾雜標點（`.,;:!?)]}。，！？）」】`）。
2. **嚴格網域與路徑校驗**（禁止用字串 `includes('pickle.com')`）：
   - 使用 `new URL()` 解析；拒絕非 `http:` / `https:` 協定（`http:` 升級為 `https:`）。
   - `hostname` 轉小寫後，`www.pickle.com` 歸一化為 `pickle.com`；其餘僅接受 `pickle.com` 或 `*.pickle.com`。
   - 路徑移除尾端斜線後須精確符合 `/^\/i\/([A-Za-z0-9_-]{1,64})$/`（拒絕首頁、`/about` 或空白 `/i/`）。
3. **正規化與 Hash**：
   - 小寫 scheme 與 hostname、移除預設埠 `:443`、移除 `#hash`。
   - **保留邀請碼原本的大小寫**（絕不對 path 呼叫 `toLowerCase()`）。
   - 僅移除常見追蹤參數（`utm_*`、`fbclid`、`gclid`），其餘參數按 key 字典序排序保留後，計算 `SHA-256` hex 作為 `urlHash`。
4. **外連安全**：所有前往 Pickle 的按鈕／連結一律搭配 `target="_blank" rel="noopener noreferrer"`。

## 4. 「今日新增」與查詢上限
- 查詢 `links` 依 `createdAt desc` 取最新 **100 筆**。
- 前端依 `status` 分流為 `active`（可用區）與 `exhausted`（沉底摺疊區）。
- 「今日新增」依訪客本地當日 `00:00` 為基準比對 `createdAt.toDate()`。

## 5. 安全規則與防護邊界（`firestore.rules`）
- `links/{urlHash}`：允許公開 `read`；`create` 需已匿名登入、欄位白名單、`url` 匹配 `^https://([a-z0-9-]+\.)*pickle\.com/i/[A-Za-z0-9_-]{1,64}(\?.*)?$`、`reportCount == 0`、`status == 'active'`、`createdAt == request.time`，且 `submitLogs/{uid}` 不存在或距今 ≥ 60 秒，且同一交易必須把 `submitLogs/{uid}.lastSubmittedAt` 更新為 `request.time`；文件 ID 必須為 64 位小寫 SHA-256 hex；`update` 僅限透過 Transaction 同時新建 `reports/{uid}` 且僅將 `reportCount` 遞增 `1`（達 `3` 時允許設為 `'exhausted'`）；禁止 `delete`。
- `reports/{uid}`：僅本人可 `create`，禁止 `update` / `delete`。
- `submitLogs/{uid}`：僅本人讀寫，強制 `lastSubmittedAt == request.time`。
- **已知局限**：純前端 + 匿名登入無法徹底阻止有心人清除站點資料後取得新匿名 UID 繞過冷卻或回報上限。公開部署後若遭腳本灌水，V2 可導入 Firebase App Check。

## 6. i18n 與 XSS 防護
- 獨立 `src/i18n.js` 字典包含 `zh-CN`、`zh-HK`、`en`、`ko`、`ja` 五組統一鍵值。
- 相對時間使用 `Intl.RelativeTimeFormat(locale, { numeric: 'auto' })`，並對 `zh-HK` 常見表述做口語微調。
- 所有動態文字一律透過 `textContent` 寫入 DOM，嚴禁將使用者輸入或 URL 拼接進 `innerHTML`。
