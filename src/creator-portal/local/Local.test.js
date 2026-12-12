import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import api from '../../config/api';
import Matches from '../matches/Matches';
import LocalTour from './LocalTour';
import { PitchStep } from './LocalDrawer';
import { cardTitle } from './LocalCard';

jest.mock('../../config/api', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }));
jest.mock('../../utils/startProCheckout', () => ({ startProCheckout: jest.fn() }));
jest.mock('./LocalMap', () => () => <div data-testid="map" />);
jest.mock('../PaidGigs', () => ({ GigSheet: () => null, gigTitles: (g) => ({ title: g.title }), payText: () => '' }));
jest.mock('../WelcomeFlow', () => () => null);

const spot = (id, extra = {}) => ({ id, name: `Spot ${id}`, category: 'spa', category_label: 'Spas', subtype: 'Day spa',
  distance_mi: 0.4, reachable: true, email_hint: 'hello@', image_url: `https://spot${id}.com/og.jpg`, logo_url: null, lat: 40.7, lng: -73.9, ...extra });

const brands = [1, 2, 3, 4, 5].map((i) => ({ brand: { id: i, name: `Brand ${i}`, category: 'skincare' }, posts: [], signals: [] }));

beforeEach(() => {
  jest.clearAllMocks();
  window.scrollTo = jest.fn();
});

function mockApi(summary) {
  api.post.mockResolvedValue({ data: { success: true } });
  api.get.mockImplementation((url) => {
    if (url === '/api/pr-crm/matches') return Promise.resolve({ data: { success: true, brands, has_more: false } });
    if (url === '/api/polly/first-run') return Promise.resolve({ data: { first_run: null } });
    if (url === '/api/local/summary') return Promise.resolve({ data: { success: true, ...summary } });
    if (url === '/api/local/places') return Promise.resolve({ data: { popular: [{ city: 'New York', area: 'New York', metro: 'new_york', spots: 1200 }],
      live: [{ city: 'New York', area: 'New York', metro: 'new_york', spots: 1200, country: 'US' }, { city: 'Miami', area: 'Miami', metro: 'miami', spots: 400, country: 'US' }] } });
    if (url === '/api/local/cities') return Promise.resolve({ data: { cities: [{ city: 'Williamsburg', area: 'New York', metro: 'new_york', spots: 14, lat: 1, lng: 2 }] } });
    return Promise.resolve({ data: {} });
  });
}

test('card title names the top kinds of spot and the city', () => {
  expect(cardTitle({ city: 'Williamsburg, New York', counts: { spa: 6, restaurant: 5, salon: 3 } })).toBe('Spas & restaurants near Williamsburg');
  expect(cardTitle({})).toBe('Spots near you');
});

test('the tour opens once on the home, and the local card sits in row 2 with a Near you chip', async () => {
  mockApi({ tour: true, city: 'Williamsburg, New York', counts: { spa: 6 }, reachable: 6, card: true, free_left: 3,
    preview: [spot(1), spot(2)] });
  render(<Matches />);
  expect(await screen.findByRole('dialog', { name: 'Pitch local spots near you' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Maybe later' }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/local/tour/seen', {}));
  const card = await screen.findByRole('article', { name: 'Local spots near you' });
  const articles = screen.getAllByRole('article');
  expect(articles.indexOf(card)).toBe(3);
  expect(within(card).getByText('3 free local pitches, on top of your brand picks')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Near you · Williamsburg' })).toBeInTheDocument();
  fireEvent.click(within(card).getByRole('button', { name: 'Not now' }));
  expect(api.post).toHaveBeenCalledWith('/api/local/card/hide');
  expect(screen.queryByRole('article', { name: 'Local spots near you' })).toBeNull();
});

test('tour: city and country are saved, then the real spots we found are shown', async () => {
  mockApi({});
  api.post.mockImplementation((url) => (url === '/api/local/location'
    ? Promise.resolve({ data: { success: true, city: 'Williamsburg, New York', reachable: 14, min_to_promise: 3,
      counts: { spa: 6, restaurant: 5, salon: 3 }, preview: [spot(1), spot(2), spot(3)] } })
    : Promise.resolve({ data: { success: true } })));
  const onClose = jest.fn();
  const onOpenSpots = jest.fn();
  render(<LocalTour summary={{ country: 'US', city_hint: 'Brooklyn' }} onClose={onClose} onOpenSpots={onOpenSpots} />);
  fireEvent.click(screen.getByRole('button', { name: 'Set my city' }));
  fireEvent.focus(screen.getByLabelText('City or neighborhood'));
  expect(await screen.findByText('Popular near you')).toBeInTheDocument();  // before typing
  fireEvent.change(screen.getByLabelText('City or neighborhood'), { target: { value: 'Willi' } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: /Williamsburg/ }));
  expect(screen.getByLabelText('City or neighborhood')).toHaveValue('Williamsburg, New York');
  fireEvent.click(screen.getByRole('button', { name: 'Find spots near me' }));
  expect(await screen.findByRole('heading', { name: '14 spots near Williamsburg can hear from you' })).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/local/location', { country: 'US', city: 'Williamsburg, New York' });
  expect(screen.getByText('Spas · 6')).toBeInTheDocument();
  expect(screen.getByText('Spot 1')).toBeInTheDocument();  // real spots, with their photos
  fireEvent.click(screen.getByRole('button', { name: 'See spots near me' }));
  expect(onOpenSpots).toHaveBeenCalled();
});

test('tour: a city we do not cover says so, shows the live cities, and can notify', async () => {
  mockApi({});
  api.get.mockImplementation((url) => {
    if (url === '/api/local/places') return Promise.resolve({ data: { popular: [], live: [{ city: 'Miami', area: 'Miami', metro: 'miami', spots: 400, country: 'US' }] } });
    return Promise.resolve({ data: { cities: [] } });
  });
  api.post.mockResolvedValue({ data: { city: 'Los Angeles', reachable: 0, counts: {}, preview: [] } });
  const onClose = jest.fn();
  render(<LocalTour summary={{ country: 'US' }} startStep={2} onClose={onClose} onOpenSpots={jest.fn()} />);
  fireEvent.change(screen.getByLabelText('City or neighborhood'), { target: { value: 'los angeles' } });
  expect(await screen.findByText("We're not in los angeles yet")).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Miami' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Notify me when it’s live' }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/local/location', { country: 'US', city: 'los angeles' }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/local/tour/seen', { notify: true }));
  expect(onClose).toHaveBeenCalled();
});

test('pitch step: the offer switch redrafts, Send goes through the brand send, the 4th spot hits the paywall', async () => {
  api.post.mockImplementation((url, body) => {
    if (url === '/api/local/pitch/draft') {
      if (body.spot_id === 9) return Promise.reject({ response: { status: 402, data: { paywall: true } } });
      const kind = body.offer || 'both';
      return Promise.resolve({ data: { pitch: { brand_id: 50 + body.spot_id, email: 'hello@spot.com', subject: 'Review video for Spot?',
        body: `Hi Spot team, ${kind}`, dm: 'Hi!' }, offer: { kind, rate: 52, can_paid: true, can_invite: true }, gmail_connected: true } });
    }
    if (url === '/api/polly/pitch/send') return Promise.resolve({ data: { results: [{ status: 'sent' }] } });
    return Promise.resolve({ data: {} });
  });
  const onSent = jest.fn();
  render(<PitchStep spots={[spot(1), spot(9)]} onBack={jest.fn()} onClose={jest.fn()} onSent={onSent} />);
  expect(await screen.findByDisplayValue('Hi Spot team, both')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Paid videos · from $52'));
  expect(await screen.findByDisplayValue('Hi Spot team, paid')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Send pitch' }));
  expect(await screen.findByText(/Sent\. It's in your Tracker\./)).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/polly/pitch/send', { brand_id: 51, subject: 'Review video for Spot?', body: 'Hi Spot team, paid' }, expect.anything());
  expect(onSent).toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Next spot' }));
  expect(await screen.findByRole('heading', { name: 'Keep the local wins coming' })).toBeInTheDocument();
});

test('pitch step: a creator still being verified reads the pitch but has no Send, Open in email or DM', async () => {
  api.post.mockImplementation((url, body) => {
    if (url === '/api/local/pitch/draft') {
      return Promise.resolve({ data: { verification_locked: true, message: 'Sending unlocks once your profile is verified.',
        pitch: { brand_id: null, email: '', mailto: null, dm: '', subject: 'Review video for Spot?', body: 'Hi Spot team, both' },
        offer: { kind: 'both', rate: 52, can_paid: true, can_invite: true }, gmail_connected: false } });
    }
    return Promise.resolve({ data: {} });
  });
  render(<PitchStep spots={[spot(1)]} onBack={jest.fn()} onClose={jest.fn()} onSent={jest.fn()} />);
  expect(await screen.findByDisplayValue('Hi Spot team, both')).toBeInTheDocument();
  expect(screen.getByText(/Sending unlocks once your profile is verified/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Skip the wait · \$19\/mo/ })).toBeInTheDocument();
  ['Send pitch', /Open in email/, /Copy DM/].forEach((name) => expect(screen.queryByRole('button', { name })).toBeNull());
  expect(screen.queryByText(/Open Instagram/)).toBeNull();
});
