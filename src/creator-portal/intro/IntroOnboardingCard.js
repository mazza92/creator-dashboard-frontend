import React from 'react';
import styled from 'styled-components';
import { DEFAULT_TAKES } from './introScript';

/** Onboarding screen for the 30-second creator introduction (required for new creators). */
export default function IntroOnboardingCard({ onStart, disabled = false, error = '' }) {
  return (
    <Wrap>
      <Kicker>Your brand introduction · 30 seconds</Kicker>
      <Title>Let’s start with you 👋</Title>
      <Sub>Record three quick moments. No editing or uploading needed.</Sub>
      <Moments>
        {DEFAULT_TAKES.map((t) => (
          <li key={t.n}>
            <b>{t.n}</b>
            <span><strong>{t.title}</strong>{t.prompt}</span>
            <em>10 s</em>
          </li>
        ))}
      </Moments>
      <Why>Brands see it first on your portfolio, and our team uses it to review your profile.</Why>
      {error ? <Err role="alert">{error}</Err> : null}
      <Start type="button" disabled={disabled} onClick={onStart}>Start recording</Start>
    </Wrap>
  );
}

const Wrap = styled.div` font-family: inherit; color: #0F0F0F; `;
const Kicker = styled.div` font-size: 11.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #059669; margin-bottom: 8px; `;
const Title = styled.h2` margin: 0 0 6px; font-size: 26px; font-weight: 800; letter-spacing: -.02em; line-height: 1.15; `;
const Sub = styled.p` margin: 0 0 18px; font-size: 14.5px; color: #5A5A5A; line-height: 1.45; `;
const Moments = styled.ol`
  list-style: none; margin: 0 0 14px; padding: 0; display: grid; gap: 8px;
  li { display: flex; align-items: center; gap: 12px; border: 1px solid #EBEBEB; border-radius: 14px; padding: 11px 12px; background: #fff; }
  li b { flex-shrink: 0; width: 28px; height: 28px; border-radius: 99px; background: #0F0F0F; color: #fff; display: grid; place-items: center; font-size: 13px; }
  li span { flex: 1; min-width: 0; font-size: 13px; color: #5A5A5A; line-height: 1.35; }
  li strong { display: block; color: #0F0F0F; font-size: 14.5px; margin-bottom: 1px; }
  li em { font-style: normal; font-size: 12px; font-weight: 700; color: #A0A0A0; }
`;
const Why = styled.p` margin: 0 0 16px; font-size: 12.5px; color: #A0A0A0; line-height: 1.4; `;
const Err = styled.div` color: #E11D48; font-size: 12.5px; margin-bottom: 10px; `;
const Start = styled.button`
  display: block; width: 100%; padding: 14px 16px; border-radius: 12px; border: 0; cursor: pointer;
  background: #0F0F0F; color: #fff; font: 700 15px/1 inherit; font-family: inherit;
  &:disabled { opacity: .6; cursor: wait; }
`;
