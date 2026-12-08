import { captureAttribution, externalReferrer, readAttribution, sendAttributionOnce } from './signupAttribution';

beforeEach(() => {
  localStorage.clear();
  document.cookie.split(';').forEach((c) => { document.cookie = `${c.split('=')[0].trim()}=; max-age=0; path=/`; });
});

test('an organic first visit is recorded with its referrer and landing page', () => {
  const t = captureAttribution('', '/brand/anua', 'https://www.google.com/');
  expect(t.referrer).toBe('google.com');
  expect(t.landing).toBe('/brand/anua');
  expect(t.utm_source).toBeUndefined();
});

test('our own pages are never the referrer; no referrer is direct', () => {
  expect(externalReferrer('https://newcollab.co/blog/x')).toBe('');
  expect(externalReferrer('https://app.newcollab.co/register')).toBe('');
  expect(captureAttribution('', '/', '').referrer).toBe('direct');
});

test('the first touch wins and the signup button is added to it', () => {
  captureAttribution('', '/brand/anua', 'https://chatgpt.com/');
  const t = captureAttribution('?ref=brand_page&cta=brand_hero&brand=anua', '/register/creator', 'https://newcollab.co/brand/anua');
  expect(t.referrer).toBe('chatgpt.com');
  expect(t.cta).toBe('brand_hero');
  expect(t.cta_page).toBe('anua');
  expect(readAttribution().landing).toBe('/brand/anua');
});

test('ad clicks keep their utm tags', () => {
  const t = captureAttribution('?utm_source=tiktok&utm_medium=paid&ttclid=abc', '/', '');
  expect(t.utm_source).toBe('tiktok');
  expect(t.referrer).toBeUndefined();
});

// Kept from before Dec 2026.
test('captures utm and ttclid, first touch wins', () => {
  captureAttribution('?utm_source=tiktok&utm_id=123&ttclid=abc', '/land-your-first-pr-package', '');
  captureAttribution('?utm_source=google', '/', '');
  const t = readAttribution();
  expect(t.utm_source).toBe('tiktok');
  expect(t.ttclid).toBe('abc');
  expect(t.landing).toBe('/land-your-first-pr-package');
});

test('a visit without tracking params is now recorded too (it used to be ignored)', () => {
  const t = captureAttribution('?search=glow', '/directory', 'https://www.bing.com/');
  expect(t.referrer).toBe('bing.com');
  expect(readAttribution().landing).toBe('/directory');
});

test('sends once, only when logged in', async () => {
  captureAttribution('?utm_source=tiktok', '/', '');
  const post = jest.fn().mockResolvedValue({});
  expect(await sendAttributionOnce(post)).toBe(false);
  localStorage.setItem('userId', '9');
  expect(await sendAttributionOnce(post)).toBe(true);
  expect(await sendAttributionOnce(post)).toBe(false);
  expect(post).toHaveBeenCalledTimes(1);
  expect(post.mock.calls[0][1].utm_source).toBe('tiktok');
});

test('cookie carries the touch to another subdomain (no localStorage there)', () => {
  captureAttribution('?utm_source=tiktok&utm_id=77', '/', '');
  localStorage.clear();
  expect(readAttribution().utm_id).toBe('77');
});
