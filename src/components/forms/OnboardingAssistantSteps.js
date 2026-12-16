// Onboarding revamp (Dec 2026): the product works for the creator before they finish signing up.
// Learning screen -> first brands (with a pitch already written) -> outreach pace. No assistant name in the copy.
import React, { useEffect, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { apiClient } from '../../utils/api';
import { PACE_TIERS, PACE_KEY, hoursSaved } from '../../creator-portal/WelcomeFlow';

const c = {
  black: '#111111',
  text2: '#555555',
  text3: '#888888',
  border: '#E8E8E8',
  soft: '#F7F7F5',
  green: '#16A34A',
  greenSoft: '#ECFDF3',
  accent: '#FF2D55',
};

const spin = keyframes`to { transform: rotate(360deg); }`;
const fadeIn = keyframes`from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; }`;

const Headline = styled.h1`
  font-size: 24px;
  @media (max-width: 420px) { font-size: 21px; }
  font-weight: 900;
  letter-spacing: -0.6px;
  line-height: 1.2;
  color: ${c.black};
  margin: 0 0 8px;
`;

const Sub = styled.p`
  font-size: 14.5px;
  color: ${c.text2};
  line-height: 1.55;
  margin: 0 0 22px;
`;

const ProfileRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid ${c.border};
  border-radius: 14px;
  margin-bottom: 18px;
`;

const Avatar = styled.div`
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: ${c.soft} center / cover no-repeat;
  ${(p) => (p.$src ? `background-image: url("${p.$src}");` : '')}
  display: grid;
  place-items: center;
  font-weight: 800;
  color: ${c.text3};
  flex-shrink: 0;
`;

const ProfileText = styled.div`
  min-width: 0;
  strong { display: block; font-size: 15px; color: ${c.black}; }
  span { font-size: 13px; color: ${c.text3}; }
`;

const Steps = styled.ul`
  list-style: none;
  margin: 0 0 18px;
  padding: 0;
  display: grid;
  gap: 12px;
`;

const StepItem = styled.li`
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14.5px;
  color: ${(p) => (p.$state === 'todo' ? c.text3 : c.black)};
  font-weight: ${(p) => (p.$state === 'doing' ? 700 : 500)};
  animation: ${fadeIn} 0.25s ease;
`;

const Dot = styled.span`
  box-sizing: border-box;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 800;
  ${(p) => (p.$state === 'done'
    ? `background: ${c.green}; color: #fff;`
    : p.$state === 'doing'
      ? `border: 2.5px solid ${c.border}; border-top-color: ${c.black};`
      : `border: 2px solid ${c.border};`)}
  ${(p) => (p.$state === 'doing' ? 'animation: ' : '')}${(p) => (p.$state === 'doing' ? spin : '')}${(p) => (p.$state === 'doing' ? ' 0.8s linear infinite;' : '')}
`;

const Tip = styled.div`
  background: ${c.soft};
  border-radius: 12px;
  padding: 12px 14px;
  font-size: 13.5px;
  color: ${c.text2};
  line-height: 1.5;
`;

const BrandList = styled.div`
  display: grid;
  gap: 10px;
  margin-bottom: 16px;
`;

const BrandRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 6px 12px 14px;
  @media (max-width: 420px) { gap: 10px; padding-left: 12px; }
  border: 1px solid ${c.border};
  border-radius: 14px;
  animation: ${fadeIn} 0.25s ease;
`;

const Logo = styled.div`
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: ${c.soft} center / contain no-repeat;
  ${(p) => (p.$src ? `background-image: url("${p.$src}");` : '')}
  border: 1px solid ${c.border};
  display: grid;
  place-items: center;
  font-weight: 800;
  color: ${c.text3};
  flex-shrink: 0;
`;

const BrandText = styled.div`
  flex: 1;
  min-width: 0;
  strong {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    font-size: 15px;
    color: ${c.black};
  }
  > span {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 13px;
    line-height: 1.4;
    color: ${c.text2};
    margin-top: 2px;
  }
`;

const Fit = styled.span`
  font-size: 11px;
  font-weight: 700;
  padding: 4px 8px;
  border-radius: 999px;
  white-space: nowrap;
  background: ${(p) => (p.$strong ? c.greenSoft : c.soft)};
  color: ${(p) => (p.$strong ? c.green : c.text2)};
`;

const Remove = styled.button`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 0;
  background: transparent;
  color: ${c.text3};
  font-size: 16px;
  cursor: pointer;
  flex-shrink: 0;
  &:hover { background: ${c.soft}; color: ${c.black}; }
`;

const Flow = styled.div`
  border: 1px solid ${c.border};
  background: #FCFCFA;
  border-radius: 16px;
  padding: 14px;
  margin-bottom: 18px;
`;

const FlowHead = styled.div`
  font-size: 13.5px;
  font-weight: 800;
  color: ${c.black};
  margin-bottom: 10px;
`;

const FlowGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
`;

const FlowTile = styled.div`
  background: #fff;
  border: 1px solid ${c.border};
  border-radius: 12px;
  padding: 12px;
  animation: ${fadeIn} 0.3s ease both;
  animation-delay: ${(p) => p.$i * 120}ms;
  strong {
    display: block;
    font-size: 26px;
    font-weight: 900;
    letter-spacing: -0.8px;
    color: ${c.black};
    font-variant-numeric: tabular-nums;
  }
  span { display: block; font-size: 12.5px; line-height: 1.35; color: ${c.text2}; margin-top: 2px; }
  @media (max-width: 420px) {
    padding: 10px;
    strong { font-size: 22px; }
    span { font-size: 12px; }
  }
`;

const FlowFoot = styled.p`
  font-size: 12.5px;
  color: ${c.text3};
  margin: 10px 2px 0;
  line-height: 1.45;
`;

const Skeleton = styled.div`
  height: ${(p) => p.$h || 66}px;
  border-radius: 14px;
  background: linear-gradient(90deg, #f3f3f1 0%, #fafaf8 50%, #f3f3f1 100%);
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
  @keyframes shimmer { to { background-position: -200% 0; } }
`;

const Primary = styled.button`
  width: 100%;
  min-height: 52px;
  border: 0;
  border-radius: 12px;
  background: ${c.black};
  color: #fff;
  font-size: 15.5px;
  font-weight: 800;
  cursor: pointer;
  &:disabled { opacity: 0.5; cursor: default; }
`;

const Quiet = styled.button`
  display: block;
  margin: 12px auto 0;
  border: 0;
  background: none;
  color: ${c.text3};
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 8px;
  &:hover { color: ${c.text2}; }
`;

const PaceGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 6px;
  margin-bottom: 18px;
  @media (max-width: 420px) { gap: 6px; }
`;

const PaceCard = styled.button`
  position: relative;
  border: 2px solid ${(p) => (p.$on ? c.black : c.border)};
  background: ${(p) => (p.$on ? '#FAFAFA' : '#fff')};
  border-radius: 14px;
  padding: 18px 8px 14px;
  text-align: center;
  cursor: pointer;
  font: inherit;
  color: ${c.black};
  small { display: block; font-size: 11px; font-weight: 800; letter-spacing: 0.6px; color: ${c.text3}; text-transform: uppercase; }
  strong { display: block; font-size: 28px; font-weight: 900; letter-spacing: -1px; margin: 6px 0 0; }
  span { display: block; font-size: 12.5px; color: ${c.text2}; }
  em { display: block; font-style: normal; font-size: 12px; color: ${c.green}; font-weight: 700; margin-top: 8px; }

  @media (max-width: 420px) {
    padding: 16px 4px 12px;
    small { font-size: 10px; letter-spacing: 0.3px; }
    strong { font-size: 24px; }
    span { font-size: 11.5px; }
    em { font-size: 11px; }
  }
`;

const RecTag = styled.span`
  position: absolute;
  top: -10px;
  left: 50%;
  transform: translateX(-50%);
  background: ${c.black};
  color: #fff !important;
  font-size: 10px !important;
  font-weight: 800;
  letter-spacing: 0.5px;
  padding: 3px 8px;
  border-radius: 999px;
  white-space: nowrap;
`;

function initials(name) {
  return String(name || '?').trim().charAt(0).toUpperCase() || '?';
}

function fmtFollowers(n) {
  const v = Number(n) || 0;
  if (v >= 1000000) return `${(v / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(v);
}

const NICHE_WORDS = {
  beauty: 'beauty', skincare: 'skincare', haircare: 'haircare', fashion: 'fashion', jewelry: 'jewelry',
  activewear: 'activewear', fitness: 'fitness', wellness: 'wellness', supplements: 'supplements',
  food: 'food & drinks', travel: 'travel', lifestyle: 'lifestyle', home: 'home & living', tech: 'tech',
  gaming: 'gaming', pet: 'pets', baby: 'parenting', sustainable: 'sustainable living', luxury: 'luxury',
};

export function nicheWords(niches) {
  const words = (niches || []).map((n) => NICHE_WORDS[n] || n).filter(Boolean);
  if (words.length <= 1) return words[0] || '';
  return `${words.slice(0, -1).join(', ')} & ${words[words.length - 1]}`;
}

/**
 * "Getting to know your content": reads the onboarding preview (polls briefly while the profile analysis lands),
 * animates what the assistant is doing, then hands the preview back so the next step opens prefilled.
 */
export function LearningScreen({ handle, platform, onDone }) {
  const [data, setData] = useState(null);
  const [tick, setTick] = useState(0);
  const doneRef = useRef(false);

  useEffect(() => {
    let live = true;
    let tries = 0;
    const load = async () => {
      tries += 1;
      try {
        const { data: d } = await apiClient.get('/api/user/onboarding/preview');
        if (!live) return;
        setData(d || {});
        if (!d?.analysis_ready && tries < 4) setTimeout(load, 2000);
      } catch (e) {
        if (live && tries < 3) setTimeout(load, 2000);
        else if (live) setData((prev) => prev || {});
      }
    };
    load();
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 900);
    return () => clearInterval(t);
  }, []);

  const niches = nicheWords(data?.niches);
  const posts = data?.posts_read || 0;
  const unit = (data?.platform || platform) === 'instagram' ? 'posts' : 'videos';
  const steps = [
    posts ? `Read your ${posts} latest ${unit}` : `Read your latest ${unit}`,
    niches ? `Your niche: ${niches}` : 'Worked out your niche',
    'Finding brands that gift and pay creators your size',
    'Checking who to contact at each brand',
    'Writing your first pitch',
  ];
  // Move one step per tick, but don't finish before the preview is in.
  const reached = Math.min(steps.length, data ? tick : Math.min(tick, 1));

  useEffect(() => {
    if (reached >= steps.length && data && !doneRef.current) {
      doneRef.current = true;
      const t = setTimeout(() => onDone(data), 500);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [reached, data, steps.length, onDone]);

  const shownHandle = data?.handle || handle;
  return (
    <div>
      <Headline>Getting to know your content</Headline>
      <Sub>About 10 seconds. Your assistant is setting up your outreach.</Sub>
      {shownHandle ? (
        <ProfileRow>
          <Avatar $src={data?.avatar}>{data?.avatar ? null : initials(data?.full_name || shownHandle)}</Avatar>
          <ProfileText>
            <strong>{data?.full_name || `@${shownHandle}`}</strong>
            <span>
              @{shownHandle}
              {data?.followers ? ` · ${fmtFollowers(data.followers)} followers` : ''}
            </span>
          </ProfileText>
        </ProfileRow>
      ) : null}
      <Steps aria-live="polite">
        {steps.map((label, i) => {
          const state = i < reached ? 'done' : i === reached ? 'doing' : 'todo';
          return (
            <StepItem key={label.slice(0, 18)} $state={state}>
              <Dot $state={state}>{state === 'done' ? '✓' : ''}</Dot>
              {label}
            </StepItem>
          );
        })}
      </Steps>
      <Tip>💡 Once you're in, your assistant does this every day: finds brands, writes the pitch, sends it and follows up.</Tip>
    </div>
  );
}

/** "Your first brands to pitch": real matches, removable, with the first pitch already written. Nothing is sent. */
function useCountUp(target, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!target) { setV(0); return undefined; }
    let raf;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      setV(Math.round(target * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function FlowStat({ i, value, label }) {
  const n = useCountUp(value);
  return (
    <FlowTile $i={i}>
      <strong>{n}</strong>
      <span>{label}</span>
    </FlowTile>
  );
}

/** "Your first brands to pitch": real matches, removable, and the assistant's first week counted from the same
 * ranking (brands sourced, emails found, pitches and follow-ups). Nothing is sent. */
export function FirstBrandsStep({ onContinue }) {
  const [brands, setBrands] = useState(null);
  const [pipeline, setPipeline] = useState(null);

  useEffect(() => {
    let live = true;
    apiClient.get('/api/user/onboarding/first-brands', { params: { n: 6 } })
      .then(({ data }) => {
        if (!live) return;
        setBrands(Array.isArray(data?.brands) ? data.brands : []);
        setPipeline(data?.pipeline || null);
      })
      .catch(() => { if (live) setBrands([]); });
    return () => { live = false; };
  }, []);

  const shown = (brands || []).slice(0, 3);

  const remove = (id) => {
    setBrands((prev) => (prev || []).filter((b) => b.id !== id));
    apiClient.post('/api/user/onboarding/pass-brand', { brand_id: id }).catch(() => {});
  };

  // Nothing to show (new niche, ranking down): don't hold the creator here.
  useEffect(() => {
    if (brands && brands.length === 0) onContinue();
  }, [brands, onContinue]);

  const p = pipeline || {};
  const showFlow = (p.sourced || 0) > 0;

  return (
    <div>
      <Headline>Your first brands to pitch</Headline>
      <Sub>Remove any you don't want. Your assistant learns from it. Nothing is sent yet.</Sub>
      <BrandList>
        {brands === null ? (
          <>
            <Skeleton />
            <Skeleton />
            <Skeleton />
          </>
        ) : shown.map((b) => (
          <BrandRow key={b.id}>
            <Logo $src={b.logo}>{b.logo ? null : initials(b.name)}</Logo>
            <BrandText>
              <strong>
                {b.name}
                <Fit $strong={b.fit === 'Strong fit'}>{b.fit}</Fit>
              </strong>
              <span>{b.reason || b.category || 'Works with creators your size'}</span>
            </BrandText>
            <Remove type="button" aria-label={`Remove ${b.name}`} onClick={() => remove(b.id)}>✕</Remove>
          </BrandRow>
        ))}
      </BrandList>
      {showFlow ? (
        <Flow>
          <FlowHead>⚡ Your assistant's first week, ready to go</FlowHead>
          <FlowGrid>
            <FlowStat i={0} value={p.sourced} label="brands sourced for you" />
            <FlowStat i={1} value={p.emails_found} label="contact emails found" />
            <FlowStat i={2} value={p.pitches_week} label="pitches scheduled, in your voice" />
            <FlowStat i={3} value={p.follow_ups} label="follow-ups lined up" />
          </FlowGrid>
          <FlowFoot>Starts once you're in. You can pause or change it anytime.</FlowFoot>
        </Flow>
      ) : null}
      <Primary type="button" onClick={onContinue} disabled={brands === null}>Looks good →</Primary>
    </div>
  );
}

/** Outreach pace instead of a money goal: what the assistant will do, never a promised outcome. */
export function PaceStep({ onDone }) {
  const [pace, setPace] = useState(() => {
    try { return window.localStorage.getItem(PACE_KEY) || 'growth'; } catch (e) { return 'growth'; }
  });
  const save = () => {
    try { window.localStorage.setItem(PACE_KEY, pace); } catch (e) { /* per-browser convenience only */ }
    onDone();
  };
  return (
    <div>
      <Headline>How much outreach should your assistant do?</Headline>
      <Sub>You can change it anytime.</Sub>
      <PaceGrid role="radiogroup" aria-label="Outreach pace">
        {PACE_TIERS.map((t) => (
          <PaceCard
            key={t.id}
            type="button"
            role="radio"
            aria-checked={pace === t.id}
            $on={pace === t.id}
            onClick={() => setPace(t.id)}
          >
            {t.rec ? <RecTag>RECOMMENDED</RecTag> : null}
            <small>{t.label}</small>
            <strong>{Math.round(t.target / 4)}</strong>
            <span>brands a week</span>
            <em>~{Math.max(1, Math.round(hoursSaved(t.target) / 4))} h saved</em>
          </PaceCard>
        ))}
      </PaceGrid>
      <Tip style={{ marginBottom: 18 }}>
        Your assistant finds each brand, checks the contact, writes a pitch in your voice, sends it from your email and
        follows up. Brands decide whether to reply, and their answers land in your inbox.
      </Tip>
      <Primary type="button" onClick={save}>Set my pace →</Primary>
      <Quiet type="button" onClick={onDone}>Skip for now</Quiet>
    </div>
  );
}
