/**
 * Creator intro video v1: pure helpers shared by the recorder (mime picking, file checks, thumb geometry)
 * plus the small canvas / upload helpers that need a browser. Pure parts are unit-tested.
 */

export const TAKE_COUNT = 3;
export const MAX_TAKE_MS = 10000;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const THUMB_W = 540;
export const THUMB_H = 960;
export const THUMB_GAP = 4;

// Order matters: MP4 plays everywhere (Safari included), WebM is Chrome / Firefox's native recorder output.
export const RECORDER_MIME_CANDIDATES = [
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp8',
  'video/webm',
];

// What the backend accepts for takes (posters / thumb are image/jpeg).
const ALLOWED = ['video/mp4', 'video/webm'];

/** The first recorder mime the browser supports, or '' (let MediaRecorder choose). */
export function pickRecorderMime(Recorder = (typeof MediaRecorder !== 'undefined' ? MediaRecorder : null)) {
  if (!Recorder || typeof Recorder.isTypeSupported !== 'function') return '';
  return RECORDER_MIME_CANDIDATES.find((m) => {
    try { return Recorder.isTypeSupported(m); } catch { return false; }
  }) || '';
}

/** 'video/webm;codecs=vp9,opus' → 'video/webm'. Returns '' when the type is not one the backend accepts. */
export function uploadMime(type) {
  const base = String(type || '').split(';')[0].trim().toLowerCase();
  if (ALLOWED.includes(base)) return base;
  if (base === 'video/x-m4v') return 'video/mp4';
  return '';
}

/** Readable message for an intro API failure (401 session, 502 storage, 400 validation). */
export function introApiError(e, fallback) {
  const status = e?.response?.status;
  const code = e?.response?.data?.error;
  if (status === 401 || code === 'unauthorized') return 'Your session expired. Log in again, then save your intro.';
  if (code === 'upload_unavailable' || status === 502) return 'Uploads are unavailable right now. Try again in a minute.';
  return code || fallback;
}

/** The three horizontal bands of the composite thumb (top to bottom), with a thin gap between them. */
export function thumbBands(width = THUMB_W, height = THUMB_H, count = TAKE_COUNT, gap = THUMB_GAP) {
  const h = Math.floor((height - gap * (count - 1)) / count);
  return Array.from({ length: count }, (_, i) => {
    const y = i * (h + gap);
    return { x: 0, y, w: width, h: i === count - 1 ? height - y : h };
  });
}

/** Source rectangle that fills a dw x dh band from a sw x sh frame, cropped around the center (object-fit: cover). */
export function coverCrop(sw, sh, dw, dh) {
  if (!sw || !sh || !dw || !dh) return { sx: 0, sy: 0, sw: sw || 0, sh: sh || 0 };
  const target = dw / dh;
  if (sw / sh > target) {
    const w = sh * target;
    return { sx: (sw - w) / 2, sy: 0, sw: w, sh };
  }
  const h = sw / target;
  return { sx: 0, sy: (sh - h) / 2, sw, sh: h };
}

export function formatClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* ---------- browser-only helpers ---------- */

function canvasToBlob(canvas, quality = 0.85) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not save the image'))), 'image/jpeg', quality);
  });
}

/** Draws the current frame of a <video> into a canvas (no mirroring: same as the recorded file). */
export function frameCanvas(video) {
  const w = video.videoWidth || 720;
  const h = video.videoHeight || 1280;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.drawImage(video, 0, 0, w, h);
  return canvas;
}

export async function posterFromCanvas(canvas) {
  const blob = await canvasToBlob(canvas, 0.82);
  return { canvas, blob, url: URL.createObjectURL(blob) };
}

/** 540x960 JPEG: the three posters stacked as horizontal bands, each cropped around its center. */
export async function composeThumb(posters) {
  const canvas = document.createElement('canvas');
  canvas.width = THUMB_W;
  canvas.height = THUMB_H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, THUMB_W, THUMB_H);
  thumbBands().forEach((band, i) => {
    const src = posters[i];
    if (!src) return;
    const c = coverCrop(src.width, src.height, band.w, band.h);
    ctx.drawImage(src, c.sx, c.sy, c.sw, c.sh, band.x, band.y, band.w, band.h);
  });
  return canvasToBlob(canvas, 0.84);
}

/**
 * Uploads the 7 files (3 takes, 3 posters, thumb) straight to storage with signed URLs, then saves the intro.
 * files: [{ slot, blob, mime }]. state: { batch, done: { slot: public_url } } is mutated so a retry resumes.
 */
export async function uploadIntroFiles(api, files, state, onProgress = () => {}) {
  const total = files.reduce((sum, f) => sum + (f.blob.size || 0), 0) || 1;
  let sent = files.filter((f) => state.done[f.slot]).reduce((sum, f) => sum + (f.blob.size || 0), 0);
  onProgress({ pct: Math.round((sent / total) * 100), file: Object.keys(state.done).length, of: files.length });
  for (const f of files) {
    if (state.done[f.slot]) continue; // eslint-disable-line no-continue
    let sign;
    try {
      const res = await api.post('/api/creator/intro/upload-url', { slot: f.slot, mime: f.mime, ...(state.batch ? { batch: state.batch } : {}) });
      sign = res.data || {};
    } catch (e) {
      throw new Error(introApiError(e, 'Could not start the upload. Check your connection and try again.'));
    }
    if (!sign.upload_url || !sign.public_url) throw new Error(sign.error || 'Could not start the upload. Try again.');
    if (sign.batch) state.batch = sign.batch; // eslint-disable-line no-param-reassign
    let put;
    try {
      put = await fetch(sign.upload_url, { method: 'PUT', body: f.blob, headers: { 'Content-Type': f.mime } });
    } catch {
      throw new Error('Upload interrupted. Check your connection and try again.');
    }
    if (!put.ok) throw new Error(`Upload failed (${put.status}). Try again.`);
    state.done[f.slot] = sign.public_url; // eslint-disable-line no-param-reassign
    sent += f.blob.size || 0;
    onProgress({ pct: Math.round((sent / total) * 100), file: Object.keys(state.done).length, of: files.length });
  }
  return state.done;
}

/** Why getUserMedia failed, in the words the help screen uses. */
export function cameraErrorKind(err, { secure = true, hasApi = true } = {}) {
  if (!secure) return 'insecure';
  if (!hasApi) return 'unsupported';
  const name = String((err && err.name) || '');
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'busy';
  if (name === 'NoRecorder') return 'unsupported';
  return 'denied';
}

/** iphone | android | desktop, from a user agent string (only used to put the right help steps first). */
export function deviceKind(ua = (typeof navigator !== 'undefined' ? navigator.userAgent : '')) {
  const s = String(ua || '');
  if (/iPhone|iPad|iPod/i.test(s) || (/Macintosh/.test(s) && /Mobile/.test(s))) return 'iphone';
  if (/Android/i.test(s)) return 'android';
  return 'desktop';
}
