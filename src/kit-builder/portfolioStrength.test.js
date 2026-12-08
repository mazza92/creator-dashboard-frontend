import { portfolioStrength } from './portfolioStrength';

test('an untouched portfolio scores 0 and asks for the look first', () => {
  const s = portfolioStrength({});
  expect(s.score).toBe(0);
  expect(s.next.id).toBe('look');
});

test('videos weigh most, partial credit for 1-2 videos and gifting-only offers', () => {
  const theme = { look: 'ivory', example_posts: [{ url: 'https://tiktok.com/@a/video/1' }], services: [{ id: 'ugc-videos' }] };
  const s = portfolioStrength({ kit_theme: theme });
  expect(s.score).toBe(15 + 10 + 10);
  expect(s.next.id).toBe('videos');
});

test('a finished portfolio scores 100', () => {
  const theme = {
    look: 'ink', headline: 'UGC for skincare',
    example_posts: ['a', 'b', 'c'].map((x) => ({ url: `https://tiktok.com/@a/video/${x}` })),
    services: [{ id: 'ugc-videos' }],
    brand_logos: [{ name: 'Anua', logo_url: 'https://logo/anua.png' }],
  };
  const s = portfolioStrength({ kit_theme: theme, rates_reel: 80 }, { avatarUrl: 'https://a/me.jpg' });
  expect(s.score).toBe(100);
  expect(s.next).toBeNull();
});
