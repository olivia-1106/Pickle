/**
 * Pickle 邀請連結接力池 — Firebase 設定範本（只含結構佔位，沒有任何真實密鑰）。
 *
 * 呢個檔案唔會直接被 index.html 載入，只係俾你複製做本機設定檔用。
 * firebase-config.js 已經加入 .gitignore，唔好 commit 真實設定。
 *
 * 切換步驟（由預覽模式切到 Firebase 即時模式）：
 * 1. 喺 Firebase Console 建新專案，加入 Web App，拎到 firebaseConfig 物件。
 * 2. 啟用 Anonymous Auth（Authentication → Sign-in method → Anonymous → Enable）。
 * 3. 建立 Cloud Firestore（Production mode），再部署規則：
 *      firebase deploy --only firestore:rules
 *    （規則檔係 repo 根目錄嘅 firestore.rules）
 * 4. 複製本檔做 `firebase-config.js`，填返你專案嘅真實值。
 * 5. 喺 index.html 嘅 `<script type="module" src="./src/main.js"></script>` 之前
 *    加入（用 classic script 或 module 均可，只要先執行）：
 *      <script src="./firebase-config.js"></script>
 *    令 `window.__PICKLE_FIREBASE_CONFIG__` 喺 store 初始化前已經存在。
 * 6. 準備 Firebase SDK 載入器（例如用 `firebaseLoader` 動態 import npm/CDN 模組），
 *    將 `{ app, auth, firestore }` 傳入 `createPoolStore({ firebaseConfig, firebaseLoader })`
 *    或 `createFirebaseDriver()`。冇提供 SDK 載入器時，store 會自動退回 localStorage 預覽模式。
 *
 * 注意：
 * - 留空或者仍然係佔位值（例如 "YOUR_API_KEY"）時，src/store.js 會自動改用預覽模式。
 * - Firebase Web API Key 本身唔係密鑰，但仍然建議只放喺本機 firebase-config.js。
 * - 絕對唔好喺呢個範本檔或 repo 其他檔案寫入真實值。
 */

// 複製到 firebase-config.js 後，保留以下結構並填入你嘅 Firebase 專案設定：
window.__PICKLE_FIREBASE_CONFIG__ = {
  apiKey: 'YOUR_API_KEY',                    // 填入 Firebase Web API Key（佔位，勿填真實值於本檔）
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.appspot.com',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_APP_ID',
  // measurementId: 'YOUR_MEASUREMENT_ID',   // 選填
};
