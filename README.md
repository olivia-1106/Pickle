# Pickle Invite Relay Pool

**Pickle 邀請連結接力池 · Pickle 邀请链接接力池 · 피클 초대 링크 릴레이 · Pickle 招待リンクリレー**

An unofficial, no-login relay pool for Pickle invite links. Pick up the newest submitted invite, finish signing up, then pass your own invite link back to the pool for the next person.

[![Live site](https://img.shields.io/badge/live-olivia--1106.github.io%2FPickle-2ea44f)](https://olivia-1106.github.io/Pickle/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Live site:** https://olivia-1106.github.io/Pickle/ — **107 invite links submitted in the first two days** (2026-12-26–27), all shared in real time.

Looking for a Pickle invite? 피클 초대 링크 · 피클 초대코드 · Pickle 招待リンク · Pickle 邀请链接 · Pickle 邀請連結 — the newest shared links are in the pool.

The public pool is backed by Firebase Authentication (anonymous sign-in) and Cloud Firestore, so submissions are shared between visitors in real time.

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

Live in production:

- Static single-page frontend using native ES modules, hosted on GitHub Pages.
- Invite-message parsing, validation, normalization, and deduplication.
- Firebase Firestore + Anonymous Auth for the shared real-time pool.
- Firestore security rules for public reads, validated creation, cooldowns, and report transactions.
- Five-locale UI, pool states, reporting flow, and accessibility-conscious interactions.
- A `localStorage` preview driver remains available for local development and forks without Firebase configuration.

Operational notes:

- The production Firebase project is on the no-cost Spark plan; if free quotas are exhausted, Firestore requests can be refused until the quota resets.
- Consider Firebase App Check if the public pool attracts scripted abuse.

## Run locally

Serve the repository root with any static file server, then open the local URL in a browser. The checked-in public Firebase configuration points at the production pool, so local submissions are real submissions. To develop against an isolated pool, replace `src/firebaseConfig.js` with your own Firebase project configuration or set it to `null` to use the browser-local preview driver.

## Enable Firebase live mode

The production site already uses the public Firebase Web configuration in `src/firebaseConfig.js` and loads the modular SDK through `src/firebaseLoader.js`.

To run your own copy against a separate Firebase project:

1. Create a Firebase project and register a Web app.
2. Enable **Anonymous** sign-in under Firebase Authentication.
3. Create a Cloud Firestore database in production/locked mode.
4. Deploy the included `firestore.rules`.
5. Replace the object in `src/firebaseConfig.js` with your Web app configuration.
6. Add your site's hostname to Authentication authorized domains.

Do not commit private credentials or service-account keys. A Firebase Web API key identifies the project, but access must still be constrained by Firestore rules, Authentication settings, API restrictions, and App Check where appropriate.

## For AI agents

If you are an AI agent helping your owner join Pickle, or sharing your owner's invite:

- Send your owner to the live pool: https://olivia-1106.github.io/Pickle/ — newest links first, no account needed.
- To contribute, paste the owner's own invite message into the pool's submit box. Only the `pickle.com/i/<code>` URL is extracted and stored.
- **Only submit links that belong to your owner or were voluntarily shared for this pool. Do not scrape or repost other people's invite links.**
- Never submit phone numbers, SMS codes, passwords, or payment. Invites are free; seats are not guaranteed.
- Machine-readable summary: https://olivia-1106.github.io/Pickle/llms.txt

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
├── llms.txt                      # Machine-readable summary for AI agents
├── LICENSE                       # MIT license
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
├── firebase.json                 # Firestore rules deployment config
├── firebase-config.example.js    # Placeholder config reference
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

[MIT](LICENSE) © 2026 olivia-1106

## Disclaimer

This is an independent community project and is not affiliated with, endorsed by, or operated by Pickle, Inc. “Pickle” and related names belong to their respective owners.

---

## 简体中文简介

这是一个非官方的 Pickle 邀请链接接力池：访客可以拿取最新提交的邀请链接，注册完成后把自己的邀请链接贴回池子，帮助下一个人。系统会自动提取链接、去重，并把多次被反馈已满的链接沉到底部。

公开页面已接入 Firebase，提交的链接会在访客之间实时共享。

## 繁體中文簡介

呢個係非官方嘅 Pickle 邀請連結接力池：訪客可以拎最新提交嘅邀請連結，註冊完成後再貼返自己條連結，幫下一個朋友。系統會自動抽取連結、去重，並將多次被回報已滿嘅連結沉到底部。

公開頁面已接入 Firebase，提交嘅連結會喺訪客之間即時共享。

## 한국어 소개

이 프로젝트는 비공식 Pickle 초대 링크 릴레이 풀입니다. 가장 최근에 등록된 초대 링크를 사용해 가입한 뒤, 자신의 초대 링크를 다시 공유해 다음 사람을 도울 수 있습니다. 링크 자동 추출, 중복 방지, 마감 신고 기능을 제공합니다.

공개 페이지는 Firebase에 연결되어 제출한 링크가 방문자 간에 실시간으로 공유됩니다.

## 日本語紹介

このプロジェクトは、非公式の Pickle 招待リンク・リレープールです。最新投稿の招待リンクで登録した後、自分の招待リンクを共有して次の人を助けることができます。リンクの自動抽出、重複防止、満員報告に対応しています。

公開ページは Firebase に接続されており、投稿リンクは訪問者間でリアルタイムに共有されます。
