/** Creator waitlist / approval helpers */

export const WAITLIST_PATH = '/creator/waitlist';

export function isCreatorApproved(status) {
  return status === 'approved' || status === 'pro_approved';
}

/** Profile still being verified (pending) or not ready yet (rejected). Not on Pro. */
export function isBeingVerified(status) {
  return status === 'pending' || status === 'rejected';
}

/**
 * Nov 2026: verification is separate from activation. Creators being verified use the product right away (their
 * matched brands, pitches, plan); only outreach waits, and the server enforces that (403 verification_required).
 * The waitlist page stays as the verification status page, reachable from the banner, but nobody is sent there.
 */
export function needsWaitlistGate() {
  return false;
}

/**
 * Null/undefined status fail-opens (grandfathered / pre-migration rows).
 * Only explicit pending/rejected are gated.
 */
function alreadyDecided(status) {
  const value = String(status || '').toLowerCase();
  return value === 'approved' || value === 'pro_approved' || value === 'rejected';
}

export function creatorPostAuthPath({ approval_status, onboarding_complete, profile_incomplete, needs_onboarding } = {}) {
  if (!alreadyDecided(approval_status) && (profile_incomplete || needs_onboarding || onboarding_complete === false)) {
    return '/onboarding';
  }
  if (needsWaitlistGate(approval_status)) {
    return WAITLIST_PATH;
  }
  return CREATOR_HOME;
}

export const CREATOR_HOME = '/creator/dashboard/matches';

/** The old default landing (bare /for-you, Polly's page) now means the matches home; Polly links with a query
 * (?chip=, ?upgrade=...) still open Polly. */
export function homeForLanding(path) {
  return path === '/creator/dashboard/for-you' || path === '/creator/dashboard/for-you/' ? CREATOR_HOME : path;
}

function nicheHasValue(raw) {
  if (raw == null) return false;
  if (Array.isArray(raw)) return raw.some((item) => String(item || '').trim());
  const text = String(raw).trim();
  if (!text || ['[]', 'null', 'none', '""'].includes(text.toLowerCase())) return false;
  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      return Array.isArray(parsed) && parsed.some((item) => String(item || '').trim());
    } catch {
      return true;
    }
  }
  return true;
}

/** Same rule as login: a creator is finished once they have a username and a niche. */
export function onboardingCompleteFromProfile(profile = {}) {
  const role = profile.user_role || profile.role;
  if (role && role !== 'creator') return true;
  const username = String(profile.username || '').trim();
  const extra = profile.creator_niches;
  const hasNiche = nicheHasValue(profile.niche) || (Array.isArray(extra) && nicheHasValue(extra));
  return Boolean(username && hasNiche);
}

export function onboardingCompleteFromAuth(data = {}) {
  const role = data.user_role || data.role;
  if (role && role !== 'creator') return true;
  if (data.needs_onboarding || data.profile_incomplete || data.onboarding_complete === false) return false;
  return true;
}

export function creatorNeedsOnboarding(user) {
  if (user?.role !== 'creator') return false;
  // New creators must record their 30-second intro before review (server decides: /profile intro_required).
  if (user?.intro_required === true) return true;
  return user?.onboarding_complete === false && !alreadyDecided(user?.approval_status);
}

export function creatorHomePath(user) {
  if (creatorNeedsOnboarding(user)) return '/onboarding';
  if (user?.role === 'creator' && needsWaitlistGate(user.approval_status)) return WAITLIST_PATH;
  if (user?.role === 'brand') return '/brand/workspace';
  return '/creator/dashboard/matches';
}
