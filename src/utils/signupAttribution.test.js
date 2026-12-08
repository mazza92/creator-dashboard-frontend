import { captureAttribution, externalReferrer, readAttribution } from './signupAttribution';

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
