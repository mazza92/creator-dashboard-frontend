import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Overview, Review, ago } from './BrandControlRoom';

jest.mock('./BrandAdmin', () => () => null);
jest.mock('../config/api', () => ({ get: jest.fn(), post: jest.fn() }));

const overview = {
  alerts: [{ level: 'warn', text: '6 brands said yes and wait on you', tab: 'review' }],
  systems: [{ key: 'atlas', label: 'Atlas scoring', status: 'down', detail: 'no run in 7 h', tab: 'brands' }],
  funnel: [{ key: 'brands', label: 'Brands', n: 6697 }, { key: 'replies', label: 'Replies', n: 7 }],
  atlas: { levels: { pitchable: 10, directory: 5, hidden: 1 }, contacts: { support: 3 }, top_reasons: [], duplicates: 0 },
  thanos: { week: { pitches: 20 }, sent_24h: 3 },
  upgrades: { upgraded: 2, support_only_left: 3 },
};

test('ago reads in plain words', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  expect(ago(null)).toBe('never');
  expect(ago('2026-12-03T11:50:00Z', now)).toBe('10 min ago');
  expect(ago('2026-12-03T09:00:00Z', now)).toBe('3 h ago');
  expect(ago('2026-11-29T12:00:00Z', now)).toBe('4 days ago');
});

test('overview shows alerts, a stopped system and the funnel; an alert opens its tab', () => {
  const go = jest.fn();
  render(<Overview data={overview} go={go} />);
  expect(screen.getByText('Stopped')).toBeInTheDocument();
  expect(screen.getByText('6,697')).toBeInTheDocument();
  fireEvent.click(screen.getByText('6 brands said yes and wait on you'));
  expect(go).toHaveBeenCalledWith('review');
});

test('review publishes or rejects a curated brand', () => {
  const decide = jest.fn();
  render(<Review data={{ leads: [], unsafe: [], duplicates: [], ready: [
    { id: 7, brand_name: 'Glow Co', contact_kind: 'creator', contact_email: 'creators@glow.co' }] }}
    open={jest.fn()} decide={decide} />);
  fireEvent.click(screen.getByText('Publish'));
  fireEvent.click(screen.getByText('Reject'));
  expect(decide.mock.calls).toEqual([[7, 'approve'], [7, 'reject']]);
  expect(screen.getByText('No brand is waiting on you')).toBeInTheDocument();
});
