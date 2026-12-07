import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import api from '../config/api';
import BrandOffer, { brandDomain, defaultNote } from './BrandOffer';

jest.mock('../config/api', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../utils/googleSignIn', () => ({
  consumeGoogleRedirectResult: jest.fn(), googleRedirectPending: () => false, googleSignInErrorMessage: () => 'x',
  inAppBrowserName: () => '', inAppGoogleMessage: () => '', startGoogleSignIn: jest.fn(),
}));
jest.mock('../components/firebase', () => ({ auth: { signOut: jest.fn() }, firebaseConfigured: true }));
jest.mock('../contexts/UserContext', () => {
  const React = require('react');
  return { UserContext: React.createContext({ setUser: jest.fn() }), persistLoggedInUser: jest.fn() };
});

beforeEach(() => {
  jest.clearAllMocks();
  window.scrollTo = jest.fn();
  api.get.mockResolvedValue({ data: { first_name: 'Alyssa', avatar_url: '', niches: ['Skincare'], regions: ['US'] } });
});

test('helpers: work email domain and the ready-made note', () => {
  expect(brandDomain('sarah@glossier.com')).toBe('glossier.com');
  expect(brandDomain('sarah@gmail.com')).toBe('');
  expect(brandDomain('sarah@')).toBe('');
  expect(defaultNote('Alyssa', 'gifted')).toMatch(/^Hi Alyssa, .*our product/);
  expect(defaultNote('', 'paid')).toMatch(/^Hi there, .*UGC videos/);
});

test('the creator stays on screen, the note follows the collab type, and the request is sent with a work email', async () => {
  api.post.mockImplementation((url) => {
    if (url === '/api/brand-workspace/creator-request') {
      return Promise.resolve({ data: { success: true, status: 'awaiting_confirm', email: 'sarah@glossier.com', request_token: 'tok', similar: 38 } });
    }
    return Promise.resolve({ data: { success: true, id: 9 } });
  });
  render(<BrandOffer username="alyssanicolee__" />);
  expect(await screen.findByText('@alyssanicolee__')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Send a UGC brief to @alyssanicolee__' })).toBeInTheDocument();
  const note = await screen.findByLabelText(/Quick note to Alyssa/);
  expect(note.value).toMatch(/UGC videos/);
  fireEvent.click(screen.getByRole('radio', { name: '🎁 Send product' }));
  expect(note.value).toMatch(/our product for an honest video/);
  fireEvent.click(screen.getByRole('radio', { name: '💰 Paid UGC' }));
  expect(note.value).toMatch(/UGC videos/);

  fireEvent.change(screen.getByLabelText('Your work email'), { target: { value: 'sarah@gmail.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send request to Alyssa →' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/work email/);
  expect(api.post).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('Your work email'), { target: { value: 'sarah@glossier.com' } });
  expect(screen.getByText('Brand detected: glossier.com')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Send request to Alyssa →' }));
  expect(await screen.findByRole('heading', { name: 'One tap to send it' })).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/brand-workspace/creator-request',
    expect.objectContaining({ creator: 'alyssanicolee__', collab_type: 'paid', email: 'sarah@glossier.com' }));

  expect(screen.getByRole('heading', { name: 'Want 38 more creators like Alyssa to apply?' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('What are you sending?'), { target: { value: 'Glow serum' } });
  fireEvent.change(screen.getByLabelText('Value ($)'), { target: { value: '40' } });
  fireEvent.click(screen.getByRole('button', { name: 'Turn into an open campaign (free) →' }));
  expect(await screen.findByRole('heading', { name: "We'll review it within a day" })).toBeInTheDocument();
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/brand-workspace/creator-request/campaign',
    { token: 'tok', product_name: 'Glow serum', pr_value_usd: 40 }));
});

test('a personal Google account is refused before anything is sent', async () => {
  const { startGoogleSignIn } = require('../utils/googleSignIn');
  startGoogleSignIn.mockResolvedValue({ redirected: false, user: { email: 'sarah@gmail.com', getIdToken: jest.fn() } });
  render(<BrandOffer username="alyssanicolee__" />);
  expect(await screen.findByText('Work Google accounts only (you@yourbrand.com)')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/Google Workspace account, not a personal Gmail/);
  expect(api.post).not.toHaveBeenCalled();
});

test('the options follow what the creator offers', async () => {
  const { offers } = require('./BrandOffer');
  expect(offers({ rates_reel: 50 })).toEqual({ paid: true, gifted: false });
  expect(offers({ accepts_gifted: true })).toEqual({ paid: false, gifted: true });
  expect(offers({})).toEqual({ paid: true, gifted: true });

  api.get.mockResolvedValue({ data: { first_name: 'Alyssa', accepts_gifted: true } });
  render(<BrandOffer username="alyssanicolee__" />);
  expect(await screen.findByRole('heading', { name: 'Send your product to @alyssanicolee__' })).toBeInTheDocument();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getByText('Open to product sends')).toBeInTheDocument();
  expect((await screen.findByLabelText(/Quick note to Alyssa/)).value).toMatch(/our product for an honest video/);
});
