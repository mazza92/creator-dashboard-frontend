import { POLLY_LINK_PARAMS, withoutPollyParams } from './pollyLinks';

test('Polly removes only her own deep-link params, keeping the page\'s own', () => {
  expect(withoutPollyParams('/creator/dashboard/matches', '?chip=pitch_brand&brand_id=3&brand_name=Rhode&polly=1'))
    .toBe('/creator/dashboard/matches');
  expect(withoutPollyParams('/creator/dashboard/pr-brands', '?brand=rhode&chip=x&tab=saved'))
    .toBe('/creator/dashboard/pr-brands?brand=rhode&tab=saved');
  expect(withoutPollyParams('/creator/dashboard/matches', '?upgrade=pro&ref=quota&utm_source=email&polly=1'))
    .toBe('/creator/dashboard/matches?utm_source=email');
});

test('only Polly requests open the side chat, not other pages\' params', () => {
  expect(POLLY_LINK_PARAMS).toEqual(['polly', 'chip', 'autopilot']);
});
