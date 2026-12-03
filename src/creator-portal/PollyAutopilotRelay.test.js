import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { apiClient } from '../config/api';
import { AutopilotCard, isGmailAddress } from './PollyAutopilot';

jest.mock('../config/api', () => ({ apiClient: { get: jest.fn(), post: jest.fn(() => Promise.resolve({ data: {} })) } }));
jest.mock('../utils/trialOffer', () => ({ useTrialDays: () => 0 }));

const STATE = {
  success: true, is_pro: true, available: true, enabled: true, monthly_target: 60, items: [], month: { sent: 0 },
  gmail: { connected: false }, send_via: 'gmail', relay: { available: true, reply_to: 'tiffany@icloud.com' },
};

test('isGmailAddress', () => {
  expect(isGmailAddress('Maya@Gmail.com')).toBe(true);
  expect(isGmailAddress('tiffany@icloud.com')).toBe(false);
  expect(isGmailAddress('')).toBe(false);
});

test('an iCloud creator is offered Send without Gmail first, in one tap', async () => {
  render(<AutopilotCard state={STATE} setState={jest.fn()} reload={jest.fn()} onClose={jest.fn()} />);
  expect(screen.getByText(/so you don.t need Gmail/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Connect Gmail instead' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Start sending my pitches' }));
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith(
    '/api/polly/autopilot/settings', { send_via: 'newcollab', enabled: true }));
});

test('a Gmail creator still sees Connect Gmail first', () => {
  const state = { ...STATE, relay: { available: true, reply_to: 'maya@gmail.com' } };
  render(<AutopilotCard state={state} setState={jest.fn()} reload={jest.fn()} onClose={jest.fn()} />);
  expect(screen.getByRole('button', { name: /Connect Gmail/ })).toBeInTheDocument();
  expect(screen.queryByText('Start sending my pitches')).not.toBeInTheDocument();
});
