import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import api from '../../config/api';
import Matches, { FILTERS, normalizeCards, whyLine } from './Matches';
import { assistantMode } from './PitchDrawer';

jest.mock('../../config/api', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }));
jest.mock('../../utils/startProCheckout', () => ({ startProCheckout: jest.fn() }));

const cards = [
  { brand: { id: 1, name: 'Rhode', category: 'skincare', creators_30d: 4, has_email: true },
    signals: ['Worked with a creator this week', 'Pays for UGC'],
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
  api.post.mockImplementation((url) => {
    if (url === '/api/polly/pitch/draft') {
      return Promise.resolve({ data: { pitch: { subject: 'UGC idea for Rhode', body: 'Hi Rhode team', email: 'm@rhode.co' }, gmail_connected: true } });
    }
    return Promise.resolve({ data: { success: true } });
  });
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
  expect(screen.getByText('Pays for UGC', { selector: 'li' })).toBeInTheDocument();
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
