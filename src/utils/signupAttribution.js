// First-touch signup attribution: remember where a visitor came from (TikTok ad, Google, email),
// then send it once after they sign up so we can report cost per approved creator per campaign/ad.
const KEY = 'nc_first_touch';
const SENT_KEY = 'nc_first_touch_sent';
const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_term', 'ttclid', 'gclid'];
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
// newcollab.co (marketing, Next) and app.newcollab.co (signup, CRA) don't share localStorage:
// a cookie on .newcollab.co carries the first touch from the homepage/ads landing to signup.
const COOKIE = 'nc_ft';

function cookieDomain() {
  try {
    const host = window.location.hostname || '';
    return host === 'newcollab.co' || host.endsWith('.newcollab.co') ? '; domain=.newcollab.co' : '';
  } catch {
    return '';
  }
}

function writeCookie(touch) {
  try {
    const value = encodeURIComponent(JSON.stringify(touch));
    document.cookie = `${COOKIE}=${value}; max-age=${MAX_AGE_MS / 1000}; path=/; SameSite=Lax${cookieDomain()}`;
  } catch {
    /* cookies blocked */
  }
}

function readCookie() {
  try {
    const hit = document.cookie.split('; ').find((c) => c.startsWith(`${COOKIE}=`));
    return hit ? JSON.parse(decodeURIComponent(hit.slice(COOKIE.length + 1))) : null;
  } catch {
    return null;
  }
}

// Where the visit came from when it's another site (Google, ChatGPT...): host + path, never our own pages.
export function externalReferrer(ref) {
  try {
    if (!ref) return '';
    const u = new URL(ref);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (!host || host === 'newcollab.co' || host.endsWith('.newcollab.co') || host === 'localhost') return '';
    return `${host}${u.pathname === '/' ? '' : u.pathname}`.slice(0, 200);
  } catch {
    return '';
  }
}

function saveTouch(touch) {
  try { localStorage.setItem(KEY, JSON.stringify(touch)); } catch { /* storage blocked */ }
  writeCookie(touch);
}

/**
 * Dec 2026: the first visit is recorded even without utm tags (organic Google, ChatGPT, direct), with the
 * external referrer and landing page. Our own signup buttons carry ?cta=<button> (not utm_*, which GA4 treats
 * as a new traffic source): the first button that led to signup is added to the same first touch.
 */
export function captureAttribution(search, pathname = '', referrer) {
  try {
    const params = search instanceof URLSearchParams ? search : new URLSearchParams(search || '');
    const found = {};
    PARAMS.forEach((k) => {
      const v = params.get(k);
      if (v) found[k] = v.slice(0, 300);
    });
    const existing = readAttribution();
    const fresh = existing && Date.now() - (existing.ts || 0) < MAX_AGE_MS;
    const cta = (params.get('cta') || '').slice(0, 60);
    if (fresh) {
      // First touch wins; only remember the first signup button they used.
      if (cta && !existing.cta) {
        const next = { ...existing, cta, cta_page: (params.get('source_page') || params.get('brand') || params.get('ref') || '').slice(0, 120) };
        saveTouch(next);
        return next;
      }
      return existing;
    }
    const ref = externalReferrer(referrer !== undefined ? referrer : (typeof document !== 'undefined' ? document.referrer : ''));
    const touch = {
      ...found,
      referrer: ref || (Object.keys(found).length ? '' : 'direct'),
      landing: pathname.slice(0, 200),
      ts: Date.now(),
    };
    if (!touch.referrer) delete touch.referrer;
    if (cta) {
      touch.cta = cta;
      touch.cta_page = (params.get('source_page') || params.get('brand') || params.get('ref') || '').slice(0, 120);
    }
    saveTouch(touch);
    return touch;
  } catch {
    return null;
  }
}

export function readAttribution() {
  let local = null;
  try {
    const raw = localStorage.getItem(KEY);
    local = raw ? JSON.parse(raw) : null;
  } catch {
    local = null;
  }
  const shared = readCookie();
  if (local && shared) return (shared.ts || 0) < (local.ts || 0) ? shared : local; // earliest touch wins
  return local || shared;
}

// Called on navigation: once a user is logged in, post the first touch one time.
export async function sendAttributionOnce(post) {
  try {
    if (localStorage.getItem(SENT_KEY) || !localStorage.getItem('userId')) return false;
    const touch = readAttribution();
    if (!touch) return false;
    localStorage.setItem(SENT_KEY, '1');
    await post('/api/me/attribution', { ...touch, ts: String(touch.ts || '') });
    return true;
  } catch {
    return false;
  }
}
