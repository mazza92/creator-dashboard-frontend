import React from 'react';
import fs from 'fs';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import WelcomeFlow, { hoursSaved, offerOf, withLinkChips } from './WelcomeFlow';

const mockPosts = [];
jest.mock('../config/api', () => ({
  __esModule: true,
  apiClient: {
    get: (url) => (url === '/api/creator/verification'
      ? Promise.resolve({ data: { status: 'checking', checks: [
        { id: 'posts', label: '12+ public posts', ok: true, detail: 'You have 48' },
        { id: 'recent', label: 'A post in the last 30 days', ok: false, detail: 'Last post 41 days ago' },
        { id: 'quality', label: 'Clear, natural videos with your face or hands on camera', ok: null, detail: 'Checked by our team' },
      ] } })
      : url === '/api/pr-crm/brands/search-suggestions'
      ? Promise.resolve({ data: { suggestions: [{ id: 99, name: 'Away', logo: null, category: 'travel' }] } })
      : Promise.resolve({ data: { options: [{ math: { reply_rate: 0.08, deal_rate: 0.32 } }], current: { amount_cents: 40000 } } })),
    post: (url, body) => {
      mockPosts.push([url, body]);
      if (url === '/api/polly/pitch/draft') {
        const name = { 1: 'Wander', 2: 'Ostrichpillow', 3: 'Taima Titanium' }[body.brand_id] || 'Brand';
        return Promise.resolve({ data: { pitch: {
          subject: `UGC collaboration for ${name}?`, email: `hello@${name.toLowerCase().replace(/ /g, '')}.com`,
          body: `Hi ${name} team,\n\nI'm Mahery, a travel content creator who shares hotel stays, travel tips and experience-led videos.\n\nI'd love to create authentic UGC for ${name}, showcasing what makes it unique for travelers.\n\nA recent video: https://www.tiktok.com/@mahery/video/7713672855111634215\n\nWould you be open to a collaboration?\n\nBest,\nMahery`,
        } } });
      }
      if (url === '/api/polly/pitch/offer') {
        return Promise.resolve({ data: { offer: body.offer, pitch: {
          subject: 'Paid UGC — 1 post + 2 raw files',
          body: `${body.body}\n\nRate: $100 for 1 organic post + 2 UGC files (6-month paid usage).`,
        } } });
      }
      return Promise.resolve({ data: { ok: true } });
    },
  },
}));
jest.mock('../components/creator/DirectPitch', () => ({ PitchWriting: () => <div>Polly is writing</div> }));

const brands = [
  { brand_id: 1, brand_name: 'Wander', meta_ads: true, tags: ['Travel', 'Stays'],
    about: 'Wander rents design-led cabins near national parks, booked by travelers who want a quiet escape.' },
  { brand_id: 2, brand_name: 'Ostrichpillow', match_niche: 'travel', tags: ['Travel gear', 'Lifestyle'] },
  { brand_id: 3, brand_name: 'Taima Titanium', match_niche: 'travel', tags: ['Luggage', 'Outdoor'] },
  { brand_id: 4, brand_name: 'Medjet', match_niche: 'travel', tags: ['Travel', 'Safety'] },
  { brand_id: 5, brand_name: 'GlobalTravel', works_with_creators: true, tags: ['Travel'] },
  { brand_id: 6, brand_name: 'Béis', match_niche: 'travel', tags: ['Travel', 'Fashion'] },
  { brand_id: 7, brand_name: 'Calpak', match_niche: 'travel', tags: ['Luggage'] },
];
const data = { start_choice: 'matches_first', planned_total: 24, free_left: 3, niches: ['travel'], brands };

const OUT = process.env.WF_OUT;
const snap = (name) => {
  if (!OUT) return;
  const css = Array.from(document.querySelectorAll('style')).map((s) => s.outerHTML).join('');
  fs.writeFileSync(`${OUT}/wf_${name}.html`, `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">${css}<style>body{margin:0}</style></head><body>${document.body.innerHTML}</body></html>`);
};

test('hours saved per week at ~12 min a brand, for the real Autopilot paces', () => {
  expect([100, 150, 400].map(hoursSaved)).toEqual([20, 30, 80]);
  expect(offerOf({ body: 'Hi\n\nRate: $100 for 1 post' })).toBe('paid');
  expect(offerOf({ body: 'Hi\n\nNo fee. Just product + shipping.' })).toBe('gifted');
  const parts = withLinkChips('A recent video: https://www.tiktok.com/@a/video/1\nKit: https://newcollab.co/kit/a');
  expect(parts.filter((x) => typeof x !== 'string').map((x) => x.props.children)).toEqual(['▶ Recent video', '✦ My portfolio']);
});

test('the whole welcome stays in the flow: matches, pitch, plan, choice; manual keeps the free pitches', async () => {
  const onTrial = jest.fn();
  const onClose = jest.fn();
  Object.assign(navigator, { clipboard: { writeText: jest.fn(() => Promise.resolve()) } });
  render(<WelcomeFlow data={data} onTrial={onTrial} onClose={onClose} />);

  expect(screen.getByText(/Polly found 24 travel brands that work with creators/)).toBeInTheDocument();
  expect(screen.getByText('Travel • Stays')).toBeInTheDocument();
  expect(screen.getByText('Béis')).toBeInTheDocument(); // 6 fill the screen
  expect(screen.queryByText('Calpak')).toBeNull();
  expect(screen.getByRole('button', { name: /show \+18 more brands/i })).toBeInTheDocument();
  snap('1_matches');

  fireEvent.click(screen.getByRole('button', { name: /preview my first pitch/i }));
  await screen.findByText('UGC collaboration for Wander?', { exact: false });
  expect(screen.getByText('Your daily outreach, done for you')).toBeInTheDocument();
  expect(screen.getByText(/One polite follow-up on day 4/)).toBeInTheDocument();
  expect(screen.queryByText(/Polly/)).toBeNull();
  expect(screen.getByRole('radio', { name: /Gifted collab/ })).toHaveAttribute('aria-checked', 'true');
  snap('2_pitch');
  fireEvent.click(screen.getByRole('radio', { name: /Paid UGC/ }));
  await screen.findByText(/Rate: \$100 for 1 organic post/);
  expect(screen.getByText('Paid UGC — 1 post + 2 raw files')).toBeInTheDocument();
  expect(mockPosts.filter(([u]) => u === '/api/polly/pitch/offer')).toHaveLength(1);
  snap('2_pitch_paid');
  fireEvent.click(screen.getByRole('radio', { name: /Gifted collab/ }));
  expect(screen.getByText('UGC collaboration for Wander?')).toBeInTheDocument(); // back to what Polly wrote
  fireEvent.click(screen.getByRole('radio', { name: /Paid UGC/ }));
  expect(mockPosts.filter(([u]) => u === '/api/polly/pitch/offer')).toHaveLength(1); // cached, no second call

  fireEvent.click(screen.getByRole('button', { name: /^continue/i }));
  await screen.findByText('Put your daily brand outreach on autopilot');
  expect(screen.getByText('~30h')).toBeInTheDocument(); // Growth (150/mo) preselected
  fireEvent.click(screen.getByRole('radio', { name: /Max/ }));
  expect(screen.getByText('~80h')).toBeInTheDocument();
  expect(screen.queryByText(/\$400 month|Paid collaborations/)).toBeNull();
  snap('3_goal');

  fireEvent.click(screen.getByRole('button', { name: /^continue/i }));
  await screen.findByText('Ready to put Polly to work?');
  expect(localStorage.getItem('nc_welcome_pace')).toBe('400'); // Autopilot setup starts on this pace
  expect(screen.getByText(/400 brands pitched for you every month: ~80 hours/)).toBeInTheDocument();
  expect(screen.getByText(/3 pitches to start. Send them yourself/)).toBeInTheDocument();
  expect(screen.getByText(/Free week: up to 5 pitches a day/)).toBeInTheDocument(); // a taste, not the full pace
  snap('4_choose');

  fireEvent.click(screen.getByRole('button', { name: /pitch on your own for free/i }));
  // Dec 2026: the welcome never spends their free pitches. No picking and copying 3 pitches on the spot: they
  // land in the app with all 3 and choose their own brands.
  await screen.findByText('Your 3 free pitches are yours');
  expect(mockPosts).toContainEqual(['/api/subscription/start-choice', { choice: 'free' }]);
  expect(mockPosts.some(([u]) => u === '/api/tracker/goal')).toBe(false); // their signup goal stays as it is
  expect(mockPosts.some(([u]) => u === '/api/polly/pitch/handoff')).toBe(false); // nothing spent in the welcome
  expect(screen.getByText(/A pitch only counts when you copy or send it/)).toBeInTheDocument();
  expect(screen.queryByText(/7 days free/)).toBeNull(); // manual = the $19 plan, never the free week
  snap('5_free');
  fireEvent.click(screen.getByRole('button', { name: /activate my assistant · \$19\/mo/i }));
  expect(onTrial).toHaveBeenCalledWith('welcome_manual');
  fireEvent.click(screen.getByRole('button', { name: /explore my brands/i }));
  expect(onClose).toHaveBeenCalledWith('manual');
});

test('coming back after choosing manual: straight to the free-pitches screen, nothing spent', async () => {
  mockPosts.length = 0;
  const onClose = jest.fn();
  render(<WelcomeFlow data={{ ...data, start_pick: 'free' }} onTrial={() => {}} onClose={onClose} />);
  expect(screen.getByText('Your 3 free pitches are yours')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /explore my brands/i }));
  expect(onClose).toHaveBeenCalledWith('manual');
  expect(mockPosts.some(([u]) => u === '/api/polly/pitch/handoff')).toBe(false);
});

test('autopilot choice opens the free week', async () => {
  const onTrial = jest.fn();
  render(<WelcomeFlow data={{ ...data, start_pick: 'trial' }} onTrial={onTrial} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: /start 7 days free/i }));
  await waitFor(() => expect(onTrial).toHaveBeenCalledWith('welcome_trial'));
  expect(mockPosts).toContainEqual(['/api/subscription/start-choice', { choice: 'trial' }]);
});

test('profile being verified: explore everything, sending waits, manual opens the verify step', async () => {
  mockPosts.length = 0;
  const onTrial = jest.fn();
  const onClose = jest.fn();
  render(<WelcomeFlow data={{ ...data, verified: false }} onTrial={onTrial} onClose={onClose} />);
  fireEvent.click(screen.getByText('Preview my first pitch'));
  expect(await screen.findByText(/Sending unlocks once your profile is verified/)).toBeInTheDocument();
  expect(screen.queryByText('Copy pitch')).toBeNull();
  expect(screen.getByText('This is a preview: nothing is used.')).toBeInTheDocument();
  const drafts = mockPosts.filter(([url]) => url === '/api/polly/pitch/draft');
  expect(drafts.length).toBeGreaterThan(0);
  drafts.forEach(([, body]) => expect(body).toEqual(expect.objectContaining({ preview: true, source: 'welcome' })));
  snap('v_pitch');
  fireEvent.click(screen.getByText('Continue'));
  fireEvent.click(await screen.findByText('Continue'));
  expect(screen.getByText(/Skips the profile review/)).toBeInTheDocument();
  expect(screen.getByText(/Skip the wait · \$19\/mo/)).toBeInTheDocument();
  expect(screen.queryByText(/7 days free/)).toBeNull();
  expect(screen.getByText('3 pitches to start, unlocked once your profile is verified.')).toBeInTheDocument();
  snap('v_choose');
  fireEvent.click(screen.getByText(/Pitch on your own for free/));
  expect(await screen.findByText('We’re checking your profile')).toBeInTheDocument();
  expect(await screen.findByText('Last post 41 days ago')).toBeInTheDocument();
  expect(mockPosts.some(([url]) => url === '/api/subscription/start-choice')).toBe(false);
  snap('v_verify');
  fireEvent.click(screen.getByText('Skip the wait · $19/mo'));
  await waitFor(() => expect(onTrial).toHaveBeenCalledWith('welcome_trial'));
  expect(mockPosts.some(([url, body]) => url === '/api/subscription/start-choice' && body.choice === 'trial')).toBe(true);
});

test('back after verification: opens on "You\'re verified", then how to start, normal offers', async () => {
  mockPosts.length = 0;
  const onTrial = jest.fn();
  render(<WelcomeFlow data={{ ...data, verified: true, back_verified: true }} onTrial={onTrial} onClose={() => {}} />);
  expect(screen.getByText(/Profile verified/i)).toBeInTheDocument();
  expect(screen.getByText('Meet Polly, your creator assistant')).toBeInTheDocument();
  ['Sources brands', 'Plans your outreach', 'Reaches out for you', 'Keeps track'].forEach((s) => expect(screen.getByText(s)).toBeInTheDocument());
  expect(screen.queryByText(/repl/i)).toBeNull(); // sells the process, never replies
  expect(screen.queryByLabelText('Back')).toBeNull();
  snap('back_verified');
  fireEvent.click(screen.getByText('Choose how to start'));
  expect(screen.getByText('Ready to put Polly to work?')).toBeInTheDocument();
  expect(screen.getByText(/3 pitches to start. Send them yourself/)).toBeInTheDocument();
  expect(screen.queryByText(/unlocked once your profile is verified/)).toBeNull();
  fireEvent.click(screen.getByLabelText('Back'));
  expect(screen.getByText(/Profile verified/i)).toBeInTheDocument();
});

test('matches: tapping a brand opens its quick description, tapping again closes it', () => {
  render(<WelcomeFlow data={data} onTrial={() => {}} onClose={() => {}} />);
  const row = screen.getByRole('button', { name: /Wander/ });
  expect(row).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByText(/design-led cabins/)).toBeNull();
  fireEvent.click(row);
  expect(row).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText(/design-led cabins/)).toBeInTheDocument();
  snap('matches_open');
  fireEvent.click(row);
  expect(screen.queryByText(/design-led cabins/)).toBeNull();
});
