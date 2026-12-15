import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import api from '../../config/api';
import Matches, { FILTERS, normalizeCards, whyLine } from './Matches';
import { assistantMode } from './PitchDrawer';

jest.mock('../../config/api', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }));
jest.mock('../../utils/startProCheckout', () => ({ startProCheckout: jest.fn() }));
jest.mock('../PaidGigs', () => ({
  GigSheet: (p) => <div role="dialog" aria-label="Gig">{p.gig.title}</div>,
  gigTitles: (g) => ({ title: g.title, subtitle: g.brand }),
  payText: (g) => `USD ${g.pay}`,
}));
jest.mock('../WelcomeFlow', () => (p) => (
  <div role="region" aria-label="Welcome">
    <button type="button" onClick={() => p.onClose('manual')}>Explore my brands</button>
  </div>
));

const cards = [
  { brand: { id: 1, name: 'Rhode', category: 'skincare', creators_30d: 4, has_email: true },
    description: 'Peptide lip care and glazing skincare.',
    signals: [{ id: 'active', label: 'Active this week' }, { id: 'paid', label: 'Pays for UGC' }],
    posts: [{ url: 'https://tt/1', cover_url: '', signal: 'paid', creator_handle: 'maya' },
      { url: 'https://tt/2', cover_url: '', signal: 'gifted', creator_handle: 'ana' }] },
  { brand: { id: 2, name: 'Kosas', category: 'makeup', targeted: true }, signals: ['Verified contact'], posts: [],
    why: 'Replies to creators fast' },
];

beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockImplementation((url) => {
    if (url === '/api/pr-crm/matches') return Promise.resolve({ data: { success: true, brands: cards, has_more: false } });
    if (url === '/api/polly/autopilot/status') return Promise.resolve({ data: { is_pro: false } });
    return Promise.resolve({ data: {} });
  });
  api.post.mockImplementation(function mockPost(url) {
    if (url === '/api/polly/pitch/draft') {
      const body = JSON.stringify(arguments[1] || {});
      return Promise.resolve({ data: {
        pitch: { subject: 'UGC idea for Rhode', body: body.includes('playful') ? 'Fair warning, Rhode team' : 'Hi Rhode team', email: 'm@rhode.co' },
        gmail_connected: true,
        style: { tone: body.includes('playful') ? 'playful' : 'brief', angle: 'idea_first',
          tones: [{ id: 'brief', label: 'Brief & direct', emoji: '✂️' }, { id: 'playful', label: 'Playful', emoji: '😄' }],
          angles: [{ id: 'idea_first', label: 'Lead with my idea', emoji: '💡' }, { id: 'fan_first', label: 'Why it fits me', emoji: '💛' }] },
      } });
    }
    return Promise.resolve({ data: { success: true } });
  });
});

test('older string signals map to typed badges; verified contact is not a badge', () => {
  const { normalizeSignals } = require('./Matches');
  expect(normalizeSignals(['Worked with a creator this week', 'Verified contact', '3 creators this month', { id: 'paid', label: 'Pays for UGC' }]))
    .toEqual([{ id: 'active', label: 'Active this week' }, { id: 'creators', label: '3 creators this month' }, { id: 'paid', label: 'Pays for UGC' }]);
});

test('helpers: cards normalise, filters and the why line', () => {
  const n = normalizeCards([...cards, { brand: null }]);
  expect(n).toHaveLength(2);
  const paid = FILTERS.find((f) => f.id === 'paid');
  expect(n.filter(paid.test).map((c) => c.brand.name)).toEqual(['Rhode']);
  const saved = FILTERS.find((f) => f.id === 'saved');
  expect(n.filter(saved.test).map((c) => c.brand.name)).toEqual(['Kosas']);
  expect(whyLine(n[0])).toBe('Skincare brand that works with creators.');
  expect(whyLine(n[1])).toBe('Replies to creators fast');
});

test('assistant button adapts to plan and sender', () => {
  expect(assistantMode(null)).toBe('loading');
  expect(assistantMode({ is_pro: false })).toBe('upgrade');
  expect(assistantMode({ is_pro: true, gmail: { connected: false } })).toBe('connect');
  expect(assistantMode({ is_pro: true, send_via: 'newcollab', enabled: false })).toBe('enable');
  expect(assistantMode({ is_pro: true, gmail: { connected: true }, enabled: true })).toBe('add');
});

test('grid shows brand cards with signals; Send email drafts the pitch in the drawer and sends from Gmail', async () => {
  render(<Matches />);
  expect(await screen.findByRole('heading', { name: 'Rhode' })).toBeInTheDocument();
  expect(screen.getByText('Peptide lip care and glazing skincare.')).toBeInTheDocument();
  expect(screen.getAllByText('✓ Verified contact', { exact: false }).length).toBe(1);
  const badge = screen.getByText((_, el) => el.tagName === 'LI' && el.textContent === '💸Pays for UGC');
  expect(badge).toHaveStyle({ color: '#0b5a47' });
  expect(screen.getByText('Replies to creators fast')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /maya's paid ugc post for Rhode/i })).toHaveAttribute('href', 'https://tt/1');

  fireEvent.click(screen.getAllByRole('button', { name: 'Send email' })[0]);
  expect(await screen.findByDisplayValue('UGC idea for Rhode')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/polly/pitch/draft', expect.objectContaining({ brand_id: 1, source: 'matches' }), expect.anything());

  const { within } = require('@testing-library/react');
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Send email' }));
  expect(await screen.findByText('Pitch sent to Rhode')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/polly/pitch/send', { brand_id: 1, subject: 'UGC idea for Rhode', body: 'Hi Rhode team' }, expect.anything());
});

test('Activate assistant shows the 5-step flow and sends a free creator to Pro after saving the brand', async () => {
  const { startProCheckout } = require('../../utils/startProCheckout');
  render(<Matches />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Activate assistant' }))[0]);
  expect(screen.getByRole('tab', { name: '🔥 Activate assistant' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByText('Fresh brands daily')).toBeInTheDocument();
  expect(screen.getByText('Daily report + UGC trends')).toBeInTheDocument();
  const cta = await screen.findByRole('button', { name: '🔥 Start my assistant' });
  await waitFor(() => expect(cta).not.toBeDisabled());
  fireEvent.click(cta);
  await waitFor(() => expect(startProCheckout).toHaveBeenCalledWith('matches_assistant'));
  expect(api.post).toHaveBeenCalledWith('/api/pr-crm/targets/1', { source: 'matches_assistant' });
});

test('filter chips narrow the grid', async () => {
  render(<Matches />);
  await screen.findByRole('heading', { name: 'Kosas' });
  fireEvent.click(screen.getByRole('button', { name: 'Pays for UGC' }));
  expect(screen.queryByRole('heading', { name: 'Kosas' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Rhode' })).toBeInTheDocument();
});

test('Make it yours: picking a tone rewrites the pitch with that tone, no new draft screen', async () => {
  const { within } = require('@testing-library/react');
  render(<Matches />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Send email' }))[0]);
  const dialog = await screen.findByRole('dialog');
  expect(await within(dialog).findByRole('button', { name: '✂️ Brief & direct' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(within(dialog).getByRole('button', { name: '😄 Playful' }));
  expect(await screen.findByDisplayValue('Fair warning, Rhode team')).toBeInTheDocument();
  expect(api.post).toHaveBeenLastCalledWith('/api/polly/pitch/draft',
    expect.objectContaining({ brand_id: 1, tone: 'playful', angle: 'idea_first' }), expect.anything());
  expect(within(dialog).getByRole('button', { name: '😄 Playful' })).toHaveAttribute('aria-pressed', 'true');
});

test('Make it yours: the deal switch swaps gifted / paid without a rewrite, and sticks across a tone change', async () => {
  const { within } = require('@testing-library/react');
  const base = api.post.getMockImplementation();
  api.post.mockImplementation((url, body) => {
    if (url === '/api/polly/pitch/offer') {
      return Promise.resolve({ data: { offer: body.offer, pitch: body.offer === 'paid'
        ? { subject: 'Paid UGC — 1 post + 2 raw files', body: `${body.body}\n\nRate: $100 for 1 organic post` }
        : { subject: body.subject, body: body.body.replace(/\n\nRate:[^\n]*/, '') } } });
    }
    return base(url, body);
  });
  render(<Matches />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Send email' }))[0]);
  const dialog = await screen.findByRole('dialog');
  expect(await within(dialog).findByRole('button', { name: '🎁 Gifted collab' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(within(dialog).getByRole('button', { name: '💵 Paid UGC' }));
  expect(await screen.findByDisplayValue('Paid UGC — 1 post + 2 raw files')).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: '💵 Paid UGC' })).toHaveAttribute('aria-pressed', 'true');
  expect(api.post.mock.calls.filter(([u]) => u === '/api/polly/pitch/draft')).toHaveLength(1); // no AI rewrite
  fireEvent.click(within(dialog).getByRole('button', { name: '😄 Playful' }));
  expect(await screen.findByDisplayValue(/Fair warning, Rhode team\s+Rate: \$100/)).toBeInTheDocument(); // still paid
});

test('new creators get the welcome on the home, the goal prompt waits, and closing it records the choice', async () => {
  const events = [];
  const onReady = (e) => events.push(e.detail);
  window.addEventListener('nc-home-ready', onReady);
  api.get.mockImplementation((url) => {
    if (url === '/api/polly/first-run') return Promise.resolve({ data: { success: true, first_run: { brands: [{ brand_id: 1 }] } } });
    if (url === '/api/pr-crm/matches') return Promise.resolve({ data: { success: true, brands: cards } });
    return Promise.resolve({ data: {} });
  });
  render(<Matches />);
  expect(await screen.findByRole('region', { name: 'Welcome' })).toBeInTheDocument();
  expect(events).toEqual([{ welcome: true }]);
  fireEvent.click(screen.getByRole('button', { name: 'Explore my brands' }));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument());
  expect(api.post).toHaveBeenCalledWith('/api/polly/first-run', { choice: 'manual' });
  expect(await screen.findByRole('heading', { name: 'Rhode' })).toBeInTheDocument();
  window.removeEventListener('nc-home-ready', onReady);
});

test('free creator with every pitch waiting: names them, opens one, or swaps (no raw markdown)', async () => {
  const { within } = require('@testing-library/react');
  api.post.mockImplementation((url, body) => {
    if (url === '/api/polly/pitch/draft' && body.brand_id === 2 && !body.swap_out) {
      return Promise.resolve({ data: { success: true, message: 'You have **2 pitches** written and waiting.',
        waiting: { brands: [{ id: 1, name: 'Rhode' }, { id: 9, name: 'Byoma' }], can_swap: true } } });
    }
    if (url === '/api/polly/pitch/draft') {
      return Promise.resolve({ data: { pitch: { subject: `Idea for ${body.brand_id}`, body: 'Hi team' }, gmail_connected: false } });
    }
    return Promise.resolve({ data: { success: true } });
  });
  render(<Matches />);
  await screen.findByRole('heading', { name: 'Kosas' });
  fireEvent.click(screen.getAllByRole('button', { name: 'Send email' })[1]);
  const dialog = await screen.findByRole('dialog');
  expect(await within(dialog).findByText('2 pitches are ready to go')).toBeInTheDocument();
  expect(within(dialog).getAllByText('Written · not sent')).toHaveLength(2);
  expect(within(dialog).queryByText(/\*\*/)).not.toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole('button', { name: 'Swap Byoma for Kosas' }));
  expect(await screen.findByDisplayValue('Idea for 2')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/polly/pitch/draft', expect.objectContaining({ brand_id: 2, swap_out: 9 }), expect.anything());
});

test('Open pitch moves the drawer to the waiting brand', async () => {
  const { within } = require('@testing-library/react');
  api.post.mockImplementation((url, body) => {
    if (url === '/api/polly/pitch/draft' && body.brand_id === 2) {
      return Promise.resolve({ data: { waiting: { brands: [{ id: 1, name: 'Rhode' }], can_swap: false } } });
    }
    return Promise.resolve({ data: { pitch: { subject: 'Rhode idea', body: 'Hi Rhode' } } });
  });
  render(<Matches />);
  await screen.findByRole('heading', { name: 'Kosas' });
  fireEvent.click(screen.getAllByRole('button', { name: 'Send email' })[1]);
  const dialog = await screen.findByRole('dialog');
  expect(await within(dialog).findByText('Your pitch to Rhode is ready to go')).toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: /instead/ })).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Send it' }));
  expect(await screen.findByRole('dialog', { name: 'Pitch Rhode' })).toBeInTheDocument();
  expect(await screen.findByDisplayValue('Rhode idea')).toBeInTheDocument();
});

test('the home names unsent pitches, marks their cards and opens them; paywall is a clear card', async () => {
  const { within } = require('@testing-library/react');
  api.get.mockImplementation((url) => {
    if (url === '/api/pr-crm/matches') return Promise.resolve({ data: { success: true, brands: cards, waiting: [{ id: 1, name: 'Rhode' }] } });
    return Promise.resolve({ data: {} });
  });
  api.post.mockImplementation((url, body) => {
    if (url === '/api/polly/pitch/draft' && body.brand_id === 2) return Promise.resolve({ data: { paywall: true, message: 'Free pitches are used **this month**' } });
    return Promise.resolve({ data: { pitch: { subject: 'Rhode idea', body: 'Hi Rhode' } } });
  });
  render(<Matches />);
  expect(await screen.findByText('Your pitch to Rhode is written but not sent')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Send my pitch' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Send it now' }));
  expect(await screen.findByDisplayValue('Rhode idea')).toBeInTheDocument();
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Send email' })[0]);
  const dialog = await screen.findByRole('dialog', { name: 'Pitch Kosas' });
  expect(await within(dialog).findByRole('heading', { name: 'Pitch Kosas with Pro' })).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Go Pro · $19/mo' })).toBeInTheDocument();
});

test('credits held by unsent pitches are not "credits left"', () => {
  const { heldCredits } = require('../../utils/heldCredits');
  expect(heldCredits({ remaining: 1, waiting: 1 })).toBe(1);
  expect(heldCredits({ remaining: 2, waiting: 1 })).toBe(0);
  expect(heldCredits({ remaining: 0, waiting: 1 })).toBe(0);
  expect(heldCredits({ is_unlimited: true, waiting: 3 })).toBe(0);
});

test('Pays for UGC also lists paid UGC gigs; empty filters point back to all picks', async () => {
  api.get.mockImplementation((url) => {
    if (url === '/api/pr-crm/matches') return Promise.resolve({ data: { success: true, brands: cards } });
    if (url === '/api/opportunities/paid-gigs') return Promise.resolve({ data: { gigs: [{ id: 7, title: '3 TikToks for Glossier', brand: 'Glossier', pay: 300 }] } });
    return Promise.resolve({ data: {} });
  });
  render(<Matches />);
  await screen.findByRole('heading', { name: 'Rhode' });
  expect(screen.queryByText('3 TikToks for Glossier')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Pays for UGC' }));
  expect(await screen.findByRole('heading', { name: '3 TikToks for Glossier' })).toBeInTheDocument();
  expect(screen.getByText('USD 300')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'See the gig' }));
  expect(screen.getByRole('dialog', { name: 'Gig' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Gifting now' }));
  expect(await screen.findByRole('button', { name: 'See all picks' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'See all picks' }));
  expect(screen.getByRole('heading', { name: 'Rhode' })).toBeInTheDocument();
});

test('Pro: brands already in the autopilot get a green flag and open the Tracker instead of pitching again', async () => {
  api.get.mockImplementation((url) => {
    if (url === '/api/pr-crm/matches') {
      return Promise.resolve({ data: { success: true, brands: cards,
        autopilot: { 1: { status: 'scheduled', at: '2026-12-07T09:00:00Z' } } } });
    }
    return Promise.resolve({ data: {} });
  });
  render(<Matches />);
  const flag = await screen.findByRole('button', { name: 'Rhode is in your autopilot. Open it in your Tracker' });
  expect(flag).toHaveTextContent(/In your autopilot · sends \w{3}/);
  expect(screen.getAllByRole('button', { name: 'Send email' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Scheduled · see it in my Tracker' }));
  expect(window.location.pathname).toBe('/creator/dashboard/tracker/1');
});

test('tapping a brand opens its details (like the Directory); Pitch from there opens the pitch drawer', async () => {
  const { within } = require('@testing-library/react');
  api.get.mockImplementation((url) => {
    if (url === '/api/pr-crm/matches') return Promise.resolve({ data: { success: true, brands: [{ ...cards[0], brand: { ...cards[0].brand, slug: 'rhode' } }], has_more: false } });
    if (url === '/api/public/brands/rhode') return Promise.resolve({ data: { brand: { description: 'Lip treatments and skincare.', heroProduct: 'Peptide Lip Tint' } } });
    return Promise.resolve({ data: {} });
  });
  render(<Matches />);
  fireEvent.click(await screen.findByRole('button', { name: 'See Rhode details' }));
  const sheet = await screen.findByRole('dialog', { name: 'Rhode' });
  expect(await within(sheet).findByText(/Peptide Lip Tint/)).toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalledWith('/api/polly/pitch/draft', expect.anything(), expect.anything());
  fireEvent.click(within(sheet).getByRole('button', { name: 'Pitch Rhode' }));
  expect(await screen.findByDisplayValue('UGC idea for Rhode')).toBeInTheDocument();
});
