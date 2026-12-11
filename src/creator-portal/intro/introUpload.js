import { introApiError } from './introMedia';

/**
 * Background uploader for the intro (v1b). Takes upload while the creator records the next section: each file
 * gets a signed URL (POST /api/creator/intro/upload-url, one batch for all files), then a PUT straight to storage.
 * Network / 5xx failures retry with exponential backoff (and wait for the browser to come back online);
 * 4xx answers are final. Re-enqueueing a slot (a redo) supersedes the older upload of that slot.
 */

const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

function waitOnline() {
  if (typeof navigator === 'undefined' || navigator.onLine !== false || typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => window.addEventListener('online', resolve, { once: true }));
}

function finalStatus(status) {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

export function backoffDelay(attempt, maxDelay = 30000) {
  return Math.min(maxDelay, 1000 * 2 ** Math.max(0, attempt - 1));
}

export function createUploadQueue(api, {
  fetchImpl = (...args) => fetch(...args), sleep = sleepMs, onChange, maxDelay = 30000,
} = {}) {
  const state = { batch: '', jobs: {} };
  let chain = Promise.resolve();
  let closed = false;
  let waiters = [];

  const snapshot = () => {
    const jobs = Object.values(state.jobs);
    const failed = jobs.find((j) => j.status === 'error');
    return {
      total: jobs.length,
      done: jobs.filter((j) => j.status === 'done').length,
      retrying: jobs.some((j) => j.status === 'retrying'),
      error: failed ? failed.error : '',
    };
  };
  const emit = () => {
    waiters = waiters.filter((check) => !check());
    if (onChange) onChange(snapshot());
  };

  async function uploadOnce(job) {
    let sign;
    try {
      const res = await api.post('/api/creator/intro/upload-url', {
        slot: job.slot, mime: job.mime, ...(state.batch ? { batch: state.batch } : {}),
      });
      sign = (res && res.data) || {};
    } catch (e) {
      const err = new Error(introApiError(e, 'Could not start the upload.'));
      err.final = finalStatus(e?.response?.status);
      throw err;
    }
    if (!sign.upload_url || !sign.public_url) throw new Error(sign.error || 'Could not start the upload.');
    if (sign.batch) state.batch = sign.batch;
    let put;
    try {
      put = await fetchImpl(sign.upload_url, { method: 'PUT', body: job.blob, headers: { 'Content-Type': job.mime } });
    } catch {
      throw new Error('Upload interrupted.');
    }
    if (!put.ok) {
      const err = new Error(`Upload failed (${put.status}).`);
      err.final = finalStatus(put.status);
      throw err;
    }
    return sign.public_url;
  }

  async function run(slot, version) {
    for (let attempt = 1; ; attempt += 1) {
      const job = state.jobs[slot];
      if (closed || !job || job.version !== version) return;
      job.status = 'uploading';
      job.attempts = attempt;
      emit();
      try {
        const url = await uploadOnce(job);
        if (state.jobs[slot] !== job) return;
        job.status = 'done';
        job.url = url;
        emit();
        return;
      } catch (e) {
        if (state.jobs[slot] !== job) return;
        job.error = e.message;
        if (e.final) { job.status = 'error'; emit(); return; }
        job.status = 'retrying';
        emit();
        await waitOnline();
        await sleep(backoffDelay(attempt, maxDelay));
      }
    }
  }

  function enqueue(slot, blob, mime) {
    const version = ((state.jobs[slot] && state.jobs[slot].version) || 0) + 1;
    state.jobs[slot] = { slot, blob, mime, version, status: 'queued', attempts: 0, url: '', error: '' };
    emit();
    chain = chain.then(() => run(slot, version));
    return chain;
  }

  /** Resolves with { slot: public_url } once every listed slot is uploaded; rejects on a final error. */
  function settled(slots) {
    return new Promise((resolve, reject) => {
      const check = () => {
        const jobs = slots.map((s) => state.jobs[s]);
        if (jobs.some((j) => !j)) return false;
        const bad = jobs.find((j) => j.status === 'error');
        if (bad) { reject(new Error(bad.error || 'Upload failed.')); return true; }
        if (jobs.every((j) => j.status === 'done')) {
          resolve(Object.fromEntries(jobs.map((j) => [j.slot, j.url])));
          return true;
        }
        return false;
      };
      if (!check()) waiters.push(check);
    });
  }

  function retryFailed() {
    Object.values(state.jobs).filter((j) => j.status === 'error').forEach((j) => enqueue(j.slot, j.blob, j.mime));
  }

  function close() { closed = true; waiters = []; }

  return { enqueue, settled, retryFailed, close, snapshot, state };
}
