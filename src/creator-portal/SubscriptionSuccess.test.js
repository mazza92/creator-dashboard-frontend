import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import api from '../config/api';
import SubscriptionSuccess from './SubscriptionSuccess';

jest.mock('../config/api', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(() => Promise.resolve({ data: {} })) } }));
jest.mock('../utils/subscriptionAnalytics', () => ({ trackProPurchase: jest.fn() }));

function setup(connected) {
  api.get.mockImplementation((url) => Promise.resolve({ data: url.includes('autopilot/status') ? { gmail: { connected } } : {} }));
  render(<MemoryRouter><SubscriptionSuccess /></MemoryRouter>);
}

test('Gmail already connected (from the free pitches): no second Gmail ask', async () => {
  jest.useFakeTimers();
  setup(true);
  jest.advanceTimersByTime(1100);
  jest.useRealTimers();
  expect(await screen.findByText(/Set up my autopilot/)).toBeInTheDocument();
  expect(screen.queryByText(/Connect Gmail/)).not.toBeInTheDocument();
  expect(screen.getByText(/Up to 20 brand pitches daily/)).toBeInTheDocument();
});

test('Gmail not connected: Connect Gmail, or send pitches myself', async () => {
  jest.useFakeTimers();
  setup(false);
  jest.advanceTimersByTime(1100);
  jest.useRealTimers();
  expect(await screen.findByText(/Connect Gmail/)).toBeInTheDocument();
  expect(screen.getByText(/Decide later/)).toBeInTheDocument();
  fireEvent.click(screen.getByText(/send my pitches myself/));
  // Manual sending: Autopilot off and no "connect Gmail" reminders (backend send_via=manual).
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/polly/autopilot/settings', { send_via: 'manual' }));
});
