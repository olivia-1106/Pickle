/**
 * Multi-locale dictionary (zh-CN, zh-HK, en, ko, ja), locale detection,
 * and colloquial relative time formatting for Pickle Invite Relay Pool.
 *
 * Implements docs/PRD.md §4.5 and docs/TECH_SPEC.md §6.
 */

export const SUPPORTED_LOCALES = Object.freeze(['zh-HK', 'zh-CN', 'en', 'ko', 'ja']);
export const DEFAULT_LOCALE = 'zh-HK';
export const LANG_STORAGE_KEY = 'pickle_lang';

export const LOCALE_LABELS = Object.freeze({
  'zh-HK': '繁中（粵語）',
  'zh-CN': '简体中文',
  en: 'English',
  ko: '한국어',
  ja: '日本語',
});

const ZH_HK_TAGS = ['zh-hk', 'zh-mo', 'zh-tw', 'zh-hant', 'yue'];

/**
 * Normalize an arbitrary BCP 47 tag or locale string to one of SUPPORTED_LOCALES.
 * Returns null if the input does not match any supported language family.
 *
 * @param {string | null | undefined} input
 * @returns {'zh-HK' | 'zh-CN' | 'en' | 'ko' | 'ja' | null}
 */
export function normalizeLocale(input) {
  if (typeof input !== 'string') return null;
  const tag = input.trim().toLowerCase().replace(/_/g, '-');
  if (!tag) return null;

  if (tag === 'zh-hk') return 'zh-HK';
  if (tag === 'zh-cn') return 'zh-CN';
  if (tag === 'en') return 'en';
  if (tag === 'ko') return 'ko';
  if (tag === 'ja') return 'ja';

  if (
    ZH_HK_TAGS.some((prefix) => tag === prefix || tag.startsWith(`${prefix}-`)) ||
    tag.includes('-hant')
  ) {
    return 'zh-HK';
  }
  if (tag === 'zh' || tag.startsWith('zh-')) {
    return 'zh-CN';
  }
  if (tag.startsWith('en-')) return 'en';
  if (tag.startsWith('ko-')) return 'ko';
  if (tag.startsWith('ja-')) return 'ja';

  return null;
}

/**
 * Safely read the stored locale preference from storage.
 *
 * @param {Storage | null | undefined} storage
 * @returns {'zh-HK' | 'zh-CN' | 'en' | 'ko' | 'ja' | null}
 */
export function getStoredLocale(storage = globalThis.localStorage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return null;
    return normalizeLocale(storage.getItem(LANG_STORAGE_KEY));
  } catch {
    return null;
  }
}

/**
 * Safely persist the user's locale preference to storage.
 *
 * @param {string} locale
 * @param {Storage | null | undefined} storage
 * @returns {'zh-HK' | 'zh-CN' | 'en' | 'ko' | 'ja'}
 */
export function saveLocale(locale, storage = globalThis.localStorage) {
  const normalized = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  try {
    if (storage && typeof storage.setItem === 'function') {
      storage.setItem(LANG_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore quota or privacy-mode storage errors.
  }
  return normalized;
}

/**
 * Detect active locale using priority:
 *   1. URL ?lang= query parameter
 *   2. localStorage preference
 *   3. navigator.languages / navigator.language
 *   4. Default fallback (zh-HK)
 *
 * @param {{
 *   search?: string,
 *   storage?: Storage | null,
 *   languages?: readonly string[] | null,
 * }} [options]
 * @returns {'zh-HK' | 'zh-CN' | 'en' | 'ko' | 'ja'}
 */
export function detectLocale(options = {}) {
  const search =
    options.search !== undefined
      ? options.search
      : (globalThis.location?.search ?? '');
  const storage =
    options.storage !== undefined
      ? options.storage
      : globalThis.localStorage;
  const languages =
    options.languages !== undefined
      ? options.languages
      : (globalThis.navigator?.languages?.length
          ? globalThis.navigator.languages
          : globalThis.navigator?.language
            ? [globalThis.navigator.language]
            : []);

  // 1. URL query param (?lang=)
  if (typeof search === 'string' && search.length > 0) {
    try {
      const params = new URLSearchParams(search);
      const fromQuery = normalizeLocale(params.get('lang'));
      if (fromQuery) return fromQuery;
    } catch {
      // Ignore malformed query strings.
    }
  }

  // 2. localStorage preference
  const fromStorage = getStoredLocale(storage);
  if (fromStorage) return fromStorage;

  // 3. Browser languages
  if (Array.isArray(languages)) {
    for (const candidate of languages) {
      const matched = normalizeLocale(candidate);
      if (matched) return matched;
    }
  }

  // 4. Default fallback
  return DEFAULT_LOCALE;
}

/**
 * Complete message dictionaries for all 5 supported locales.
 * Key sets are guaranteed identical across every locale with no empty strings.
 */
export const MESSAGES = Object.freeze({
  'zh-HK': Object.freeze({
    pageTitle: 'Pickle 邀請連結接力池',
    pageDescription: 'Pickle 邀請連結接力池：免登入快速拎取最新可用邀請連結，註冊後貼返自己條連結繼續接力。',
    skipToContent: '跳至主要內容',
    brandTitle: 'Pickle 接力池',
    langLabel: '語言',
    sharePageBtn: '分享本頁',
    sharePageCopied: '已複製本頁連結，可以開心 share 畀朋友啦！',

    marqueeAriaLabel: '接力提示',
    marqueeItem1: '一棒接一棒：註冊完記住貼返你條邀請連結上嚟',
    marqueeItem2: '開唔到或者話滿咗？返轉頭試下下一條啦！',
    marqueeItem3: '只會提取官方邀請連結，唔會保存原始個人訊息',

    heroTitle: 'Pickle 邀請連結接力池',
    heroSubtitle: '免登入即拎最新可用邀請連結，註冊完成後歡迎貼返你條連結，一齊幫下一個朋友。',
    heroCtaPool: '睇最新可用連結',
    heroCtaSubmit: '貼上我條連結',
    statsAriaLabel: '即時統計',
    statActiveLabel: '池中可用',
    statTodayLabel: '今日新增',
    statStatusLabel: '更新狀態',
    statStatusLive: '即時更新中',
    statStatusPreview: '本機預覽模式',
    statStatusConnecting: '連線中…',
    statStatusError: '連線異常',

    latestTitle: '最新一棒',
    latestBadge: '最新',
    latestEmpty: '暫時未有可用嘅最新一棒，歡迎貼上第一條連結！',

    copyBtn: '複製',
    openBtn: '開啟',
    copyAndOpen: '複製並開啟',
    toastCopied: '連結已複製喇！',
    toastCopiedOpening: '複製咗喇，幫你開緊註冊頁…',
    toastCopyFailed: '自動複製唔到，請長按或全選下面個框手動複製。',
    manualCopyLabel: '手動複製連結',
    manualCopyClose: '收起',

    submitTitle: '接力分享你嘅連結',
    submitHint: '成段邀請文案貼上嚟就得，唔使自己搵條連結，系統會自動抽返出嚟。',
    submitInputLabel: '貼上邀請文案或連結',
    submitPlaceholder: '成段貼上包含 pickle.com/i/... 嘅邀請訊息，系統會自動幫你抽出連結',
    submitBtn: '提交分享，多謝晒！',
    submitCooldown: '冷卻中（{seconds} 秒）',
    submitPreviewLabel: '已辨識連結：',
    submitMultiNotice: '偵測到 {count} 條有效連結，只會提取第一條：{url}',
    submitPrivacyNote: '只會保存標準化嘅邀請連結，唔會留低你貼上嘅原始文字或個人資料。',
    submitErrorEmpty: '請先貼上邀請文案或者 pickle.com/i/... 連結。',
    submitErrorInvalid: '搵唔到有效嘅 Pickle 邀請連結（只接受 pickle.com/i/邀請碼）。',
    submitErrorDuplicate: '呢條連結已經喺池入面喇，多謝你熱心分享！',
    submitErrorCooldown: '啱啱先交完，麻煩等多 {seconds} 秒先再分享。',
    submitErrorGeneric: '提交唔到，請稍後再試一次。',
    submitSuccess: '多謝晒！你嘅連結已經成功接力置頂。',

    poolTitle: '可用連結池',
    poolCountLabel: '{count} 條可用',
    poolLoading: '載入緊最新邀請連結…',
    poolEmptyTitle: '暫時未有可用連結',
    poolEmptyDesc: '做第一個接力嘅朋友啦！貼上你嘅邀請連結，幫後來嘅人開個靚頭。',
    poolErrorTitle: '暫時讀取唔到連結池',
    poolErrorDesc: '可能網絡唔穩陣，㩒下面個掣再試下啦。',
    retryBtn: '重試',
    networkRestored: '網絡連線已恢復，正在重新連接連結池…',

    reportBtn: '報滿咗／失效',
    reportedBtn: '已回報',
    reportCountLabel: '已有 {count} 人回報',
    reportSuccess: '收到你嘅回報喇，多謝幫手保持池子乾淨！',
    reportDuplicate: '你已經回報過呢條連結喇。',
    reportExhausted: '呢條連結夠 3 次回報，已經自動移落去「似係滿咗」區。',
    reportError: '回報失敗，請稍後再試。',

    exhaustedSectionTitle: '似係滿咗（{count}）',
    exhaustedBadge: '似係滿咗',
    exhaustedTip: '開唔到或者話滿咗？返轉頭試下下一條啦！',
    exhaustedEmpty: '暫時未有疑似滿額嘅連結。',

    guideAriaLabel: '教學與須知',
    stepsTitle: '3 步驟接力',
    step1: '揀最新一條可用連結複製並開啟。',
    step2: '喺 Pickle 完成註冊流程。',
    step3: '返嚟貼上你嘅邀請連結繼續接力。',
    rulesTitle: '接力須知',
    rule1: '名額有限，先到先得。',
    rule2: '開唔到或者話滿咗？返轉頭試下下一條啦！',
    rule3: '切勿貼上個人敏感資訊。',

    footerDisclaimer: '連結由訪客提供，實際名額請以 Pickle 頁面為準。',
    footerShareBtn: '複製本頁連結',

    timeJustNow: '啱啱',
  }),

  'zh-CN': Object.freeze({
    pageTitle: 'Pickle 邀请链接接力池',
    pageDescription: 'Pickle 邀请链接接力池：免登录快速获取最新可用邀请链接，注册后贴回自己的链接继续接力。',
    skipToContent: '跳至主要内容',
    brandTitle: 'Pickle 接力池',
    langLabel: '语言',
    sharePageBtn: '分享本页',
    sharePageCopied: '已复制本页链接，欢迎分享给朋友！',

    marqueeAriaLabel: '接力提示',
    marqueeItem1: '一棒接一棒：注册完记得贴回你的邀请链接',
    marqueeItem2: '如果提示已满，回到池子换下一条试试就好。',
    marqueeItem3: '仅提取官方邀请链接，不会保存原始个人信息',

    heroTitle: 'Pickle 邀请链接接力池',
    heroSubtitle: '免登录获取最新可用邀请链接，注册完成后欢迎贴回你的链接，一起帮助下一位朋友。',
    heroCtaPool: '查看最新可用链接',
    heroCtaSubmit: '提交我的链接',
    statsAriaLabel: '实时统计',
    statActiveLabel: '池中可用',
    statTodayLabel: '今日新增',
    statStatusLabel: '更新状态',
    statStatusLive: '实时更新中',
    statStatusPreview: '本地预览模式',
    statStatusConnecting: '连接中…',
    statStatusError: '连接异常',

    latestTitle: '最新一棒',
    latestBadge: '最新',
    latestEmpty: '暂无可用的最新一棒，欢迎提交第一条链接！',

    copyBtn: '复制',
    openBtn: '打开',
    copyAndOpen: '复制并打开',
    toastCopied: '链接已复制！',
    toastCopiedOpening: '链接已复制，正在打开注册…',
    toastCopyFailed: '无法自动复制，请长按或全选下方输入框手动复制。',
    manualCopyLabel: '手动复制链接',
    manualCopyClose: '收起',

    submitTitle: '接力分享你的链接',
    submitHint: '把完整邀请文案整段粘贴进来就行，系统会自动提取链接。',
    submitInputLabel: '粘贴邀请文案或链接',
    submitPlaceholder: '在此粘贴包含 pickle.com/i/... 的邀请信息，系统会自动提取链接',
    submitBtn: '提交分享链接，谢谢您',
    submitCooldown: '冷却中（{seconds} 秒）',
    submitPreviewLabel: '已识别链接：',
    submitMultiNotice: '检测到 {count} 条有效链接，将仅提取第一条：{url}',
    submitPrivacyNote: '仅保存标准化后的邀请链接，不会留存您粘贴的原始文案或个人信息。',
    submitErrorEmpty: '请先粘贴邀请文案或 pickle.com/i/... 链接。',
    submitErrorInvalid: '未找到有效的 Pickle 邀请链接（仅接受 pickle.com/i/邀请码）。',
    submitErrorDuplicate: '该链接已在池中，感谢您的热心分享！',
    submitErrorCooldown: '刚刚提交过，请等待 {seconds} 秒后再试。',
    submitErrorGeneric: '提交失败，请稍后重试。',
    submitSuccess: '非常感谢！您的链接已成功接力置顶。',

    poolTitle: '可用链接池',
    poolCountLabel: '{count} 条可用',
    poolLoading: '正在加载最新邀请链接…',
    poolEmptyTitle: '暂时没有可用链接',
    poolEmptyDesc: '成为第一个接力的朋友吧！粘贴你的邀请链接帮助后来者。',
    poolErrorTitle: '暂时无法读取链接池',
    poolErrorDesc: '可能是网络不稳定，请点击下方按钮重试。',
    retryBtn: '重试',
    networkRestored: '网络连接已恢复，正在重新连接链接池…',

    reportBtn: '反馈已满 / 失效',
    reportedBtn: '已反馈',
    reportCountLabel: '已有 {count} 人反馈',
    reportSuccess: '已收到您的反馈，感谢协助维护链接池！',
    reportDuplicate: '您已经反馈过这条链接了。',
    reportExhausted: '该链接已满 3 次反馈，已自动移至底部“疑似已满”区域。',
    reportError: '反馈失败，请稍后重试。',

    exhaustedSectionTitle: '疑似已满（{count}）',
    exhaustedBadge: '疑似已满',
    exhaustedTip: '如果提示已满，回到池子换下一条试试就好。',
    exhaustedEmpty: '暂无疑似已满的链接。',

    guideAriaLabel: '教学与须知',
    stepsTitle: '3 步骤接力',
    step1: '选择最新一条可用链接并复制打开。',
    step2: '在 Pickle 完成注册流程。',
    step3: '回来粘贴你的邀请链接继续接力。',
    rulesTitle: '接力须知',
    rule1: '名额有限，先到先得。',
    rule2: '如果提示已满，回到池子换下一条试试就好。',
    rule3: '切勿粘贴个人敏感信息。',

    footerDisclaimer: '链接由访客提供，实际名额请以 Pickle 页面为准。',
    footerShareBtn: '复制本页链接',

    timeJustNow: '刚刚',
  }),

  en: Object.freeze({
    pageTitle: 'Pickle Invite Relay Pool',
    pageDescription: 'Community relay pool for Pickle invite links: grab the latest working link without signing in, then pass yours forward.',
    skipToContent: 'Skip to main content',
    brandTitle: 'Pickle Relay',
    langLabel: 'Language',
    sharePageBtn: 'Share page',
    sharePageCopied: 'Page link copied! Feel free to share it with friends.',

    marqueeAriaLabel: 'Relay tips',
    marqueeItem1: 'Pass it on: drop your own invite link back here after signing up',
    marqueeItem2: 'Full or expired? Just try the next one in the pool.',
    marqueeItem3: 'Only official invite links are extracted — raw messages are never saved',

    heroTitle: 'Pickle Invite Relay Pool',
    heroSubtitle: 'Grab a fresh invite link with no login required. Once you finish signing up, share yours to help the next person.',
    heroCtaPool: 'Browse live links',
    heroCtaSubmit: 'Share my link',
    statsAriaLabel: 'Live stats',
    statActiveLabel: 'Available',
    statTodayLabel: 'Added today',
    statStatusLabel: 'Status',
    statStatusLive: 'Live updates',
    statStatusPreview: 'Local preview',
    statStatusConnecting: 'Connecting…',
    statStatusError: 'Connection issue',

    latestTitle: 'Latest drop',
    latestBadge: 'Latest',
    latestEmpty: 'No active links yet — be the first to share one!',

    copyBtn: 'Copy',
    openBtn: 'Open',
    copyAndOpen: 'Copy & Open',
    toastCopied: 'Link copied!',
    toastCopiedOpening: 'Copied! Opening sign-up…',
    toastCopyFailed: 'Auto-copy blocked. Select and copy the link from the box below.',
    manualCopyLabel: 'Copy link manually',
    manualCopyClose: 'Close',

    submitTitle: 'Pass your link forward',
    submitHint: 'Paste the full invite message — we’ll extract the link automatically.',
    submitInputLabel: 'Paste invite message or link',
    submitPlaceholder: 'Paste a message containing pickle.com/i/... here',
    submitBtn: 'Share my link',
    submitCooldown: 'Cooldown ({seconds}s)',
    submitPreviewLabel: 'Detected link:',
    submitMultiNotice: 'Found {count} valid links. Only the first will be used: {url}',
    submitPrivacyNote: 'Only the normalized invite link is stored — never your raw pasted text or personal info.',
    submitErrorEmpty: 'Please paste an invite message or pickle.com/i/... link first.',
    submitErrorInvalid: 'No valid Pickle invite link found (only pickle.com/i/<code> is accepted).',
    submitErrorDuplicate: 'This link is already in the pool. Thanks for sharing!',
    submitErrorCooldown: 'Please wait {seconds}s before submitting another link.',
    submitErrorGeneric: 'Could not submit your link. Please try again.',
    submitSuccess: 'Thank you! Your link is now at the top of the pool.',

    poolTitle: 'Available links',
    poolCountLabel: '{count} available',
    poolLoading: 'Loading latest invite links…',
    poolEmptyTitle: 'No active links yet',
    poolEmptyDesc: 'Be the first to start the relay by sharing your invite link above.',
    poolErrorTitle: 'Could not load the pool',
    poolErrorDesc: 'The network may be unstable. Please try again.',
    retryBtn: 'Retry',
    networkRestored: 'Connection restored. Reconnecting to the pool…',

    reportBtn: 'Report full / invalid',
    reportedBtn: 'Reported',
    reportCountLabel: '{count} reported',
    reportSuccess: 'Thanks for reporting! You help keep the pool fresh.',
    reportDuplicate: 'You have already reported this link.',
    reportExhausted: 'This link reached 3 reports and moved to Likely full.',
    reportError: 'Report failed. Please try again.',

    exhaustedSectionTitle: 'Likely full ({count})',
    exhaustedBadge: 'Likely full',
    exhaustedTip: 'Full or expired? Just try the next one in the pool.',
    exhaustedEmpty: 'No likely-full links right now.',

    guideAriaLabel: 'Guide and notes',
    stepsTitle: '3-step relay',
    step1: 'Copy and open the latest available link.',
    step2: 'Complete sign-up on Pickle.',
    step3: 'Come back and paste your own invite link.',
    rulesTitle: 'Relay notes',
    rule1: 'Spots are limited and first-come, first-served.',
    rule2: 'Full or expired? Just try the next one in the pool.',
    rule3: 'Never paste sensitive personal information.',

    footerDisclaimer: 'Links are community-submitted. Check the Pickle page for real-time availability.',
    footerShareBtn: 'Copy page link',

    timeJustNow: 'just now',
  }),

  ko: Object.freeze({
    pageTitle: 'Pickle 초대 링크 릴레이 풀',
    pageDescription: '로그인 없이 최신 Pickle 초대 링크를 바로 찾고, 가입 후 내 링크를 다시 공유하는 커뮤니티 릴레이 풀입니다.',
    skipToContent: '본문으로 건너뛰기',
    brandTitle: 'Pickle 릴레이',
    langLabel: '언어',
    sharePageBtn: '페이지 공유',
    sharePageCopied: '현재 페이지 링크를 복사했어요!',

    marqueeAriaLabel: '릴레이 안내',
    marqueeItem1: '가입을 마쳤다면 내 초대 링크도 풀에 공유해 주세요',
    marqueeItem2: '마감됐다면 목록에서 다음 링크를 눌러 보세요.',
    marqueeItem3: '공식 초대 링크만 추출하며 원본 메시지는 저장하지 않아요',

    heroTitle: 'Pickle 초대 링크 릴레이 풀',
    heroSubtitle: '로그인 없이 최신 초대 링크를 바로 받아 가세요. 가입 후 내 링크를 남겨 다음 분에게 릴레이해 주세요.',
    heroCtaPool: '최신 링크 보기',
    heroCtaSubmit: '내 링크 공유하기',
    statsAriaLabel: '실시간 통계',
    statActiveLabel: '사용 가능',
    statTodayLabel: '오늘 추가',
    statStatusLabel: '업데이트 상태',
    statStatusLive: '실시간 동기화 중',
    statStatusPreview: '로컬 미리보기',
    statStatusConnecting: '연결 중…',
    statStatusError: '연결 오류',

    latestTitle: '가장 최신 링크',
    latestBadge: '최신',
    latestEmpty: '아직 등록된 링크가 없어요. 첫 번째 링크를 공유해 주세요!',

    copyBtn: '복사',
    openBtn: '열기',
    copyAndOpen: '복사하고 열기',
    toastCopied: '링크를 복사했어요!',
    toastCopiedOpening: '복사했어요! 가입 페이지를 여는 중…',
    toastCopyFailed: '자동 복사에 실패했어요. 아래 입력창에서 직접 선택해 복사해 주세요.',
    manualCopyLabel: '직접 링크 복사',
    manualCopyClose: '닫기',

    submitTitle: '내 링크로 릴레이 이어가기',
    submitHint: '전체 초대 문구를 그대로 붙여넣어 주세요. 링크만 자동으로 추출해요.',
    submitInputLabel: '초대 문구 또는 링크 붙여넣기',
    submitPlaceholder: 'pickle.com/i/... 링크가 포함된 문구를 붙여넣어 주세요',
    submitBtn: '링크 공유하기',
    submitCooldown: '대기 중 ({seconds}초)',
    submitPreviewLabel: '인식된 링크:',
    submitMultiNotice: '유효한 링크 {count}개를 찾았어요. 첫 번째 링크만 등록합니다: {url}',
    submitPrivacyNote: '정규화된 초대 링크만 저장하며 붙여넣은 원본 문구나 개인정보는 저장하지 않아요.',
    submitErrorEmpty: '먼저 초대 문구나 pickle.com/i/... 링크를 붙여넣어 주세요.',
    submitErrorInvalid: '유효한 Pickle 초대 링크를 찾지 못했어요 (pickle.com/i/코드만 허용).',
    submitErrorDuplicate: '이미 등록된 링크예요. 공유해 주셔서 감사합니다!',
    submitErrorCooldown: '잠시 후 {seconds}초 뒤에 다시 공유해 주세요.',
    submitErrorGeneric: '제출에 실패했어요. 잠시 후 다시 시도해 주세요.',
    submitSuccess: '감사합니다! 링크가 목록 맨 위에 등록되었어요.',

    poolTitle: '사용 가능한 링크 풀',
    poolCountLabel: '{count}개 가능',
    poolLoading: '최신 초대 링크를 불러오는 중…',
    poolEmptyTitle: '사용 가능한 링크가 아직 없어요',
    poolEmptyDesc: '위 입력창에 초대 링크를 공유해 첫 릴레이를 시작해 보세요.',
    poolErrorTitle: '링크 풀을 불러오지 못했어요',
    poolErrorDesc: '네트워크 상태가 불안정할 수 있어요. 다시 시도해 주세요.',
    retryBtn: '다시 시도',
    networkRestored: '네트워크 연결이 복구되어 링크 풀에 다시 연결하는 중…',

    reportBtn: '마감/오류 신고',
    reportedBtn: '신고됨',
    reportCountLabel: '{count}명 신고',
    reportSuccess: '신고가 접수되었어요. 감사합니다!',
    reportDuplicate: '이미 신고한 링크예요.',
    reportExhausted: '신고 3건이 누적되어 ‘마감 추정’ 영역으로 이동했어요.',
    reportError: '신고에 실패했어요. 잠시 후 다시 시도해 주세요.',

    exhaustedSectionTitle: '마감 추정 ({count})',
    exhaustedBadge: '마감 추정',
    exhaustedTip: '마감됐다면 목록에서 다음 링크를 눌러 보세요.',
    exhaustedEmpty: '마감 추정 링크가 아직 없어요.',

    guideAriaLabel: '이용 안내 및 유의사항',
    stepsTitle: '3단계 릴레이',
    step1: '최신 링크를 복사해서 열기.',
    step2: 'Pickle에서 가입을 완료하기.',
    step3: '돌아와서 내 초대 링크를 붙여넣어 공유하기.',
    rulesTitle: '이용 안내',
    rule1: '초대 정원은 한정되어 있어 선착순입니다.',
    rule2: '마감됐다면 목록에서 다음 링크를 눌러 보세요.',
    rule3: '민감한 개인정보는 절대 붙여넣지 마세요.',

    footerDisclaimer: '링크는 방문자가 제공하며 실제 잔여 정원은 Pickle 페이지 기준입니다.',
    footerShareBtn: '페이지 링크 복사',

    timeJustNow: '방금',
  }),

  ja: Object.freeze({
    pageTitle: 'Pickle 招待リンクリレープール',
    pageDescription: 'ログイン不要で最新のPickle招待リンクを取得し、登録後は自分のリンクを次の人へつなぐコミュニティリレープールです。',
    skipToContent: 'メインコンテンツへ移動',
    brandTitle: 'Pickle リレー',
    langLabel: '言語',
    sharePageBtn: 'ページを共有',
    sharePageCopied: 'このページのリンクをコピーしました！',

    marqueeAriaLabel: 'リレーのヒント',
    marqueeItem1: '登録が終わったら、あなたの招待リンクもここに共有してください',
    marqueeItem2: '満員や無効だった場合は、次のリンクをお試しください。',
    marqueeItem3: '公式招待リンクのみを抽出し、元のメッセージは保存しません',

    heroTitle: 'Pickle 招待リンクリレープール',
    heroSubtitle: 'ログイン不要で最新の招待リンクをすぐ取得できます。登録後は自分のリンクを投稿して次の人へつなぎましょう。',
    heroCtaPool: '最新リンクを見る',
    heroCtaSubmit: '自分のリンクを共有',
    statsAriaLabel: 'リアルタイム統計',
    statActiveLabel: '利用可能',
    statTodayLabel: '本日の追加',
    statStatusLabel: '更新状態',
    statStatusLive: 'リアルタイム更新中',
    statStatusPreview: 'ローカルプレビュー',
    statStatusConnecting: '接続中…',
    statStatusError: '接続エラー',

    latestTitle: '最新の一本',
    latestBadge: '最新',
    latestEmpty: '現在利用できるリンクがありません。最初のリンクを共有してください！',

    copyBtn: 'コピー',
    openBtn: '開く',
    copyAndOpen: 'コピーして開く',
    toastCopied: 'リンクをコピーしました！',
    toastCopiedOpening: 'コピーしました。登録ページを開いています…',
    toastCopyFailed: '自動コピーに失敗しました。下の入力欄から手動でコピーしてください。',
    manualCopyLabel: '手動でコピー',
    manualCopyClose: '閉じる',

    submitTitle: 'あなたのリンクをリレーする',
    submitHint: '招待メッセージをそのまま貼り付けてください。リンクだけを自動で抽出します。',
    submitInputLabel: '招待メッセージまたはリンクを貼り付け',
    submitPlaceholder: 'pickle.com/i/... を含む招待メッセージを貼り付けてください',
    submitBtn: 'リンクを共有する',
    submitCooldown: '待機中（あと {seconds} 秒）',
    submitPreviewLabel: '検出されたリンク：',
    submitMultiNotice: '{count} 件の有効なリンクを検出しました。最初の 1 件のみ使用します：{url}',
    submitPrivacyNote: '正規化された招待リンクのみを保存し、元の文章や個人情報は保存しません。',
    submitErrorEmpty: '招待メッセージまたは pickle.com/i/... のリンクを貼り付けてください。',
    submitErrorInvalid: '有効な Pickle 招待リンクが見つかりませんでした（pickle.com/i/コード のみ対象）。',
    submitErrorDuplicate: 'このリンクはすでに登録されています。共有ありがとうございます！',
    submitErrorCooldown: 'あと {seconds} 秒お待ちいただいてから再送信してください。',
    submitErrorGeneric: '送信できませんでした。しばらくしてからもう一度お試しください。',
    submitSuccess: 'ありがとうございます！リンクを先頭に追加しました。',

    poolTitle: '利用可能なリンク一覧',
    poolCountLabel: '{count} 件利用可能',
    poolLoading: '最新の招待リンクを読み込んでいます…',
    poolEmptyTitle: '利用できるリンクがまだありません',
    poolEmptyDesc: '上の入力欄から招待リンクを共有して、最初のリレーを始めましょう。',
    poolErrorTitle: 'リンク一覧を読み込めませんでした',
    poolErrorDesc: '通信環境をご確認のうえ、もう一度お試しください。',
    retryBtn: '再試行',
    networkRestored: 'ネットワーク接続が復旧しました。プールに再接続しています…',

    reportBtn: '満員・無効を報告',
    reportedBtn: '報告済み',
    reportCountLabel: '{count} 件の報告',
    reportSuccess: 'ご報告ありがとうございます！',
    reportDuplicate: 'このリンクはすでに報告済みです。',
    reportExhausted: '報告が 3 件に達したため「満員の可能性あり」へ移動しました。',
    reportError: '報告に失敗しました。しばらくしてからお試しください。',

    exhaustedSectionTitle: '満員の可能性あり（{count}）',
    exhaustedBadge: '満員の可能性あり',
    exhaustedTip: '満員や無効だった場合は、次のリンクをお試しください。',
    exhaustedEmpty: '満員の可能性があるリンクは現在ありません。',

    guideAriaLabel: '使い方と注意事項',
    stepsTitle: '3 ステップリレー',
    step1: '最新の利用可能リンクをコピーして開く。',
    step2: 'Pickle で登録を完了する。',
    step3: '戻ってきて自分の招待リンクを貼り付ける。',
    rulesTitle: 'リレーの注意事項',
    rule1: '招待枠には限りがあり、先着順です。',
    rule2: '満員や無効だった場合は、次のリンクをお試しください。',
    rule3: '個人情報は絶対に貼り付けないでください。',

    footerDisclaimer: 'リンクはユーザー提供です。実際の空き状況は Pickle のページでご確認ください。',
    footerShareBtn: 'このページのリンクをコピー',

    timeJustNow: 'たった今',
  }),
});

/**
 * Look up a localized message and interpolate `{key}` placeholders.
 *
 * @param {string} locale
 * @param {string} key
 * @param {Record<string, string | number>} [params]
 * @returns {string}
 */
export function t(locale, key, params) {
  const activeLocale = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  const dict = MESSAGES[activeLocale] ?? MESSAGES[DEFAULT_LOCALE];
  const fallback = MESSAGES[DEFAULT_LOCALE];
  const template =
    typeof dict[key] === 'string'
      ? dict[key]
      : typeof fallback[key] === 'string'
        ? fallback[key]
        : key;

  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, token) =>
    Object.prototype.hasOwnProperty.call(params, token) ? String(params[token]) : match
  );
}

/**
 * Convert supported timestamp inputs into epoch milliseconds.
 *
 * @param {Date | number | string | { toDate?: () => Date, seconds?: number } | null | undefined} value
 * @returns {number | null}
 */
function toEpochMs(value) {
  if (value == null) return null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === 'object') {
    if (typeof value.toDate === 'function') {
      const date = value.toDate();
      if (date instanceof Date && Number.isFinite(date.getTime())) {
        return date.getTime();
      }
    }
    if (typeof value.seconds === 'number' && Number.isFinite(value.seconds)) {
      return value.seconds * 1000;
    }
  }
  return null;
}

/**
 * Colloquial Cantonese tweaks for Intl.RelativeTimeFormat('zh-HK', { numeric: 'auto' }).
 *
 * @param {string} formatted
 * @returns {string}
 */
function refineCantoneseRelativeTime(formatted) {
  return formatted
    .replaceAll('昨天', '尋日')
    .replaceAll('昨日', '尋日')
    .replaceAll('前天', '前日')
    .replaceAll('明天', '聽日')
    .replaceAll('明日', '聽日')
    .replaceAll('後天', '後日')
    .replaceAll('小時前', '個鐘前')
    .replaceAll('小時後', '個鐘後')
    .replaceAll('去年', '上年')
    .replaceAll('明年', '出年')
    .replaceAll('上週', '上個禮拜')
    .replaceAll('上星期', '上個禮拜')
    .replaceAll('下週', '下個禮拜')
    .replaceAll('週前', '個禮拜前')
    .replaceAll('週後', '個禮拜後')
    .replaceAll('剛才', '啱啱')
    .replaceAll('剛剛', '啱啱')
    .replaceAll('現在', '啱啱');
}

const rtfCache = new Map();

function getRelativeTimeFormatter(locale) {
  if (!rtfCache.has(locale)) {
    rtfCache.set(locale, new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }));
  }
  return rtfCache.get(locale);
}

/**
 * Format a timestamp relative to `now` in the given locale.
 * Uses Intl.RelativeTimeFormat with colloquial Cantonese refinements for zh-HK.
 *
 * @param {Date | number | string | { toDate?: () => Date, seconds?: number }} timestamp
 * @param {string} [locale=DEFAULT_LOCALE]
 * @param {number} [now=Date.now()]
 * @returns {string}
 */
export function formatRelativeTime(timestamp, locale = DEFAULT_LOCALE, now = Date.now()) {
  const targetMs = toEpochMs(timestamp);
  const nowMs = toEpochMs(now);
  if (targetMs === null || nowMs === null) return '';

  const activeLocale = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  const diffSeconds = (targetMs - nowMs) / 1000;
  const absSeconds = Math.abs(diffSeconds);

  if (absSeconds < 45) {
    return t(activeLocale, 'timeJustNow');
  }

  const rtf = getRelativeTimeFormatter(activeLocale);
  let value;
  let unit;

  if (absSeconds < 3570) {
    value = Math.round(diffSeconds / 60);
    unit = 'minute';
  } else if (absSeconds < 84600) {
    value = Math.round(diffSeconds / 3600);
    if (Math.abs(value) >= 24) {
      // 23.5–24h would round to 24 hours; express it as a day instead ("yesterday"/"1 day ago").
      value = Math.round(diffSeconds / 86400);
      unit = 'day';
    } else {
      unit = 'hour';
    }
  } else if (absSeconds < 604800) {
    value = Math.round(diffSeconds / 86400);
    unit = 'day';
  } else if (absSeconds < 2592000) {
    value = Math.round(diffSeconds / 604800);
    unit = 'week';
  } else if (absSeconds < 31536000) {
    value = Math.round(diffSeconds / 2592000);
    unit = 'month';
  } else {
    value = Math.round(diffSeconds / 31536000);
    unit = 'year';
  }

  const formatted = rtf.format(value, unit);
  return activeLocale === 'zh-HK' ? refineCantoneseRelativeTime(formatted) : formatted;
}

/**
 * Sync `<html lang>` and `<title>` with the selected locale.
 *
 * @param {string} locale
 * @param {Document | undefined} doc
 * @returns {'zh-HK' | 'zh-CN' | 'en' | 'ko' | 'ja'}
 */
export function applyDocumentLocale(locale, doc = globalThis.document) {
  const activeLocale = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  if (doc) {
    if (doc.documentElement) {
      doc.documentElement.lang = activeLocale;
    }
    doc.title = t(activeLocale, 'pageTitle');
  }
  return activeLocale;
}
