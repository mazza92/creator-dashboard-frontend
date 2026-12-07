// /for-brands/confirm?token=...: the brand's one-click link. Delivers their request to the creator and signs them in
// (no password), then opens their workspace.
import React, { useContext, useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import api from '../config/api';
import { UserContext, persistLoggedInUser } from '../contexts/UserContext';

export default function BrandOfferConfirm() {
  const { setUser } = useContext(UserContext) || {};
  const [state, setState] = useState({ status: 'working', message: '' });
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const token = new URLSearchParams(window.location.search).get('token') || '';
    api.post('/api/brand-workspace/creator-request/confirm', { token })
      .then(({ data }) => {
        if (setUser) persistLoggedInUser(setUser, data);
        setState({ status: 'done' });
        window.location.replace(data.redirect_url || '/brand/workspace');
      })
      .catch((err) => setState({ status: 'error', message: err?.response?.data?.error || 'This link did not work. Try again.' }));
  }, [setUser]);

  return (
    <Wrap>
      <Box>
        {state.status === 'error' ? (
          <>
            <h1>Link not valid</h1>
            <p>{state.message}</p>
            <a href="/login?returnTo=%2Fbrand%2Fworkspace">Log in to your workspace</a>
          </>
        ) : (
          <>
            <h1>Sending your request…</h1>
            <p>Opening your brand workspace.</p>
          </>
        )}
      </Box>
    </Wrap>
  );
}

const Wrap = styled.div`min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #fafafa; padding: 16px; font-family: Inter, system-ui, sans-serif;`;
const Box = styled.div`
  max-width: 420px; width: 100%; background: #fff; border: 1px solid #e5e7eb; border-radius: 24px; padding: 28px; text-align: center;
  h1 { margin: 0 0 8px; font-size: 22px; color: #111827; } p { margin: 0 0 14px; color: #6b7280; font-size: 14px; }
  a { color: #111827; font-weight: 600; }
`;
