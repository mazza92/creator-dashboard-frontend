'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { takeCaption } from '../../creator-portal/intro/introScript';

/**
 * 30-second creator introduction (v3): the three takes stacked as panels in ONE 9:16 frame that behaves as one video.
 * One play button; take 1 -> 2 -> 3 play back to back in their own panel while the other panels show their poster
 * (dimmed). Two <video> buffers alternate: while one plays a take with sound, the other already holds the next take
 * (preloaded), so the swap has no gap. Only one buffer ever plays. One thin progress bar runs across the whole
 * intro; captions (the transcript in short chunks) show only in the active panel's bottom quarter.
 * Tap anywhere = play/pause.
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

/** Section label of a take ("Product example"), never its transcript. */
export function takeLabel(take) {
  return takeCaption({ n: take && take.n, caption: take && take.caption }).text;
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

const GAP = 3;

export default function IntroReel({
  intro,
  compact = false,
  className,
  autoStart = false, // false | 'muted' | 'sound'
  fullscreen = false,
  bare = false, // fills its parent (a portfolio video tile): no own rounding or shadow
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

  /** Tap anywhere: play / pause (or, right after a muted auto-start, turn the sound on). */
  const onTap = () => {
    if (active < 0) { playFrom(0); return; }
    if (soundHint) { unmute(); return; }
    const video = buffers()[active % 2];
    if (!video) return;
    if (playing) { video.pause(); setPlaying(false); } else { setPlaying(true); tryPlay(video, () => setPlaying(false)); }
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
  const lengths = takes.map((_, i) => durOf(i));
  const total = lengths.reduce((a, b) => a + b, 0);
  const seconds = Math.round(stitchTimeline(takes).total / 1000);
  const before = active > 0 ? lengths.slice(0, active).reduce((a, b) => a + b, 0) : 0;
  const progress = active < 0 ? 0 : Math.min(1, (before + Math.min(elapsed, lengths[active])) / total);
  const cur = active >= 0 ? takes[active] : null;
  let caption = '';
  if (cur) {
    const sub = takeCaption(cur);
    const chunks = sub.transcript ? captionChunks(sub.text) : [];
    caption = chunks.length ? chunks[chunkAt(chunks.length, elapsed, durOf(active))] : '';
  }
  const rowTop = (i) => `calc(${i} * (100% + ${GAP}px) / ${n})`;
  const rowHeight = `calc((100% - ${GAP * (n - 1)}px) / ${n})`;
  const row = (i) => ({ top: rowTop(Math.max(i, 0)), height: rowHeight });

  return (
    <Wrap className={className} $compact={compact} $full={fullscreen} $bare={bare} data-testid="intro-reel">
      <Frame $full={fullscreen} $bare={bare}>
        {takes.map((t, i) => (
          <Panel
            key={t.n || i}
            style={row(i)}
            $dim={active >= 0 && i !== active}
            aria-current={i === active ? 'true' : undefined}
            data-testid="intro-panel"
          >
            {t.poster_url ? <img src={t.poster_url} alt="" /> : null}
          </Panel>
        ))}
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
              style={row(loaded[b])}
              onEnded={() => onEnded(b)}
              onTimeUpdate={onTime(b)}
              onLoadedMetadata={onMeta(b)}
              aria-hidden="true"
            />
          );
        })}
        {takes.map((t, i) => {
          const label = takeLabel(t);
          return label ? (
            <LabelSpot key={`l${t.n || i}`} style={row(i)} aria-hidden="true">
              <Label $compact={compact || bare}>{label}</Label>
            </LabelSpot>
          ) : null;
        })}
        {caption ? (
          <CaptionSpot style={row(active)} data-testid="intro-subtitle-spot">
            <Caption $compact={compact || bare} data-testid="intro-subtitle"><span key={`${active}-${caption}`}>{caption}</span></Caption>
          </CaptionSpot>
        ) : null}

        <TapLayer
          type="button"
          data-testid="intro-tap"
          aria-label={active < 0 ? 'Play intro' : soundHint ? 'Turn sound on' : playing ? 'Pause intro' : 'Resume intro'}
          onClick={onTap}
        />
        {active < 0 || !playing ? (
          <Center aria-hidden="true">
            <PlayIcon $small={compact || bare}><svg viewBox="0 0 24 24" width="28" height="28"><path d="M8 5v14l11-7z" fill="currentColor" /></svg></PlayIcon>
            {active < 0 ? <Pill>▶ {seconds >= 25 ? '30s' : `${seconds}s`} intro</Pill> : null}
          </Center>
        ) : null}
        {soundHint ? <SoundHint aria-hidden="true">🔇 Tap for sound</SoundHint> : null}

        <Corner>
          {active >= 0 ? (
            <Icon type="button" aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted} onClick={toggleSound}>
              {muted ? (
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>
              )}
            </Icon>
          ) : null}
          {onClose ? (
            <Icon type="button" aria-label="Close intro" onClick={(e) => { e.stopPropagation(); stop(); onClose(); }}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
            </Icon>
          ) : null}
        </Corner>

        <Bar role="progressbar" aria-label="Intro progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <i style={{ transform: `scaleX(${progress})` }} />
        </Bar>
      </Frame>
    </Wrap>
  );
}

const FONT = 'Inter, system-ui, -apple-system, sans-serif';
// Faces sit in the upper part of a selfie take: frame the panel on that area instead of the middle.
const FACE = 'center 28%';
const rise = keyframes`from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; }`;

const Wrap = styled.div`
  width: 100%;
  max-width: ${(p) => (p.$full || p.$bare ? 'none' : p.$compact ? '220px' : '100%')};
  ${(p) => (p.$full ? 'height: 100%; display: flex; align-items: center; justify-content: center;' : '')}
  ${(p) => (p.$bare ? 'position: absolute; inset: 0;' : '')}
`;
const Frame = styled.div`
  position: relative; overflow: hidden; background: #0b0f17; isolation: isolate; container-type: inline-size;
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
const Panel = styled.div`
  position: absolute; left: 0; right: 0; overflow: hidden; background: #1f2937;
  img {
    width: 100%; height: 100%; object-fit: cover; object-position: ${FACE}; display: block;
    filter: ${(p) => (p.$dim ? 'brightness(.5) saturate(.85)' : 'none')};
    transition: filter .25s ease;
  }
  @media (prefers-reduced-motion: reduce) { img { transition: none; } }
`;
const Video = styled.video`
  position: absolute; left: 0; right: 0; width: 100%; object-fit: cover; object-position: ${FACE};
  background: #000; z-index: 1; pointer-events: none;
  opacity: ${(p) => (p.$show ? 1 : 0)};
`;
const LabelSpot = styled.div`
  position: absolute; left: 0; right: 0; z-index: 2; pointer-events: none;
`;
const Label = styled.span`
  position: absolute; left: 8px; top: 8px; max-width: calc(100% - 56px);
  background: rgba(255, 255, 255, .92); color: #111827; border-radius: 999px;
  padding: ${(p) => (p.$compact ? '3px 7px' : '4px 9px')};
  font: 700 ${(p) => (p.$compact ? '10px' : '11.5px')}/1.2 ${FONT};
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
`;
// Captions: only in the active panel, in its bottom quarter over a soft gradient. Never over the face.
const CaptionSpot = styled.div`
  position: absolute; left: 0; right: 0; z-index: 2; pointer-events: none;
`;
const Caption = styled.div`
  position: absolute; left: 0; right: 0; bottom: 0; height: 25%; min-height: 34px; box-sizing: border-box;
  display: flex; align-items: flex-end; justify-content: center; text-align: center;
  padding: 0 6% ${(p) => (p.$compact ? '5px' : '7px')};
  background: linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,.55) 100%);
  span {
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; max-width: 100%;
    color: #fff; font-family: ${FONT}; font-weight: 700; line-height: 1.25;
    font-size: ${(p) => (p.$compact ? '11px' : '12.5px')};
    font-size: clamp(10.5px, 4cqw, 14px);
    text-shadow: 0 1px 2px rgba(0,0,0,.7);
    animation: ${rise} .18s ease-out;
  }
  @media (prefers-reduced-motion: reduce) { span { animation: none; } }
`;
const TapLayer = styled.button`
  position: absolute; inset: 0; z-index: 3; width: 100%; height: 100%; padding: 0; margin: 0; border: 0;
  background: transparent; cursor: pointer; -webkit-tap-highlight-color: transparent;
  &:focus-visible { outline: 3px solid #34D399; outline-offset: -3px; }
`;
const Center = styled.div`
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 4; pointer-events: none;
  display: flex; flex-direction: column; align-items: center; gap: 10px;
`;
const PlayIcon = styled.span`
  width: ${(p) => (p.$small ? '52px' : '64px')}; height: ${(p) => (p.$small ? '52px' : '64px')};
  border-radius: 999px; border: 2px solid rgba(255,255,255,.9); color: #fff;
  background: rgba(17, 24, 39, .35); display: grid; place-items: center;
  backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  svg { margin-left: 4px; }
`;
const Pill = styled.span`
  background: rgba(17, 24, 39, .8); color: #fff; border-radius: 999px; padding: 6px 11px; font: 700 12px/1 ${FONT};
  white-space: nowrap;
`;
const SoundHint = styled.span`
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 4; pointer-events: none;
  background: rgba(17, 24, 39, .8); color: #fff; border-radius: 999px; padding: 7px 12px; font: 700 12.5px/1 ${FONT};
  white-space: nowrap;
`;
const Corner = styled.div`
  position: absolute; right: 8px; top: 8px; z-index: 5; display: flex; gap: 6px;
`;
const Icon = styled.button`
  flex-shrink: 0; width: 30px; height: 30px; border-radius: 999px; border: 0; cursor: pointer;
  background: rgba(17, 24, 39, .55); color: #fff; display: grid; place-items: center; padding: 0;
  &:focus-visible { outline: 3px solid #34D399; outline-offset: 2px; }
`;
const Bar = styled.div`
  position: absolute; left: 0; right: 0; bottom: 0; height: 3px; z-index: 5; background: rgba(255,255,255,.28);
  pointer-events: none;
  i { display: block; height: 100%; width: 100%; background: #fff; transform-origin: left center; transition: transform .25s linear; }
  @media (prefers-reduced-motion: reduce) { i { transition: none; } }
`;
