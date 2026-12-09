import React from 'react';
import styled, { css, keyframes } from 'styled-components';
import { Check, Eye, RotateCw, Send, ShieldCheck } from 'lucide-react';
import { creatorTokens as t } from '../theme/creatorTokens';
import { BrandLogo, MONO_COLORS } from './PollyFirstRun';

/**
 * "You're verified" screen of the welcome flow: meet Polly, the creator assistant, and the 4 jobs she runs for them
 * (source brands, plan the outreach, reach out and follow up, keep track), each with a small looping animation.
 * It sells the process, not replies: promising replies set an expectation that fails in week 1 and drove churn.
 * It replaced a repeat of the 3 top brands, which they had already seen while being verified.
 * Animations stop for people who ask for reduced motion.
 */
export default function VerifiedTour({ brands = [], total = 0 }) {
  const logos = brands.slice(0, 3);
  const steps = [
    {
      tone: 'green',
      title: 'Sources brands',
      text: `${total ? `${total} brands` : 'Brands'} in your niche that work with creators. More every day.`,
      art: <SourceArt logos={logos} total={total} />,
    },
    {
      tone: 'blue',
      title: 'Plans your outreach',
      text: 'Picks who to pitch first and writes each pitch from your profile.',
      art: <PlanArt />,
    },
    {
      tone: 'amber',
      title: 'Reaches out for you',
      text: 'Sends a few pitches every day and follows up on each one.',
      art: <PitchArt />,
    },
    {
      tone: 'violet',
      title: 'Keeps track',
      text: 'Every pitch, open and follow-up in one place.',
      art: <TrackArt />,
    },
  ];
  return (
    <Wrap>
      <Head>
        <Eyebrow><span className="ok" aria-hidden="true"><ShieldCheck size={15} /></span>Profile verified</Eyebrow>
        <H1>Meet Polly, your creator assistant</H1>
        <Sub>She runs your brand outreach, start to finish.</Sub>
      </Head>
      <Steps>
        {steps.map((s, i) => (
          <Step key={s.title} $i={i}>
            <Art $tone={s.tone} aria-hidden="true">{s.art}</Art>
            <div className="tx">
              <b>{s.title}</b>
              <span className="p">{s.text}</span>
            </div>
          </Step>
        ))}
      </Steps>
    </Wrap>
  );
}

function SourceArt({ logos, total }) {
  const list = logos.length ? logos : [{ brand_name: 'A' }, { brand_name: 'B' }, { brand_name: 'C' }];
  return (
    <>
      <Fan>
        {list.map((b, i) => (
          <span key={b.brand_id || i} className={`c c${i}`}>
            <BrandLogo brand={b} color={MONO_COLORS[i % MONO_COLORS.length]} size={28} />
          </span>
        ))}
      </Fan>
      {total ? <Chip>{total}</Chip> : null}
    </>
  );
}

function PlanArt() {
  return (
    <Plan>
      {[0, 1, 2].map((i) => (
        <span key={i} className={`r r${i}`}><i>{i + 1}</i><span className="bar" /></span>
      ))}
    </Plan>
  );
}

function PitchArt() {
  return (
    <Mail>
      <span className="l l1" /><span className="l l2" /><span className="l l3" />
      <span className="plane"><Send size={13} /></span>
    </Mail>
  );
}

function TrackArt() {
  return (
    <Pills>
      <span className="pl p0"><Check size={11} /> Pitched</span>
      <span className="pl p1"><Eye size={11} /> Opened</span>
      <span className="pl p2"><RotateCw size={11} /> Follow-up</span>
    </Pills>
  );
}

const TONES = {
  green: ['#e3f4ec', '#0d7a5f'],
  amber: ['#fff3dc', '#d97706'],
  violet: ['#efe9ff', '#7c3aed'],
  blue: ['#e6f0ff', '#2563eb'],
};

const rise = keyframes`from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; }`;
const pop = keyframes`0% { transform: scale(.6); opacity: 0; } 60% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); }`;
const fan0 = keyframes`0%,15% { transform: translateX(0) rotate(0); } 35%,85% { transform: translateX(-20px) rotate(-10deg); } 100% { transform: translateX(0) rotate(0); }`;
const fan2 = keyframes`0%,15% { transform: translateX(0) rotate(0); } 35%,85% { transform: translateX(20px) rotate(10deg); } 100% { transform: translateX(0) rotate(0); }`;
const lift = keyframes`0%,15% { transform: translateY(0); } 35%,85% { transform: translateY(-6px); } 100% { transform: translateY(0); }`;
const type = keyframes`0% { width: 0; } 30%,100% { width: var(--w); }`;
const fly = keyframes`
  0%,45% { transform: translate(0,0) rotate(0); opacity: 1; }
  70% { transform: translate(30px,-26px) rotate(-12deg); opacity: 0; }
  71% { transform: translate(-10px,8px); opacity: 0; }
  90%,100% { transform: translate(0,0); opacity: 1; }`;
const order = keyframes`0%,10% { opacity: .35; transform: translateX(-4px); } 22%,90% { opacity: 1; transform: none; } 100% { opacity: .35; }`;
const step = keyframes`0%,8% { opacity: 0; transform: translateY(6px); } 18%,88% { opacity: 1; transform: none; } 100% { opacity: 0; }`;

const still = css`@media (prefers-reduced-motion: reduce) { animation: none !important; opacity: 1 !important; transform: none !important; }`;

const Wrap = styled.div`display: grid; gap: 16px;`;
const Head = styled.div`display: grid; gap: 6px; justify-items: center; text-align: center;`;
const Eyebrow = styled.div`
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 4px; border-radius: 999px; background: ${t.accentSoft};
  font-size: 11.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: ${t.accent};
  .ok { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: ${t.accent}; color: #fff;
    animation: ${pop} .5s cubic-bezier(.2,.9,.3,1.3) both; ${still} }
`;
const H1 = styled.h1`margin: 0; font-size: 22px; line-height: 1.2; letter-spacing: -0.02em; font-weight: 800;`;
const Sub = styled.p`margin: 0; font-size: 15px; line-height: 1.45; color: ${t.muted};`;
const Steps = styled.ol`list-style: none; margin: 0; padding: 0; display: grid; gap: 8px;`;
const Step = styled.li`
  display: flex; gap: 14px; align-items: center; padding: 8px; border-radius: 16px; background: #fff; border: 1px solid ${t.line};
  animation: ${rise} .5s ease both; animation-delay: ${(p) => 0.15 + p.$i * 0.18}s; ${still}
  .tx { display: grid; gap: 3px; min-width: 0; }
  .n { font-size: 11.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: ${t.muted}; }
  b { font-size: 15.5px; font-weight: 800; color: ${t.ink}; }
  .p { font-size: 13.5px; line-height: 1.4; color: ${t.inkSoft || t.muted}; }
`;
const Art = styled.div`
  position: relative; flex: none; width: 78px; height: 70px; border-radius: 12px; overflow: hidden;
  display: grid; place-items: center;
  background: ${(p) => TONES[p.$tone][0]}; --tone: ${(p) => TONES[p.$tone][1]};
`;
const Fan = styled.div`
  position: relative; width: 32px; height: 32px; margin-top: -8px;
  .c { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 50%; background: #fff; padding: 3px;
    box-shadow: 0 4px 10px rgba(0,0,0,.12); animation-duration: 3.6s; animation-iteration-count: infinite; animation-timing-function: ease-in-out; ${still} }
  .c img, .c > * { border-radius: 50%; }
  .c0 { animation-name: ${fan0}; z-index: 1; }
  .c1 { animation-name: ${lift}; z-index: 3; }
  .c2 { animation-name: ${fan2}; z-index: 2; }
`;
const Chip = styled.span`
  position: absolute; bottom: 5px; left: 50%; transform: translateX(-50%); white-space: nowrap;
  font-size: 11px; font-weight: 800; color: #fff; background: var(--tone); padding: 3px 8px; border-radius: 999px;
`;
const Mail = styled.div`
  position: relative; width: 52px; height: 38px; border-radius: 7px; background: #fff; box-shadow: 0 4px 12px rgba(0,0,0,.1);
  padding: 7px; box-sizing: border-box; display: grid; gap: 4px; align-content: start;
  .l { display: block; height: 4px; border-radius: 2px; background: #f3d9a8; width: var(--w);
    animation: ${type} 3.6s ease-out infinite; ${still} }
  .l1 { --w: 100%; background: var(--tone); opacity: .8; }
  .l2 { --w: 80%; animation-delay: .25s; }
  .l3 { --w: 55%; animation-delay: .5s; }
  .plane { position: absolute; right: -9px; bottom: -9px; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center;
    background: var(--tone); color: #fff; animation: ${fly} 3.6s ease-in-out infinite; ${still} }
`;
const Pills = styled.div`
  display: grid; gap: 3px; justify-items: start;
  .pl { display: inline-flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 750; padding: 2px 6px; border-radius: 999px;
    background: #fff; color: ${t.inkSoft || t.ink}; box-shadow: 0 2px 6px rgba(0,0,0,.08);
    animation: ${step} 4.2s ease infinite both; ${still} }
  .p1 { animation-delay: .5s; }
  .p2 { animation-delay: 1s; background: var(--tone); color: #fff; }
`;
const Plan = styled.div`
  display: grid; gap: 4px; width: 56px;
  .r { display: flex; align-items: center; gap: 4px; animation: ${order} 3.6s ease infinite both; ${still} }
  .r1 { animation-delay: .35s; } .r2 { animation-delay: .7s; }
  i { width: 13px; height: 13px; border-radius: 50%; flex: none; display: grid; place-items: center; font-style: normal;
    font-size: 8.5px; font-weight: 800; color: #fff; background: var(--tone); }
  .bar { height: 7px; flex: 1; border-radius: 4px; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
  .r1 .bar { flex: .8; } .r2 .bar { flex: .6; }
`;
