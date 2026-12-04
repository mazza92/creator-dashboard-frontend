import React, { Suspense, lazy, useEffect, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { X } from 'lucide-react';
import { creatorTokens as t } from '../../theme/creatorTokens';

const Polly = lazy(() => import('../Polly'));

export const POLLY_OPEN_EVENT = 'nc-polly-open';

/** Anywhere in the app: open Polly's side chat. `{ autopilot: true }` lands on the assistant panel. */
export function openPolly(detail = {}) {
  try { window.dispatchEvent(new CustomEvent(POLLY_OPEN_EVENT, { detail })); } catch (_) { /* old browsers */ }
}

/**
 * Polly as a side chat (Dec 2026): a green bubble bottom-right on every creator tab opens the full Polly chat in
 * a right-hand panel (full screen on phones). The chat mounts on first open and stays mounted, so closing and
 * reopening keeps the conversation where it was.
 */
export default function PollyDock({ hidden = false }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const onOpen = (e) => {
      setMounted(true);
      setOpen(true);
      if (e?.detail?.autopilot) {
        // Polly may still be loading: ask again shortly so the panel opens once it listens.
        [300, 1200, 2500].forEach((ms) => setTimeout(() => window.dispatchEvent(new Event('nc-polly-autopilot')), ms));
      }
    };
    window.addEventListener(POLLY_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(POLLY_OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open]);

  if (hidden) return null;
  return (
    <>
      {mounted ? (
        <Panel role="dialog" aria-label="Polly, your creator assistant" aria-hidden={!open} $open={open}>
          <Head>
            <div className="who"><b>Polly</b><span>Your creator assistant</span></div>
            <Close type="button" aria-label="Close Polly" onClick={() => setOpen(false)}><X size={18} /></Close>
          </Head>
          <Body>
            <Suspense fallback={<Loading>Opening Polly…</Loading>}>
              <Polly docked />
            </Suspense>
          </Body>
        </Panel>
      ) : null}
      {!open ? (
        <Bubble type="button" aria-label="Open Polly" onClick={() => { setMounted(true); setOpen(true); }}>
          <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="#fff">
            <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
          </svg>
        </Bubble>
      ) : null}
    </>
  );
}

const slide = keyframes`from { transform: translateX(24px); opacity: 0; } to { transform: none; opacity: 1; }`;

const Bubble = styled.button`
  position: fixed; right: 20px; bottom: calc(var(--nc-tabbar, 0px) + 20px); z-index: 900;
  width: 60px; height: 60px; border-radius: 50%; border: 0; cursor: pointer;
  background: #12b886; box-shadow: 0 8px 22px rgba(18, 184, 134, 0.38);
  display: flex; align-items: center; justify-content: center;
  transition: transform 0.15s ease;
  &:hover { transform: scale(1.05); }
  &:focus-visible { outline: 3px solid ${t.accentDeep}; outline-offset: 3px; }
`;
const Panel = styled.aside`
  position: fixed; top: 0; right: 0; bottom: 0; z-index: 1000;
  width: min(440px, 100vw); background: ${t.bg}; border-left: 1px solid ${t.line};
  box-shadow: -12px 0 32px rgba(18, 20, 26, 0.08);
  display: ${({ $open }) => ($open ? 'flex' : 'none')}; flex-direction: column;
  animation: ${slide} 0.22s ease-out;
  @media (max-width: 600px) { width: 100vw; border-left: 0; }
`;
const Head = styled.div`
  flex: none; display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 12px 14px; border-bottom: 1px solid ${t.line}; background: ${t.white};
  .who { display: flex; flex-direction: column; line-height: 1.2; }
  .who b { font-size: 15px; color: ${t.ink}; }
  .who span { font-size: 12px; color: ${t.muted}; }
`;
const Close = styled.button`
  width: 40px; height: 40px; border-radius: 10px; border: 0; background: ${t.subtle}; color: ${t.ink};
  display: flex; align-items: center; justify-content: center; cursor: pointer;
`;
const Body = styled.div`
  flex: 1; min-height: 0; display: flex; flex-direction: column;
  > * { flex: 1; min-height: 0; }
`;
const Loading = styled.div`padding: 24px; color: ${t.muted}; font-size: 14px;`;
