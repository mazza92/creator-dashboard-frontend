import { STRENGTH_STEPS, introDone, portfolioStrength } from './portfolioStrength';

test('an untouched portfolio scores 0 and asks for the look first', () => {
  const s = portfolioStrength({});
  expect(s.score).toBe(0);
  expect(s.next.id).toBe('look');
});

test('videos weigh most, partial credit for 1-2 videos and gifting-only offers', () => {
  const theme = { look: 'ivory', example_posts: [{ url: 'https://tiktok.com/@a/video/1' }], services: [{ id: 'ugc-videos' }] };
  const s = portfolioStrength({ kit_theme: theme, intro_eligible: true });
  expect(s.score).toBe(10 + 10 + 10);
  expect(s.next.id).toBe('videos');
});

test('a finished portfolio scores 100', () => {
  const theme = {
    look: 'ink', headline: 'UGC for skincare',
    example_posts: ['a', 'b', 'c'].map((x) => ({ url: `https://tiktok.com/@a/video/${x}` })),
    services: [{ id: 'ugc-videos' }],
    brand_logos: [{ name: 'Anua', logo_url: 'https://logo/anua.png' }],
  };
  const s = portfolioStrength({ kit_theme: theme, rates_reel: 80 }, { avatarUrl: 'https://a/me.jpg', hasIntro: true });
  expect(s.score).toBe(100);
  expect(s.next).toBeNull();
});

test('step points add up to 100', () => {
  expect(STRENGTH_STEPS.reduce((sum, st) => sum + st.points, 0)).toBe(100);
});

test('the 30-second intro is worth 10 and comes right after the offer', () => {
  const theme = {
    look: 'ink', headline: 'UGC for skincare',
    example_posts: ['a', 'b', 'c'].map((x) => ({ url: `https://tiktok.com/@a/video/${x}` })),
    services: [{ id: 'ugc-videos' }],
  };
  const settings = { kit_theme: theme, rates_reel: 80 };
  const without = portfolioStrength(settings, { avatarUrl: 'https://a/me.jpg', hasIntro: false, introEligible: true });
  expect(without.next.id).toBe('intro');
  const withIntro = portfolioStrength(settings, { avatarUrl: 'https://a/me.jpg', hasIntro: true, introEligible: true });
  expect(withIntro.score - without.score).toBe(10);
  expect(withIntro.next.id).toBe('brands');
});

test('intro can come from the settings payload when the caller does not pass it', () => {
  const intro = { takes: [{ n: 1, video_url: 'https://x/take1.mp4' }] };
  expect(introDone(intro)).toBe(true);
  expect(introDone({ takes: [] })).toBe(false);
  expect(introDone(null)).toBe(false);
  expect(portfolioStrength({ intro }).done.intro).toBe(true);
  expect(portfolioStrength({ intro }, { hasIntro: false }).done.intro).toBe(false);
});

test('creators not offered the intro (not approved yet) can still reach 100% without it', () => {
  const theme = {
    look: 'ink', headline: 'UGC for skincare',
    example_posts: ['a', 'b', 'c'].map((x) => ({ url: `https://tiktok.com/@a/video/${x}` })),
    services: [{ id: 'ugc-videos' }],
    brand_logos: [{ name: 'Anua', logo_url: 'https://logo/anua.png' }],
  };
  const s = portfolioStrength({ kit_theme: theme, rates_reel: 80 }, { avatarUrl: 'https://a/me.jpg', hasIntro: false });
  expect(s.score).toBe(100);
  expect(s.next).toBeNull();
  expect(s.steps.some((st) => st.id === 'intro')).toBe(false);
  expect(portfolioStrength({ kit_theme: theme, rates_reel: 80, intro_eligible: true }, { avatarUrl: 'https://a/me.jpg' }).next.id).toBe('intro');
});
