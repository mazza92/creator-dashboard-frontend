import { shouldRetry } from './retry';

test('only reads that hit a dropped connection or a 5xx are retried, once', () => {
  expect(shouldRetry({ config: { method: 'get' }, response: { status: 500 } })).toBe(true);
  expect(shouldRetry({ config: { method: 'get' } })).toBe(true); // network drop
  expect(shouldRetry({ config: { method: 'get', __ncRetried: true }, response: { status: 500 } })).toBe(false);
  expect(shouldRetry({ config: { method: 'post' }, response: { status: 500 } })).toBe(false);
  expect(shouldRetry({ config: { method: 'get' }, response: { status: 404 } })).toBe(false);
  expect(shouldRetry({ config: { method: 'get' }, response: { status: 401 } })).toBe(false);
  expect(shouldRetry({ config: { method: 'get' }, code: 'ERR_CANCELED' })).toBe(false);
});
