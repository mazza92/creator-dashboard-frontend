import { sourceFromPath } from '../utils/checkoutSource';

test('every dashboard page labels its upgrades', () => {
  expect(sourceFromPath('/creator/dashboard/matches')).toBe('matches');
  expect(sourceFromPath('/creator/dashboard')).toBe('matches');
  expect(sourceFromPath('/creator/dashboard/pulse')).toBe('pulse');
  expect(sourceFromPath('/creator/dashboard/settings')).toBe('settings');
  expect(sourceFromPath('/creator/dashboard/pr-brands')).toBe('directory');
  expect(sourceFromPath('/creator/dashboard/content-hub')).toBe('content_hub');
  expect(sourceFromPath('/brand/anua', 'last unlock')).toBe('feature_lastunlock');
  expect(sourceFromPath('/somewhere')).toBe('other');
});
