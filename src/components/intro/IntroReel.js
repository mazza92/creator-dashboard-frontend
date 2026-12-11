'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { takeCaption } from '../../creator-portal/intro/introScript';

/**
 * 30-second creator introduction as one vertical 9:16 "story" (v2). The three takes play back to back, full frame.
 * Two <video> buffers alternate: while one plays a take with sound, the other already holds the next take
 * (preloaded), so the swap at the end of a take has no gap. Only one buffer ever plays.
 *
 * Top: one progress bar per take, "1/3 · Meet me", sound toggle (and a close button in the overlay).
 * Bottom: the take's transcript in short chunks that advance evenly over the take (falls back to the section label).
 * Tap the middle to pause/play, the right third for the next take, the left third for the previous one.
 * Chapter buttons under the player jump to a take.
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

/** Transcript split into short, evenly sized caption chunks of at most `maxWords` words. */
export function captionChunks(text, maxWords = 7) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const count = Math.ceil(words.length / Math.max(1, maxWords));
  const per = Math.ceil(words.length / count);
  const out = [];
  for (let i = 0; i < words.length; i += per) out.push(words.slice(i, i + per).join(' '));
  return out;
}

/** Which of `count` chunks shows at `elapsedMs` when they advance evenly over `durationMs`. */
export function chunkAt(count, elapsedMs, durationMs) {
  if (!count || count <= 1) return 0;
  const d = durationMs > 0 ? durationMs : 1;
  return Math.min(count - 1, Math.max(0, Math.floor((Math.max(0, elapsedMs) / d) * count)));
}

const SHORT = { 1: 'Meet me', 2: 'Product example', 3: 'Let’s create' };

/** Section label of a take ("Product example"), never its transcript. */
export function takeLabel(take) {
  return takeCaption({ n: take && take.n, caption: take && take.caption }).text;
}

/** Short chapter name for the buttons under the player. */
export function chapterName(take, i) {
  return SHORT[Number(take && take.n)] || takeLabel(take) || `Part ${i + 1}`;
}

/** Pitches link to the intro with ?intro or #intro. */
export function wantsIntro(loc) {
  if (!loc) return false;
  try {
    if (String(loc.hash || '').toLowerCase() === '#intro') return true;
    return new URLSearchParams(loc.search || '').has('intro');
  } catch {
    return false;
  }
}

/** play(); onFail runs when the browser refuses it, not when a later pause() or a new src interrupts it. */
function tryPlay(video, onFail) {
  let p;
  try { p = video.play(); } catch { if (onFail) onFail(); return; }
  if (p && typeof p.catch === 'function') p.catch((e) => { if (onFail && !(e && e.name === 'AbortError')) onFail(); });
}

export default function IntroReel({
  intro,
  compact = false,
  className,
  autoStart = false, // false | 'muted' | 'sound'
  fullscreen = false,
  bare = false, // fills its parent (a portfolio "Example videos" tile): no own rounding/shadow, no chapter buttons
  chapters = true,
  onClose,
  onEnd,
}) {
  const takes = useMemo(() => introTakes(intro), [intro]);
  const n = takes.length;
  const bufA = useRef(null);
  const bufB = useRef(null);
  const unlocked = useRef(false);
  const heldBy = useRef([-1, -1]); // take index each buffer holds (for durations)
  const [active, setActive] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [loaded, setLoaded] = useState([-1, -1]);
  const [elapsed, setElapsed] = useState(0);
  const [durations, setDurations] = useState({});
  const [muted, setMuted] = useState(false);
  const [soundHint, setSoundHint] = useState(false);

  const buffers = () => [bufA.current, bufB.current];
  const durOf = (i) => durations[i] || Math.max(1, Number(takes[i] && takes[i].duration_ms) || 10000);

  const load = useCallback((b, i) => {
    const video = [bufA.current, bufB.current][b];
    const take = takes[i];
    if (!video || !take) return;
    if (video.getAttribute('src') !== take.video_url) video.src = take.video_url;
    video.preload = 'auto';
    try { video.currentTime = 0; } catch { /* not loaded yet */ }
    heldBy.current[b] = i;
    setLoaded((prev) => { const next = prev.slice(); next[b] = i; return next; });
  }, [takes]);

  /** Within a tap, a short play/pause of the other buffer lets iOS keep the sound on when we swap to it. */
  const unlockOther = (other) => {
    if (unlocked.current || !other) return;
    unlocked.current = true;
    other.muted = false;
    let p;
    try { p = other.play(); } catch { /* ignore */ }
    other.pause();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  };

  const playFrom = useCallback((i, opts = {}) => {
    const vids = [bufA.current, bufB.current];
    if (!vids[0] || !vids[1] || !takes[i]) return;
    const mute = typeof opts.mute === 'boolean' ? opts.mute : muted;
    vids.forEach((v) => v.pause());
    const b = i % 2;
    const other = 1 - b;
    load(b, i);
    if (!mute) unlockOther(vids[other]);
    vids.forEach((v) => { v.muted = mute; });
    if (takes[i + 1]) load(other, i + 1);
    setActive(i);
    setPlaying(true);
    setElapsed(0);
    setMuted(mute);
    if (mute && opts.hint) setSoundHint(true);
    tryPlay(vids[b], () => {
      if (mute) { setPlaying(false); return; }
      // Sound blocked (no user gesture): play muted and offer one tap for sound.
      vids.forEach((v) => { v.muted = true; });
      setMuted(true);
      setSoundHint(true);
      tryPlay(vids[b], () => setPlaying(false));
    });
  }, [load, takes, muted]);

  const stop = useCallback(() => {
    buffers().forEach((v) => v && v.pause());
    setPlaying(false);
    setActive(-1);
    setElapsed(0);
    setSoundHint(false);
  }, []);

  // End of a take: swap to the preloaded buffer right away, then preload the take after it.
  const onEnded = (b) => {
    if (active < 0 || active % 2 !== b) return;
    const nextIdx = active + 1;
    if (nextIdx >= n) { stop(); if (onEnd) onEnd(); return; }
    const vids = buffers();
    vids[b].pause();
    const nb = nextIdx % 2;
    if (loaded[nb] !== nextIdx) load(nb, nextIdx);
    vids[nb].muted = muted;
    setActive(nextIdx);
    setElapsed(0);
    tryPlay(vids[nb], () => setPlaying(false));
    if (takes[nextIdx + 1]) load(b, nextIdx + 1);
  };

  const toggle = () => {
    if (active < 0) { playFrom(0); return; }
    const video = buffers()[active % 2];
    if (!video) return;
    if (playing) { video.pause(); setPlaying(false); } else { setPlaying(true); tryPlay(video, () => setPlaying(false)); }
  };

  const goTo = (i) => {
    if (i >= n) { stop(); if (onEnd) onEnd(); return; }
    playFrom(Math.max(0, i));
  };

  const unmute = () => {
    const vids = buffers();
    const b = active >= 0 ? active % 2 : 0;
    unlockOther(vids[1 - b]);
    vids.forEach((v) => { if (v) v.muted = false; });
    setMuted(false);
    setSoundHint(false);
  };

  const toggleSound = (e) => {
    e.stopPropagation();
    if (muted) { unmute(); return; }
    buffers().forEach((v) => { if (v) v.muted = true; });
    setMuted(true);
  };

  const onTap = (e) => {
    if (active < 0) { playFrom(0); return; }
    if (soundHint) { unmute(); return; } // auto-started muted: the first tap turns the sound on
    const rect = e.currentTarget.getBoundingClientRect();
    const w = rect.width;
    const x = (e.clientX || 0) - rect.left;
    if (w > 0 && e.clientX && x < w / 3) goTo(active - 1);
    else if (w > 0 && e.clientX && x > (2 * w) / 3) goTo(active + 1);
    else toggle();
  };

  const onKey = (e) => {
    if (active < 0) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(active + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(active - 1); }
  };

  const onTime = (b) => (e) => {
    if (active < 0 || active % 2 !== b) return;
    setElapsed((e.currentTarget.currentTime || 0) * 1000);
  };

  const onMeta = (b) => (e) => {
    const d = e.currentTarget.duration;
    const i = heldBy.current[b];
    if (i >= 0 && Number.isFinite(d) && d > 0) setDurations((prev) => (prev[i] === d * 1000 ? prev : { ...prev, [i]: d * 1000 }));
  };

  // ?intro links: start right away, muted with captions (one tap for sound). 'sound': opened by a tap.
  useEffect(() => {
    if (!autoStart || !n) return;
    playFrom(0, { mute: autoStart === 'muted', hint: autoStart === 'muted' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, n]);

  useEffect(() => () => { [bufA.current, bufB.current].forEach((v) => v && v.pause()); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!n) return null;
  const { total } = stitchTimeline(takes);
  const seconds = Math.round(total / 1000);
  const cur = active >= 0 ? takes[active] : null;
  let caption = '';
  if (cur) {
    const sub = takeCaption(cur);
    const chunks = sub.transcript ? captionChunks(sub.text) : [];
    caption = chunks.length ? chunks[chunkAt(chunks.length, elapsed, durOf(active))] : sub.text;
  }
  const fill = (i) => {
    if (active < 0 || i > active) return 0;
    if (i < active) return 1;
    return Math.min(1, elapsed / durOf(i));
  };

  return (
    <Wrap className={className} $compact={compact} $full={fullscreen} $bare={bare} data-testid="intro-reel">
      <Frame $full={fullscreen} $bare={bare} onKeyDown={onKey}>
        {takes[0].poster_url ? <Poster src={(cur && cur.poster_url) || takes[0].poster_url} alt="" loading="lazy" /> : null}
        {[bufA, bufB].map((ref, b) => {
          const visible = active >= 0 && loaded[b] === active;
          return (
            <Video
              key={b ? 'b' : 'a'}
              ref={ref}
              data-testid={b ? 'intro-video-b' : 'intro-video-a'}
              playsInline
              preload="none"
              $show={visible}
              onEnded={() => onEnded(b)}
              onTimeUpdate={onTime(b)}
              onLoadedMetadata={onMeta(b)}
              aria-hidden="true"
            />
          );
        })}

        {active >= 0 ? (
          <TapLayer
            type="button"
            data-testid="intro-tap"
            aria-label={soundHint ? 'Turn sound on' : playing ? 'Pause intro' : 'Resume intro'}
            onClick={onTap}
          />
        ) : (
          <Start type="button" aria-label="Play intro" onClick={() => playFrom(0)}>
            <PlayIcon><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg></PlayIcon>
            <Pill>▶ {seconds >= 25 ? '30s' : `${seconds}s`} intro</Pill>
          </Start>
        )}

        <Top>
          <Bars>
            {takes.map((t, i) => (
              <Bar
                key={t.n || i}
                role="progressbar"
                aria-label={`Part ${i + 1} progress`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(fill(i) * 100)}
              >
                <i style={{ transform: `scaleX(${fill(i)})` }} />
              </Bar>
            ))}
          </Bars>
          <TopRow>
            <Where data-testid="intro-where">{active >= 0 ? `${active + 1}/${n} · ${takeLabel(cur)}` : `${n} parts · ${seconds}s`}</Where>
            {active >= 0 ? (
              <Icon type="button" aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted} onClick={toggleSound}>
                {muted ? (
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>
                )}
              </Icon>
            ) : null}
            {onClose ? (
              <Icon type="button" aria-label="Close intro" onClick={(e) => { e.stopPropagation(); stop(); onClose(); }}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
              </Icon>
            ) : null}
          </TopRow>
        </Top>

        {active >= 0 && !playing ? (
          <PausedIcon aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M8 5v14l11-7z" fill="currentColor" /></svg></PausedIcon>
        ) : null}
        {soundHint ? <SoundHint aria-hidden="true">🔇 Tap for sound</SoundHint> : null}
        {caption ? (
          <Caption data-testid="intro-subtitle" $compact={compact}>
            <span key={`${active}-${caption}`}>{caption}</span>
          </Caption>
        ) : null}
      </Frame>
      {chapters && !fullscreen && !bare && n > 1 ? (
        <Chapters $compact={compact}>
          {takes.map((t, i) => (
            <button
              key={t.n || i}
              type="button"
              aria-current={i === active ? 'true' : undefined}
              aria-label={`Play part ${i + 1}: ${takeLabel(t)}`}
              onClick={() => playFrom(i)}
            >
              {chapterName(t, i)}
            </button>
          ))}
        </Chapters>
      ) : null}
    </Wrap>
  );
}

const FONT = 'Inter, system-ui, -apple-system, sans-serif';
const rise = keyframes`from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; }`;

const Wrap = styled.div`
  width: 100%;
  max-width: ${(p) => (p.$full || p.$bare ? 'none' : p.$compact ? '220px' : '100%')};
  ${(p) => (p.$full ? 'height: 100%; display: flex; align-items: center; justify-content: center;' : '')}
  ${(p) => (p.$bare ? 'position: absolute; inset: 0;' : '')}
`;
const Frame = styled.div`
  position: relative; overflow: hidden; background: #111827; isolation: isolate; container-type: inline-size;
  ${(p) => (p.$full ? `
    width: min(100vw, calc(100dvh * 9 / 16)); height: min(100dvh, calc(100vw * 16 / 9));
    @media (min-width: 600px) { border-radius: 18px; }
  ` : p.$bare ? `
    position: absolute; inset: 0;
  ` : `
    width: 100%; aspect-ratio: 9 / 16; border-radius: 20px;
    box-shadow: 0 24px 60px -28px rgba(0, 0, 0, .55), 0 2px 10px rgba(0, 0, 0, .12);
  `)}
`;
const Poster = styled.img`
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block;
`;
const Video = styled.video`
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; background: #000; z-index: 1;
  opacity: ${(p) => (p.$show ? 1 : 0)}; pointer-events: none;
`;
const TapLayer = styled.button`
  position: absolute; inset: 0; z-index: 2; width: 100%; height: 100%; padding: 0; margin: 0; border: 0;
  background: transparent; cursor: pointer; -webkit-tap-highlight-color: transparent;
  &:focus-visible { outline: 3px solid #34D399; outline-offset: -3px; }
`;
const Start = styled.button`
  position: absolute; inset: 0; z-index: 2; width: 100%; height: 100%; padding: 0; margin: 0; border: 0; cursor: pointer;
  background: linear-gradient(180deg, rgba(0,0,0,.28) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 70%, rgba(0,0,0,.35) 100%);
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; color: #fff;
  &:focus-visible { outline: 3px solid #34D399; outline-offset: -3px; }
`;
const PlayIcon = styled.span`
  width: 66px; height: 66px; border-radius: 999px; border: 2px solid rgba(255,255,255,.9);
  background: rgba(255, 255, 255, .26); display: grid; place-items: center;
  backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  svg { margin-left: 4px; }
`;
const Pill = styled.span`
  background: rgba(17, 24, 39, .78); color: #fff; border-radius: 999px; padding: 7px 12px; font: 700 12.5px/1 ${FONT};
`;
const Top = styled.div`
  position: absolute; left: 0; right: 0; top: 0; z-index: 3; padding: 10px 10px 18px; pointer-events: none;
  background: linear-gradient(180deg, rgba(0,0,0,.42), rgba(0,0,0,0));
`;
const Bars = styled.div` display: flex; gap: 4px; `;
const Bar = styled.div`
  flex: 1; height: 3px; border-radius: 3px; background: rgba(255,255,255,.38); overflow: hidden;
  i { display: block; height: 100%; width: 100%; background: #fff; transform-origin: left center; transition: transform .25s linear; }
  @media (prefers-reduced-motion: reduce) { i { transition: none; } }
`;
const TopRow = styled.div`
  display: flex; align-items: center; gap: 6px; margin-top: 8px; min-height: 30px;
`;
const Where = styled.span`
  flex: 1; min-width: 0; color: #fff; font: 700 12.5px/1.2 ${FONT}; text-shadow: 0 1px 3px rgba(0,0,0,.45);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
`;
const Icon = styled.button`
  pointer-events: auto; flex-shrink: 0; width: 32px; height: 32px; border-radius: 999px; border: 0; cursor: pointer;
  background: rgba(17, 24, 39, .5); color: #fff; display: grid; place-items: center; padding: 0;
  &:focus-visible { outline: 3px solid #34D399; outline-offset: 2px; }
`;
const PausedIcon = styled.span`
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 3; pointer-events: none;
  width: 62px; height: 62px; border-radius: 999px; background: rgba(17, 24, 39, .45); color: #fff;
  display: grid; place-items: center; svg { margin-left: 4px; }
`;
const SoundHint = styled.span`
  position: absolute; left: 50%; top: 64px; transform: translateX(-50%); z-index: 3; pointer-events: none;
  background: rgba(17, 24, 39, .78); color: #fff; border-radius: 999px; padding: 7px 12px; font: 700 12.5px/1 ${FONT};
  white-space: nowrap;
`;
// Captions live in the bottom ~18% over a soft gradient (no box over the face), max two short lines.
const Caption = styled.div`
  position: absolute; left: 0; right: 0; bottom: 0; z-index: 3; height: 18%; min-height: 56px;
  display: flex; align-items: flex-end; justify-content: center; text-align: center; pointer-events: none;
  padding: 0 7% ${(p) => (p.$compact ? '9px' : '14px')}; box-sizing: border-box;
  background: linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,.5) 100%);
  span {
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; max-width: 100%;
    color: #fff; font-family: ${FONT}; font-weight: 700; line-height: 1.28;
    font-size: ${(p) => (p.$compact ? '13px' : '14.5px')};
    font-size: clamp(12.5px, 4.9cqw, 17px);
    text-shadow: 0 1px 2px rgba(0,0,0,.65), 0 0 8px rgba(0,0,0,.35);
    animation: ${rise} .18s ease-out;
  }
  @media (prefers-reduced-motion: reduce) { span { animation: none; } }
`;
const Chapters = styled.div`
  display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; justify-content: center;
  button {
    flex: 1 1 auto; max-width: 100%; min-height: ${(p) => (p.$compact ? '30px' : '36px')}; padding: 6px 8px; cursor: pointer;
    border-radius: 999px; border: 1px solid var(--intro-chip-line, #E5E7EB);
    background: var(--intro-chip-bg, #fff); color: var(--intro-chip-ink, #111827);
    font: 600 ${(p) => (p.$compact ? '11.5px' : '12.5px')}/1.15 ${FONT};
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  button[aria-current='true'] {
    background: var(--intro-chip-active-bg, #111827); color: var(--intro-chip-active-ink, #fff);
    border-color: var(--intro-chip-active-bg, #111827);
  }
  button:focus-visible { outline: 3px solid #34D399; outline-offset: 2px; }
`;
