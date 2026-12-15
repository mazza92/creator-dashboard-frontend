import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { apiClient } from '../config/api';
import Tracker from './Tracker';
import GoalSetup from './tracker/GoalSetup';
import { chipHref } from './tracker/trackerModel';

jest.mock('../config/api', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('./UpgradeModal', () => (props) => (props.isOpen ? (
  <div role="dialog" aria-label="Upgrade">{`goal-left-${props.goal?.left_cents} lined-${props.goal?.lined_up}`}</div>
) : null));
jest.mock('antd', () => ({ message: { success: jest.fn(), error: jest.fn() } }));

const card = (o) => ({
  type: 'gifted', value_cents: null, next: {}, kit_views: 0, hot: false, locked: false, category: 'skincare', ...o,
});

const tracker = {
  success: true,
  month: '2026-11',
  days_left: 19,
  is_pro: false,
  goal: {
    set: true, amount_cents: 50000, source: 'suggested', paid_cents: 25000, gifted_cents: 7500, total_cents: 32500,
    pipeline_cents: 25000, math: { avg_deal_cents: 18500, deals: 3, pitches: 40, reply_rate: 0.08, deal_rate: 0.3, rates_source: 'default' },
  },
  funnel: { pitched: 24, pitches_needed: 40, replied: 3, negotiating: 1, negotiating_cents: 25000, booked_or_paid: 2 },
  columns: [
    { id: 'lined_up', label: 'Lined up', count: 2, cards: [
      card({ brand_id: 1, brand_name: 'Velthentic', column: 'lined_up', hot: true, hot_reason: 'running 4 UGC ads', next: { label: 'Pitch Tue 10 Nov' } }),
      card({ brand_id: 2, brand_name: 'GlowDrop', column: 'lined_up', locked: true, next: { label: 'Pitch being written' } }),
    ] },
    { id: 'pitched', label: 'Pitched', count: 0, cards: [] },
    { id: 'followed_up', label: 'Followed up', count: 0, cards: [] },
    { id: 'replied', label: 'Replied', count: 0, cards: [] },
    { id: 'negotiating', label: 'Negotiating', count: 1, cards: [
      card({ brand_id: 3, brand_name: 'Rhode', column: 'negotiating', type: 'paid', stage: 'negotiating', value_cents: 25000,
        next: { label: 'Answer with your rate', your_move: true, action: 'answer' } }),
    ] },
    { id: 'booked', label: 'Booked', count: 0, cards: [] },
    { id: 'done', label: 'Paid / received', count: 0, cards: [] },
  ],
  closed: [],
  calendar: [{ date: '2026-11-11', kind: 'hot', brand_id: 1, brand_name: 'Velthentic', label: 'Hot today', hot: true }],
  your_move_count: 1,
  hot: { brand_id: 1, brand_name: 'Velthentic', reason: 'running 4 UGC ads' },
  free: { pitches_left: 0, limit: 3, locked: 1 },
};

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/creator/dashboard/tracker" element={<Tracker />} />
        <Route path="/creator/dashboard/tracker/:brandId" element={<Tracker />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  apiClient.get.mockImplementation((url) => {
    if (url === '/api/tracker') return Promise.resolve({ data: tracker });
    if (url.startsWith('/api/tracker/brand/')) {
      return Promise.resolve({ data: { brand: { name: 'Rhode' }, events: [], deal: { stage: 'negotiating', deal_type: 'paid', value_cents: null } } });
    }
    return Promise.resolve({ data: {} });
  });
  apiClient.post.mockResolvedValue({ data: { success: true, deal: { stage: 'negotiating' } } });
});

const assistant = (o = {}) => ({
  success: true, is_pro: true, running: true, week_start: '2026-12-14',
  work: { lined_up: 23, written: 14, contacts_checked: 14, contacts_rejected: 2, sent: 12, followups_sent: 4,
    followups_scheduled: 5, kit_views: 3, hours_saved_month: 7, sent_month: 30 },
  workflow: [
    { id: 'find', title: 'Finding brands', detail: '23 brands lined up that fit your niche.', state: 'Ongoing' },
    { id: 'contacts', title: 'Checking contacts', detail: '14 inboxes checked this week.', state: 'Ongoing' },
    { id: 'write', title: 'Personalising pitches', detail: '14 pitches written this week.', state: 'Automated' },
    { id: 'send', title: 'Sending and following up', detail: 'Next pitches go out today.', state: 'Scheduled' },
  ],
  attention: [], results: { replies: 0, posted: 0, gifted_open: 0, paid_open: 0 }, ...o,
});

function snap(name) {
  if (!process.env.WF_OUT) return;
  const css = Array.from(document.querySelectorAll('style')).map((x) => x.outerHTML).join('');
  require('fs').writeFileSync(`${process.env.WF_OUT}/${name}.html`, `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">${css}<style>body{margin:0;background:#f6f5f2}</style></head><body>${document.body.innerHTML}</body></html>`);
}

function mockWithAssistant(a) {
  apiClient.get.mockImplementation((url) => {
    if (url === '/api/tracker') return Promise.resolve({ data: tracker });
    if (url === '/api/tracker/assistant') return Promise.resolve({ data: a });
    return Promise.resolve({ data: {} });
  });
}

test('My assistant leads with the work Polly did, her four jobs and "all set"; results, schedule and goal are tabs', async () => {
  mockWithAssistant(assistant());
  renderAt('/creator/dashboard/tracker');
  expect(await screen.findByText('Your creator business, on autopilot.')).toBeInTheDocument();
  expect(screen.getByText('Running')).toBeInTheDocument();
  ['Brands lined up', 'Pitches written', 'Inboxes checked', 'Pitches sent'].forEach((k) => expect(screen.getByText(k)).toBeInTheDocument());
  ['Finding brands', 'Checking contacts', 'Personalising pitches', 'Sending and following up'].forEach((k) => expect(screen.getByText(new RegExp(k))).toBeInTheDocument());
  expect(screen.getByText(/You're all set/)).toBeInTheDocument();
  expect(screen.queryByText(/November goal/)).not.toBeInTheDocument(); // the money goal is a tab now, not the top
  expect(await screen.findByText('Rhode')).toBeInTheDocument(); // results list by default
  expect(screen.getByText('Answer with your rate')).toBeInTheDocument();
  snap('assistant_pro');
  fireEvent.click(screen.getByRole('tab', { name: 'Earnings goal' }));
  expect(screen.getByText(/November goal/)).toBeInTheDocument();
  expect(screen.getByText(/Pitch about 9 brands a week/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Outreach schedule' }));
  expect(screen.getByRole('button', { name: /Your move \(1\)/ })).toBeInTheDocument();
});

test('free creators see the jobs as Pro work and "Let Polly handle it" opens the upgrade', async () => {
  mockWithAssistant(assistant({ is_pro: false, running: false,
    workflow: assistant().workflow.map((st) => ({ ...st, state: 'On Pro' })) }));
  renderAt('/creator/dashboard/tracker');
  expect(await screen.findByText('Not running')).toBeInTheDocument();
  snap('assistant_free');
  fireEvent.click(screen.getByRole('button', { name: /Let Polly handle it · \$19\/mo/ }));
  expect(screen.getByRole('dialog', { name: 'Upgrade' })).toHaveTextContent('goal-left-17500 lined-2');
});

test('a to-do replaces "all set": Gmail missing', async () => {
  mockWithAssistant(assistant({ running: false, attention: [{ id: 'gmail', text: 'Connect your Gmail so Polly can send your pitches.', action: 'Connect Gmail', href: '/x' }] }));
  renderAt('/creator/dashboard/tracker');
  expect(await screen.findByText('Needs Gmail')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Connect Gmail' })).toBeInTheDocument();
  expect(screen.queryByText(/You're all set/)).toBeNull();
  snap('assistant_gmail');
});

test('?brand=ID&step=amount opens the drawer on the paid amount and saves it', async () => {
  renderAt('/creator/dashboard/tracker?brand=3&step=amount');
  const dialog = await screen.findByRole('dialog', { name: 'Rhode deal' });
  const input = await within(dialog).findByLabelText('Amount $');
  fireEvent.change(input, { target: { value: '250' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/api/tracker/deal',
    expect.objectContaining({ brand_id: 3, action: 'paid_offer', amount: '250' })));
});

test('Brand replied: four choices, a paid offer asks for the amount', async () => {
  const pitched = { ...tracker, columns: tracker.columns.map((c) => (c.id === 'pitched'
    ? { ...c, count: 1, cards: [card({ brand_id: 9, brand_name: 'Biossance', column: 'pitched', next: { label: 'Waiting for a reply' } })] }
    : c)) };
  apiClient.get.mockImplementation((url) => Promise.resolve({ data: url === '/api/tracker' ? pitched : { events: [], deal: null } }));
  renderAt('/creator/dashboard/tracker/9');
  const dialog = await screen.findByRole('dialog', { name: 'Biossance deal' });
  await within(dialog).findByRole('button', { name: 'Gifted offer' });
  ['Gifted offer', 'Paid offer', 'Question', 'Not now'].forEach((l) => {
    expect(within(dialog).getByRole('button', { name: l })).toBeInTheDocument();
  });
  expect(within(dialog).getByText(/free on every plan/)).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Paid offer' }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save paid offer' }));
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Add the amount');
  fireEvent.change(within(dialog).getByLabelText('Amount $'), { target: { value: '300' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save paid offer' }));
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/api/tracker/deal',
    expect.objectContaining({ brand_id: 9, action: 'paid_offer', amount: '300' })));
});

test('goal setup: three suggestions, custom amount, pitch count', async () => {
  const suggestion = {
    options: [
      { id: 'starter', amount_cents: 25000, deals: 2, math: { avg_deal_cents: 11500, deals: 3, pitches: 125, reply_rate: 0.08, deal_rate: 0.3 } },
      { id: 'suggested', amount_cents: 50000, deals: 4, math: { avg_deal_cents: 11500, deals: 5, pitches: 209, reply_rate: 0.08, deal_rate: 0.3 } },
      { id: 'stretch', amount_cents: 100000, deals: 7, math: { avg_deal_cents: 11500, deals: 9, pitches: 375, reply_rate: 0.08, deal_rate: 0.3 } },
    ],
    recommended: 'suggested',
    basis: { followers: 8300, niches: ['skincare'], engagement_pct: 4.1, rate_low_cents: 8000, rate_high_cents: 15000, gifted_avg_cents: 4000 },
    current: null,
  };
  const onSaved = jest.fn();
  apiClient.post.mockResolvedValue({ data: { success: true, goal: { amount_cents: 23000 } } });
  render(<GoalSetup suggestion={suggestion} onSaved={onSaved} />);
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  expect(screen.getByRole('radio', { name: /Recommended/ })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByText(/pitch about 49 brands a week/)).toBeInTheDocument();
  expect(screen.getByText(/8.3K followers/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Or pick your own/), { target: { value: '230' } });
  expect(screen.getByText(/pitch about 20 brands a week/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Set my goal' }));
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/api/tracker/goal', { amount_cents: 23000, source: 'custom' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
});

test('Polly link chips go to their href; the amount chip opens the Tracker deal', () => {
  expect(chipHref({ id: 'open_tracker_deal', action: 'link', href: '/creator/dashboard/tracker?brand=4&step=amount' }))
    .toBe('/creator/dashboard/tracker?brand=4&step=amount');
  expect(chipHref({ id: 'open_tracker_deal', action: 'link', brand_id: 7 })).toBe('/creator/dashboard/tracker?brand=7&step=amount');
  expect(chipHref({ action: 'link', href: 'https://evil.example' })).toBe('/creator/dashboard/tracker');
});

test('a planned brand on a paused free plan opens its card (why Polly picked it), with Pro to resume the plan', async () => {
  apiClient.get.mockImplementation((url) => {
    if (url === '/api/tracker') return Promise.resolve({ data: tracker });
    if (url.startsWith('/api/tracker/brand/')) {
      return Promise.resolve({ data: { brand: { name: 'GlowDrop', description: 'Clean skincare.' }, events: [], deal: null,
        plan: { planned_for: '2026-11-24', offer: 'gifted', reasons: ['🔥 Running creator-style ads right now'] } } });
    }
    return Promise.resolve({ data: {} });
  });
  renderAt('/creator/dashboard/tracker/2');
  expect(await screen.findByText(/Why Polly picked GlowDrop/)).toBeInTheDocument();
  expect(screen.getByText('🔥 Running creator-style ads right now')).toBeInTheDocument();
  expect(screen.getByText(/so GlowDrop is waiting \(planned for/)).toBeInTheDocument();
  expect(screen.queryByRole('dialog', { name: 'Upgrade' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Resume my plan · \$19\/mo/ }));
  expect(screen.getByRole('dialog', { name: 'Upgrade' })).toBeInTheDocument();
});

test('kit opens: Follow up only once the follow-up is due, otherwise the day it opens', async () => {
  apiClient.get.mockResolvedValue({ data: { ...tracker, recent_views: [
    { brand_id: 4, brand_name: 'Rhode Skin', count: 2, when: 'today', replied: false, followup_on: 'Thu 4 Dec' },
    { brand_id: 5, brand_name: 'Glow Recipe', count: 1, when: 'yesterday', replied: false },
  ] } });
  renderAt('/creator/dashboard/tracker');
  const box = await screen.findByLabelText('Brands that opened your kit');
  const rows = within(box).getAllByRole('listitem');
  expect(within(rows[0]).getByText('Follow-up Thu 4 Dec')).toBeInTheDocument();
  expect(within(rows[0]).queryByRole('link', { name: 'Follow up' })).toBeNull();
  expect(within(rows[1]).getByRole('link', { name: 'Follow up' })).toHaveAttribute('href', expect.stringContaining('chip=draft_followup'));
  if (process.env.WF_OUT) {
    const css = Array.from(document.querySelectorAll('style')).map((s) => s.outerHTML).join('');
    require('fs').writeFileSync(`${process.env.WF_OUT}/tracker-kit-opens.html`, `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">${css}<style>body{margin:0}</style></head><body>${box.outerHTML}</body></html>`);
  }
});

test('Resume restarts Polly right on the page (no trip to Matches) and the page refreshes', async () => {
  let paused = true;
  apiClient.get.mockImplementation((url) => {
    if (url === '/api/tracker') return Promise.resolve({ data: tracker });
    if (url === '/api/tracker/assistant') {
      return Promise.resolve({ data: paused
        ? assistant({ running: false, attention: [{ id: 'paused', text: 'You paused Polly. Nothing is going out.', action: 'Resume', href: '/x' }] })
        : assistant() });
    }
    return Promise.resolve({ data: {} });
  });
  apiClient.post.mockImplementation((url) => {
    if (url === '/api/polly/autopilot/toggle') { paused = false; return Promise.resolve({ data: { success: true } }); }
    return Promise.resolve({ data: { success: true } });
  });
  renderAt('/creator/dashboard/tracker');
  fireEvent.click(await screen.findByRole('button', { name: 'Resume' }));
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/api/polly/autopilot/toggle', { enabled: true }));
  expect(await screen.findByText(/You're all set/)).toBeInTheDocument();
  expect(screen.getByText('Running')).toBeInTheDocument();
});

test('No Gmail: "Send without Gmail" switches Polly to sending via Newcollab right on the page', async () => {
  let needsGmail = true;
  apiClient.get.mockImplementation((url) => {
    if (url === '/api/tracker') return Promise.resolve({ data: tracker });
    if (url === '/api/tracker/assistant') {
      return Promise.resolve({ data: needsGmail
        ? assistant({ running: false, attention: [{ id: 'gmail', text: 'Connect your Gmail so Polly can send your pitches.', action: 'Connect Gmail', href: '/x', alt: { id: 'relay', action: 'Send without Gmail' } }] })
        : assistant() });
    }
    return Promise.resolve({ data: {} });
  });
  apiClient.post.mockImplementation((url) => {
    if (url === '/api/polly/autopilot/settings') { needsGmail = false; return Promise.resolve({ data: { success: true } }); }
    return Promise.resolve({ data: { success: true } });
  });
  renderAt('/creator/dashboard/tracker');
  expect(await screen.findByRole('button', { name: 'Connect Gmail' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Send without Gmail' }));
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/api/polly/autopilot/settings', { send_via: 'newcollab', enabled: true }));
  expect(await screen.findByText(/You're all set/)).toBeInTheDocument();
});
