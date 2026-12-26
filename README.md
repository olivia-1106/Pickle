# Pickle Invite Relay Pool

**Pickle 邀請連結接力池 · Pickle 邀请链接接力池 · 피클 초대 링크 릴레이 · Pickle 招待リンクリレー**

An unofficial, no-login relay pool for Pickle invite links. Pick up the newest submitted invite, finish signing up, then pass your own invite link back to the pool for the next person.

> [!WARNING]
> **Current status: preview mode.** The public GitHub Pages build currently stores links in each visitor's own browser (`localStorage`). Submissions are **not shared between visitors yet**. Firebase/Firestore live sync is implemented behind an adapter but still needs a real Firebase project, SDK loader, deployed security rules, and end-to-end verification before this can be treated as a live public pool.

**Preview:** https://olivia-1106.github.io/Pickle/

## Why this exists

Pickle invite links have limited seats. Once a link fills up, people searching for an invite have to dig through old posts and comment threads to find a newer one.

This project turns that into a simple relay:

1. Open the pool and copy the newest submitted invite link.
2. Complete Pickle sign-up with that link.
3. Paste your own invite message back into the pool.
4. The site extracts only the invite URL and puts it at the top for the next person.

If a link is full or invalid, visitors can report it. After three distinct reports, it is marked as likely full and moved below the active links instead of being deleted immediately.

## Features

- **No account required** for browsing, copying, submitting, or reporting links.
- **Smart extraction:** paste a whole invite message; the site finds the first valid `pickle.com/i/<code>` URL.
- **Strict validation:** only HTTPS invite URLs on `pickle.com` or its subdomains are accepted.
- **Deduplication:** normalized URLs are hashed with SHA-256 so the same invite is not added repeatedly.
- **Latest-first pool:** active links are shown newest first, with relative timestamps.
- **Full-link reports:** three distinct reports move a link into the likely-full section.
- **60-second cooldown:** reduces accidental duplicate submissions and casual flooding.
- **Privacy-conscious input handling:** the original pasted message is not stored; only the normalized invite URL is kept.
- **Five locales:** 繁體中文（粵語）, 简体中文, English, 한국어, and 日本語, with browser-language detection and a manual switcher.
- **Mobile-first UI:** loading, empty, offline, and retry states are included.

## Languages

| Locale | Language |
| --- | --- |
| `zh-HK` | 繁體中文（地道粵語口語） |
| `zh-CN` | 简体中文 |
| `en` | English |
| `ko` | 한국어 |
| `ja` | 日本語 |

The interface checks `?lang=`, then the saved preference, then the browser language. For example:

- `?lang=zh-CN`
- `?lang=en`
- `?lang=ko`
- `?lang=ja`

## Current status

Implemented in the repository:

- Static single-page frontend using native ES modules.
- Invite-message parsing, validation, normalization, and deduplication.
- Preview storage driver backed by `localStorage`.
- Pluggable Firebase Firestore + Anonymous Auth driver.
- Firestore security rules for public reads, validated creation, cooldowns, and report transactions.
- Five-locale UI, pool states, reporting flow, and accessibility-conscious interactions.

Still pending before a real public launch:

- Create and configure the production Firebase project.
- Enable Anonymous Auth and Cloud Firestore.
- Deploy `firestore.rules` and verify them in the Firebase emulator.
- Wire the Firebase SDK loader and public web configuration into the page.
- Test submission, synchronization, cooldown, and reporting across two real devices.
- Verify mobile/desktop rendering, clipboard fallback, and reduced-motion behavior in a real browser.
- Consider Firebase App Check if the public pool attracts scripted abuse.

## Run locally

Serve the repository root with any static file server, then open the local URL in a browser. Without Firebase configuration, the app automatically starts in preview mode and stores its pool only in that browser.

## Enable Firebase live mode

The repository intentionally contains no real Firebase project configuration.

1. Create a Firebase project and register a Web app.
2. Enable **Anonymous** sign-in under Firebase Authentication.
3. Create a Cloud Firestore database.
4. Deploy the included `firestore.rules`.
5. Copy `firebase-config.example.js` to a local `firebase-config.js` and fill in the Web app configuration.
6. Load that configuration before `src/main.js` and provide a Firebase SDK loader to `createPoolStore()` as described in `firebase-config.example.js`.

Do not commit private credentials or service-account keys. A Firebase Web API key identifies the project, but access must still be constrained by Firestore rules, Authentication settings, API restrictions, and App Check where appropriate.

## Privacy and safety

- Never paste a phone number, SMS code, password, or other personal information into the pool.
- The parser extracts only the invite URL; the full pasted message is cleared and is not persisted by the app.
- Invite links are submitted by visitors. Availability and remaining seats are determined by Pickle, not by this site.
- A link appearing in the active section is not guaranteed to have seats left.
- Anonymous, no-login systems cannot completely prevent abuse. Report thresholds and cooldowns reduce noise but do not eliminate it.

## Project structure

```text
.
├── index.html                    # Page structure
├── styles.css                    # Responsive UI and design system
├── src/
│   ├── main.js                   # UI state and interactions
│   ├── i18n.js                   # Five-locale dictionary and detection
│   ├── linkParser.js             # Invite extraction and validation
│   └── store.js                  # Preview/Firebase storage adapters
├── docs/
│   ├── PRD.md                    # Product requirements
│   ├── TECH_SPEC.md              # Architecture and data model
│   └── features.json             # Implementation checklist
├── firebase-config.example.js    # Placeholder Firebase setup guide
└── firestore.rules               # Firestore security rules
```

## Documentation

- [Product requirements](docs/PRD.md)
- [Technical specification](docs/TECH_SPEC.md)
- [Implementation checklist](docs/features.json)
- [Firebase configuration example](firebase-config.example.js)

## Contributing

Bug reports and focused pull requests are welcome. Please do not include phone numbers, SMS codes, account credentials, or other personal information in issues or pull requests.

## License

No open-source license has been selected yet. Until a license is added, the source is publicly viewable but reuse rights are not granted by default.

## Disclaimer

This is an independent community project and is not affiliated with, endorsed by, or operated by Pickle, Inc. “Pickle” and related names belong to their respective owners.

---

## 简体中文简介

这是一个非官方的 Pickle 邀请链接接力池：访客可以拿取最新提交的邀请链接，注册完成后把自己的邀请链接贴回池子，帮助下一个人。系统会自动提取链接、去重，并把多次被反馈已满的链接沉到底部。

目前公开页面仍是浏览器本地预览模式，提交内容还不会在访客之间共享；Firebase 实时同步尚未正式启用。

## 繁體中文簡介

呢個係非官方嘅 Pickle 邀請連結接力池：訪客可以拎最新提交嘅邀請連結，註冊完成後再貼返自己條連結，幫下一個朋友。系統會自動抽取連結、去重，並將多次被回報已滿嘅連結沉到底部。

目前公開頁面仍然係瀏覽器本地預覽模式，提交內容未會喺訪客之間共享；Firebase 即時同步尚未正式啟用。

## 한국어 소개

이 프로젝트는 비공식 Pickle 초대 링크 릴레이 풀입니다. 가장 최근에 등록된 초대 링크를 사용해 가입한 뒤, 자신의 초대 링크를 다시 공유해 다음 사람을 도울 수 있습니다. 링크 자동 추출, 중복 방지, 마감 신고 기능을 제공합니다.

현재 공개 페이지는 브라우저 로컬 미리보기 모드이며, 제출한 링크가 방문자 간에 아직 공유되지 않습니다. Firebase 실시간 동기화는 아직 정식 활성화되지 않았습니다.

## 日本語紹介

このプロジェクトは、非公式の Pickle 招待リンク・リレープールです。最新投稿の招待リンクで登録した後、自分の招待リンクを共有して次の人を助けることができます。リンクの自動抽出、重複防止、満員報告に対応しています。

現在の公開ページはブラウザ内のプレビューモードで、投稿リンクは訪問者間でまだ共有されません。Firebase のリアルタイム同期はまだ正式に有効化されていません。
