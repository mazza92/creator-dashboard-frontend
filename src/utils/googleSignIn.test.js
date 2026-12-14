jest.mock('firebase/auth', () => ({
  GoogleAuthProvider: class { setCustomParameters() {} },
  getRedirectResult: jest.fn(),
  signInWithPopup: jest.fn(),
  signInWithRedirect: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock('./api', () => ({
  __esModule: true,
  default: { post: jest.fn(() => Promise.resolve()) },
}));

import { getRedirectResult } from 'firebase/auth';
import {
  consumeGoogleRedirectResult,
  inAppBrowserName,
  isIOS,
  shouldUseGoogleRedirect,
  googleSignInErrorMessage,
  isIgnorableGoogleCancel,
  isRegionBlockedError,
} from './googleSignIn';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const IPHONE_GSA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7_16 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/438.6.976963367 Mobile/15E148 Safari/604.1';
const IPHONE_ECOSIA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5.2 Mobile/15E148 Safari/604.1 (Ecosia ios@12.6.0.3386)';
const DESKTOP_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36';
const INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0.0';

describe('googleSignIn helpers', () => {
  test('detects Google and Ecosia in-app browsers', () => {
    expect(inAppBrowserName(IPHONE_GSA)).toBe('Google');
    expect(inAppBrowserName(IPHONE_ECOSIA)).toBe('Ecosia');
    expect(inAppBrowserName(INSTAGRAM)).toBe('Instagram');
    expect(inAppBrowserName(IPHONE_SAFARI)).toBeNull();
    expect(inAppBrowserName(DESKTOP_CHROME)).toBeNull();
  });

  test('uses redirect on iPhone instead of a popup', () => {
    expect(isIOS(IPHONE_SAFARI)).toBe(true);
    expect(shouldUseGoogleRedirect(IPHONE_SAFARI)).toBe(true);
    expect(shouldUseGoogleRedirect(IPHONE_GSA)).toBe(true);
    expect(shouldUseGoogleRedirect(DESKTOP_CHROME)).toBe(false);
  });

  test('maps timeout and cancel codes', () => {
    expect(googleSignInErrorMessage({ code: 'auth/popup-timeout' })).toMatch(/didn't finish/i);
    expect(isIgnorableGoogleCancel({ code: 'auth/popup-closed-by-user' })).toBe(true);
    expect(isIgnorableGoogleCancel({ code: 'auth/popup-timeout' })).toBe(false);
    expect(isRegionBlockedError({ response: { status: 403, data: { error: 'Restricted region' } } }, 'Restricted region')).toBe(true);
    expect(googleSignInErrorMessage({ code: 'auth/redirect-timeout' })).toMatch(/didn't finish/i);
  });

  test('a caller that unmounted leaves the redirect user for the next one', async () => {
    const user = { email: 'creator@example.com' };
    getRedirectResult.mockResolvedValue({ user });
    const auth = { currentUser: null };
    await expect(consumeGoogleRedirectResult(auth, () => true)).resolves.toBeNull();
    await expect(consumeGoogleRedirectResult(auth)).resolves.toBe(user);
    await expect(consumeGoogleRedirectResult(auth)).resolves.toBeNull();
  });
});

describe('Dec 2026 Google sign-in fixes', () => {
  const LARK = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7_12 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7.12 Mobile/15E148 Safari/604.1 Lark/8.9.15 LarkLocale/en_US';
  const BARE_IOS_WEBVIEW = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
  const IOS_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0.8154.57 Mobile/15E148 Safari/604.1';
  const ANDROID_WEBVIEW = 'Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36';
  const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';

  test('Lark, bare iOS web views and Android web views are in-app browsers; real browsers are not', () => {
    const { inAppBrowserName: name } = require('./googleSignIn');
    expect(name(LARK, false)).toBe('Lark');
    expect(name(BARE_IOS_WEBVIEW, false)).toBe('this app');
    expect(name(BARE_IOS_WEBVIEW, true)).toBeNull(); // home-screen app, not an in-app browser
    expect(name(ANDROID_WEBVIEW, false)).toBe('this app');
    expect(name(IOS_CHROME, false)).toBeNull();
    expect(name(ANDROID_CHROME, false)).toBeNull();
    expect(name(DESKTOP_CHROME, false)).toBeNull();
    expect(name(IPHONE_SAFARI, false)).toBeNull();
  });

  test('in-app browsers get a link that opens the page in the real browser', () => {
    const { openInSystemBrowserUrl } = require('./googleSignIn');
    expect(openInSystemBrowserUrl('https://app.newcollab.co/login?x=1', IPHONE_GSA)).toBe('x-safari-https://app.newcollab.co/login?x=1');
    expect(openInSystemBrowserUrl('https://app.newcollab.co/login', ANDROID_CHROME)).toMatch(/^intent:\/\/app\.newcollab\.co\/login#Intent;scheme=https;package=com\.android\.chrome;end$/);
    expect(openInSystemBrowserUrl('https://app.newcollab.co/login', DESKTOP_CHROME)).toBeNull();
  });

  test('a popup that hangs or is blocked falls back to the full-page redirect', async () => {
    const fb = require('firebase/auth');
    const { startGoogleSignIn } = require('./googleSignIn');
    fb.signInWithPopup.mockRejectedValueOnce(Object.assign(new Error('blocked'), { code: 'auth/popup-blocked' }));
    fb.signInWithRedirect.mockImplementationOnce(() => new Promise(() => {}));
    jest.useFakeTimers();
    const p = startGoogleSignIn({});
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(fb.signInWithRedirect).toHaveBeenCalled();
    jest.advanceTimersByTime(20001);
    await expect(p).rejects.toMatchObject({ code: 'auth/redirect-timeout' });
    jest.useRealTimers();
    fb.signInWithPopup.mockRejectedValueOnce(Object.assign(new Error('closed'), { code: 'auth/popup-closed-by-user' }));
    fb.signInWithRedirect.mockClear();
    await expect(startGoogleSignIn({})).rejects.toMatchObject({ code: 'auth/popup-closed-by-user' });
    expect(fb.signInWithRedirect).not.toHaveBeenCalled();
  });

  test('a redirect flag left from long ago no longer keeps the button spinning', () => {
    const { googleRedirectPending } = require('./googleSignIn');
    sessionStorage.setItem('nc_google_redirect', `/login|${Date.now() - 11 * 60 * 1000}`);
    expect(googleRedirectPending()).toBe(false);
    expect(sessionStorage.getItem('nc_google_redirect')).toBeNull();
    sessionStorage.setItem('nc_google_redirect', `/login|${Date.now()}`);
    expect(googleRedirectPending()).toBe(true);
    sessionStorage.removeItem('nc_google_redirect');
  });
});
