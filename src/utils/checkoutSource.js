// Which screen sold Pro. Dec 2026: 29 upgrades came in as "other" because the Matches home, Pulse, Settings and
// a few more pages were missing here; unknown pages now report their own path segment instead.
export function sourceFromPath(pathname, feature) {
  const path = String(pathname || '');
  if (path.includes('/for-you') || path.includes('/polly')) return 'polly';
  if (path.includes('/pr-brands') || path.includes('/directory')) return 'directory';
  if (path.includes('/timeline') || path.includes('/tracker')) return 'tracker';
  if (path.includes('/my-kit') || path.includes('/media-kit')) return 'my_kit';
  if (path.includes('/matches') || /\/creator\/dashboard\/?$/.test(path)) return 'matches';
  if (path.includes('/paid-gigs')) return 'paid_gigs';
  if (path.includes('/pulse')) return 'pulse';
  if (path.includes('/settings')) return 'settings';
  if (path.includes('/pool')) return 'pool';
  const seg = (path.match(/\/dashboard\/([a-z0-9-]+)/) || [])[1];
  if (seg) return seg.replace(/-/g, '_').slice(0, 24);
  const feat = String(feature || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
  return feat ? `feature_${feat}`.slice(0, 32) : 'other';
}
