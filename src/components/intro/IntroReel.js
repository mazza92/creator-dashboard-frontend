'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import styled from 'styled-components';

/**
 * Creator intro reel (v1): three takes stacked as horizontal panels. Playback is sequential with ONE <video>
 * element that moves over the active panel, so two takes can never play with sound at once and the tap that
 * started playback keeps unlocking sound on iOS for takes 2 and 3. Tap a panel to jump to it.
 */

export function introTakes(intro) {
  const takes = intro && Array.isArray(intro.takes) ? intro.takes : [];
  return takes
    .filter((t) => t && t.video_url)
    .slice()
    .sort((a, b) => (Number(a.n) || 0) - (Number(b.n) || 0))
    .slice(0, 3);
}

export function hasIntro(intro) {
  return introTakes(intro).length > 0;
}

const GAP = 3;

export default function IntroReel({ intro, note = '', compact = false, className }) {
  const takes = introTakes(intro);
  const videoRef = useRef(null);
  const [active, setActive] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const playTake = useCallback((i) => {
    const video = videoRef.current;
    const take = takes[i];
    if (!video || !take) return;
    video.pause();
    video.muted = false;
    if (video.getAttribute('src') !== take.video_url) video.src = take.video_url;
    try { video.currentTime = 0; } catch { /* not loaded yet */ }
    setActive(i);
    setProgress(0);
    setPlaying(true);
    const p = video.play();
    if (p && typeof p.catch === 'function') p.catch(() => setPlaying(false));
  }, [takes]);

  const stop = useCallback(() => {
    const video = videoRef.current;
    if (video) video.pause();
    setPlaying(false);
    setActive(-1);
    setProgress(0);
  }, []);

  const onEnded = () => {
    if (active >= 0 && active < takes.length - 1) playTake(active + 1);
    else stop();
  };

  const onPanel = (i) => {
    const video = videoRef.current;
    if (i === active && video) {
      if (playing) { video.pause(); setPlaying(false); } else {
        setPlaying(true);
        const p = video.play();
        if (p && typeof p.catch === 'function') p.catch(() => setPlaying(false));
      }
      return;
    }
    playTake(i);
  };

  useEffect(() => () => { if (videoRef.current) videoRef.current.pause(); }, []);

  if (!takes.length) return null;
  const n = takes.length;
  const take = active >= 0 ? takes[active] : null;

  return (
    <Wrap className={className} $compact={compact}>
      <Frame $count={n} data-testid="intro-reel">
        {takes.map((t, i) => (
          <Panel
            key={t.n || i}
            type="button"
            $dim={active >= 0 && i !== active}
            aria-current={i === active ? 'true' : undefined}
            aria-label={`Play take ${i + 1}${t.caption ? `: ${t.caption}` : ''}`}
            onClick={() => onPanel(i)}
          >
            {t.poster_url ? <img src={t.poster_url} alt="" loading="lazy" /> : null}
            {t.caption ? <Caption>{t.caption}</Caption> : null}
          </Panel>
        ))}
        <Video
          ref={videoRef}
          data-testid="intro-video"
          playsInline
          preload="none"
          poster={take ? take.poster_url : undefined}
          $show={active >= 0}
          style={{
            top: `calc(${Math.max(active, 0)} * (100% + ${GAP}px) / ${n})`,
            height: `calc((100% - ${GAP * (n - 1)}px) / ${n})`,
          }}
          onClick={() => active >= 0 && onPanel(active)}
          onEnded={onEnded}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (v.duration && Number.isFinite(v.duration)) setProgress(v.currentTime / v.duration);
          }}
          aria-hidden={active < 0}
        />
        {take && take.caption ? (
          <Caption $over style={{ top: `calc((${active} + 1) * (100% + ${GAP}px) / ${n} - ${GAP}px - 40px)` }}>{take.caption}</Caption>
        ) : null}
        {take ? (
          <Bar style={{ top: `calc((${active} + 1) * (100% + ${GAP}px) / ${n} - ${GAP}px - 6px)` }}>
            <i style={{ width: `${Math.round(progress * 100)}%` }} />
          </Bar>
        ) : null}
        <Badge aria-hidden="true">▶ {n === 3 ? '30s' : `${n * 10}s`} intro</Badge>
        {!playing ? (
          <PlayBtn
            type="button"
            aria-label={active >= 0 ? 'Resume intro' : 'Play intro'}
            onClick={() => (active >= 0 ? onPanel(active) : playTake(0))}
          >
            <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
          </PlayBtn>
        ) : null}
      </Frame>
      {note ? <Note>{note}</Note> : null}
    </Wrap>
  );
}

const Wrap = styled.div`
  width: 100%;
  max-width: ${(p) => (p.$compact ? '240px' : '100%')};
`;
const Frame = styled.div`
  position: relative; width: 100%; aspect-ratio: 9 / 16; border-radius: 22px; overflow: hidden; background: #111827;
  display: grid; grid-template-rows: repeat(${(p) => p.$count}, minmax(0, 1fr)); gap: ${GAP}px;
  box-shadow: 0 24px 60px -28px rgba(0, 0, 0, .55);
  isolation: isolate;
`;
const Panel = styled.button`
  position: relative; display: block; width: 100%; height: 100%; padding: 0; margin: 0; border: 0; cursor: pointer;
  background: #1f2937; overflow: hidden;
  img {
    width: 100%; height: 100%; object-fit: cover; display: block;
    filter: ${(p) => (p.$dim ? 'brightness(.45) saturate(.8)' : 'none')};
    transition: filter .25s ease;
  }
  &:focus-visible { outline: 3px solid #34D399; outline-offset: -3px; }
  @media (prefers-reduced-motion: reduce) { img { transition: none; } }
`;
const Video = styled.video`
  position: absolute; left: 0; right: 0; width: 100%; object-fit: cover; background: #000; z-index: 1;
  display: ${(p) => (p.$show ? 'block' : 'none')}; cursor: pointer;
`;
const Caption = styled.span`
  position: absolute; left: 10px; bottom: 10px; z-index: 2; max-width: calc(100% - 20px);
  ${(p) => (p.$over ? 'bottom: auto;' : '')}
  background: #fff; color: #111827; border-radius: 9px; padding: 5px 9px;
  font: 700 12.5px/1.2 Inter, system-ui, -apple-system, sans-serif; text-align: left;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none;
`;
const Badge = styled.span`
  position: absolute; top: 10px; left: 10px; z-index: 3; pointer-events: none;
  background: rgba(17, 24, 39, .78); color: #fff; border-radius: 999px; padding: 6px 11px;
  font: 700 12px/1 Inter, system-ui, -apple-system, sans-serif;
`;
const PlayBtn = styled.button`
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 3;
  width: 64px; height: 64px; border-radius: 999px; border: 2px solid rgba(255,255,255,.85); cursor: pointer;
  background: rgba(255, 255, 255, .28); color: #fff; display: grid; place-items: center;
  backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  svg { margin-left: 3px; }
  &:focus-visible { outline: 3px solid #34D399; outline-offset: 2px; }
`;
const Bar = styled.span`
  position: absolute; left: 10px; right: 10px; height: 3px; z-index: 2; border-radius: 3px; background: rgba(255,255,255,.35);
  pointer-events: none;
  i { display: block; height: 100%; border-radius: 3px; background: #fff; }
`;
const Note = styled.p`
  margin: 10px 0 0; text-align: center; font-size: 12.5px; line-height: 1.35; color: var(--kit-muted, #6B7280);
`;
