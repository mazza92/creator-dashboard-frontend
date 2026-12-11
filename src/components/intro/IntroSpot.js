'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styled from 'styled-components';
import IntroReel, { introTakes, wantsIntro } from './IntroReel';
import { KitVideoTile } from '../../kit-builder/KitPostEmbed';

export const DESKTOP_QUERY = '(min-width: 900px)';

function isDesktop() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia(DESKTOP_QUERY).matches;
}

/**
 * Where the 30-second intro sits on a public portfolio, without changing the theme around it.
 * Every screen size: a compact story ring ("Watch my 30s intro") under the name that opens the player full screen
 * (founder's choice, Dec 2026; the playable intro also sits first in "Example videos"). ?intro / #intro links
 * scroll here and open it muted with captions. In the builder preview the inline player shows instead.
 */
export default function IntroSpot({ intro, preview = false, className }) {
  const takes = introTakes(intro);
  const ref = useRef(null);
  const inlineAuto = false; // builder preview: never auto-start
  const [overlay, setOverlay] = useState(null); // null | 'sound' | 'muted'

  useEffect(() => {
    if (preview || typeof window === 'undefined' || !wantsIntro(window.location)) return;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = ref.current;
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    setOverlay('muted');
  }, [preview]);

  if (!takes.length) return null;
  const poster = takes[0].poster_url;

  return (
    <Spot id="intro" ref={ref} className={className} $preview={preview} data-testid="intro-spot">
      {preview ? (
        <Inline $preview>
          <IntroReel intro={intro} autoStart={inlineAuto} />
        </Inline>
      ) : null}
      {!preview ? (
        <Ring type="button" onClick={() => setOverlay('sound')} aria-label="Watch my 30s intro">
          <Circle aria-hidden="true">
            <Face>{poster ? <img src={poster} alt="" /> : null}</Face>
            <PlayDot><svg viewBox="0 0 24 24" width="12" height="12"><path d="M8 5v14l11-7z" fill="currentColor" /></svg></PlayDot>
          </Circle>
          <RingText>
            <b>Watch my 30s intro</b>
            <small>Meet me · Product example · Let’s create</small>
          </RingText>
        </Ring>
      ) : null}
      {overlay ? <IntroOverlay intro={intro} mode={overlay} onClose={() => setOverlay(null)} /> : null}
    </Spot>
  );
}

/**
 * The intro as the first tile of the portfolio's "Example videos": same tile as the other videos, a "▶ 30s intro"
 * badge, the composed 3-panel thumbnail as poster. Desktop plays it in the tile; phones open the full-screen player.
 */
export function IntroWorkTile({ intro }) {
  const takes = introTakes(intro);
  const [inline, setInline] = useState(false);
  const [overlay, setOverlay] = useState(false);
  if (!takes.length) return null;
  // Story format: the tile cover is the "Meet me" frame (the 3-band composite thumb is only a fallback).
  const poster = takes[0].poster_url || (intro && intro.thumb_url) || '';
  const fallback = (intro && intro.thumb_url) || '';
  const play = () => { if (isDesktop()) setInline(true); else setOverlay(true); };
  return (
    <>
      <KitVideoTile poster={poster} fallback={fallback} badge="▶ 30s intro" label="Play my 30-second intro" onPlay={play}>
        {inline ? <IntroReel intro={intro} bare autoStart="sound" onEnd={() => setInline(false)} /> : null}
      </KitVideoTile>
      {overlay ? <IntroOverlay intro={intro} mode="sound" onClose={() => setOverlay(false)} /> : null}
    </>
  );
}

/** Full-screen story player (phone). Locks page scroll; closes on ✕, Escape, swipe down or the end of the intro. */
export function IntroOverlay({ intro, mode = 'sound', onClose }) {
  const startY = useRef(null);
  useEffect(() => {
    const { body } = document;
    const prev = body.style.overflow;
    body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  const onTouchStart = (e) => { startY.current = e.touches && e.touches[0] ? e.touches[0].clientY : null; };
  const onTouchEnd = (e) => {
    const y = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : null;
    if (startY.current != null && y != null && y - startY.current > 90) onClose();
    startY.current = null;
  };

  const node = (
    <Overlay role="dialog" aria-modal="true" aria-label="30-second creator introduction" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <IntroReel intro={intro} fullscreen autoStart={mode} onClose={onClose} onEnd={onClose} />
    </Overlay>
  );
  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
}

const FONT = 'Inter, system-ui, -apple-system, sans-serif';
const Spot = styled.div`
  scroll-margin-top: 24px;
`;
const Inline = styled.div`
  ${(p) => (p.$preview ? '' : `@media not all and ${DESKTOP_QUERY} { display: none; }`)}
`;
const Ring = styled.button`
  display: inline-flex; align-items: center; gap: 12px; padding: 4px 14px 4px 4px; margin: 0;
  border: 0; background: transparent; color: var(--intro-ring-ink, inherit); cursor: pointer; text-align: left;
  font-family: ${FONT}; -webkit-tap-highlight-color: transparent;
  &:focus-visible { outline: 3px solid #34D399; outline-offset: 3px; border-radius: 999px; }
`;
const Circle = styled.span`
  position: relative; flex-shrink: 0; width: 64px; height: 64px; border-radius: 999px; padding: 3px;
  background: conic-gradient(from 210deg, #F59E0B, #EF4444, #D946EF, #8B5CF6, #F59E0B);
  box-sizing: border-box;
`;
const Face = styled.span`
  display: block; width: 100%; height: 100%; border-radius: 999px; overflow: hidden;
  border: 2px solid var(--intro-ring-gap, #fff); background: #1f2937; box-sizing: border-box;
  img { width: 100%; height: 100%; object-fit: cover; display: block; }
`;
const PlayDot = styled.span`
  position: absolute; right: -2px; bottom: -2px; width: 22px; height: 22px; border-radius: 999px;
  background: #fff; color: #111827; display: grid; place-items: center; box-shadow: 0 2px 6px rgba(0,0,0,.25);
  svg { margin-left: 2px; }
`;
const RingText = styled.span`
  display: flex; flex-direction: column; gap: 3px;
  b { font: 700 15px/1.2 ${FONT}; }
  small { font: 500 12px/1.2 ${FONT}; opacity: .8; }
`;
const Overlay = styled.div`
  position: fixed; inset: 0; z-index: 2147483000; background: #000;
  @media ${DESKTOP_QUERY} { background: rgba(8, 10, 14, .88); }
  display: flex; align-items: center; justify-content: center; overscroll-behavior: contain; touch-action: pan-x;
`;
