/**
 * Portfolio strength (Dec 2026): how ready a creator's portfolio is for brands, 0-100, and the next step.
 * Weighted by what brands act on: example videos most, then an offer with a price, then proof and polish.
 * Built from the same saved settings the builder writes (kit_theme + rates), so the dashboard card,
 * the coach and the builder always agree.
 */

const HAS = (v) => !!String(v || '').trim();

export const STRENGTH_STEPS = [
  { id: 'look', label: 'Look', points: 10 },
  { id: 'videos', label: '3 example videos', points: 30 },
  { id: 'offer', label: 'Services + starting price', points: 25 },
  { id: 'intro', label: '30-second intro', points: 10 },
  { id: 'profile', label: 'Photo & one-liner', points: 10 },
  { id: 'brands', label: "Add a brand you've worked with", points: 15 },
];

/** True when an intro (GET /api/creator/intro or the portfolio JSON) has at least one take. */
export function introDone(intro) {
  return !!(intro && Array.isArray(intro.takes) && intro.takes.some((t) => t && t.video_url));
}

function exampleCount(theme) {
  const rows = (Array.isArray(theme.example_posts) && theme.example_posts.length)
    ? theme.example_posts
    : (Array.isArray(theme.examples) ? theme.examples : []);
  return rows.filter((row) => HAS(typeof row === 'string' ? row : row && row.url)).length;
}

/**
 * settings: GET /api/portfolio/settings (kit_theme, rates_*, avatar_url).
 * hasIntro: from GET /api/creator/intro when the caller knows it; otherwise read from settings.intro / has_intro.
 */
/** The intro is offered to approved creators only (settings.intro_eligible from the server); for everyone else it
 * isn't part of the score, which is rescaled so 100% stays reachable. */
export function strengthSteps(introEligible) {
  return introEligible ? STRENGTH_STEPS : STRENGTH_STEPS.filter((step) => step.id !== 'intro');
}

export function portfolioStrength(settings = {}, { avatarUrl, hasIntro, introEligible } = {}) {
  const eligible = typeof introEligible === 'boolean' ? introEligible : (settings && settings.intro_eligible === true);
  const steps = strengthSteps(eligible);
  const theme = (settings && settings.kit_theme && typeof settings.kit_theme === 'object') ? settings.kit_theme : {};
  const videos = exampleCount(theme);
  const services = Array.isArray(theme.services) ? theme.services.length : 0;
  const price = Number(settings.rates_reel || 0) + Number(settings.rates_tiktok || 0) + Number(settings.rates_photo || 0);
  const logos = Array.isArray(theme.brand_logos) ? theme.brand_logos.filter((row) => row && HAS(row.logo_url)).length : 0;
  const done = {
    look: HAS(theme.look),
    videos: videos >= 3,
    offer: services > 0 && price > 0,
    profile: HAS(avatarUrl || settings.avatar_url) && (HAS(theme.headline) || HAS(settings.kit_tagline)),
    intro: typeof hasIntro === 'boolean' ? hasIntro : (introDone(settings.intro) || settings.has_intro === true),
    brands: logos > 0,
  };
  let score = 0;
  steps.forEach((step) => {
    if (done[step.id]) score += step.points;
  });
  // Partial credit where brands still see something: 1-2 videos, or services with gifting only.
  if (!done.videos && videos > 0) score += videos * 10;
  if (!done.offer && services > 0) score += 10;
  const total = steps.reduce((sum, step) => sum + step.points, 0) || 100;
  score = Math.max(0, Math.min(100, Math.round((score * 100) / total)));
  const next = steps.find((step) => !done[step.id]) || null;
  return { score, done, videos, next, steps };
}

export function strengthLabel(score) {
  if (score >= 100) return 'Complete portfolio';
  if (score >= 80) return 'Strong portfolio';
  if (score >= 50) return 'Almost there';
  return 'Just getting started';
}
