import {
  RECORDER_MIME_CANDIDATES, THUMB_H, THUMB_W, cameraErrorKind, coverCrop, deviceKind, formatClock, introApiError,
  pickRecorderMime, thumbBands, uploadIntroFiles, uploadMime,
} from './introMedia';

const recorder = (supported) => ({ isTypeSupported: (m) => supported.includes(m) });

describe('pickRecorderMime', () => {
  test('prefers MP4 when the browser records it (Safari, recent Chrome)', () => {
    expect(pickRecorderMime(recorder(['video/mp4', 'video/webm;codecs=vp9,opus']))).toBe('video/mp4');
  });
  test('falls back to WebM VP9, then VP8', () => {
    expect(pickRecorderMime(recorder(['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8']))).toBe('video/webm;codecs=vp9,opus');
    expect(pickRecorderMime(recorder(['video/webm;codecs=vp8', 'video/webm']))).toBe('video/webm;codecs=vp8');
  });
  test('returns empty when nothing matches or MediaRecorder is missing', () => {
    expect(pickRecorderMime(recorder([]))).toBe('');
    expect(pickRecorderMime(null)).toBe('');
    expect(pickRecorderMime({ isTypeSupported: () => { throw new Error('x'); } })).toBe('');
  });
  test('mp4 is first in the candidate list', () => {
    expect(RECORDER_MIME_CANDIDATES[0]).toBe('video/mp4');
  });
});

test('uploadMime strips codecs and only allows mp4 / webm (what the backend accepts)', () => {
  expect(uploadMime('video/webm;codecs=vp9,opus')).toBe('video/webm');
  expect(uploadMime('video/mp4; codecs="avc1.42E01E"')).toBe('video/mp4');
  expect(uploadMime('video/quicktime')).toBe('');
  expect(uploadMime('video/x-matroska')).toBe('');
});

test('introApiError explains session and storage failures', () => {
  expect(introApiError({ response: { status: 401, data: { error: 'unauthorized' } } }, 'x')).toMatch(/session expired/);
  expect(introApiError({ response: { status: 502, data: { error: 'upload_unavailable' } } }, 'x')).toMatch(/unavailable/);
  expect(introApiError({ response: { status: 400, data: { success: false, error: 'take 2 is missing' } } }, 'x')).toBe('take 2 is missing');
  expect(introApiError(new Error('net'), 'fallback')).toBe('fallback');
});

describe('thumb geometry', () => {
  test('three stacked bands fill 540x960 exactly, with thin gaps', () => {
    const bands = thumbBands();
    expect(bands).toHaveLength(3);
    bands.forEach((b) => { expect(b.x).toBe(0); expect(b.w).toBe(THUMB_W); });
    expect(bands[0].y).toBe(0);
    expect(bands[1].y).toBe(bands[0].h + 4);
    expect(bands[2].y + bands[2].h).toBe(THUMB_H);
    expect(bands[0].h).toBe(317);
  });

  test('a portrait 720x1280 frame is cropped around its vertical center', () => {
    const c = coverCrop(720, 1280, 540, 317);
    expect(c.sx).toBe(0);
    expect(c.sw).toBe(720);
    expect(c.sh).toBeCloseTo(720 / (540 / 317), 5);
    expect(c.sy).toBeCloseTo((1280 - c.sh) / 2, 5);
  });

  test('a very wide frame is cropped around its horizontal center', () => {
    const c = coverCrop(2000, 300, 540, 317);
    expect(c.sy).toBe(0);
    expect(c.sh).toBe(300);
    expect(c.sw).toBeCloseTo(300 * (540 / 317), 5);
    expect(c.sx).toBeCloseTo((2000 - c.sw) / 2, 5);
  });
});

test('formatClock', () => {
  expect(formatClock(6400)).toBe('0:06');
  expect(formatClock(10000)).toBe('0:10');
  expect(formatClock(-5)).toBe('0:00');
});

test('cameraErrorKind maps getUserMedia errors to help screens', () => {
  expect(cameraErrorKind({ name: 'NotAllowedError' })).toBe('denied');
  expect(cameraErrorKind({ name: 'NotFoundError' })).toBe('missing');
  expect(cameraErrorKind({ name: 'NotReadableError' })).toBe('busy');
  expect(cameraErrorKind(null, { secure: false })).toBe('insecure');
  expect(cameraErrorKind(null, { hasApi: false })).toBe('unsupported');
});

test('deviceKind', () => {
  expect(deviceKind('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe('iphone');
  expect(deviceKind('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe('android');
  expect(deviceKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('desktop');
});

describe('uploadIntroFiles', () => {
  const blob = (n) => ({ size: n });
  afterEach(() => { delete global.fetch; });

  test('reuses the first batch for every file and resumes after a failure', async () => {
    const calls = [];
    const api = {
      post: jest.fn(async (url, body) => {
        calls.push(body);
        return { data: { success: true, upload_url: `https://s/up/${body.slot}`, public_url: `https://s/pub/${body.slot}`, batch: 'abc123' } };
      }),
    };
    let fail = true;
    global.fetch = jest.fn(async (url) => {
      if (url.endsWith('poster1') && fail) { fail = false; return { ok: false, status: 500 }; }
      return { ok: true, status: 200 };
    });
    const files = [
      { slot: 'take1', blob: blob(10), mime: 'video/mp4' },
      { slot: 'poster1', blob: blob(2), mime: 'image/jpeg' },
      { slot: 'thumb', blob: blob(3), mime: 'image/jpeg' },
    ];
    const state = { batch: '', done: {} };
    await expect(uploadIntroFiles(api, files, state)).rejects.toThrow('Upload failed (500)');
    expect(state.done).toEqual({ take1: 'https://s/pub/take1' });
    const progress = [];
    const urls = await uploadIntroFiles(api, files, state, (p) => progress.push(p.pct));
    expect(urls.thumb).toBe('https://s/pub/thumb');
    expect(calls[0].batch).toBeUndefined();
    calls.slice(1).forEach((c) => expect(c.batch).toBe('abc123'));
    expect(calls.filter((c) => c.slot === 'take1')).toHaveLength(1);
    expect(progress[progress.length - 1]).toBe(100);
    expect(global.fetch).toHaveBeenCalledWith('https://s/up/thumb', expect.objectContaining({ method: 'PUT', headers: { 'Content-Type': 'image/jpeg' } }));
  });
});
