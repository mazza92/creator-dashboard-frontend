// What Creator Ads is, in three animated steps, above the program form (Dec 2026). Same rhythm as the creator
// onboarding motion: one idea per step, a visual that changes with it, auto-advancing, clickable, calm with
// prefers-reduced-motion.
import React, { useEffect, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { Check } from 'lucide-react';

const STEP_MS = 3400;

export const STEPS = (who) => [
  { title: `${who} and matched creators film for your product`, sub: 'Short UGC videos made for ads. No posting, no followers needed.' },
  { title: 'You run the best ones as ads', sub: 'On Meta and TikTok, from your own ad account.' },
  { title: 'You pay only while they run', sub: 'Creators earn a % of the ad spend. Videos you don’t run cost nothing.' },
];

function useCount(target, run, ms = 900) {
  const [n, setN] = useState(run ? 0 : target);
  useEffect(() => {
    if (!run) { setN(target); return undefined; }
    let raf; const t0 = performance.now();
    const tick = (t) => { const k = Math.min(1, (t - t0) / ms); setN(Math.round(target * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, ms]);
  return n;
}

export default function ProgramPitch({ who, handle, thumbs = [], rate = 10, autoplay = true, initialStep = 0 }) {
  const [active, setActive] = useState(initialStep);
  const [paused, setPaused] = useState(false);
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (!autoplay || paused || reduce) return undefined;
    const id = setTimeout(() => setActive((a) => (a + 1) % 3), STEP_MS);
    return () => clearTimeout(id);
  }, [active, paused, autoplay, reduce]);
  const steps = STEPS(who);
  const spend = useCount(1000, active === 2 && !reduce);
  const earn = useCount(Math.round(10 * rate), active === 2 && !reduce);
  const t = (i) => thumbs[i] || null;

  return (
    <Wrap onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-label="How creator programs work">
      <Visual aria-hidden="true">
        {active === 0 && (
          <Tiles key="s0">
            {[0, 1, 2].map((i) => (
              <Tile key={i} $src={t(i)} $i={i}>
                <span className="tag">{i === 0 ? `@${handle}` : 'matched creator'}</span>
                <span className="rec">● REC</span>
              </Tile>
            ))}
          </Tiles>
        )}
        {active === 1 && (
          <Phone key="s1">
            <div className="screen" style={t(0) ? { backgroundImage: `url(${t(0)})` } : undefined}>
              <span className="top"><i>Y</i><span><b>Your brand</b><small>Sponsored</small></span></span>
              <span className="live"><em />Running</span>
              <span className="shop">Shop now <b>›</b></span>
            </div>
            <div className="chips"><span>Meta</span><span>TikTok</span></div>
          </Phone>
        )}
        {active === 2 && (
          <Money key="s2">
            <div className="row"><span>Ad spend on {who}’s video</span><b>${spend.toLocaleString()}</b></div>
            <div className="bar"><i style={{ width: `${(spend / 1000) * 100}%` }} /></div>
            <div className="row earn"><span>{who} earns ({rate}%)</span><b>${earn}</b></div>
            <div className="row zero"><span>Videos you don’t run</span><b>$0</b></div>
          </Money>
        )}
      </Visual>
      <Steps>
        {steps.map((s, i) => (
          <li key={s.title}>
            <button type="button" aria-current={active === i} onClick={() => setActive(i)}>
              <i>{i + 1}</i>
              <span><b>{s.title}</b><small>{s.sub}</small></span>
              {active === i && autoplay && !paused && !reduce ? <Progress key={`p${active}`} /> : null}
            </button>
          </li>
        ))}
      </Steps>
      <Promise>
        <li><Check size={13} strokeWidth={3} />No upfront fee</li>
        <li><Check size={13} strokeWidth={3} />You approve every video</li>
        <li><Check size={13} strokeWidth={3} />Free to start</li>
      </Promise>
    </Wrap>
  );
}

const ink = '#111827';
const muted = '#6b7280';
const line = '#e5e7eb';
const rise = keyframes`from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; }`;
const fill = keyframes`from { transform: scaleX(0); } to { transform: scaleX(1); }`;
const pulse = keyframes`0%, 100% { box-shadow: 0 0 0 0 rgba(16,185,129,.55); } 70% { box-shadow: 0 0 0 7px rgba(16,185,129,0); }`;
const blink = keyframes`50% { opacity: .35; }`;
const motion = (rules) => css`@media (prefers-reduced-motion: no-preference) { ${rules} }`;

const Wrap = styled.section`
  margin-top: 18px; border: 1px solid ${line}; border-radius: 20px; background: #fafafa; padding: 14px;
  display: grid; grid-template-columns: 168px minmax(0, 1fr); grid-template-areas: 'visual steps' 'promise promise';
  gap: 14px 16px; align-items: center;
  @media (max-width: 520px) { grid-template-columns: 1fr; grid-template-areas: 'visual' 'steps' 'promise'; }
`;
const Visual = styled.div`
  grid-area: visual; height: 196px; border-radius: 16px; background: linear-gradient(160deg, #111827, #1f2937);
  display: flex; align-items: center; justify-content: center; overflow: hidden; position: relative;
`;
const Tiles = styled.div`display: flex; gap: 6px; padding: 0 8px;`;
const Tile = styled.div`
  position: relative; width: 46px; height: 82px; border-radius: 9px; overflow: hidden;
  background: ${(p) => (p.$src ? `#374151 url(${p.$src}) center / cover` : `linear-gradient(160deg, ${['#f9a8d4', '#fcd34d', '#a5b4fc'][p.$i]}, #374151)`)};
  transform: translateY(${(p) => (p.$i === 1 ? '-8px' : '6px')});
  ${(p) => motion(css`animation: ${rise} .45s ease ${p.$i * 0.14}s both;`)}
  .tag { position: absolute; left: 3px; right: 3px; bottom: 3px; font: 600 6.5px/1.1 Inter, sans-serif; color: #fff;
    background: rgba(0,0,0,.45); border-radius: 4px; padding: 2px 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rec { position: absolute; top: 3px; left: 4px; font: 700 6px/1 Inter, sans-serif; color: #f87171; ${motion(css`animation: ${blink} 1.2s infinite;`)} }
  @media (max-width: 520px) { width: 58px; height: 104px; }
`;
const Phone = styled.div`
  display: flex; flex-direction: column; align-items: center; gap: 7px; ${motion(css`animation: ${rise} .45s ease both;`)}
  .screen { position: relative; width: 84px; height: 150px; border-radius: 14px; border: 3px solid #000;
    background: linear-gradient(160deg, #f9a8d4, #6b7280) center / cover; overflow: hidden; }
  .screen::before { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,.4), transparent 35%, transparent 65%, rgba(0,0,0,.55)); }
  .top { position: absolute; left: 4px; top: 5px; display: flex; gap: 3px; align-items: center; color: #fff; z-index: 1; }
  .top i { width: 10px; height: 10px; border-radius: 50%; background: #fff; color: #111; font: 700 6px/10px sans-serif; text-align: center; font-style: normal; }
  .top b { display: block; font: 600 6px/1.1 Inter, sans-serif; } .top small { display: block; font: 400 5px/1.1 Inter, sans-serif; opacity: .85; }
  .live { position: absolute; right: 4px; top: 22px; z-index: 1; display: inline-flex; align-items: center; gap: 3px; background: #fff;
    color: #065f46; border-radius: 999px; padding: 2px 5px; font: 700 6px/1 Inter, sans-serif; }
  .live em { width: 5px; height: 5px; border-radius: 50%; background: #10b981; ${motion(css`animation: ${pulse} 1.6s infinite;`)} }
  .shop { position: absolute; left: 4px; right: 4px; bottom: 5px; z-index: 1; display: flex; justify-content: space-between; background: #fff;
    border-radius: 4px; padding: 3px 4px; font: 600 6.5px/1.1 Inter, sans-serif; color: #111; }
  .chips { display: flex; gap: 4px; } .chips span { font: 600 9px/1 Inter, sans-serif; color: #e5e7eb; border: 1px solid #4b5563; border-radius: 999px; padding: 3px 7px; }
`;
const Money = styled.div`
  width: 100%; padding: 0 12px; color: #e5e7eb; font-family: Inter, sans-serif; ${motion(css`animation: ${rise} .45s ease both;`)}
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; font-size: 10px; margin-top: 8px; }
  .row b { font-size: 15px; color: #fff; font-variant-numeric: tabular-nums; }
  .bar { height: 6px; border-radius: 6px; background: #374151; margin-top: 6px; overflow: hidden; }
  .bar i { display: block; height: 100%; background: #f9fafb; border-radius: 6px; }
  .earn b { color: #34d399; } .zero { opacity: .75; } .zero b { font-size: 13px; color: #d1d5db; }
`;
const Steps = styled.ol`
  grid-area: steps; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px;
  button { position: relative; width: 100%; display: flex; gap: 10px; align-items: flex-start; text-align: left; border: 0; background: transparent;
    padding: 8px 8px 9px; border-radius: 12px; cursor: pointer; font: inherit; color: ${muted}; overflow: hidden; }
  button[aria-current='true'] { background: #fff; color: ${ink}; box-shadow: 0 1px 3px rgba(17,24,39,.08); }
  i { flex: none; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid ${line}; display: inline-flex; align-items: center;
    justify-content: center; font-style: normal; font-size: 11px; font-weight: 700; background: #fff; }
  button[aria-current='true'] i { background: ${ink}; border-color: ${ink}; color: #fff; }
  b { display: block; font-size: 13.5px; line-height: 1.3; color: inherit; }
  small { display: block; margin-top: 2px; font-size: 12px; line-height: 1.4; color: ${muted}; }
  button:not([aria-current='true']) small { display: none; }
`;
const Progress = styled.span`
  position: absolute; left: 8px; right: 8px; bottom: 3px; height: 2px; border-radius: 2px; background: ${ink}; opacity: .18;
  transform-origin: left; animation: ${fill} ${STEP_MS}ms linear both;
`;
const Promise = styled.ul`
  grid-area: promise; list-style: none; margin: 0; padding: 10px 2px 0; border-top: 1px solid ${line};
  display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 16px;
  li { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; color: ${ink}; }
  li svg { color: #059669; }
`;
