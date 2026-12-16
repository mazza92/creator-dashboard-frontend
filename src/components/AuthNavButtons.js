'use client';

import React from 'react';
import styled from 'styled-components';
import useDashboardSession from '../hooks/useDashboardSession';
import { dashboardHomeHref, loginHref, signupHref } from '../lib/dashboardLinks';
import { tokens } from '../theme/tokens';

export default function AuthNavButtons({ isSignupPage = false, variant = 'desktop', onNavigate }) {
  const session = useDashboardSession();
  const signedIn = session.status === 'in';
  const dashboard = dashboardHomeHref(session.role);

  const handleClick = () => {
    if (onNavigate) onNavigate();
  };

  if (variant === 'mobile-cta') {
    // Phones: "Log in" stays one tap away in the top bar, next to the main CTA (not buried in the menu).
    return (
      <>
        {!signedIn && <MobileLogin href={loginHref()} onClick={handleClick}>Log in</MobileLogin>}
        <MobileCta
          href={signedIn ? dashboard : signupHref()}
          onClick={handleClick}
          $alone={signedIn}
        >
          {signedIn ? 'Dashboard' : 'Start free'}
        </MobileCta>
      </>
    );
  }

  if (signedIn) {
    return (
      <Row $stack={variant === 'mobile-menu'}>
        <Solid href={dashboard} onClick={handleClick}>Dashboard</Solid>
      </Row>
    );
  }

  return (
    <Row $stack={variant === 'mobile-menu'}>
      <Ghost href={loginHref()} $light={isSignupPage} onClick={handleClick}>Log in</Ghost>
      <Solid href={signupHref()} onClick={handleClick}>Start free</Solid>
    </Row>
  );
}

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  ${p => p.$stack ? `
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    width: 100%;
    a {
      width: 100%;
      min-height: 48px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      padding: 12px 16px;
    }
    a:only-child { grid-column: 1 / -1; }
  ` : ''}
`;

const Ghost = styled.a`
  color: ${p => p.$light ? '#ffffff' : tokens.textPrimary};
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  padding: 10px 20px;
  border-radius: ${tokens.radiusBtn};
  transition: all 0.15s ease;
  border: 1px solid ${p => p.$light ? 'rgba(255, 255, 255, 0.3)' : tokens.border};
  background: transparent;
  white-space: nowrap;

  &:hover {
    border-color: ${p => p.$light ? 'rgba(255, 255, 255, 0.5)' : tokens.borderHover};
    color: ${p => p.$light ? '#ffffff' : tokens.textPrimary};
    background: ${p => p.$light ? 'rgba(255, 255, 255, 0.1)' : tokens.subtle};
  }
`;

const Solid = styled.a`
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  padding: 10px 20px;
  border-radius: ${tokens.radiusBtn};
  background: ${tokens.action};
  transition: all 0.15s ease;
  display: block;
  text-align: center;
  white-space: nowrap;

  &:hover {
    background: ${tokens.actionHover};
    color: #ffffff;
  }
`;

const MobileLogin = styled.a`
  display: none;
  color: ${tokens.textPrimary};
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  padding: 8px 10px;
  margin-left: auto;
  white-space: nowrap;

  @media (max-width: 768px) {
    display: block;
  }
`;

const MobileCta = styled.a`
  display: none;
  background: ${tokens.action};
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  line-height: 1;
  text-decoration: none;
  padding: 11px 14px;
  border-radius: 999px;
  margin-left: ${p => (p.$alone ? 'auto' : '2px')};
  margin-right: 4px;
  white-space: nowrap;

  &:hover {
    background: ${tokens.actionHover};
    color: #ffffff;
  }

  @media (max-width: 768px) {
    display: block;
  }
`;
