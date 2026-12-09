import React from 'react';
import styled, { css, keyframes } from 'styled-components';
import { CalendarClock, LayoutList, Search, Send, ShieldCheck } from 'lucide-react';
import { creatorTokens as t } from '../theme/creatorTokens';
import { BrandLogo, MONO_COLORS } from './PollyFirstRun';
import { AutoTikTok, EXAMPLES } from './PromoteVisuals';

/**
 * "Profile verified" screen of the welcome flow: meet Polly, the creator assistant, and the 4 jobs she runs
 * (source brands, plan the outreach, reach out and follow up, keep track).
 *
 * Same social look as the homepage hero: real UGC from creators on Newcollab playing in a fanned stack, with Polly's
 * activity popping in on top, built from this creator's own matched brands and their stored logos.
 * It sells the process, never replies: promising replies set an expectation that fails in week 1 and drove churn.
 * Animations stop for people who ask for reduced motion.
 */
// Product UGC only: no clips whose on-screen text promises money.
const CLIPS = [EXAMPLES[0], EXAMPLES[3], EXAMPLES[4]];

export default function VerifiedTour({ brands = [], total = 0 }) {
  const top = brands.slice(0, 3);
  const strip = brands.slice(0, 3);
  const more = Math.max(0, (total || brands.length) - strip.length);
  const name = (i) => top[i]?.brand_name || ['a skincare brand', 'a home brand', 'a beauty brand'][i];
  const activity = [
    { k: 'Found', text: name(0) },
    { k: 'Pitched', text: name(1) },
    { k: 'Follow-up', text: name(2) },
  ];
  const steps = [
    { icon: <Search size={17} />, tone: 'green', title: 'Sources brands', text: 'Brands in your niche, fresh every day.' },
    { icon: <LayoutList size={17} />, tone: 'blue', title: 'Plans your outreach', text: 'Who to pitch first, pitches written for you.' },
    { icon: <Send size={17} />, tone: 'amber', title: 'Reaches out for you', text: 'Pitches sent and followed up, every day.' },
    { icon: <CalendarClock size={17} />, tone: 'violet', title: 'Keeps track', text: 'Every pitch and follow-up in one place.' },
  ];
  return (
    <Wrap>
      <Stage aria-hidden="true">
        <AutoTikTok {...CLIPS[1]} className="clip left" radius={16} link={false} branded={false} />
        <AutoTikTok {...CLIPS[2]} className="clip right" radius={16} link={false} branded={false} />
        <AutoTikTok {...CLIPS[0]} className="clip front" radius={18} link={false} branded={false} />
        {activity.map((a, i) => (
          <Bubble key={a.k} className={`b${i}`}>
            <BrandLogo brand={top[i] || { brand_name: a.text }} color={MONO_COLORS[i % MONO_COLORS.length]} size={28} />
            <span><b>{a.k}</b> {a.text}</span>
          </Bubble>
        ))}
      </Stage>

      <Head>
        <Eyebrow><span className="ok"><ShieldCheck size={14} /></span>Profile verified</Eyebrow>
        <H1>Meet Polly, your creator assistant</H1>
        <Sub>She runs your brand outreach while you create.</Sub>
      </Head>

      <Steps>
        {steps.map((s, i) => (
          <Step key={s.title} $i={i}>
            <span className="top">
              <span className={`ic ${s.tone}`} aria-hidden="true">{s.icon}</span>
              {i === 0 && strip.length ? (
                <Logos aria-label={`${total || brands.length} matched brands`}>
                  {strip.map((b, j) => (
                    <span key={b.brand_id || j}><BrandLogo brand={b} color={MONO_COLORS[j % MONO_COLORS.length]} size={22} /></span>
                  ))}
                  {more ? <em>+{more}</em> : null}
                </Logos>
              ) : null}
            </span>
            <span className="tx"><b>{s.title}</b><span>{s.text}</span></span>
          </Step>
        ))}
      </Steps>
    </Wrap>
  );
}

const still = css`@media (prefers-reduced-motion: reduce) { animation: none !important; opacity: 1 !important; transform: none !important; }`;
const rise = keyframes`from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; }`;
const float = keyframes`0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); }`;
const pop = keyframes`
  0% { opacity: 0; transform: translateY(8px) scale(.92); }
  8%, 88% { opacity: 1; transform: none; }
  100% { opacity: 0; transform: translateY(-4px); }`;

const TONES = {
  green: ['#e3f4ec', '#0d7a5f'],
  blue: ['#e6f0ff', '#2563eb'],
  amber: ['#fff3dc', '#d97706'],
  violet: ['#efe9ff', '#7c3aed'],
};

const Wrap = styled.div`display: grid; gap: 14px;`;
const Stage = styled.div`
  position: relative; height: 172px; margin: 0 -4px; border-radius: 22px; overflow: hidden;
  background: radial-gradient(120% 90% at 50% 0%, #dff3ea 0%, #f3efe7 70%);
  .clip { position: absolute; top: 16px; width: 92px; box-shadow: 0 10px 24px rgba(18, 20, 26, .18); }
  .front { left: 50%; margin-left: -50px; width: 100px; top: 10px; z-index: 2; animation: ${float} 5s ease-in-out infinite; ${still} }
  .left { left: 50%; margin-left: -132px; transform: rotate(-7deg); opacity: .92; }
  .right { left: 50%; margin-left: 40px; transform: rotate(7deg); opacity: .92; }
`;
const Bubble = styled.div`
  position: absolute; z-index: 3; display: flex; align-items: center; gap: 8px; max-width: 220px;
  padding: 6px 12px 6px 6px; border-radius: 999px; background: #fff; box-shadow: 0 8px 22px rgba(18, 20, 26, .14);
  font-size: 12.5px; color: ${t.inkSoft || t.ink}; white-space: nowrap;
  animation: ${pop} 6s ease infinite both; ${still}
  > span { overflow: hidden; text-overflow: ellipsis; }
  b { color: ${t.accentDeep}; font-weight: 800; margin-right: 2px; }
  img, > div { border-radius: 50%; flex: none; }
  &.b0 { left: 10px; top: 22px; animation-delay: .3s; }
  &.b1 { right: 10px; top: 76px; animation-delay: 1.3s; }
  &.b2 { left: 22px; bottom: 12px; animation-delay: 2.3s; }
`;
const Head = styled.div`display: grid; gap: 6px; justify-items: center; text-align: center;`;
const Eyebrow = styled.div`
  display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px 3px 3px; border-radius: 999px; background: ${t.accentSoft};
  font-size: 11.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: ${t.accent};
  .ok { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: ${t.accent}; color: #fff; }
`;
const H1 = styled.h1`margin: 0; font-size: 22px; line-height: 1.2; letter-spacing: -0.02em; font-weight: 800;`;
const Sub = styled.p`margin: 0; font-size: 14.5px; line-height: 1.4; color: ${t.muted};`;
const Steps = styled.ol`list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px;`;
const Step = styled.li`
  display: grid; gap: 6px; align-content: start; padding: 10px; border-radius: 16px; min-width: 0; background: #fff; border: 1px solid ${t.line};
  animation: ${rise} .45s ease both; animation-delay: ${(p) => 0.2 + p.$i * 0.12}s; ${still}
  .top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .ic { width: 32px; height: 32px; border-radius: 10px; flex: none; display: grid; place-items: center; }
  ${Object.entries(TONES).map(([k, [bg, fg]]) => `.ic.${k} { background: ${bg}; color: ${fg}; }`).join('\n')}
  .tx { display: grid; gap: 1px; min-width: 0; flex: 1; }
  .tx b { font-size: 14.5px; font-weight: 800; color: ${t.ink}; }
  .tx span { font-size: 12.5px; line-height: 1.35; color: ${t.muted}; }
`;
const Logos = styled.span`
  display: flex; align-items: center; flex: none;
  > span { width: 24px; height: 24px; border-radius: 50%; overflow: hidden; border: 2px solid #fff; background: #fff;
    margin-left: -8px; box-shadow: 0 1px 3px rgba(0,0,0,.12); display: grid; place-items: center; }
  > span:first-child { margin-left: 0; }
  em { margin-left: 3px; font-style: normal; font-size: 11px; font-weight: 800; color: ${t.accentDeep}; }
`;
