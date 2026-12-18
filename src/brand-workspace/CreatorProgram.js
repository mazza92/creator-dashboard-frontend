// /for-brands/program?creator=<username>: a brand starts a creator program from a portfolio (Dec 2026, first deploy).
// Three short steps, then the program is saved as "pending review" for the Newcollab team: this release measures
// demand, nothing is sent to creators yet. Same look as the portfolio's "Send a brief" page (BrandOffer).
import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { Check, Clock, Loader2, Mail, Sparkles } from 'lucide-react';
import api from '../config/api';
import { CreatorCard, brandDomain, useCreator } from './BrandOffer';
import ProgramPitch from './ProgramPitch';

export const RATES = [5, 8, 10, 12, 15];
export const MUST_HAVES = ['Product in first 3 sec', 'Talking to camera', 'Voiceover', 'Before / after',
  'Vertical 9:16', 'Under 30 sec'];
export const COUNTRIES = ['US', 'UK', 'Canada', 'Australia', 'Europe'];
export const PLATFORMS = ['Meta', 'TikTok'];

/** "If you spend $1,000 running Alexa's video, she earns $100." Pure. */
export function earnExample(model, rate, who) {
  const cut = Math.round(1000 * (Number(rate) || 0) / 100);
  return model === 'sales'
    ? `If ${who}’s video drives $1,000 in sales, ${who} earns $${cut}.`
    : `If you spend $1,000 running ${who}’s video, ${who} earns $${cut}.`;
}

function toggle(list, item) {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

/** Creators like the one the brand came from (services.creator_directory_search via the backend). */
function useSimilar(handle, enabled, preview) {
  const [list, setList] = useState(preview || null);
  useEffect(() => {
    if (preview || !enabled || !handle) return undefined;
    let live = true;
    api.get('/api/brand-workspace/programs/similar', { params: { creator: handle } })
      .then(({ data }) => { if (live) setList(Array.isArray(data?.creators) ? data.creators : []); })
      .catch(() => { if (live) setList([]); });
    return () => { live = false; };
  }, [handle, enabled, preview]);
  return list;
}

export const CATEGORIES = ['Beauty', 'Skincare', 'Haircare', 'Fashion', 'Wellness', 'Fitness', 'Food & drink', 'Home',
  'Baby & kids', 'Pets', 'Tech', 'Other'];

/** Brand details from the website: Atlas when we know the brand, else its Shopify store / page (backend). */
async function lookupBrand(site, creator, cta) {
  const { data } = await api.get('/api/brand-workspace/programs/lookup', { params: { website: site, creator, cta } });
  return data || {};
}

export default function CreatorProgram({ previewStep, previewDone = false, previewKit = null, previewSimilar = null,
  previewPicked = [], previewScan = null, previewPitch = 0 }) {
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const handle = String(params.get('creator') || '').replace(/^@/, '');
  const fetched = useCreator(handle);
  const kit = previewKit || fetched;
  const thumbs = (Array.isArray(kit?.posts) ? kit.posts : []).map((p) => p?.thumbnail_url).filter((u) => /^https:/.test(u || '')).slice(0, 3);
  const first = String(kit?.first_name || kit?.display_name || '').trim().split(/\s+/)[0]
    || (handle ? `@${handle}` : 'this creator');

  const [step, setStep] = useState(previewStep || 1);
  const [website, setWebsite] = useState(previewStep ? 'glossypops.com' : '');
  const [product, setProduct] = useState(previewStep ? 'Juicy Gloss Trio' : '');
  const [scan, setScan] = useState(previewScan ? 'done' : 'idle'); // idle | scanning | done | manual
  const [brand, setBrand] = useState(previewScan || { name: '', category: '', description: '', instagram: '', tiktok: '', logo_url: '', products: [] });
  const [features, setFeatures] = useState(previewScan ? [0] : []);
  const [contactName, setContactName] = useState(previewScan ? 'Maya Chen' : '');
  const [countries, setCountries] = useState(['US']);
  const [model, setModel] = useState('spend');
  const [rate, setRate] = useState(10);
  const [brief, setBrief] = useState(previewStep ? 'Show the gloss going on in the first 3 seconds, then a close-up of the shine in daylight.' : '');
  const [musts, setMusts] = useState(['Product in first 3 sec', 'Vertical 9:16']);
  const [platforms, setPlatforms] = useState(['Meta', 'TikTok']);
  const [email, setEmail] = useState(previewStep ? 'maya@glossypops.com' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(previewDone);
  const [token, setToken] = useState(null);
  const [picked, setPicked] = useState(previewPicked);
  const [invited, setInvited] = useState(false);
  const similar = useSimilar(handle, done, previewSimilar);

  const site = useMemo(() => String(website || '').trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0], [website]);
  const brandName = brand.name || (site ? site.split('.')[0].replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '');
  const domain = brandDomain(email);
  const sameDomain = domain && site && (domain === site || domain.endsWith(`.${site}`) || site.endsWith(`.${domain}`));
  const featured = features.map((i) => brand.products?.[i]?.title).filter(Boolean);

  async function runScan(e) {
    if (e) e.preventDefault();
    if (!site) return;
    setScan('scanning');
    try {
      const found = await lookupBrand(site, handle, params.get('cta'));
      setBrand({ name: '', category: '', description: '', instagram: '', tiktok: '', logo_url: '', products: [], ...found });
      if (found?.country && COUNTRIES.includes(found.country)) setCountries([found.country]);
      setFeatures(found?.products?.length ? [0] : []);
      if (!found?.products?.length && found?.hero_product) setProduct(found.hero_product);
      setScan(found?.name ? 'done' : 'manual');
    } catch {
      setScan('manual');
    }
  }
  const step1Ready = Boolean(site && brandName && contactName.trim() && domain);

  useEffect(() => {
    if (previewStep || previewDone || !handle) return;
    api.post('/api/brand-workspace/programs/event', { creator: handle, event: 'open', cta: params.get('cta') }).catch(() => {});
  }, [handle]); // eslint-disable-line react-hooks/exhaustive-deps

  function payload(stage) {
    return {
      stage, token, creator: handle, website: site, product: featured.join(', ') || product, countries,
      brand: { ...brand, products: undefined }, featured_products: featured, contact_name: contactName,
      model, rate, brief, must_haves: musts, platforms, email, ref: params.get('ref'), cta: params.get('cta'),
    };
  }

  // Steps 1 and 2 save a draft, so a brand that stops before submitting is still counted (and reachable).
  async function next(stage, to) {
    setError('');
    setBusy(true);
    try {
      if (!previewStep) {
        const { data } = await api.post('/api/brand-workspace/programs', payload(stage));
        if (data?.token) setToken(data.token);
      }
      setStep(to);
    } catch (err) {
      setError(err?.response?.data?.error || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!domain) { setError('Use your brand’s work email (like you@yourbrand.com).'); return; }
    setBusy(true);
    try {
      const { data } = await api.post('/api/brand-workspace/programs', payload('submit'));
      if (data?.token) setToken(data.token);
      setDone(true);
    } catch (err) {
      setError(err?.response?.data?.error || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function inviteMore() {
    setBusy(true);
    try {
      if (token) await api.post(`/api/brand-workspace/programs/${encodeURIComponent(token)}/invites`, { creators: picked });
      setInvited(true);
    } catch (err) {
      setError(err?.response?.data?.error || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <Top>
        <a className="logo" href="https://newcollab.co">newcollab</a>
        <span className="tag">Creator programs</span>
      </Top>
      <Main>
        {done ? (
          <>
            <Card>
              <span className="pending"><Clock size={13} aria-hidden="true" /> In review</span>
              <h1>Your creator program is in.</h1>
              <p className="sub center">We review every new program within 24 hours. {first} is invited as soon as it’s approved.</p>
              <Summary>
                <b>{brandName || 'Your brand'}{(featured[0] || product) ? ` · ${featured[0] || product}` : ''}</b>
                <span>{rate}% of {model === 'sales' ? 'sales' : 'ad spend'} · {platforms.join(', ')} · {countries.join(', ')}</span>
              </Summary>
              <Track aria-label="What happens next">
                <li className="ok"><i><Check size={11} strokeWidth={3} /></i>Submitted</li>
                <li className="now"><i>2</i>Review</li>
                <li><i>3</i>Invites sent</li>
                <li><i>4</i>Videos arrive</li>
              </Track>
            </Card>
            <Card>
              <MoreHead>
                <div><h2>Invite more creators like {first}</h2>
                  <p className="sub">More creators means more videos to test. They’re invited with {first} once your program is approved.</p></div>
              </MoreHead>
              {similar === null ? (
                <p className="sub center" style={{ padding: '18px 0' }}><Loader2 size={16} className="spin" /> Finding creators…</p>
              ) : similar.length === 0 ? (
                <p className="sub center" style={{ padding: '18px 0' }}>We’ll match more creators to your product during review.</p>
              ) : (
                <Grid>
                  {similar.map((c) => {
                    const on = picked.includes(c.handle);
                    return (
                      <Creator key={c.handle} aria-pressed={on} $on={on}>
                        <Thumbs>{(c.thumbnails || []).slice(0, 3).map((u) => <span key={u} style={{ backgroundImage: `url(${u})` }} />)}</Thumbs>
                        <div className="who">
                          {c.avatar_url ? <img src={c.avatar_url} alt="" /> : <span className="ph">{String(c.handle || '?')[1]?.toUpperCase()}</span>}
                          <div><b>{c.handle}</b><span>{[c.country_flag, (c.niches || []).slice(0, 2).join(' · ')].filter(Boolean).join(' ')}</span></div>
                        </div>
                        <div className="meta">{[c.followers && `${c.followers} followers`, c.avg_views && `${c.avg_views} avg views`].filter(Boolean).join(' · ')}</div>
                        <div className="acts">
                          <button type="button" className={on ? 'pick on' : 'pick'} onClick={() => setPicked(on ? picked.filter((h) => h !== c.handle) : [...picked, c.handle])}>
                            {on ? <><Check size={14} strokeWidth={3} /> Added</> : '+ Invite'}
                          </button>
                          {c.preview_url ? <a href={c.preview_url} target="_blank" rel="noopener noreferrer">Portfolio</a> : null}
                        </div>
                      </Creator>
                    );
                  })}
                </Grid>
              )}
              {invited ? (
                <Example><b>{picked.length} creator{picked.length === 1 ? '' : 's'} added.</b> They’ll be invited with {first} once your program is approved.</Example>
              ) : (
                <Primary type="button" className="wide" disabled={!picked.length || busy} onClick={inviteMore}>
                  {picked.length ? `Add ${picked.length} creator${picked.length === 1 ? '' : 's'} to your program →` : 'Pick creators to invite'}
                </Primary>
              )}
              {error ? <Err role="alert">{error}</Err> : null}
            </Card>
          </>
        ) : (
          <Card>
            <Progress aria-label={`Step ${step} of 3`}>{[1, 2, 3].map((n) => <i key={n} className={n <= step ? 'on' : ''} />)}<span>Step {step} of 3</span></Progress>
            <CreatorCard kit={kit} username={handle} label="Invited first" />
            {step === 1 && (
              <>
                <h1>Turn {first}’s videos into your ads</h1>
                <p className="sub center">Creators make videos for your product. You run the winners as ads and pay only while they run.</p>
                {scan === 'idle' || scan === 'scanning' ? (
                  <ProgramPitch who={first} handle={handle} rate={rate} thumbs={thumbs} autoplay={!previewPitch} initialStep={previewPitch ? previewPitch - 1 : 0} />
                ) : null}
                <p className="startline">Start your program in 2 minutes</p>
                <Form onSubmit={runScan}>
                  <label className="lbl" htmlFor="p-site">Your website</label>
                  <ScanRow>
                    <input id="p-site" className="field" placeholder="yourbrand.com" value={website}
                      onChange={(e) => { setWebsite(e.target.value); if (scan !== 'idle') setScan('idle'); }} />
                    <button type="submit" disabled={!site || scan === 'scanning'}>
                      {scan === 'scanning' ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />} {scan === 'done' ? 'Rescan' : 'Scan'}
                    </button>
                  </ScanRow>
                  {scan === 'idle' ? <p className="hint">We read your site and fill in your brand details. You can edit everything.</p> : null}
                </Form>
                {scan === 'scanning' ? (
                  <>
                    <Skeleton aria-label="Reading your site"><i /><div><b /><span /></div></Skeleton>
                    <p className="hint center">Reading {site} and writing your brand card… about 10 seconds.</p>
                  </>
                ) : null}
                {(scan === 'done' || scan === 'manual') ? (
                  <>
                    <BrandBox>
                      <div className="head">
                        {brand.logo_url ? <img src={brand.logo_url} alt="" /> : <span className="ph">{(brandName[0] || '?').toUpperCase()}</span>}
                        <div className="nm">
                          <input aria-label="Brand name" placeholder="Brand name" value={brand.name} onChange={(e) => setBrand({ ...brand, name: e.target.value })} />
                          <span>{site}</span>
                          {scan === 'done' ? <span className="found"><Sparkles size={11} /> Filled from your site</span> : null}
                        </div>
                      </div>
                      {scan === 'manual' ? <p className="manual">We couldn’t read everything from {site}. Add your details below, it takes a minute.</p> : null}
                      <div className="row">
                        <label htmlFor="p-cat">Category</label>
                        <select id="p-cat" value={brand.category} onChange={(e) => setBrand({ ...brand, category: e.target.value })}>
                          <option value="">Choose…</option>
                          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                        </select>
                      </div>
                      <textarea rows={3} aria-label="What you sell" placeholder="What you sell, in one line" value={brand.description}
                        onChange={(e) => setBrand({ ...brand, description: e.target.value })} />
                      <div className="socials">
                        <label><span>Instagram</span><input placeholder="@handle" value={brand.instagram} onChange={(e) => setBrand({ ...brand, instagram: e.target.value })} /></label>
                        <label><span>TikTok</span><input placeholder="@handle" value={brand.tiktok} onChange={(e) => setBrand({ ...brand, tiktok: e.target.value })} /></label>
                      </div>
                    </BrandBox>
                    {brand.products?.length ? (
                      <>
                        <span className="lbl">Products to feature<span>Pick up to 3</span></span>
                        <Products>
                          {brand.products.slice(0, 6).map((pr, i) => {
                            const on = features.includes(i);
                            return (
                              <button type="button" key={pr.title} aria-pressed={on}
                                onClick={() => setFeatures(on ? features.filter((x) => x !== i) : [...features, i].slice(-3))}>
                                <span className="img" style={{ backgroundImage: pr.image ? `url(${pr.image})` : undefined }}>{on ? <em><Check size={12} strokeWidth={3} /></em> : null}</span>
                                <b>{pr.title}</b>{pr.price ? <small>{pr.price}</small> : null}
                              </button>
                            );
                          })}
                        </Products>
                      </>
                    ) : (
                      <Form as="div">
                        <label className="lbl" htmlFor="p-product">Product to feature<span>Optional</span></label>
                        <input id="p-product" className="field" placeholder="e.g. Juicy Gloss Trio" value={product} onChange={(e) => setProduct(e.target.value)} />
                      </Form>
                    )}
                    <span className="lbl">Where you sell</span>
                    <Chips>{COUNTRIES.map((c) => <button type="button" key={c} aria-pressed={countries.includes(c)} onClick={() => setCountries(toggle(countries, c))}>{c}</button>)}</Chips>
                    <Form as="div">
                      <span className="lbl">Your details</span>
                      <input className="field" aria-label="Your name" autoComplete="name" placeholder="Your name" value={contactName} onChange={(e) => setContactName(e.target.value)} />
                      <div className="email"><Mail size={16} aria-hidden="true" />
                        <input type="email" aria-label="Work email" autoComplete="email" placeholder={site ? `you@${site}` : 'you@yourbrand.com'} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                      {/@[^@\s]+\.[a-z]{2,}$/i.test(email) && !domain ? (
                        <span className="match">Use your brand’s work email (like you@{site || 'yourbrand.com'}), not a personal one.</span>
                      ) : null}
                      {email && domain ? (
                        <span className={sameDomain ? 'match ok' : 'match'}>{sameDomain ? <><Check size={12} strokeWidth={3} /> Matches {site}</> : `Different from ${site}. That’s fine if you manage this brand.`}</span>
                      ) : null}
                      {error && step === 1 ? <Err role="alert">{error}</Err> : null}
                      <Primary type="button" disabled={!step1Ready || busy} onClick={() => next('details', 2)}>
                        {busy ? <Loader2 size={16} className="spin" /> : null} Continue →
                      </Primary>
                    </Form>
                  </>
                ) : null}
              </>
            )}
            {step === 2 && (
              <>
                <h1>How creators earn</h1>
                <p className="sub center">No upfront fee. You only pay on the videos you choose to run.</p>
                <Toggle role="radiogroup" aria-label="Commission model">
                  <button type="button" role="radio" aria-checked={model === 'spend'} onClick={() => setModel('spend')}>% of ad spend</button>
                  <button type="button" role="radio" aria-checked={model === 'sales'} onClick={() => setModel('sales')}>% of sales</button>
                </Toggle>
                <p className="hint">{model === 'spend' ? 'Recommended. Creators earn while their video runs as your ad, so you only scale what performs.' : 'Creators earn on the sales their video drives. Needs sales tracking on your store.'}</p>
                <span className="lbl">Commission</span>
                <Rates>{RATES.map((r) => <button type="button" key={r} aria-pressed={rate === r} onClick={() => setRate(r)}>{r}%</button>)}</Rates>
                <Example>{earnExample(model, rate, first)} Videos you don’t run cost you nothing.</Example>
                {error && step === 2 ? <Err role="alert">{error}</Err> : null}
                <Nav><Primary type="button" disabled={busy} onClick={() => next('earn', 3)}>Continue →</Primary><button type="button" className="back" onClick={() => setStep(1)}>Back</button></Nav>
              </>
            )}
            {step === 3 && (
              <>
                <h1>What should the video show?</h1>
                <p className="sub center">One line is enough. Creators see it before they film.</p>
                <Form onSubmit={submit}>
                  <textarea rows={3} aria-label="Brief" placeholder="Show the product in use in the first 3 seconds…" value={brief} onChange={(e) => setBrief(e.target.value)} />
                  <span className="lbl">Must-haves<span>Creators can’t be rejected for anything else</span></span>
                  <Chips>{MUST_HAVES.map((m) => <button type="button" key={m} aria-pressed={musts.includes(m)} onClick={() => setMusts(toggle(musts, m))}>{m}</button>)}</Chips>
                  <span className="lbl">Where the ads run</span>
                  <Chips>{PLATFORMS.map((m) => <button type="button" key={m} aria-pressed={platforms.includes(m)} onClick={() => setPlatforms(toggle(platforms, m))}>{m}</button>)}</Chips>
                  {error ? <Err role="alert">{error}</Err> : null}
                  <Primary type="submit" disabled={busy}>{busy ? <><Loader2 size={16} className="spin" /> Submitting…</> : 'Submit program →'}</Primary>
                  <button type="button" className="back" onClick={() => setStep(2)}>Back</button>
                </Form>
                <Trust><b>✓ Free to start</b> · No credit card · You approve every video before it runs</Trust>
              </>
            )}
          </Card>
        )}
      </Main>
    </Page>
  );
}

// Same tokens as BrandOffer.
const ink = '#111827';
const muted = '#6b7280';
const line = '#e5e7eb';

const Page = styled.div`min-height: 100vh; background: #fafafa; color: ${ink}; font-family: Inter, system-ui, -apple-system, sans-serif;`;
const Top = styled.header`
  max-width: 1024px; margin: 0 auto; padding: 20px; display: flex; justify-content: space-between; align-items: center;
  .logo { font-weight: 800; font-size: 20px; color: ${ink}; text-decoration: none; letter-spacing: -0.02em; }
  .tag { font-size: 13px; color: ${muted}; font-weight: 600; }
`;
const Main = styled.main`max-width: 520px; margin: 0 auto; padding: 0 16px 64px; display: flex; flex-direction: column; gap: 18px;`;
const Card = styled.section`
  background: #fff; border: 1px solid ${line}; border-radius: 24px; padding: 24px;
  box-shadow: 0 1px 3px rgba(17,24,39,.04), 0 8px 24px -6px rgba(17,24,39,.06);
  .spin { animation: spin 1s linear infinite; vertical-align: -3px; } @keyframes spin { to { transform: rotate(360deg); } }
  h1 { margin: 20px 0 6px; font-size: 25px; line-height: 1.2; letter-spacing: -0.02em; text-align: center; }
  .sub { margin: 0; color: ${muted}; font-size: 14px; line-height: 1.5; }
  .center { text-align: center; }
  .startline { margin: 20px 0 0; font-size: 15px; font-weight: 700; text-align: center; }
  .hint { margin: 10px 2px 0; color: ${muted}; font-size: 13px; line-height: 1.5; }
  .lbl { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; font-weight: 600; margin-top: 14px; }
  .lbl span { font-weight: 400; color: ${muted}; font-size: 12px; }
  .pending { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: #92400e;
    background: #fffbeb; border: 1px solid #fde68a; padding: 4px 10px; border-radius: 999px; }
  .back { margin: 4px auto 0; border: 0; background: none; font: inherit; font-size: 13px; color: ${muted}; cursor: pointer; }
`;
const Progress = styled.div`
  display: flex; align-items: center; gap: 6px; margin-bottom: 16px;
  i { width: 28px; height: 4px; border-radius: 4px; background: ${line}; } i.on { background: ${ink}; }
  span { margin-left: auto; font-size: 12px; color: ${muted}; }
`;
const Form = styled.form`
  display: flex; flex-direction: column; gap: 8px; margin-top: 10px;
  .field, .email input { width: 100%; box-sizing: border-box; min-height: 48px; border: 1px solid ${line}; background: #fafafa;
    border-radius: 999px; padding: 0 16px; font: inherit; font-size: 14px; color: ${ink}; }
  .email { position: relative; } .email svg { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: ${muted}; }
  .email input { padding-left: 40px; }
  textarea { font: inherit; font-size: 14px; line-height: 1.5; border: 1px solid ${line}; background: #fafafa; border-radius: 16px;
    padding: 12px 14px; resize: vertical; color: ${ink}; }
  textarea:focus, input:focus { outline: none; border-color: ${ink}; background: #fff; }
  @media (max-width: 520px) { .field, .email input, textarea { font-size: 16px; } }
  .match { align-self: flex-start; display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: ${muted}; }
  .match.ok { font-weight: 600; color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 4px 10px; border-radius: 999px; }
`;
const ScanRow = styled.div`
  display: flex; gap: 8px;
  .field { flex: 1; }
  button { flex: none; min-height: 48px; padding: 0 18px; border-radius: 999px; border: 0; background: ${ink}; color: #fff; font: inherit;
    font-size: 14px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
  button:disabled { opacity: .45; cursor: default; }
`;
const Skeleton = styled.div`
  display: flex; gap: 12px; align-items: center; margin-top: 14px; padding: 14px; border: 1px solid ${line}; border-radius: 18px;
  i, b, span { display: block; background: linear-gradient(90deg, #f3f4f6, #e5e7eb, #f3f4f6); background-size: 200% 100%;
    animation: sh 1.2s linear infinite; border-radius: 10px; }
  i { width: 48px; height: 48px; border-radius: 14px; } div { flex: 1; } b { height: 14px; width: 50%; } span { height: 10px; width: 80%; margin-top: 8px; }
  @keyframes sh { to { background-position: -200% 0; } }
`;
const BrandBox = styled.div`
  margin-top: 14px; padding: 14px; border: 1px solid ${line}; border-radius: 18px; background: #fafafa; display: flex; flex-direction: column; gap: 10px;
  .head { display: flex; align-items: center; gap: 12px; }
  .head img, .head .ph { width: 48px; height: 48px; border-radius: 14px; object-fit: cover; background: #fff; border: 1px solid ${line}; flex: none; }
  .head .ph { display: inline-flex; align-items: center; justify-content: center; font-weight: 800; background: ${ink}; color: #fff; }
  .nm { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .nm input { border: 0; background: transparent; font: inherit; font-size: 16px; font-weight: 700; color: ${ink}; padding: 0; min-width: 0; }
  .nm input:focus { outline: none; text-decoration: underline; }
  .nm span { font-size: 12px; color: ${muted}; }
  .nm .found { align-self: flex-start; margin-top: 5px; display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 700;
    color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 3px 8px; border-radius: 999px; }
  .manual { margin: 0; font-size: 12.5px; color: ${muted}; line-height: 1.5; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 13px; font-weight: 600; }
  select { min-height: 38px; border: 1px solid ${line}; border-radius: 999px; padding: 0 12px; background: #fff; font: inherit; font-size: 13px; color: ${ink}; }
  textarea { width: 100%; box-sizing: border-box; min-height: 76px; font: inherit; font-size: 13px; line-height: 1.5; border: 1px solid ${line};
    background: #fff; border-radius: 14px; padding: 10px 12px; resize: vertical; color: ${ink}; }
  .socials { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
  .socials label { min-width: 0; display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: ${muted}; }
  .socials input { width: 100%; box-sizing: border-box; min-height: 38px; border: 1px solid ${line}; border-radius: 999px; padding: 0 12px;
    background: #fff; font: inherit; font-size: 13px; color: ${ink}; min-width: 0; }
  @media (max-width: 520px) {
    textarea, select, .socials input, .nm input { font-size: 16px; } /* iOS zooms into inputs under 16px */
    .socials { grid-template-columns: minmax(0, 1fr); }
    textarea { min-height: 116px; }
  }
  textarea:focus, select:focus, .socials input:focus { outline: none; border-color: ${ink}; }
`;
const Products = styled.div`
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 8px;
  button { text-align: left; padding: 6px 6px 8px; border: 1px solid ${line}; border-radius: 16px; background: #fff; cursor: pointer; font: inherit; color: ${ink}; min-width: 0; }
  button[aria-pressed='true'] { border-color: ${ink}; box-shadow: 0 0 0 3px rgba(17,24,39,.06); }
  .img { position: relative; display: block; aspect-ratio: 1; border-radius: 11px; background: #f3f4f6 center / cover; }
  .img em { position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 50%; background: ${ink}; color: #fff;
    display: inline-flex; align-items: center; justify-content: center; }
  b { display: block; margin: 6px 2px 0; font-size: 12px; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { display: block; margin: 1px 2px 0; font-size: 11px; color: ${muted}; }
`;
const Chips = styled.div`
  display: flex; flex-wrap: wrap; gap: 6px;
  button { min-height: 36px; padding: 0 13px; border-radius: 999px; border: 1px solid ${line}; background: #fff; font: inherit;
    font-size: 13px; font-weight: 500; color: ${ink}; cursor: pointer; }
  button[aria-pressed='true'] { background: ${ink}; border-color: ${ink}; color: #fff; }
`;
const Toggle = styled.div`
  display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; margin-top: 18px; border: 1px solid ${line}; background: #fafafa; border-radius: 999px;
  button { min-height: 40px; border: 0; border-radius: 999px; background: transparent; font: inherit; font-size: 13px; font-weight: 600; color: ${muted}; cursor: pointer; }
  button[aria-checked='true'] { background: #fff; color: ${ink}; box-shadow: 0 1px 3px rgba(0,0,0,.1); border: 1px solid ${line}; }
`;
const Rates = styled.div`
  display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-top: 8px;
  button { min-height: 44px; border-radius: 14px; border: 1px solid ${line}; background: #fff; font: inherit; font-size: 14px; font-weight: 700; color: ${ink}; cursor: pointer; }
  button[aria-pressed='true'] { background: ${ink}; border-color: ${ink}; color: #fff; }
`;
const Example = styled.p`
  margin: 12px 0 0; padding: 12px 14px; border-radius: 14px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46;
  font-size: 13px; line-height: 1.5;
`;
const Nav = styled.div`display: flex; flex-direction: column; margin-top: 8px;`;
const Primary = styled.button`
  margin-top: 10px; min-height: 52px; border-radius: 999px; border: 0; background: ${ink}; color: #fff; font: inherit; font-size: 15px; font-weight: 700; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  &.wide { width: 100%; margin-top: 16px; position: sticky; bottom: 12px; box-shadow: 0 10px 24px -8px rgba(17,24,39,.35); }
  &:disabled { opacity: .45; cursor: default; }
  .spin { animation: spin 1s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }
`;
const Err = styled.p`margin: 4px 0 0; color: #b42318; font-size: 13px;`;
const Trust = styled.p`
  margin: 18px 0 0; padding-top: 14px; border-top: 1px solid ${line}; text-align: center; font-size: 12px; color: ${muted};
  b { color: #047857; }
`;
const Summary = styled.div`
  margin-top: 18px; padding: 12px 14px; border: 1px solid ${line}; border-radius: 16px; background: #fafafa;
  b { display: block; font-size: 14px; } span { font-size: 12px; color: ${muted}; }
`;
const Track = styled.ol`
  list-style: none; margin: 16px 0 0; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;
  li { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 12px; color: ${muted}; text-align: center; }
  li:not(:last-child)::after { content: ''; position: absolute; top: 11px; left: calc(50% + 14px); right: calc(-50% + 14px); height: 2px; background: ${line}; }
  i { width: 24px; height: 24px; border-radius: 50%; border: 2px solid ${line}; background: #fff; display: inline-flex; align-items: center;
    justify-content: center; font-style: normal; font-size: 11px; font-weight: 700; color: ${muted}; }
  li.ok { color: ${ink}; } li.ok i { background: #059669; border-color: #059669; color: #fff; }
  li.now { color: ${ink}; font-weight: 600; } li.now i { border-color: #f59e0b; color: #b45309; }
`;
const MoreHead = styled.div`
  h2 { margin: 0 0 4px; font-size: 19px; line-height: 1.25; letter-spacing: -0.01em; }
`;
const Grid = styled.div`
  display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 16px;
  @media (max-width: 480px) { grid-template-columns: 1fr; }
`;
const Creator = styled.div`
  border: 1px solid ${(p) => (p.$on ? ink : line)}; border-radius: 18px; padding: 8px 8px 10px; background: #fff;
  box-shadow: ${(p) => (p.$on ? '0 0 0 3px rgba(17,24,39,.06)' : 'none')};
  .who { display: flex; align-items: center; gap: 8px; margin: 8px 2px 0; min-width: 0; }
  .who img, .who .ph { width: 28px; height: 28px; border-radius: 50%; object-fit: cover; flex: none; }
  .who .ph { background: ${ink}; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; }
  .who div { min-width: 0; display: flex; flex-direction: column; }
  .who b { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .who span { font-size: 11.5px; color: ${muted}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta { margin: 6px 2px 0; font-size: 11.5px; color: ${muted}; }
  .acts { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 8px 2px 0; }
  .acts a { font-size: 12px; color: ${muted}; text-decoration: none; } .acts a:hover { color: ${ink}; }
  .pick { min-height: 34px; padding: 0 14px; border-radius: 999px; border: 1px solid ${line}; background: #fff; font: inherit;
    font-size: 13px; font-weight: 600; color: ${ink}; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; }
  .pick.on { background: ${ink}; border-color: ${ink}; color: #fff; }
`;
const Thumbs = styled.div`
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
  span { aspect-ratio: 9 / 13; border-radius: 10px; background: #f3f4f6 center / cover; }
`;
