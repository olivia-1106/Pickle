/**
 * Invite link extraction, strict validation, normalization, and SHA-256 hash module.
 * Implements docs/TECH_SPEC.md §3 for pickle.com/i/<code> links.
 *
 * Privacy guarantee: returned objects never include raw pasted message text.
 */

const INVITE_PATH_RE = /^\/i\/([A-Za-z0-9_-]{1,64})$/;
const ALLOWED_HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*pickle\.com$/;
const TRAILING_PUNCT_RE = /[.,;:!?)\]}。，！？）」】、』『》〉〕’”]+$/u;
const HAS_SCHEME_RE = /^[A-Za-z][A-Za-z0-9+.-]*:/;

// Exclude whitespace, HTML delimiters, CJK ideographs/punctuation, Kana, Hangul, and fullwidth forms
const STOP_CHAR_CLASS =
  '\\s<>"\'\\u1100-\\u11ff\\u3000-\\u30ff\\u3130-\\u318f\\u4e00-\\u9fff\\uac00-\\ud7af\\uff00-\\uffef';

// Match scheme URLs whole first so embedded "pickle.com/i/..." inside foreign paths is rejected.
const CANDIDATE_RE = new RegExp(
  `(?:[A-Za-z][A-Za-z0-9+.-]*:\\/\\/[^${STOP_CHAR_CLASS}]+` +
    `|(?:javascript|data|vbscript|file):[^${STOP_CHAR_CLASS}]+` +
    `|[A-Za-z0-9_@.-]*pickle\\.com(?:[^${STOP_CHAR_CLASS}]*))`,
  'gi'
);

const TRACKING_PARAM_NAMES = new Set(['fbclid', 'gclid']);

function isTrackingParam(key) {
  const lower = key.toLowerCase();
  return lower.startsWith('utm_') || TRACKING_PARAM_NAMES.has(lower);
}

/**
 * Trim trailing ASCII and CJK punctuation accidentally attached to a URL.
 */
export function trimTrailingPunctuation(raw) {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw.trim().replace(TRAILING_PUNCT_RE, '');
}

/**
 * Strictly validate and normalize a single candidate URL string.
 * Preserves invite code case, upgrades http: to https:, normalizes www.pickle.com to pickle.com,
 * strips default port, #hash, and tracking params (utm_*, fbclid, gclid), and sorts remaining params.
 *
 * @param {string} rawCandidate
 * @returns {{ ok: true, url: string, host: string, code: string } | { ok: false, reason: string }}
 */
export function validateAndNormalizeUrl(rawCandidate) {
  const cleaned = trimTrailingPunctuation(rawCandidate);
  if (!cleaned) {
    return { ok: false, reason: 'empty' };
  }

  let parseTarget = cleaned;
  if (!HAS_SCHEME_RE.test(parseTarget)) {
    parseTarget = `https://${parseTarget}`;
  }

  let parsed;
  try {
    parsed = new URL(parseTarget);
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'invalid_protocol' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'invalid_userinfo' };
  }

  if (parsed.port && parsed.port !== '443') {
    return { ok: false, reason: 'invalid_port' };
  }

  const rawHost = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOST_RE.test(rawHost)) {
    return { ok: false, reason: 'invalid_host' };
  }

  const normalizedHost = rawHost === 'www.pickle.com' ? 'pickle.com' : rawHost;

  // Preserve original path casing; only remove trailing slash(es) for exact /i/<code> matching.
  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  const pathMatch = INVITE_PATH_RE.exec(normalizedPath);
  if (!pathMatch) {
    return { ok: false, reason: 'invalid_path' };
  }

  const code = pathMatch[1];

  const keptParams = [];
  for (const [key, value] of parsed.searchParams.entries()) {
    if (!isTrackingParam(key)) {
      keptParams.push([key, value]);
    }
  }

  keptParams.sort((a, b) => {
    if (a[0] !== b[0]) {
      return a[0] < b[0] ? -1 : 1;
    }
    if (a[1] !== b[1]) {
      return a[1] < b[1] ? -1 : 1;
    }
    return 0;
  });

  const sortedSearchParams = new URLSearchParams();
  for (const [key, value] of keptParams) {
    sortedSearchParams.append(key, value);
  }
  const queryString = sortedSearchParams.toString();

  const canonical = `https://${normalizedHost}/i/${code}${queryString ? `?${queryString}` : ''}`;

  return {
    ok: true,
    url: canonical,
    host: normalizedHost,
    code,
  };
}

/**
 * Scan arbitrary pasted text and extract normalized, strictly validated Pickle invite links.
 * Deduplicates identical canonical URLs while preserving order of first appearance.
 * Never returns raw pasted message text or raw rejected candidate tokens.
 *
 * @param {string} text
 * @returns {{
 *   ok: boolean,
 *   primary: { url: string, host: string, code: string } | null,
 *   links: Array<{ url: string, host: string, code: string }>,
 *   totalCount: number,
 *   rejectedCount: number,
 *   reason: 'empty' | 'not_found' | 'invalid_url' | null
 * }}
 */
export function extractInviteLinks(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return {
      ok: false,
      primary: null,
      links: [],
      totalCount: 0,
      rejectedCount: 0,
      reason: 'empty',
    };
  }

  const links = [];
  const seen = new Set();
  let rejectedCount = 0;

  CANDIDATE_RE.lastIndex = 0;
  let match;
  while ((match = CANDIDATE_RE.exec(text)) !== null) {
    const candidate = match[0];
    const startIndex = match.index;

    // For scheme-less matches, reject paths embedded inside another domain (e.g., evil.com/pickle.com/i/abc).
    if (!HAS_SCHEME_RE.test(candidate) && startIndex > 0) {
      const prevChar = text[startIndex - 1];
      if (prevChar === '/' || prevChar === '\\') {
        rejectedCount += 1;
        continue;
      }
    }

    const result = validateAndNormalizeUrl(candidate);
    if (!result.ok) {
      rejectedCount += 1;
      continue;
    }

    if (!seen.has(result.url)) {
      seen.add(result.url);
      links.push({
        url: result.url,
        host: result.host,
        code: result.code,
      });
    }
  }

  if (links.length === 0) {
    return {
      ok: false,
      primary: null,
      links: [],
      totalCount: 0,
      rejectedCount,
      reason: rejectedCount > 0 ? 'invalid_url' : 'not_found',
    };
  }

  return {
    ok: true,
    primary: links[0],
    links,
    totalCount: links.length,
    rejectedCount,
    reason: null,
  };
}

/**
 * Compute lowercase hexadecimal SHA-256 hash of a normalized URL using Web Crypto API.
 * Works natively in modern browsers and Node.js 22 without external dependencies.
 *
 * @param {string} normalizedUrl
 * @returns {Promise<string>}
 */
export async function computeUrlHash(normalizedUrl) {
  if (typeof normalizedUrl !== 'string' || !normalizedUrl) {
    throw new Error('normalizedUrl must be a non-empty string');
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is not available');
  }
  const bytes = new TextEncoder().encode(normalizedUrl);
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Extract invite links from pasted text and attach SHA-256 urlHash to each valid link.
 *
 * @param {string} text
 */
export async function parseInviteMessage(text) {
  const extracted = extractInviteLinks(text);
  if (!extracted.ok) {
    return {
      ...extracted,
      urlHash: null,
    };
  }

  const hashedLinks = await Promise.all(
    extracted.links.map(async (link) => ({
      ...link,
      urlHash: await computeUrlHash(link.url),
    }))
  );

  return {
    ok: true,
    primary: hashedLinks[0],
    links: hashedLinks,
    urlHash: hashedLinks[0].urlHash,
    totalCount: hashedLinks.length,
    rejectedCount: extracted.rejectedCount,
    reason: null,
  };
}
