import React from 'react';
import styled, { css, keyframes } from 'styled-components';
import { Check, Eye, MessageCircle, Send, ShieldCheck } from 'lucide-react';
import { creatorTokens as t } from '../theme/creatorTokens';
import { BrandLogo, MONO_COLORS } from './PollyFirstRun';

/**
 * "You're verified" screen of the welcome flow: a 3-step tour of how to get value from Newcollab
 * (pick brands, send a pitch, follow up and track replies), each step with a small looping animation.
 * It replaced a repeat of the 3 top brands, which they had already seen while being verified.
 * Animations stop for people who ask for reduced motion.
 */
export default function VerifiedTour({ brands = [], total = 0 }) {
  const logos = brands.slice(0, 3);
  const steps = [
    {
      tone: 'green',
      title: 'Pick brands that fit',
      text: `${total || 'Your'} brand${total === 1 ? '' : 's'} in your niche already work with creators. Open one to see why it fits.`,
      art: <PickArt logos={logos} total={total} />,
    },
    {
      tone: 'amber',
      title: 'Send your pitch',
      text: 'Polly writes it from your profile. Tweak it, send it.',
      art: <PitchArt />,
    },
    {
      tone: 'violet',
      title: 'Catch the replies',
      text: 'See who opens and replies. Polly tells you when to follow up (replies take 1 to 3 weeks).',
      art: <TrackArt />,
    },
  ];
  return (
    <Wrap>
      <Head>
        <span className="ok" aria-hidden="true"><ShieldCheck size={24} /></span>
        <Eyebrow>Profile verified</Eyebrow>
        <H1>You&apos;re verified <span aria-hidden="true">🎉</span></H1>
        <Sub>3 steps to your first brand deal.</Sub>
      </Head>
      <Steps>
        {steps.map((s, i) => (
          <Step key={s.title} $i={i}>
            <Art $tone={s.tone} aria-hidden="true">{s.art}</Art>
            <div className="tx">
              <span className="n">Step {i + 1}</span>
              <b>{s.title}</b>
              <span className="p">{s.text}</span>
            </div>
          </Step>
        ))}
      </Steps>
    </Wrap>
  );
}

function PickArt({ logos, total }) {
  const list = logos.length ? logos : [{ brand_name: 'A' }, { brand_name: 'B' }, { brand_name: 'C' }];
  return (
    <>
      <Fan>
        {list.map((b, i) => (
          <span key={b.brand_id || i} className={`c c${i}`}>
            <BrandLogo brand={b} color={MONO_COLORS[i % MONO_COLORS.length]} size={34} />
          </span>
        ))}
      </Fan>
      {total ? <Chip>{total} matches</Chip> : null}
    </>
  );
}

function PitchArt() {
  return (
    <Mail>
      <span className="l l1" /><span className="l l2" /><span className="l l3" />
      <span className="plane"><Send size={15} /></span>
    </Mail>
  );
}

function TrackArt() {
  return (
    <Pills>
      <span className="pl p0"><Check size={12} /> Sent</span>
      <span className="pl p1"><Eye size={12} /> Opened</span>
      <span className="pl p2"><MessageCircle size={12} /> Replied</span>
    </Pills>
  );
}

const TONES = {
  green: ['#e3f4ec', '#0d7a5f'],
  amber: ['#fff3dc', '#d97706'],
  violet: ['#efe9ff', '#7c3aed'],
};

const rise = keyframes`from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; }`;
const pop = keyframes`0% { transform: scale(.6); opacity: 0; } 60% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); }`;
const fan0 = keyframes`0%,15% { transform: translateX(0) rotate(0); } 35%,85% { transform: translateX(-26px) rotate(-10deg); } 100% { transform: translateX(0) rotate(0); }`;
const fan2 = keyframes`0%,15% { transform: translateX(0) rotate(0); } 35%,85% { transform: translateX(26px) rotate(10deg); } 100% { transform: translateX(0) rotate(0); }`;
const lift = keyframes`0%,15% { transform: translateY(0); } 35%,85% { transform: translateY(-6px); } 100% { transform: translateY(0); }`;
const type = keyframes`0% { width: 0; } 30%,100% { width: var(--w); }`;
const fly = keyframes`
  0%,45% { transform: translate(0,0) rotate(0); opacity: 1; }
  70% { transform: translate(30px,-26px) rotate(-12deg); opacity: 0; }
  71% { transform: translate(-10px,8px); opacity: 0; }
  90%,100% { transform: translate(0,0); opacity: 1; }`;
const step = keyframes`0%,8% { opacity: 0; transform: translateY(6px); } 18%,88% { opacity: 1; transform: none; } 100% { opacity: 0; }`;
const glow = keyframes`0%,100% { box-shadow: 0 0 0 0 rgba(124,58,237,.35); } 50% { box-shadow: 0 0 0 6px rgba(124,58,237,0); }`;

const still = css`@media (prefers-reduced-motion: reduce) { animation: none !important; opacity: 1 !important; transform: none !important; }`;

const Wrap = styled.div`display: grid; gap: 18px;`;
const Head = styled.div`
  display: grid; gap: 8px; justify-items: center; text-align: center; padding-top: 0;
  .ok { width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; background: ${t.accentSoft}; color: ${t.accent};
    animation: ${pop} .5s cubic-bezier(.2,.9,.3,1.3) both; ${still} }
`;
const Eyebrow = styled.div`font-size: 12px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: ${t.accent};`;
const H1 = styled.h1`margin: 0; font-size: 24px; line-height: 1.2; letter-spacing: -0.02em; font-weight: 800;`;
const Sub = styled.p`margin: 0; font-size: 15px; line-height: 1.45; color: ${t.muted};`;
const Steps = styled.ol`list-style: none; margin: 0; padding: 0; display: grid; gap: 10px;`;
const Step = styled.li`
  display: flex; gap: 14px; align-items: center; padding: 10px; border-radius: 18px; background: #fff; border: 1px solid ${t.line};
  animation: ${rise} .5s ease both; animation-delay: ${(p) => 0.15 + p.$i * 0.18}s; ${still}
  .tx { display: grid; gap: 3px; min-width: 0; }
  .n { font-size: 11.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: ${t.muted}; }
  b { font-size: 16px; font-weight: 800; color: ${t.ink}; }
  .p { font-size: 13.5px; line-height: 1.4; color: ${t.inkSoft || t.muted}; }
`;
const Art = styled.div`
  position: relative; flex: none; width: 96px; height: 84px; border-radius: 14px; overflow: hidden;
  display: grid; place-items: center;
  background: ${(p) => TONES[p.$tone][0]}; --tone: ${(p) => TONES[p.$tone][1]};
`;
const Fan = styled.div`
  position: relative; width: 40px; height: 40px; margin-top: -10px;
  .c { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 50%; background: #fff; padding: 3px;
    box-shadow: 0 4px 10px rgba(0,0,0,.12); animation-duration: 3.6s; animation-iteration-count: infinite; animation-timing-function: ease-in-out; ${still} }
  .c img, .c > * { border-radius: 50%; }
  .c0 { animation-name: ${fan0}; z-index: 1; }
  .c1 { animation-name: ${lift}; z-index: 3; }
  .c2 { animation-name: ${fan2}; z-index: 2; }
`;
const Chip = styled.span`
  position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%); white-space: nowrap;
  font-size: 11px; font-weight: 800; color: #fff; background: var(--tone); padding: 3px 8px; border-radius: 999px;
`;
const Mail = styled.div`
  position: relative; width: 70px; height: 52px; border-radius: 9px; background: #fff; box-shadow: 0 4px 12px rgba(0,0,0,.1);
  padding: 10px 9px; box-sizing: border-box; display: grid; gap: 6px; align-content: start;
  .l { display: block; height: 5px; border-radius: 3px; background: #f3d9a8; width: var(--w);
    animation: ${type} 3.6s ease-out infinite; ${still} }
  .l1 { --w: 100%; background: var(--tone); opacity: .8; }
  .l2 { --w: 80%; animation-delay: .25s; }
  .l3 { --w: 55%; animation-delay: .5s; }
  .plane { position: absolute; right: -10px; bottom: -10px; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center;
    background: var(--tone); color: #fff; animation: ${fly} 3.6s ease-in-out infinite; ${still} }
`;
const Pills = styled.div`
  display: grid; gap: 5px; justify-items: start;
  .pl { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 750; padding: 3px 8px; border-radius: 999px;
    background: #fff; color: ${t.inkSoft || t.ink}; box-shadow: 0 2px 6px rgba(0,0,0,.08);
    animation: ${step} 4.2s ease infinite both; ${still} }
  .p1 { animation-delay: .5s; }
  .p2 { animation-delay: 1s; background: var(--tone); color: #fff; }
  .p2 { animation-name: ${step}, ${glow}; animation-duration: 4.2s, 1.4s; animation-delay: 1s, 1.4s; animation-iteration-count: infinite; }
`;
