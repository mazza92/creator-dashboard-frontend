import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { nicheWords, PaceStep } from './OnboardingAssistantSteps';

jest.mock('../../utils/api', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../../creator-portal/WelcomeFlow', () => ({
  PACE_TIERS: [
    { id: 'steady', target: 100, label: 'Steady' },
    { id: 'growth', target: 150, label: 'Growth', rec: true },
    { id: 'max', target: 400, label: 'Max' },
  ],
  PACE_KEY: 'nc_welcome_pace',
  hoursSaved: (t) => Math.max(1, Math.round((Number(t) * 12) / 60)),
}));

test('nicheWords reads like a sentence', () => {
  expect(nicheWords([])).toBe('');
  expect(nicheWords(['skincare'])).toBe('skincare');
  expect(nicheWords(['beauty', 'skincare', 'pet'])).toBe('beauty, skincare & pets');
});

test('pace step promises work, not replies, and saves the pick', () => {
  const done = jest.fn();
  render(<PaceStep onDone={done} />);
  expect(screen.getByText(/Brands decide whether to reply/)).toBeInTheDocument();
  expect(screen.queryByText(/\$\d/)).toBeNull();
  fireEvent.click(screen.getByRole('radio', { name: /Max/ }));
  fireEvent.click(screen.getByText('Set my pace →'));
  expect(window.localStorage.getItem('nc_welcome_pace')).toBe('max');
  expect(done).toHaveBeenCalled();
});
