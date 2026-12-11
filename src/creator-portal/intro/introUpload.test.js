import { backoffDelay, createUploadQueue } from './introUpload';

const blob = (n) => ({ size: n });
const okApi = (calls = []) => ({
  post: jest.fn(async (url, body) => {
    calls.push(body);
    return { data: { success: true, upload_url: `https://s/up/${body.slot}`, public_url: `https://s/pub/${body.slot}`, batch: 'abcdef0123456789' } };
  }),
});

test('backoff doubles up to a cap', () => {
  expect([1, 2, 3, 4].map((a) => backoffDelay(a))).toEqual([1000, 2000, 4000, 8000]);
  expect(backoffDelay(20)).toBe(30000);
});

test('uploads in the background, reuses the first batch, retries network failures', async () => {
  const calls = [];
  let failures = 2;
  const fetchImpl = jest.fn(async (url) => {
    if (url.endsWith('take1') && failures > 0) { failures -= 1; throw new Error('offline'); }
    return { ok: true, status: 200 };
  });
  const sleeps = [];
  const q = createUploadQueue(okApi(calls), { fetchImpl, sleep: async (ms) => { sleeps.push(ms); } });
  q.enqueue('take1', blob(10), 'video/mp4');
  q.enqueue('poster1', blob(2), 'image/jpeg');
  const urls = await q.settled(['take1', 'poster1']);
  expect(urls).toEqual({ take1: 'https://s/pub/take1', poster1: 'https://s/pub/poster1' });
  expect(sleeps).toEqual([1000, 2000]);
  expect(calls[0].batch).toBeUndefined();
  calls.slice(1).forEach((c) => expect(c.batch).toBe('abcdef0123456789'));
  expect(fetchImpl).toHaveBeenCalledWith('https://s/up/poster1', expect.objectContaining({ method: 'PUT', headers: { 'Content-Type': 'image/jpeg' } }));
  expect(q.snapshot()).toEqual({ total: 2, done: 2, retrying: false, error: '' });
});

test('a 4xx answer is final; retryFailed tries again', async () => {
  let reject = true;
  const api = {
    post: jest.fn(async (url, body) => {
      if (reject) { reject = false; const e = new Error('x'); e.response = { status: 400, data: { success: false, error: 'bad mime' } }; throw e; }
      return { data: { upload_url: `https://s/up/${body.slot}`, public_url: `https://s/pub/${body.slot}`, batch: 'b' } };
    }),
  };
  const q = createUploadQueue(api, { fetchImpl: async () => ({ ok: true, status: 200 }), sleep: async () => {} });
  q.enqueue('take1', blob(1), 'video/mp4');
  await expect(q.settled(['take1'])).rejects.toThrow('bad mime');
  q.retryFailed();
  await expect(q.settled(['take1'])).resolves.toEqual({ take1: 'https://s/pub/take1' });
});

test('a redo supersedes the older upload of that slot', async () => {
  const q = createUploadQueue(okApi(), { fetchImpl: async () => ({ ok: true, status: 200 }), sleep: async () => {} });
  q.enqueue('take2', blob(1), 'video/mp4');
  q.enqueue('take2', blob(2), 'video/webm');
  await q.settled(['take2']);
  expect(q.state.jobs.take2.mime).toBe('video/webm');
  expect(q.state.jobs.take2.version).toBe(2);
});
