'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { captionSize, takeCaption } from '../../creator-portal/intro/introScript';

/**
 * 30-second creator introduction reel (v1b): three takes stacked as panels that play as ONE 30-second clip.
 * Two <video> buffers alternate: while one plays a take, the other already holds the next take (preloaded),
 * so the swap at the end of a take has no gap. Only one buffer ever plays; the first tap also unlocks the second
 * buffer so iOS keeps the sound on. One progress bar runs across the whole intro. The playing take shows its
 * transcript as a subtitle (falls back to the section label). Tap a panel to jump to it.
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

/** Where take i starts in the stitched clip, and the clip length (ms). Missing durations count as 10 s. */
export function stitchTimeline(takes) {
  const lengths = takes.map((t) => Math.max(1, Number(t && t.duration_ms) || 10000));
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0));
  return { starts, total: lengths.reduce((a, b) => a + b, 0) };
}

const GAP = 3;

function safePlay(video, onFail) {
  const p = video.play();
  if (p && typeof p.catch === 'function') p.catch(() => onFail && onFail());
}

export default function IntroReel({ intro, note = '', compact = false, className }) {
  const takes = introTakes(intro);
  const n = takes.length;
  const bufA = useRef(null);
  const bufB = useRef(null);
  const unlocked = useRef(false);
  const [active, setActive] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [loaded, setLoaded] = useState([-1, -1]); // take index held by buffer A / B
  const [progress, setProgress] = useState(0);
  const { starts, total } = stitchTimeline(takes);

  const buffers = () => [bufA.current, bufB.current];

  const load = useCallback((b, i) => {
    const video = [bufA.current, bufB.current][b];
    const take = takes[i];
    if (!video || !take) return;
    if (video.getAttribute('src') !== take.video_url) video.src = take.video_url;
    video.preload = 'auto';
    try { video.currentTime = 0; } catch { /* not loaded yet */ }
    setLoaded((prev) => { const next = prev.slice(); next[b] = i; return next; });
  }, [takes]);

  /** Start the stitched clip at take i (a tap: also unlocks the other buffer for sound on iOS). */
  const playFrom = useCallback((i) => {
    const vids = buffers();
    if (!vids[0] || !vids[1] || !takes[i]) return;
    vids.forEach((v) => v.pause());
    const b = i % 2;
    const other = 1 - b;
    load(b, i);
    vids[b].muted = false;
    if (!unlocked.current) {
      unlocked.current = true;
      vids[other].muted = false;
      const p = vids[other].play();
      vids[other].pause();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    if (takes[i + 1]) load(other, i + 1);
    setActive(i);
    setPlaying(true);
    setProgress(starts[i] / total);
    safePlay(vids[b], () => setPlaying(false));
  }, [load, takes, starts, total]);

  const stop = useCallback(() => {
    buffers().forEach((v) => v && v.pause());
    setPlaying(false);
    setActive(-1);
    setProgress(0);
  }, []);

  // End of a take: swap to the preloaded buffer right away, then preload the take after it.
  const onEnded = (b) => {
    if (active < 0 || active % 2 !== b) return;
    const nextIdx = active + 1;
    if (nextIdx >= n) { stop(); return; }
    const vids = buffers();
    vids[b].pause(); // already paused at its end; makes sure only one buffer ever plays
    const nb = nextIdx % 2;
    if (loaded[nb] !== nextIdx) load(nb, nextIdx);
    vids[nb].muted = false;
    setActive(nextIdx);
    safePlay(vids[nb], () => setPlaying(false));
    if (takes[nextIdx + 1]) load(b, nextIdx + 1);
  };

  const onPanel = (i) => {
    if (i === active) {
      const video = buffers()[i % 2];
      if (!video) return;
      if (playing) { video.pause(); setPlaying(false); } else { setPlaying(true); safePlay(video, () => setPlaying(false)); }
      return;
    }
    playFrom(i);
  };

  const onTime = (b) => (e) => {
    if (active < 0 || active % 2 !== b) return;
    const ms = (e.currentTarget.currentTime || 0) * 1000;
    setProgress(Math.min(1, (starts[active] + Math.min(ms, total)) / total));
  };

  useEffect(() => () => { [bufA.current, bufB.current].forEach((v) => v && v.pause()); }, []);

  if (!n) return null;
  const rowTop = (i) => `calc(${i} * (100% + ${GAP}px) / ${n})`;
  const rowHeight = `calc((100% - ${GAP * (n - 1)}px) / ${n})`;
  const sub = active >= 0 ? takeCaption(takes[active]) : null;

  return (
    <Wrap className={className} $compact={compact}>
      <Frame $count={n} data-testid="intro-reel">
        {takes.map((t, i) => {
          const label = takeCaption({ n: t.n, caption: t.caption }).text;
          return (
            <Panel
              key={t.n || i}
              type="button"
              $dim={active >= 0 && i !== active}
              aria-current={i === active ? 'true' : undefined}
              aria-label={`Play from part ${i + 1}${label ? `: ${label}` : ''}`}
              onClick={() => onPanel(i)}
            >
              {t.poster_url ? <img src={t.poster_url} alt="" loading="lazy" /> : null}
              {label && i !== active ? <Label>{label}</Label> : null}
            </Panel>
          );
        })}
        {[bufA, bufB].map((ref, b) => {
          const at = loaded[b];
          const visible = active >= 0 && at === active;
          return (
            <Video
              key={b ? 'b' : 'a'}
              ref={ref}
              data-testid={b ? 'intro-video-b' : 'intro-video-a'}
              playsInline
              preload="none"
              $show={visible}
              style={{ top: rowTop(Math.max(at, 0)), height: rowHeight }}
              onClick={() => visible && onPanel(active)}
              onEnded={() => onEnded(b)}
              onTimeUpdate={onTime(b)}
              aria-hidden="true"
            />
          );
        })}
        {sub && sub.text ? (
          sub.transcript ? (
            <Subtitle data-testid="intro-subtitle" style={{ top: `calc(${rowTop(active + 1)} - ${GAP}px - 14px)`, fontSize: captionSize(sub.text) }}>
              <span>{sub.text}</span>
            </Subtitle>
          ) : (
            <Label $over data-testid="intro-subtitle" style={{ top: `calc(${rowTop(active + 1)} - ${GAP}px - 40px)` }}>{sub.text}</Label>
          )
        ) : null}
        {active >= 0 ? (
          <Bar role="progressbar" aria-label="Intro progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <i style={{ width: `${Math.round(progress * 1000) / 10}%` }} />
          </Bar>
        ) : null}
        <Badge aria-hidden="true">▶ {Math.round(total / 1000) >= 25 ? '30s' : `${Math.round(total / 1000)}s`} intro</Badge>
        {!playing ? (
          <PlayBtn
            type="button"
            aria-label={active >= 0 ? 'Resume intro' : 'Play intro'}
            onClick={() => (active >= 0 ? onPanel(active) : playFrom(0))}
          >
            <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
          </PlayBtn>
        ) : null}
      </Frame>
      {note ? <Note>{note}</Note> : null}
    </Wrap>
  );
}

const FONT = 'Inter, system-ui, -apple-system, sans-serif';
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
  position: absolute; left: 0; right: 0; width: 100%; object-fit: cover; background: #000; z-index: 1; cursor: pointer;
  opacity: ${(p) => (p.$show ? 1 : 0)}; pointer-events: ${(p) => (p.$show ? 'auto' : 'none')};
`;
const Label = styled.span`
  position: absolute; left: 10px; bottom: 10px; z-index: 2; max-width: calc(100% - 20px);
  ${(p) => (p.$over ? 'bottom: auto;' : '')}
  background: #fff; color: #111827; border-radius: 9px; padding: 5px 9px;
  font: 700 12.5px/1.2 ${FONT}; text-align: left;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none;
`;
const Subtitle = styled.div`
  position: absolute; left: 10px; right: 10px; z-index: 2; transform: translateY(-100%); pointer-events: none;
  display: flex; justify-content: center; text-align: center;
  span {
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    background: rgba(17, 24, 39, .72); color: #fff; border-radius: 8px; padding: 4px 8px;
    font-family: ${FONT}; font-weight: 700; line-height: 1.3;
    box-decoration-break: clone; -webkit-box-decoration-break: clone;
  }
`;
const Badge = styled.span`
  position: absolute; top: 10px; left: 10px; z-index: 3; pointer-events: none;
  background: rgba(17, 24, 39, .78); color: #fff; border-radius: 999px; padding: 6px 11px;
  font: 700 12px/1 ${FONT};
`;
const PlayBtn = styled.button`
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 3;
  width: 64px; height: 64px; border-radius: 999px; border: 2px solid rgba(255,255,255,.85); cursor: pointer;
  background: rgba(255, 255, 255, .28); color: #fff; display: grid; place-items: center;
  backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  svg { margin-left: 3px; }
  &:focus-visible { outline: 3px solid #34D399; outline-offset: 2px; }
`;
const Bar = styled.div`
  position: absolute; left: 0; right: 0; bottom: 0; height: 4px; z-index: 3; background: rgba(255,255,255,.3);
  pointer-events: none;
  i { display: block; height: 100%; background: #fff; }
`;
const Note = styled.p`
  margin: 10px 0 0; text-align: center; font-size: 12.5px; line-height: 1.35; color: var(--kit-muted, #6B7280);
`;
