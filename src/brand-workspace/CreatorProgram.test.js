import { earnExample, RATES } from './CreatorProgram';
import { firstName, kitProgramCta } from '../components/kit/CreatorAds';

test('earn example in plain dollars for both models', () => {
  expect(earnExample('spend', 10, 'Alexa')).toBe('If you spend $1,000 running Alexa’s video, Alexa earns $100.');
  expect(earnExample('sales', 15, 'Alexa')).toBe('If Alexa’s video drives $1,000 in sales, Alexa earns $150.');
  expect(RATES).toContain(10);
});

test('program link carries the creator and which button was used', () => {
  const url = new URL(kitProgramCta('@alexaluxebeauty', 'hero'));
  expect(url.pathname).toBe('/for-brands/program');
  expect(url.searchParams.get('creator')).toBe('alexaluxebeauty');
  expect(url.searchParams.get('cta')).toBe('creator-program-hero');
});

test('first name from a display name or handle', () => {
  expect(firstName('Alexa Moreno')).toBe('Alexa');
  expect(firstName('@alexaluxebeauty')).toBe('alexaluxebeauty');
});
