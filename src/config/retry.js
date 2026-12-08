/**
 * One quiet retry for reads (Dec 2026): the database sometimes drops a connection for a moment, which used to show
 * creators an error on Matches / Tracker. Only GETs (safe to repeat), only once, only for a dropped connection or a
 * 5xx, never for a cancelled request.
 */
export function shouldRetry(error) {
  const cfg = error?.config;
  if (!cfg || cfg.__ncRetried) return false;
  if (String(cfg.method || 'get').toLowerCase() !== 'get') return false;
  if (error?.__CANCEL__ || error?.code === 'ERR_CANCELED') return false;
  const status = error?.response?.status;
  return !error?.response || [500, 502, 503, 504].includes(status);
}
