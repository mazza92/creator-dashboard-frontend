import React, { useEffect, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Info, Lock, Pencil, ShieldCheck, Zap } from 'lucide-react';
import { apiClient } from '../config/api';
import { creatorTokens as t } from '../theme/creatorTokens';
import { BrandLogo, MONO_COLORS, matchPill, nicheText } from './PollyFirstRun';
import { PitchWriting } from '../components/creator/DirectPitch';
import VerifiedTour from './VerifiedTour';

/**
 * Welcome flow for newly approved creators (start journey v2, Nov 2026): one full-screen, focused flow, never the
 * Polly chat, until they've chosen how to start.
 *
 *   matches  "We found N brands that fit your travel content"  (list rows: logo, name, signal, tags)
 *   pitch    their personalized pitch to the top match          (Edit, Copy pitch)
 *   goal     their outreach pace (Steady / Growth / Max) and the hours Polly saves them each week
 *   choose   "Let Polly handle the outreach" (7 days free) or "I'll pitch manually" (3 free pitches)
 *
 * Manual path: one screen, "Your N free pitches are yours", then the app. Dec 2026: the flow used to make them pick
 * 3 of our matches and copy all 3 pitches on the spot (a copy is what spends a free pitch), so a new creator
 * spent everything in their first minutes and arrived in the app with nothing left to try. Now nothing is spent
 * here: they choose their own brands in Polly / the directory, and a pitch counts only when they copy or send it.
 * Choosing manual is recorded (start-choice 'free'): from then on every paywall is the $19 plan, not the free week.
 *
 * Profile still being verified (data.verified === false): same flow, outreach locked. They read and edit their
 * pitch but can't copy or send it; "I'll pitch manually" opens the verify step (what the review checks) with
 * "Skip the wait" (Pro at $19/mo: no free week while unverified)
 *
 * Back after verification (data.back_verified): they explored while being verified, so they've seen the matches
 * and their pitch. The flow opens on "You're verified" and goes straight to how to start. or "Explore my brands meanwhile" back to Polly.
 */

const STEPS = ['matches', 'pitch', 'goal', 'choose'];
const MANUAL = ['free'];
const SHOWN = 6; // fills a phone screen; "Show +N more brands" opens the rest
// Dec 2026: the plan step sells the daily outreach Polly takes off their hands, not an income goal. These are the
// real Autopilot monthly targets (services/polly_autopilot TARGET_OPTIONS); hours at ~12 min per brand by hand
// (research, contact, pitch, follow-up). Saved to Autopilot setup once they're on Pro (PollyProSetup reads it).
export const PACE_TIERS = [
  { id: 'steady', target: 100, label: 'Steady', perDay: '~5 a day' },
  { id: 'growth', target: 150, label: 'Growth', perDay: '~7 a day', rec: true },
  { id: 'max', target: 400, label: 'Max', perDay: 'up to 20 a day' },
];
export const PACE_KEY = 'nc_welcome_pace';
// Hours of outreach a month (a monthly figure: the work Polly takes on over a month of sending).
export function hoursSaved(target) {
  return Math.max(1, Math.round((Number(target) * 12) / 60));
}
// The free week is a taste of the plan (services/polly_autopilot TRIAL_RAMP: 3, 4, then 5 a day).
export const TRIAL_PER_DAY = 5;

async function draftPitch(brandId) {
  // A preview only: the server gives back the credit this draft takes, so the free pitches stay the creator's to use.
  const { data } = await apiClient.post('/api/polly/pitch/draft', { brand_id: brandId, source: 'welcome', preview: true });
  if (data?.pitch) return { status: 'ready', subject: data.pitch.subject || '', body: data.pitch.body || '', email: data.pitch.email || '', mailto: data.pitch.mailto || '' };
  if (data?.verification_locked) return { status: 'error', message: 'More pitches unlock once your profile is verified.' };
  return { status: data?.paywall ? 'paywall' : 'error', message: String(data?.message || '').replace(/\*\*/g, '') };
}

function BrandRow({ brand, index, right = null, onClick, detail = '', expanded }) {
  const [icon, label] = brand.searched ? ['🔎', 'Your pick'] : matchPill(brand);
  const tags = (brand.tags || []).join(' • ');
  const Tag = onClick ? RowButton : RowStatic;
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick}
      aria-expanded={expanded === undefined ? undefined : expanded}>
      <BrandLogo brand={brand} color={MONO_COLORS[index % MONO_COLORS.length]} size={52} />
      <span className="tx">
        <b>{brand.brand_name}</b>
        <span className="pill"><span aria-hidden="true">{icon}</span> {label}</span>
        {tags ? <span className="tags">{tags}</span> : null}
        {detail ? <span className="about">{detail}</span> : null}
      </span>
      {right}
    </Tag>
  );
}

// Matches step: a tap opens the brand's quick description (what they sell, why they fit). Rows with nothing more to
// say get no arrow, so nothing looks tappable that isn't.
function MatchRow({ brand, index, open, onToggle }) {
  const about = String(brand.about || brand.why || '').trim();
  if (!about) return <BrandRow brand={brand} index={index} />;
  return (
    <BrandRow brand={brand} index={index} onClick={onToggle} expanded={open} detail={open ? about : ''}
      right={<ChevronDown size={18} className={open ? 'chev open' : 'chev'} aria-hidden="true" />} />
  );
}

export default function WelcomeFlow({ data, onTrial, onClose }) {
  const brands = data?.brands || [];
  const lead = brands[0];
  const niche = nicheText(data?.niches);
  const total = Number(data?.planned_total) || brands.length;
  const freeLeft = Math.max(1, Math.min(3, Number(data?.free_left) || 3));
  const unverified = data?.verified === false;
  const backVerified = Boolean(data?.back_verified) && !unverified;
  const resume = backVerified ? 'verified'
    : data?.start_pick === 'free' && !unverified ? 'free' : data?.start_pick ? 'choose' : 'matches';
  const [step, setStep] = useState(resume);
  const [more, setMore] = useState(false);
  const [openBrand, setOpenBrand] = useState(null);
  const [pitches, setPitches] = useState({});
  const [editing, setEditing] = useState(false);
  const [pace, setPace] = useState(() => {
    try { return PACE_TIERS.find((p) => p.target === Number(localStorage.getItem(PACE_KEY)))?.id || 'growth'; } catch (_) { return 'growth'; }
  });
  const paceTier = PACE_TIERS.find((p) => p.id === pace) || PACE_TIERS[1];
  const [review, setReview] = useState(null); // GET /api/creator/verification, on the verify step
  const top = useRef(null);

  useEffect(() => { if (top.current) top.current.scrollTop = 0; setEditing(false); }, [step]);

  const pitchFor = async (brand) => {
    if (!brand || pitches[brand.brand_id]?.status === 'ready' || pitches[brand.brand_id]?.status === 'writing') return;
    setPitches((p) => ({ ...p, [brand.brand_id]: { status: 'writing' } }));
    let out;
    try { out = await draftPitch(brand.brand_id); } catch (_) { out = { status: 'error', message: 'Could not write this pitch. Try again.' }; }
    setPitches((p) => ({ ...p, [brand.brand_id]: out }));
  };

  useEffect(() => { if (step === 'pitch') pitchFor(lead); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const editPitch = (brandId, patch) => setPitches((p) => ({ ...p, [brandId]: { ...p[brandId], ...patch } }));

  // Gifted / paid switch on the preview: the same pitch with the other ask (server swaps only the offer line and
  // subject, no AI call). The pitch Polly wrote stays as it is for its own offer.
  const [offer, setOffer] = useState(null); // 'gifted' | 'paid' (null = the one Polly wrote)
  const [converted, setConverted] = useState({}); // offer -> {status, subject, body}
  const switchOffer = async (next, base) => {
    setOffer(next);
    if (next === offerOf(base) || converted[next]?.status === 'ready' || converted[next]?.status === 'writing') return;
    setConverted((c) => ({ ...c, [next]: { status: 'writing' } }));
    try {
      const { data: res } = await apiClient.post('/api/polly/pitch/offer', { offer: next, subject: base.subject, body: base.body });
      setConverted((c) => ({ ...c, [next]: res?.pitch ? { status: 'ready', ...res.pitch } : { status: 'error', message: 'Could not switch the offer. Try again.' } }));
    } catch (_) {
      setConverted((c) => ({ ...c, [next]: { status: 'error', message: 'Could not switch the offer. Try again.' } }));
    }
  };

  useEffect(() => {
    if (step !== 'verify' || review) return;
    apiClient.get('/api/creator/verification').then(({ data: res }) => setReview(res || {})).catch(() => setReview({}));
  }, [step, review]);

  const choose = async (choice) => {
    // Being verified: manual pitching waits for verification, so nothing is recorded yet (the free-week offer
    // stays theirs); the verify step explains and offers the skip.
    if (choice === 'free' && unverified) { setStep('verify'); return; }
    try { await apiClient.post('/api/subscription/start-choice', { choice }); } catch (_) { /* never block */ }
    if (choice === 'trial') { onTrial('welcome_trial'); return; }
    setStep('free');
  };

  const savePace = () => {
    try { localStorage.setItem(PACE_KEY, String(paceTier.target)); } catch (_) { /* optional */ }
    setStep('choose');
  };

  const manual = MANUAL.includes(step);
  const order = manual ? MANUAL : backVerified ? ['verified', 'choose'] : STEPS;
  const back = () => {
    if (step === 'verify') { setStep('choose'); return; }
    const i = order.indexOf(step);
    if (i > 0) setStep(order[i - 1]);
    else if (manual) setStep('choose');
  };
  const canBack = step !== 'matches' && step !== 'verified';

  let body = null;
  let foot = null;

  if (step === 'verified') {
    body = <VerifiedTour brands={brands} total={total} />;
    foot = <Primary type="button" onClick={() => setStep('choose')}>Choose how to start <ArrowRight size={18} aria-hidden="true" /></Primary>;
  } else if (step === 'matches') {
    const list = more ? brands : brands.slice(0, SHOWN);
    body = (
      <>
        <Eyebrow>Polly already got to work</Eyebrow>
        <H1>Polly found {total} {niche ? `${niche} ` : ''}brand{total === 1 ? '' : 's'} that work with creators <span aria-hidden="true">🎉</span></H1>
        <Sub>Matched to your profile, contacts found, and your first outreach batch is lined up.</Sub>
        <List>
          {list.map((b, i) => (
            <MatchRow key={b.brand_id} brand={b} index={i} open={openBrand === b.brand_id}
              onToggle={() => setOpenBrand((cur) => (cur === b.brand_id ? null : b.brand_id))} />
          ))}
        </List>
        {brands.length > SHOWN ? (
          <More type="button" aria-expanded={more} onClick={() => setMore((v) => !v)}>
            {more ? 'Show fewer' : `Show +${Math.max(brands.length, total) - SHOWN} more brands`}
            {more ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
          </More>
        ) : null}
      </>
    );
    foot = <Primary type="button" onClick={() => setStep('pitch')}>Preview my first pitch <ArrowRight size={18} aria-hidden="true" /></Primary>;
  } else if (step === 'pitch') {
    const base = pitches[lead?.brand_id] || { status: 'writing' };
    const wrote = base.status === 'ready' ? offerOf(base) : null;
    const current = offer || wrote;
    const p = !current || current === wrote ? base : (converted[current] || { status: 'writing' });
    body = (
      <>
        <Eyebrow>Your creator assistant</Eyebrow>
        <H1>Your daily outreach, done for you</H1>
        <Loop aria-label="What your assistant does for every brand">
          <li><span className="d">Find</span><span>Brands gifting creators or running UGC ads, matched to you</span></li>
          <li><span className="d">Check</span><span>The right contact at each brand, so nothing bounces</span></li>
          <li><span className="d">Pitch</span><span>A pitch written for the brand and its product, in your voice</span></li>
          <li><span className="d">Follow up</span><span>One polite follow-up on day 4. Replies land in your inbox</span></li>
        </Loop>
        <H2>Your first pitch, already written</H2>
        <BrandRow brand={lead} index={0} />
        {wrote ? (
          <>
            <Switch role="radiogroup" aria-label="Offer in this pitch">
              {[['gifted', '🎁 Gifted collab'], ['paid', '💵 Paid UGC']].map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={current === id}
                  onClick={() => switchOffer(id, base)}>{label}</button>
              ))}
            </Switch>
            <Muted>Every pitch adapts to the deal: product for a gifted collab, or your rate for paid UGC.</Muted>
          </>
        ) : null}
        <PitchBox pitch={p} brandName={lead?.brand_name} editing={editing}
          onEdit={(patch) => (p === base ? editPitch(lead.brand_id, patch) : setConverted((c) => ({ ...c, [current]: { ...c[current], ...patch } })))}
          onRetry={() => {
            if (p !== base) { setConverted((c) => ({ ...c, [current]: null })); switchOffer(current, base); return; }
            setPitches((x) => ({ ...x, [lead.brand_id]: null })); pitchFor(lead);
          }} />
        {p.status === 'ready' ? (
          <LockNote role="note">
            <span className="ic" aria-hidden="true"><Lock size={14} strokeWidth={2.5} /></span>
            <span>
              <b>This is a preview: nothing is used.</b>{' '}
              {unverified
                ? 'Sending unlocks once your profile is verified. Then pick any brands you like from your matches.'
                : `Your ${freeLeft} free pitches are yours to send to any brands you pick from your matches.`}
            </span>
          </LockNote>
        ) : null}
      </>
    );
    foot = <Primary type="button" disabled={p.status === 'writing'} onClick={() => setStep('goal')}>Continue <ArrowRight size={18} aria-hidden="true" /></Primary>;
  } else if (step === 'goal') {
    body = (
      <>
        <Eyebrow>Your outreach plan</Eyebrow>
        <H1>Put your daily brand outreach on autopilot</H1>
        <Sub>Pick a pace. Polly does the research, the pitches and the follow-ups every weekday, so you can focus on filming.</Sub>
        <Options role="radiogroup" aria-label="Outreach pace">
          {PACE_TIERS.map((o) => (
            <Option key={o.id} type="button" role="radio" aria-checked={pace === o.id} $on={pace === o.id}
              onClick={() => setPace(o.id)}>
              <span className="dot" aria-hidden="true">{pace === o.id ? <Check size={13} strokeWidth={3} /> : null}</span>
              <b>{o.label}{o.rec ? <Tag>Recommended</Tag> : null}</b>
              <span className="lbl">{o.target}/mo · {o.perDay}</span>
            </Option>
          ))}
        </Options>
        <Stats $cols={3}>
          <div><b>{paceTier.target}</b><span>Brands pitched a month</span></div>
          <div><b>~{hoursSaved(paceTier.target)}h</b><span>Of outreach done for you a month</span></div>
          <div><b>5</b><span>Days a week, on its own</span></div>
        </Stats>
        <Muted>Polly keeps your pipeline full every weekday, so your outreach never stops, even on days you&apos;re busy filming.</Muted>
      </>
    );
    foot = (
      <Primary type="button" onClick={savePace}>Continue <ArrowRight size={18} aria-hidden="true" /></Primary>
    );
  } else if (step === 'choose') {
    body = (
      <>
        <H1>Ready to put Polly to work?</H1>
        <Sub>Your outreach, done for you every weekday.</Sub>
        <Rec>
          <span className="badge">Recommended</span>
          <div className="head"><span className="ic" aria-hidden="true"><Zap size={20} /></span><div><b>Run your outreach on autopilot</b><span>{paceTier.target} brands pitched for you every month: ~{hoursSaved(paceTier.target)} hours of work you don&apos;t do.</span></div></div>
          <Bullets>
            <li><Check size={16} strokeWidth={3} aria-hidden="true" />Finds brands in your niche and their contacts, daily</li>
            <li><Check size={16} strokeWidth={3} aria-hidden="true" />Sends tailored pitches, plus a follow-up in the same thread</li>
            <li><Check size={16} strokeWidth={3} aria-hidden="true" />A part-time outreach assistant for less than $0.65 a day</li>
          </Bullets>
          <Primary type="button" onClick={() => choose('trial')}>{unverified ? 'Skip the wait · $19/mo' : 'Start 7 days free'} <ArrowRight size={18} aria-hidden="true" /></Primary>
          <Fine>{unverified ? 'Skips the profile review: Polly starts sending today. Less than $0.65 a day, cancel anytime.' : `Free week: up to ${TRIAL_PER_DAY} pitches a day so you can see her work. Then $19/month for your full pace. Cancel anytime.`}</Fine>
        </Rec>
        <Or><span>or</span></Or>
        <ManualRow type="button" onClick={() => choose('free')}>
          <Pencil size={20} aria-hidden="true" />
          <span><b>Pitch on your own for free</b><span>{unverified ? `${freeLeft} pitches to start, unlocked once your profile is verified.` : `${freeLeft} pitches to start. Send them yourself from your matches.`}</span></span>
          <ChevronRight size={18} aria-hidden="true" />
        </ManualRow>
      </>
    );
  } else if (step === 'verify') {
    const notReady = review?.status === 'not_ready';
    body = (
      <>
        <Eyebrow>Profile verification</Eyebrow>
        <H1>{notReady ? 'Your profile isn’t ready for outreach yet' : 'We’re checking your profile'}</H1>
        <Sub>Brands on Newcollab hear from creators who are ready for collabs, so every profile is checked before its first pitch goes out. Here’s what we look for:</Sub>
        {!review ? <Muted>Loading…</Muted> : (
          <Checks>
            {(review.checks || []).map((c) => (
              <li key={c.id} className={c.ok === true ? 'ok' : c.ok === false ? 'no' : ''}>
                <span className="mk" aria-hidden="true">{c.ok === true ? <Check size={14} strokeWidth={3} /> : c.ok === false ? '!' : <ShieldCheck size={14} />}</span>
                <span><b>{c.label}</b>{c.detail ? <span>{c.detail}</span> : null}</span>
              </li>
            ))}
          </Checks>
        )}
        <Steps>
          <div className="hd"><Info size={18} aria-hidden="true" /> Meanwhile</div>
          <ol>
            <li>Explore your {total} matched brands</li>
            <li>Your first pitch is saved and ready</li>
            <li>Polly writes the rest the moment you&apos;re verified</li>
          </ol>
        </Steps>
      </>
    );
    foot = (
      <>
        <Green type="button" $wide onClick={() => choose('trial')}>Skip the wait · $19/mo</Green>
        <Fine>Pro skips the review: Polly starts sending today. Cancel anytime.</Fine>
        <TextLink type="button" onClick={() => onClose('verify')}>Explore my brands meanwhile</TextLink>
      </>
    );
  } else if (step === 'free') {
    body = (
      <Center>
        <span className="ok" aria-hidden="true"><Check size={34} strokeWidth={3} /></span>
        <H1 $center>Your {freeLeft} free pitch{freeLeft === 1 ? ' is' : 'es are'} yours</H1>
        <Sub $center>Use them on any brands you like: your {total} matches, the full directory, or a brand you already have in mind.</Sub>
        <Ticks>
          {[
            'Your brand matches are waiting on your home screen',
            'Tap Send email: Polly writes the pitch, make it yours',
            'A pitch only counts when you copy or send it',
          ].map((x) => (
            <li key={x}><Check size={17} strokeWidth={3} aria-hidden="true" />{x}</li>
          ))}
        </Ticks>
      </Center>
    );
    foot = (
      <>
        <Primary type="button" onClick={() => onClose('manual')}>Explore my brands <ArrowRight size={18} aria-hidden="true" /></Primary>
        <TextLink type="button" onClick={() => onTrial('welcome_manual')}>Or activate my assistant · $19/mo</TextLink>
      </>
    );
  }

  const idx = step === 'verify' ? STEPS.length - 1 : order.indexOf(step);
  return (
    <Overlay role="dialog" aria-modal="true" aria-label="Welcome to Newcollab">
      <Bar>
        {canBack ? <IconBtn type="button" aria-label="Back" onClick={back}><ArrowLeft size={20} /></IconBtn> : <span className="sp" />}
        <Dots aria-hidden="true">{order.map((s, i) => <i key={s} className={i <= idx ? 'on' : ''} />)}</Dots>
        {manual ? <span className="free">{freeLeft} free pitch{freeLeft === 1 ? '' : 'es'}</span> : <span className="sp" />}
      </Bar>
      <Scroll ref={top}><Inner>{body}</Inner></Scroll>
      {foot ? <Foot><Inner>{foot}</Inner></Foot> : null}
    </Overlay>
  );
}

function PitchBox({ pitch, brandName, editing, onEdit, onRetry }) {
  if (!pitch || pitch.status === 'writing') return <Card><PitchWriting brandName={brandName} /></Card>;
  if (pitch.status !== 'ready') {
    return (
      <Card>
        <Muted>{pitch.message || 'Could not write this pitch.'}</Muted>
        <TextLink type="button" onClick={onRetry}>Try again</TextLink>
      </Card>
    );
  }
  if (editing) {
    return (
      <Card>
        <Label htmlFor="wf-subject">Subject</Label>
        <Input id="wf-subject" value={pitch.subject} onChange={(e) => onEdit({ subject: e.target.value })} />
        <Label htmlFor="wf-body">Message</Label>
        <Area id="wf-body" rows={12} value={pitch.body} onChange={(e) => onEdit({ body: e.target.value })} />
      </Card>
    );
  }
  return (
    <Card>
      <div className="subj"><b>Subject:</b> {pitch.subject}</div>
      <div className="body">{withLinkChips(pitch.body)}</div>
    </Card>
  );
}

/** Which ask a pitch carries: a 'Rate:' line is paid UGC, anything else is a gifted ask. */
export function offerOf(pitch) {
  return /^rate:/im.test(String(pitch?.body || '')) ? 'paid' : 'gifted';
}

const URL_RE = /(https?:\/\/[^\s]+)/g;
function linkLabel(url) {
  if (/tiktok\.com|instagram\.com|youtube\.com|youtu\.be/i.test(url)) return '▶ Recent video';
  if (/newcollab\.co\/kit\//i.test(url)) return '✦ My portfolio';
  return '↗ Link';
}
// Preview only: long links read as noise on a phone. Pitches go out as plain text, so the email keeps the link.
export function withLinkChips(text) {
  return String(text || '').split(URL_RE).map((part, i) => (
    i % 2 === 1
      ? <LinkChip key={i} href={part} target="_blank" rel="noopener noreferrer" title={part}>{linkLabel(part)}</LinkChip>
      : part
  ));
}

const fade = keyframes`from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; }`;

const Overlay = styled.div`
  position: fixed; inset: 0; z-index: 1200; display: flex; flex-direction: column;
  background: #f6f5f2; color: ${t.ink}; font-family: ${t.fontSans};
`;
const Bar = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 12px 16px; background: #fff; border-bottom: 1px solid ${t.line};
  .sp { width: 36px; }
  .free { font-size: 12.5px; font-weight: 700; color: ${t.accentDeep}; background: ${t.accentSoft}; padding: 6px 10px; border-radius: 999px; white-space: nowrap; }
`;
const IconBtn = styled.button`
  width: 36px; height: 36px; display: grid; place-items: center; border: 0; background: none; border-radius: 10px; cursor: pointer; color: ${t.ink};
  &:hover { background: ${t.subtle}; }
`;
const Dots = styled.div`
  display: flex; gap: 6px;
  i { width: 22px; height: 5px; border-radius: 3px; background: ${t.line}; }
  i.on { background: ${t.accent}; }
`;
const Scroll = styled.div`flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch;`;
const Inner = styled.div`
  width: 100%; max-width: 480px; margin: 0 auto; padding: 22px 18px; box-sizing: border-box;
  animation: ${fade} .25s ease both; display: grid; gap: 14px;
`;
const Foot = styled.div`
  background: #fff; border-top: 1px solid ${t.line};
  > div { padding-top: 12px; padding-bottom: calc(14px + env(safe-area-inset-bottom, 0px)); gap: 8px; animation: none; }
`;
const Eyebrow = styled.div`font-size: 12px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: ${t.accent};`;
const H1 = styled.h1`
  margin: 0; font-size: 26px; line-height: 1.2; letter-spacing: -0.02em; font-weight: 800;
  text-align: ${(p) => (p.$center ? 'center' : 'left')};
`;
const H2 = styled.h2`margin: 4px 0 0; font-size: 19px; font-weight: 800;`;
const Sub = styled.p`
  margin: -4px 0 4px; font-size: 15px; line-height: 1.45; color: ${t.muted};
  text-align: ${(p) => (p.$center ? 'center' : 'left')};
`;
const Muted = styled.p`margin: 0; font-size: 14px; color: ${t.muted}; text-align: ${(p) => (p.$center ? 'center' : 'left')};`;
const List = styled.div`display: grid; gap: 10px;`;
const rowCss = `
  display: flex; align-items: center; gap: 14px; width: 100%; box-sizing: border-box; text-align: left;
  padding: 12px 14px; border-radius: 16px; background: #fff; border: 1px solid ${t.line}; font-family: inherit; color: ${t.ink};
  .tx { display: grid; gap: 3px; min-width: 0; flex: 1; }
  .tx b { font-size: 16px; font-weight: 750; }
  .pill { font-size: 13px; font-weight: 650; color: ${t.accentDeep}; }
  .tags { font-size: 13px; color: ${t.muted}; }
  .chev { color: ${t.muted}; flex: none; transition: transform .15s ease; }
  .chev.open { transform: rotate(180deg); }
  .about { margin-top: 4px; font-size: 14px; line-height: 1.45; color: ${t.inkSoft}; }
  &[aria-expanded='true'] { align-items: flex-start; }
  &[aria-expanded='true'] .chev { margin-top: 16px; }
`;
const RowStatic = styled.div`${rowCss}`;
const RowButton = styled.button`${rowCss} cursor: pointer; &:hover { border-color: #cfd8d4; }`;
const TrackRow = styled.button`
  ${rowCss} cursor: pointer;
  .st { justify-self: start; font-size: 12.5px; font-weight: 600; color: ${t.muted}; background: ${t.subtle}; padding: 4px 10px; border-radius: 999px; }
  .st.sent { color: ${t.accentDeep}; background: ${t.accentSoft}; }
`;
const Box = styled.span`
  width: 26px; height: 26px; flex: none; border-radius: 7px; display: grid; place-items: center;
  border: 2px solid ${(p) => (p.$on ? t.accent : '#cfd4dc')}; background: ${(p) => (p.$on ? t.accent : '#fff')}; color: #fff;
`;
const More = styled.button`
  display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; padding: 13px; border: 0;
  border-radius: 14px; background: ${t.accentSoft}; color: ${t.accentDeep}; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer;
`;
const btn = `
  display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 50px; padding: 13px 16px;
  border-radius: 14px; font-family: inherit; font-size: 16px; font-weight: 750; cursor: pointer; text-decoration: none; box-sizing: border-box;
  &:disabled { opacity: .55; cursor: default; }
`;
const Primary = styled.button`${btn} width: 100%; border: 0; background: ${t.ink}; color: #fff;`;
const Green = styled.button`${btn} ${(p) => (p.$wide ? 'width: 100%;' : 'flex: 1;')} border: 0; background: ${t.accent}; color: #fff;`;
const TextLink = styled.button`
  display: block; width: 100%; padding: 8px; border: 0; background: none; font-family: inherit; font-size: 14.5px; font-weight: 600;
  color: ${t.accentDeep}; text-decoration: underline; text-underline-offset: 3px; text-align: center; cursor: pointer;
`;
const Fine = styled.p`margin: 0; text-align: center; font-size: 13px; color: ${t.muted};`;
const Card = styled.div`
  background: #fff; border: 1px solid ${t.line}; border-radius: 16px; padding: 16px; display: grid; gap: 10px; min-width: 0;
  .subj { font-size: 14.5px; padding-bottom: 10px; border-bottom: 1px solid ${t.line}; overflow-wrap: anywhere; }
  .body { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 14.5px; line-height: 1.55; color: ${t.inkSoft}; }
`;
const Label = styled.label`font-size: 13px; font-weight: 700; color: ${t.inkSoft};`;
const field = `width: 100%; box-sizing: border-box; border: 1px solid ${t.line}; border-radius: 12px; padding: 12px; font-family: inherit; font-size: 16px; background: #fff; color: ${t.ink};`;
const Input = styled.input`${field}`;
const Area = styled.textarea`${field} line-height: 1.5; resize: vertical;`;
const Options = styled.div`display: grid; gap: 10px;`;
const Search = styled.div`
  display: grid; gap: 8px; padding: 12px 14px; border-radius: 16px; background: #fff; border: 1px dashed ${t.line};
`;
const Option = styled.button`
  display: flex; align-items: center; gap: 12px; width: 100%; padding: 14px; border-radius: 14px; cursor: pointer; font-family: inherit; text-align: left;
  border: 1.5px solid ${(p) => (p.$on ? t.accent : t.line)}; background: ${(p) => (p.$on ? t.accentSoft : '#fff')}; color: ${t.ink};
  .dot { width: 20px; height: 20px; border-radius: 50%; flex: none; display: grid; place-items: center; color: #fff;
    border: 2px solid ${(p) => (p.$on ? t.accent : '#cfd4dc')}; background: ${(p) => (p.$on ? t.accent : '#fff')}; }
  b { font-size: 17px; }
  .lbl { margin-left: auto; font-size: 14px; color: ${t.muted}; }
`;
const Stats = styled.div`
  display: grid; grid-template-columns: repeat(${(p) => p.$cols || 4}, minmax(0, 1fr)); gap: 6px; background: ${t.accentSoft}; border-radius: 14px; padding: 12px 6px;
  div { display: grid; gap: 2px; text-align: center; }
  b { font-size: 22px; color: ${t.accentDeep}; }
  span { font-size: 11.5px; color: ${t.inkSoft}; line-height: 1.25; }
`;
const Rec = styled.div`
  position: relative; border: 2px solid ${t.accent}; border-radius: 18px; background: #fff; padding: 22px 16px 16px; display: grid; gap: 12px;
  .badge { position: absolute; top: -12px; left: 16px; background: ${t.accent}; color: #fff; font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; }
  .head { display: flex; gap: 12px; align-items: flex-start; }
  .head .ic { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; background: #fff7e6; color: #f59e0b; flex: none; }
  .head b { display: block; font-size: 17px; }
  .head span { font-size: 14px; line-height: 1.45; color: ${t.muted}; }
`;
const Switch = styled.div`
  display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: 14px; background: ${t.subtle || '#ecebe7'};
  button {
    border: 0; border-radius: 10px; padding: 10px 8px; font-family: inherit; font-size: 14.5px; font-weight: 700;
    background: transparent; color: ${t.muted}; cursor: pointer;
  }
  button[aria-checked='true'] { background: #fff; color: ${t.ink}; box-shadow: 0 1px 3px rgba(0, 0, 0, .08); }
`;
const Bullets = styled.ul`
  list-style: none; margin: 0; padding: 0; display: grid; gap: 8px;
  li { display: flex; gap: 8px; align-items: flex-start; font-size: 14.5px; line-height: 1.4; color: ${t.inkSoft}; }
  svg { color: ${t.accent}; flex: none; margin-top: 2px; }
`;
const Loop = styled.ol`
  list-style: none; margin: 0; padding: 14px; display: grid; gap: 10px; background: #fff; border: 1px solid ${t.line}; border-radius: 16px;
  li { display: grid; grid-template-columns: 86px 1fr; gap: 10px; align-items: baseline; font-size: 14px; line-height: 1.4; color: ${t.inkSoft}; }
  .d { font-size: 12px; font-weight: 800; color: ${t.accentDeep}; background: ${t.accentSoft}; border-radius: 999px; padding: 3px 8px; text-align: center; white-space: nowrap; }
`;
const Tag = styled.span`
  display: block; width: max-content; margin-top: 3px; font-size: 11px; font-weight: 700; color: ${t.accentDeep}; background: ${t.accentSoft};
  padding: 2px 8px; border-radius: 999px; vertical-align: middle;
`;
const LinkChip = styled.a`
  display: inline-block; margin: 2px 0; padding: 3px 10px; border-radius: 999px; background: ${t.accentSoft};
  color: ${t.accentDeep}; font-weight: 700; font-size: 13px; text-decoration: none; white-space: nowrap;
`;
const Or = styled.div`
  display: flex; align-items: center; gap: 12px; color: ${t.muted}; font-size: 13px; text-transform: uppercase;
  &::before, &::after { content: ''; flex: 1; height: 1px; background: ${t.line}; }
`;
const ManualRow = styled.button`
  display: flex; align-items: center; gap: 14px; width: 100%; padding: 16px; border-radius: 16px; border: 1px solid ${t.line};
  background: #fff; font-family: inherit; color: ${t.ink}; text-align: left; cursor: pointer;
  > span { flex: 1; display: grid; gap: 2px; }
  b { font-size: 16px; } span span { font-size: 14px; color: ${t.muted}; }
`;
const Pager = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  button { width: 40px; height: 40px; border-radius: 50%; border: 1px solid ${t.line}; background: #fff; display: grid; place-items: center; cursor: pointer; }
  button:disabled { opacity: .4; cursor: default; }
  span { display: grid; text-align: center; font-size: 13px; color: ${t.muted}; }
  span b { font-size: 15px; color: ${t.ink}; }
`;
const Steps = styled.div`
  background: ${t.accentSoft}; border-radius: 14px; padding: 14px 16px;
  .hd { display: flex; align-items: center; gap: 8px; font-weight: 750; color: ${t.accentDeep}; }
  ol { margin: 8px 0 0; padding-left: 22px; display: grid; gap: 6px; font-size: 14px; color: ${t.inkSoft}; }
`;
const LockNote = styled.div`
  display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: 14px; background: ${t.subtle};
  font-size: 14px; line-height: 1.45; color: ${t.inkSoft};
  b { color: ${t.ink}; }
  .ic { flex: none; width: 24px; height: 24px; border-radius: 50%; background: ${t.ink}; color: #fff; display: grid; place-items: center; margin-top: 1px; }
`;
const Checks = styled.ul`
  list-style: none; margin: 0; padding: 0; display: grid; gap: 10px;
  li { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border: 1px solid ${t.line}; border-radius: 14px; background: #fff; }
  li > span:last-child { display: grid; gap: 2px; font-size: 14.5px; }
  li > span:last-child span { font-size: 13px; color: ${t.muted}; }
  .mk {
    flex: none; width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 14px;
    background: ${t.subtle}; color: ${t.muted};
  }
  li.ok .mk { background: ${t.accent}; color: #fff; }
  li.no .mk { background: #FEF3C7; color: #B45309; }
`;
const Center = styled.div`
  display: grid; gap: 14px; justify-items: center; text-align: center; padding-top: 10px;
  .ok { width: 72px; height: 72px; border-radius: 50%; display: grid; place-items: center; background: ${t.accentSoft}; color: ${t.accent}; }
`;
const Ticks = styled.ul`
  list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 10px; justify-self: stretch; text-align: left;
  li { display: flex; align-items: center; gap: 10px; font-size: 15px; } svg { color: ${t.accent}; flex: none; }
`;
