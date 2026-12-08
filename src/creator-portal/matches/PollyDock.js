import React, { Suspense, lazy, useEffect, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { X } from 'lucide-react';
import { creatorTokens as t } from '../../theme/creatorTokens';
import { POLLY_AVATAR_URL } from '../../config/pollyAvatar';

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
        <Bubble type="button" aria-label="Ask Polly, your creator assistant" onClick={() => { setMounted(true); setOpen(true); }}>
          <span className="face">
            <img src={POLLY_AVATAR_URL} alt="" width="40" height="40" />
            <i className="online" aria-hidden="true" />
          </span>
          <span className="txt"><b>Ask Polly</b><small>Your creator assistant</small></span>
        </Bubble>
      ) : null}
    </>
  );
}

const slide = keyframes`from { transform: translateX(24px); opacity: 0; } to { transform: none; opacity: 1; }`;

// Dec 2026 look: Polly's own face (as in the chat) on an ink pill, "Ask Polly" on wide screens, just the face on
// phones. Sits above any page's bottom bar (--nc-bottom-bar, e.g. Portfolio's Edit / Preview / Save).
const Bubble = styled.button`
  position: fixed; right: 20px; z-index: 900;
  bottom: calc(var(--nc-tabbar, 0px) + var(--nc-bottom-bar, 0px) + 20px);
  display: inline-flex; align-items: center; gap: 10px;
  padding: 6px 18px 6px 6px; border: 0; border-radius: 999px; cursor: pointer;
  background: ${t.ink}; color: #fff; font-family: inherit; text-align: left;
  box-shadow: 0 10px 28px rgba(18, 20, 26, 0.28), 0 0 0 1px rgba(255, 255, 255, 0.06) inset;
  transition: transform 0.18s ease, box-shadow 0.18s ease, bottom 0.2s ease;
  &:hover { transform: translateY(-2px); box-shadow: 0 14px 32px rgba(18, 20, 26, 0.34); }
  &:focus-visible { outline: 3px solid ${t.accent}; outline-offset: 3px; }
  .face { position: relative; flex: none; width: 40px; height: 40px; }
  .face img {
    display: block; width: 40px; height: 40px; border-radius: 50%; object-fit: cover; object-position: 50% 20%;
    box-shadow: 0 0 0 2px ${t.ink}, 0 0 0 3.5px ${t.accent};
  }
  .online {
    position: absolute; right: -1px; bottom: -1px; width: 12px; height: 12px; border-radius: 50%;
    background: #22c55e; border: 2px solid ${t.ink};
  }
  .txt { display: flex; flex-direction: column; line-height: 1.15; }
  .txt b { font-size: 14px; font-weight: 700; letter-spacing: -0.01em; }
  .txt small { font-size: 11px; color: rgba(255, 255, 255, 0.62); margin-top: 2px; }
  @media (max-width: 640px) {
    right: 14px; padding: 4px; gap: 0;
    .face, .face img { width: 48px; height: 48px; }
    .txt { display: none; }
  }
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
