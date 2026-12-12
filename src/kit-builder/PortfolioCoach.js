import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import styled from 'styled-components';
import PublicKitView from '../components/PublicKitView';
import { apiClient } from '../config/api';
import { buildStudioKit, postUrlKey, STUDIO_FONT } from './KitStudioEditor';
import { CONTENT_FORMATS, formatIdsFromServices, servicesFromFormatIds } from './contentFormats';
import { ratesFromDraft, suggestRates } from './pricingOffers';
import { COVER_GRID, COVER_LINEN, COVER_SAMPLES, coverStyle, getFont, getLook, useKitFonts } from './themes';
import { strengthLabel, strengthSteps } from './portfolioStrength';
import IntroRecorder from '../creator-portal/intro/IntroRecorder';
import { DEFAULT_TAKES, INTRO_NAME } from '../creator-portal/intro/introScript';

/**
 * Portfolio coach (Dec 2026): one-question screens on top of the full builder, for creators who never
 * customise it. Look → 3 best videos → what you offer → 30-second intro → done (strength + link). Every step saves through the
 * builder's own save, can be skipped, and "Customize everything" opens the full builder.
 */

const PRESETS = [
  { id: 'soft', name: 'Soft', look: 'ivory', font: 'playfair', cover: COVER_LINEN },
  { id: 'bold', name: 'Bold', look: 'ink', font: 'syne', cover: COVER_GRID },
  { id: 'fresh', name: 'Fresh', look: 'sage', font: 'fraunces', cover: (COVER_SAMPLES.find((c) => c.id === 'botanical') || COVER_SAMPLES[0]).url },
];
const OFFER_FORMATS = ['ugc-videos', 'unboxings', 'product-stills', 'reviews', 'tutorials', 'grwm', 'vlog', 'ootd', 'voiceovers', 'haul'];
// The intro step is only offered to approved creators (introEligible), and it's optional ("Later").
const ALL_STEPS = ['look', 'videos', 'offer', 'intro', 'done'];

function fmt(n) {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return String(v);
}

function exampleUrls(draft) {
  const rows = (Array.isArray(draft.example_posts) && draft.example_posts.length) ? draft.example_posts : (draft.examples || []);
  return rows.map((row) => (typeof row === 'string' ? row : row && row.url)).filter(Boolean);
}

export default function PortfolioCoach({
  initial, extras = {}, onSave, onClose, onCustomize, scoreDraft, kitUrl = '', hasIntro = false, onIntroSaved,
  introEligible = false,
}) {
  const STEPS = introEligible ? ALL_STEPS : ALL_STEPS.filter((id) => id !== 'intro');
  const LAST = STEPS.length - 1;
  useKitFonts(initial.font);
  const videos = useMemo(() => (Array.isArray(extras.tiktokVideos) ? extras.tiktokVideos : [])
    .filter((v) => v && v.url).slice(0, 12), [extras.tiktokVideos]);
  const followers = Number(extras.followerCount || initial.followers || 0) || 0;
  const startRates = ratesFromDraft(initial, followers);

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(initial);
  const presetNow = PRESETS.find((p) => p.look === initial.look && p.font === initial.font);
  const [preset, setPreset] = useState(presetNow ? presetNow.id : (initial.look ? 'current' : 'soft'));
  const [picked, setPicked] = useState(() => {
    const have = new Set(exampleUrls(initial).map(postUrlKey));
    return videos.filter((v) => have.has(postUrlKey(v.url))).slice(0, 3).map((v) => v.url);
  });
  const [pasteMode, setPasteMode] = useState(!videos.length);
  const [links, setLinks] = useState(() => {
    const urls = exampleUrls(initial).slice(0, 3);
    while (urls.length < 3) urls.push('');
    return urls;
  });
  const [formats, setFormats] = useState(() => formatIdsFromServices(initial.services));
  const [price, setPrice] = useState(startRates.reel ? String(startRates.reel) : '');
  const [gifted, setGifted] = useState(startRates.gifted !== false);
  const [brands, setBrands] = useState(() => (initial.brand_logos || []).filter((b) => b && b.logo_url));
  const [q, setQ] = useState('');
  const [hits, setHits] = useState([]);
  const [copied, setCopied] = useState(false);
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits([]); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      apiClient.get('/api/pr-crm/brands/search-suggestions', { params: { q: term } })
        .then((res) => {
          if (!live) return;
          const rows = (res.data && res.data.suggestions) || [];
          setHits(rows.filter((r) => r.logo && /^https?:\/\//.test(r.logo)).slice(0, 5));
        })
        .catch(() => live && setHits([]));
    }, 220);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  // The draft as it would be saved after the current step's choices.
  const patchFor = (which) => {
    if (which === 'look') {
      const p = PRESETS.find((x) => x.id === preset);
      return p ? { look: p.look, font: p.font, accent: '', cover_url: p.cover } : {};
    }
    if (which === 'videos') {
      let rows;
      if (pasteMode) {
        rows = links.map((u) => String(u || '').trim()).filter(Boolean).map((url) => ({ url, title: '', description: '' }));
      } else {
        rows = picked.map((url) => {
          const v = videos.find((x) => x.url === url) || {};
          return { url, title: v.title || '', description: v.description || '' };
        });
      }
      return rows.length ? { examples: rows, example_posts: rows } : {};
    }
    if (which === 'offer') {
      const reel = Number(String(price).replace(/[^\d]/g, '')) || 0;
      return {
        services: servicesFromFormatIds(formats),
        formatIds: formats,
        offerId: 'custom',
        customRates: {
          reel: reel || '',
          tiktok: reel ? (startRates.tiktok || reel) : '',
          photo: reel ? (startRates.photo || '') : '',
          gifted,
        },
        brand_logos: brands.map((b) => ({ name: b.name, logo_url: b.logo_url })),
      };
    }
    return {};
  };
  const live = { ...draft, ...(STEPS[step] !== 'done' ? patchFor(STEPS[step]) : {}) };

  const next = async (skip = false) => {
    const name = STEPS[step];
    const merged = skip ? draft : { ...draft, ...patchFor(name) };
    setDraft(merged);
    if (!skip && name !== 'intro') {
      setSaving(true);
      try { await onSave(merged); } catch { /* the builder shows its own error */ }
      setSaving(false);
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const togglePick = (url) => {
    setPicked((prev) => (prev.includes(url) ? prev.filter((u) => u !== url) : (prev.length >= 3 ? prev : [...prev, url])));
  };

  const previewKit = buildStudioKit({
    ...live,
    coverUrl: live.cover_url,
    examples: live.example_posts || live.examples,
    brandLogos: live.brand_logos,
    formatIds: live.formatIds || formatIdsFromServices(live.services),
    extras,
  });

  const score = scoreDraft ? scoreDraft(draft) : { score: 0, done: {} };
  const name = extras.displayName || initial.name || extras.username || 'you';
  const covers = (picked.length ? picked.map((u) => videos.find((v) => v.url === u)) : videos).filter(Boolean).slice(0, 3);

  const copy = async () => {
    try { await navigator.clipboard.writeText(kitUrl); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ignore */ }
  };

  const body = (
    <Scrim role="dialog" aria-modal="true" aria-label="Finish your portfolio">
      <Wrap>
        <Panel>
          <Top>
            <Bar>{STEPS.map((id, i) => <i key={id} data-on={i <= step ? '1' : undefined} />)}</Bar>
            <StepRow>
              <span>{step < LAST ? `Step ${step + 1} of ${LAST}` : 'All set'}</span>
              {step < LAST ? (
                <button type="button" onClick={() => next(true)}>Skip</button>
              ) : (
                <button type="button" onClick={() => onClose(true)} aria-label="Close">Close</button>
              )}
            </StepRow>
          </Top>

          <Body>
            {STEPS[step] === 'look' ? (
              <>
                <Q>Pick a look</Q>
                <Why>You can change any detail later.</Why>
                {initial.look && !presetNow ? (
                  <Tpl type="button" $on={preset === 'current'} onClick={() => setPreset('current')}>
                    {preset === 'current' ? <Check>✓</Check> : null}
                    <Mini style={coverStyle(initial.cover_url)} $font={getFont(initial.font)}>
                      <MiniShade style={{ background: getLook(initial.look).overlay }} />
                      <b>{name}</b>
                      <Thumbs>{covers.map((v) => <img key={v.url} src={v.cover_url || ''} alt="" />)}</Thumbs>
                    </Mini>
                    <TplLabel><b>Keep my current look</b><span>{getLook(initial.look).name} · {getFont(initial.font).sample}</span></TplLabel>
                  </Tpl>
                ) : null}
                {PRESETS.map((p) => {
                  const look = getLook(p.look);
                  const font = getFont(p.font);
                  return (
                    <Tpl key={p.id} type="button" $on={preset === p.id} onClick={() => setPreset(p.id)}>
                      {preset === p.id ? <Check>✓</Check> : null}
                      <Mini style={coverStyle(p.cover)} $font={font}>
                        <MiniShade style={{ background: look.overlay }} />
                        <b>{name}</b>
                        <Thumbs>{covers.map((v) => <img key={v.url} src={v.cover_url || ''} alt="" />)}</Thumbs>
                      </Mini>
                      <TplLabel><b>{p.name}</b><span>{look.name} · {font.sample}</span></TplLabel>
                    </Tpl>
                  );
                })}
              </>
            ) : null}

            {STEPS[step] === 'videos' ? (
              <>
                <Q>Pick your 3 best videos</Q>
                <Why>Brands decide in seconds, and every pitch links here. <b>Your 3 best videos</b> are what they look at.</Why>
                {!pasteMode ? (
                  <>
                    <VGrid>
                      {videos.map((v) => {
                        const n = picked.indexOf(v.url);
                        return (
                          <VCard key={v.id || v.url} type="button" $on={n >= 0} onClick={() => togglePick(v.url)}
                            aria-pressed={n >= 0} aria-label={v.title || 'Video'}>
                            {v.cover_url ? <img src={v.cover_url} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : null}
                            {n >= 0 ? <Num>{n + 1}</Num> : <Ring />}
                            {v.views != null ? <Views>▶ {fmt(v.views)}</Views> : null}
                          </VCard>
                        );
                      })}
                    </VGrid>
                    <Tip>Tip: pick videos where a product is in your hands. That's what brands want to see.</Tip>
                  </>
                ) : (
                  <>
                    {links.map((val, i) => (
                      // eslint-disable-next-line react/no-array-index-key
                      <Input key={i} value={val} inputMode="url" placeholder={`Video link ${i + 1} (TikTok, Instagram or YouTube)`}
                        onChange={(e) => setLinks(links.map((x, j) => (j === i ? e.target.value : x)))} />
                    ))}
                    <Tip>Paste links to single videos, not your profile.</Tip>
                  </>
                )}
              </>
            ) : null}

            {STEPS[step] === 'offer' ? (
              <>
                <Q>What can brands book you for?</Q>
                <Why>Tap all that apply.</Why>
                <Chips>
                  {OFFER_FORMATS.map((id) => {
                    const f = CONTENT_FORMATS.find((x) => x.id === id);
                    if (!f) return null;
                    const on = formats.includes(id);
                    return (
                      <Chip key={id} type="button" $on={on} aria-pressed={on}
                        onClick={() => setFormats(on ? formats.filter((x) => x !== id) : [...formats, id])}>
                        {on ? '✓ ' : ''}{f.title}
                      </Chip>
                    );
                  })}
                </Chips>
                <Lab>Starting price for a UGC video</Lab>
                <Price>
                  <span>$</span>
                  <input value={price} inputMode="numeric" placeholder={String(suggestRates(followers).reel)}
                    aria-label="Starting price for a UGC video" onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, '').slice(0, 6))} />
                  <em>/ video</em>
                  <small>Portfolios with a price<br />get 2× more views</small>
                </Price>
                <Toggle type="button" $on={gifted} aria-pressed={gifted} onClick={() => setGifted(!gifted)}>
                  Also open to free products (gifting)<i />
                </Toggle>
                <Lab style={{ marginTop: 18 }}>Brands you've worked with <span>(optional)</span></Lab>
                {brands.length ? (
                  <Picked>
                    {brands.map((b) => (
                      <span key={b.logo_url}>
                        <img src={b.logo_url} alt="" />{b.name}
                        <button type="button" aria-label={`Remove ${b.name}`} onClick={() => setBrands(brands.filter((x) => x.logo_url !== b.logo_url))}>×</button>
                      </span>
                    ))}
                  </Picked>
                ) : null}
                <Input value={q} placeholder="Type a brand… logos appear automatically" onChange={(e) => setQ(e.target.value)} />
                {hits.length ? (
                  <Hits ref={(el) => { if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }}>
                    {hits.map((h) => (
                      <button key={h.id} type="button" onClick={() => {
                        if (!brands.some((b) => b.logo_url === h.logo) && brands.length < 8) setBrands([...brands, { name: h.name, logo_url: h.logo }]);
                        setQ(''); setHits([]);
                      }}>
                        <img src={h.logo} alt="" /> {h.name}
                      </button>
                    ))}
                  </Hits>
                ) : null}
              </>
            ) : null}

            {STEPS[step] === 'intro' ? (
              <>
                <Boost>⚡ Boost brand replies · optional</Boost>
                <Q>{INTRO_NAME}</Q>
                <Why>Brands reply more to creators they've already seen on camera. <b>Three quick moments</b>, no editing or uploading.</Why>
                <IntroSteps>
                  {DEFAULT_TAKES.map((t) => (
                    <li key={t.n}><b>{t.n}</b><span><strong>{t.title}</strong>{t.prompt}</span></li>
                  ))}
                </IntroSteps>
                {hasIntro ? <Tip>✓ Done: your introduction is saved. Brands see it first on your portfolio.</Tip> : null}
              </>
            ) : null}

            {STEPS[step] === 'done' ? (
              <>
                <Q>Your portfolio is live 🎉</Q>
                <Score>
                  <BigRing style={{ background: `conic-gradient(#0D7A5F 0 ${score.score}%, #E5E7EB ${score.score}% 100%)` }}>
                    <div>{score.score}%</div>
                  </BigRing>
                  <p><b>{strengthLabel(score.score)}</b>{score.score >= 100 ? 'Brands see everything they need.' : 'One more step gets you closer to 100%.'}</p>
                </Score>
                <List>
                  {strengthSteps(introEligible).map((s) => (
                    <div key={s.id}>
                      {score.done[s.id] ? <Ok>✓</Ok> : <Todo />}
                      {s.label}
                      {!score.done[s.id] ? <small>+{s.points}%</small> : null}
                    </div>
                  ))}
                </List>
                {kitUrl ? (
                  <LinkRow type="button" onClick={copy}>
                    <span>{kitUrl.replace(/^https?:\/\//, '')}</span><b>{copied ? 'Copied' : 'Copy'}</b>
                  </LinkRow>
                ) : null}
                <Polly><i>P</i>Polly adds this link to every pitch you send.</Polly>
              </>
            ) : null}
          </Body>

          <Foot>
            {step === 0 ? <Primary type="button" disabled={saving} onClick={() => next()}>Next</Primary> : null}
            {step === 1 ? (
              <>
                <Primary type="button" disabled={saving} onClick={() => next()}>
                  {pasteMode ? 'Use these' : (picked.length ? `Use ${picked.length === 3 ? 'these 3' : `these ${picked.length}`}` : 'Next')}
                </Primary>
                {videos.length ? (
                  <Ghost type="button" onClick={() => setPasteMode(!pasteMode)}>{pasteMode ? 'Pick from my TikTok instead' : 'Paste a link instead'}</Ghost>
                ) : null}
              </>
            ) : null}
            {STEPS[step] === 'offer' ? <Primary type="button" disabled={saving} onClick={() => next()}>{saving ? 'Saving…' : 'Next'}</Primary> : null}
            {STEPS[step] === 'intro' ? (
              <>
                {hasIntro ? (
                  // Saved: the step is done. Moving on is the main action; re-recording stays possible but quiet.
                  <>
                    <Primary type="button" onClick={() => next(true)}>Next</Primary>
                    <Ghost type="button" onClick={() => setRecording(true)}><u>Record a new version</u></Ghost>
                  </>
                ) : (
                  <>
                    <Primary type="button" onClick={() => setRecording(true)}>Start recording</Primary>
                    <Ghost type="button" onClick={() => next(true)}>Later</Ghost>
                  </>
                )}
              </>
            ) : null}
            {STEPS[step] === 'done' ? (
              <>
                <Primary type="button" onClick={() => onClose(true)}>See my portfolio</Primary>
                <Ghost type="button" onClick={onCustomize}>Customize everything →</Ghost>
              </>
            ) : null}
          </Foot>
        </Panel>
        <Live aria-hidden="true">
          <LiveLabel>Live preview</LiveLabel>
          <LiveFrame><PublicKitView kit={previewKit} username={previewKit.username} preview /></LiveFrame>
        </Live>
      </Wrap>
      {recording ? (
        <IntroRecorder
          onClose={() => setRecording(false)}
          onSaved={(intro) => {
            setRecording(false);
            if (onIntroSaved) onIntroSaved(intro);
            setStep((s) => Math.min(s + 1, LAST));
          }}
        />
      ) : null}
    </Scrim>
  );
  return typeof document !== 'undefined' ? createPortal(body, document.body) : body;
}

const G = '#0D7A5F';
const Scrim = styled.div`
  position: fixed; inset: 0; z-index: 1200; background: rgba(15, 23, 42, .55);
  display: flex; align-items: center; justify-content: center; padding: 24px;
  font-family: ${STUDIO_FONT}; color: #111827;
  @media (max-width: 640px) { padding: 0; align-items: stretch; }
`;
const Wrap = styled.div`
  display: flex; gap: 20px; height: min(820px, 100%); max-width: 1160px; width: 100%; justify-content: center;
`;
const Panel = styled.div`
  width: 420px; max-width: 100%; height: 100%; background: #FAFAF8; border-radius: 24px; overflow: hidden;
  display: flex; flex-direction: column; box-shadow: 0 30px 80px -30px rgba(0,0,0,.5);
  @media (max-width: 640px) { width: 100%; border-radius: 0; }
`;
const Live = styled.div`
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px;
  @media (max-width: 1000px) { display: none; }
`;
const LiveLabel = styled.div` color: #fff; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; opacity: .85; `;
const LiveFrame = styled.div`
  flex: 1; overflow: auto; border-radius: 20px; background: #fff; box-shadow: 0 30px 80px -30px rgba(0,0,0,.5);
`;
const Top = styled.div` padding: 18px 20px 0; `;
const Bar = styled.div`
  display: flex; gap: 5px; margin-bottom: 12px;
  i { flex: 1; height: 4px; border-radius: 9px; background: #E5E7EB; transition: background .3s; }
  i[data-on] { background: ${G}; }
`;
const StepRow = styled.div`
  display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 600; color: #6B7280;
  button { border: 0; background: none; color: ${G}; font: 700 12px/1 ${STUDIO_FONT}; cursor: pointer; padding: 8px 0 8px 12px; }
`;
const Body = styled.div` flex: 1; overflow-y: auto; padding: 6px 20px 18px; `;
const Q = styled.h2` font-size: 23px; font-weight: 800; letter-spacing: -.02em; line-height: 1.15; margin: 8px 0 6px; `;
const Why = styled.p` font-size: 13.5px; color: #4B5563; line-height: 1.45; margin: 0 0 14px; b { color: #0B5A47; } `;
const Tpl = styled.button`
  position: relative; display: block; width: 100%; padding: 0; margin: 0 0 12px; text-align: left; cursor: pointer;
  border: 2px solid ${(p) => (p.$on ? G : '#E5E7EB')}; border-radius: 18px; overflow: hidden; background: #fff;
  box-shadow: ${(p) => (p.$on ? '0 0 0 3px rgba(13,122,95,.15)' : 'none')}; font-family: inherit;
`;
const Check = styled.span`
  position: absolute; top: 10px; right: 10px; z-index: 2; width: 24px; height: 24px; border-radius: 99px;
  background: ${G}; color: #fff; display: grid; place-items: center; font-size: 13px; font-weight: 800;
`;
const Mini = styled.div`
  position: relative; height: 112px; display: flex; align-items: flex-end; padding: 12px 14px;
  b {
    position: relative; z-index: 1; color: #fff; font-size: 24px; line-height: 1; max-width: 60%;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-family: ${(p) => p.$font.headline}; font-style: ${(p) => (p.$font.headlineItalic ? 'italic' : 'normal')};
    font-weight: ${(p) => p.$font.headlineWeight || 600};
  }
`;
const MiniShade = styled.span` position: absolute; inset: 0; `;
const Thumbs = styled.span`
  position: absolute; right: 12px; bottom: 10px; z-index: 1; display: flex; gap: 4px;
  img { width: 30px; height: 52px; object-fit: cover; border-radius: 6px; background: rgba(0,0,0,.25); display: block; }
`;
const TplLabel = styled.span`
  display: flex; justify-content: space-between; align-items: center; padding: 9px 14px; font-size: 13px;
  b { font-weight: 700; } span { color: #6B7280; font-size: 12px; }
`;
const VGrid = styled.div` display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; `;
const VCard = styled.button`
  position: relative; aspect-ratio: 9 / 16; border-radius: 12px; overflow: hidden; background: #1f2937; padding: 0; cursor: pointer;
  border: 0; outline: ${(p) => (p.$on ? `3px solid ${G}` : 'none')}; outline-offset: -3px;
  img { width: 100%; height: 100%; object-fit: cover; display: block; }
`;
const Num = styled.span`
  position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 99px; background: ${G}; color: #fff;
  font-size: 12px; font-weight: 800; display: grid; place-items: center;
`;
const Ring = styled.span`
  position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 99px; border: 2px solid #fff; background: rgba(0,0,0,.2);
`;
const Views = styled.span`
  position: absolute; left: 6px; bottom: 6px; color: #fff; font-size: 10.5px; font-weight: 700; text-shadow: 0 1px 3px rgba(0,0,0,.6);
`;
const Tip = styled.div` margin-top: 12px; background: #ECFDF5; color: #065F46; border-radius: 12px; padding: 10px 12px; font-size: 12.5px; line-height: 1.4; `;
const Boost = styled.span`
  display: inline-block;
  margin-bottom: 8px;
  padding: 4px 10px;
  border-radius: 999px;
  background: #ECFDF5;
  color: #0D7A5F;
  font-size: 12px;
  font-weight: 700;
`;

const IntroSteps = styled.ol`
  list-style: none; margin: 0; padding: 0; display: grid; gap: 10px;
  li { display: flex; gap: 12px; align-items: flex-start; background: #fff; border: 1px solid #E5E7EB; border-radius: 14px; padding: 12px 14px; }
  li b { flex-shrink: 0; width: 26px; height: 26px; border-radius: 99px; background: #111827; color: #fff; display: grid; place-items: center; font-size: 12.5px; }
  li span { font-size: 13px; color: #4B5563; line-height: 1.35; }
  li strong { display: block; color: #111827; font-size: 14.5px; margin-bottom: 2px; }
`;
const Input = styled.input`
  display: block; width: 100%; box-sizing: border-box; margin: 0 0 10px; padding: 13px 14px; border-radius: 14px;
  border: 1.5px solid #E5E7EB; background: #fff; font: 500 16px/1.2 ${STUDIO_FONT}; color: #111827;
  &:focus { outline: none; border-color: ${G}; }
`;
const Chips = styled.div` display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; `;
const Chip = styled.button`
  padding: 10px 14px; border-radius: 999px; cursor: pointer; font: 600 13.5px/1 ${STUDIO_FONT};
  border: 1.5px solid ${(p) => (p.$on ? G : '#E5E7EB')}; background: ${(p) => (p.$on ? '#ECFDF5' : '#fff')};
  color: ${(p) => (p.$on ? '#065F46' : '#111827')};
`;
const Lab = styled.div`
  font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #6B7280; margin: 0 0 8px;
  span { text-transform: none; letter-spacing: 0; font-weight: 500; }
`;
const Price = styled.label`
  display: flex; align-items: center; gap: 6px; border: 1.5px solid #E5E7EB; border-radius: 14px; padding: 10px 14px; background: #fff;
  span { font-size: 22px; font-weight: 800; }
  input { width: 90px; border: 0; outline: none; font: 800 22px/1 ${STUDIO_FONT}; color: #111827; background: transparent; padding: 0; }
  em { font-style: normal; color: #6B7280; font-size: 13px; }
  small { margin-left: auto; font-size: 11.5px; color: #0B5A47; font-weight: 600; text-align: right; line-height: 1.3; }
  &:focus-within { border-color: ${G}; }
`;
const Toggle = styled.button`
  display: flex; width: 100%; justify-content: space-between; align-items: center; gap: 12px; margin-top: 10px; cursor: pointer;
  border: 1.5px solid #E5E7EB; border-radius: 14px; padding: 12px 14px; background: #fff; font: 600 14px/1.3 ${STUDIO_FONT}; color: #111827; text-align: left;
  i { flex-shrink: 0; width: 42px; height: 24px; border-radius: 99px; position: relative; background: ${(p) => (p.$on ? G : '#D1D5DB')}; transition: background .2s; }
  i:after { content: ''; position: absolute; top: 3px; left: ${(p) => (p.$on ? '21px' : '3px')}; width: 18px; height: 18px; border-radius: 99px; background: #fff; transition: left .2s; }
`;
const Picked = styled.div`
  display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px;
  span { display: inline-flex; align-items: center; gap: 6px; padding: 5px 6px 5px 6px; border-radius: 999px; background: #fff; border: 1px solid #E5E7EB; font-size: 13px; font-weight: 600; }
  img { width: 20px; height: 20px; border-radius: 99px; object-fit: contain; background: #fff; }
  button { border: 0; background: none; cursor: pointer; color: #6B7280; font-size: 16px; line-height: 1; padding: 0 4px; }
`;
const Hits = styled.div`
  margin: -4px 0 10px; border: 1px solid #E5E7EB; border-radius: 14px; overflow: hidden; background: #fff;
  button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 12px; border: 0; background: #fff; cursor: pointer; font: 600 14px/1.2 ${STUDIO_FONT}; color: #111827; text-align: left; }
  button + button { border-top: 1px solid #F3F4F6; }
  img { width: 24px; height: 24px; border-radius: 6px; object-fit: contain; }
`;
const Score = styled.div`
  display: flex; align-items: center; gap: 16px; margin: 8px 0 14px;
  p { font-size: 13.5px; color: #4B5563; line-height: 1.4; margin: 0; }
  p b { color: #111827; display: block; font-size: 16px; margin-bottom: 2px; }
`;
const BigRing = styled.div`
  flex-shrink: 0; width: 92px; height: 92px; border-radius: 99px; display: grid; place-items: center;
  div { width: 72px; height: 72px; border-radius: 99px; background: #FAFAF8; display: grid; place-items: center; font-size: 22px; font-weight: 800; }
`;
const List = styled.div`
  div { display: flex; align-items: center; gap: 10px; padding: 11px 0; border-bottom: 1px solid #EEE; font-size: 14px; font-weight: 600; }
  small { margin-left: auto; font-size: 12px; color: #0B5A47; font-weight: 700; }
`;
const Ok = styled.span` width: 22px; height: 22px; border-radius: 99px; background: ${G}; color: #fff; display: grid; place-items: center; font-size: 12px; flex-shrink: 0; `;
const Todo = styled.span` width: 22px; height: 22px; border-radius: 99px; border: 2px dashed #D1D5DB; flex-shrink: 0; box-sizing: border-box; `;
const LinkRow = styled.button`
  margin-top: 14px; display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer;
  background: #fff; border: 1.5px solid #E5E7EB; border-radius: 14px; padding: 12px 14px; font: 600 13px/1.2 ${STUDIO_FONT}; color: #111827;
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } b { color: ${G}; }
`;
const Polly = styled.div`
  margin-top: 10px; font-size: 12.5px; color: #4B5563; display: flex; gap: 8px; align-items: center;
  i { width: 20px; height: 20px; border-radius: 99px; background: #111827; color: #fff; font-style: normal; display: grid; place-items: center; font-size: 11px; font-weight: 800; }
`;
const Foot = styled.div` padding: 14px 20px calc(18px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid #EEE; background: #fff; `;
const Primary = styled.button`
  display: block; width: 100%; border: 0; cursor: pointer; text-align: center; background: #111827; color: #fff;
  font: 700 15px/1 ${STUDIO_FONT}; padding: 16px; border-radius: 999px; &:disabled { opacity: .6; cursor: wait; }
`;
const Ghost = styled.button`
  display: block; width: 100%; border: 0; background: none; cursor: pointer; text-align: center; color: #6B7280;
  font: 500 13px/1 ${STUDIO_FONT}; margin-top: 8px; padding: 8px;
`;
