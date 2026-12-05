import { creatorPostAuthPath, homeForLanding, CREATOR_HOME } from './creatorApproval';

test('approved creators land on the matches home, even when an old redirect says /for-you', () => {
  expect(creatorPostAuthPath({ approval_status: 'approved', onboarding_complete: true })).toBe(CREATOR_HOME);
  expect(homeForLanding('/creator/dashboard/for-you')).toBe('/creator/dashboard/matches');
  expect(homeForLanding('/creator/dashboard/for-you?chip=pitch_brand&brand_id=3')).toBe('/creator/dashboard/for-you?chip=pitch_brand&brand_id=3');
  expect(homeForLanding('/creator/dashboard/tracker')).toBe('/creator/dashboard/tracker');
});
