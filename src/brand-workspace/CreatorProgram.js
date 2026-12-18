// /for-brands/program?creator=<username>: a brand starts a creator program from a portfolio (Dec 2026, first deploy).
// Three short steps, then the program is saved as "pending review" for the Newcollab team: this release measures
// demand, nothing is sent to creators yet. Same look as the portfolio's "Send a brief" page (BrandOffer).
import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { Check, Clock, Loader2, Mail } from 'lucide-react';
import api from '../config/api';
import { CreatorCard, brandDomain, useCreator } from './BrandOffer';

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

export default function CreatorProgram({ previewStep, previewDone = false, previewKit = null, previewSimilar = null,
  previewPicked = [] }) {
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const handle = String(params.get('creator') || '').replace(/^@/, '');
  const fetched = useCreator(handle);
  const kit = previewKit || fetched;
  const first = String(kit?.first_name || kit?.display_name || '').trim().split(/\s+/)[0]
    || (handle ? `@${handle}` : 'this creator');

  const [step, setStep] = useState(previewStep || 1);
  const [website, setWebsite] = useState(previewStep ? 'glossypops.com' : '');
  const [product, setProduct] = useState(previewStep ? 'Juicy Gloss Trio' : '');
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
  const [programId, setProgramId] = useState(null);
  const [picked, setPicked] = useState(previewPicked);
  const [invited, setInvited] = useState(false);
  const similar = useSimilar(handle, done, previewSimilar);

  const site = useMemo(() => String(website || '').trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0], [website]);
  const brandName = site ? site.split('.')[0].replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '';
  const domain = brandDomain(email);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!domain) { setError('Use your brand’s work email (like you@yourbrand.com).'); return; }
    setBusy(true);
    try {
      const { data } = await api.post('/api/brand-workspace/programs', {
        creator: handle, website: site, product, countries, model, rate, brief, must_haves: musts, platforms, email,
        ref: params.get('ref'), cta: params.get('cta'),
      });
      setProgramId(data?.id || null);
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
      if (programId) await api.post(`/api/brand-workspace/programs/${programId}/invites`, { creators: picked });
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
                <b>{brandName || 'Your brand'}{product ? ` · ${product}` : ''}</b>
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
                <h1>Start a creator program with {first}</h1>
                <p className="sub center">{first} and creators like {first} make videos for your product. You run the best ones as ads.</p>
                <Form onSubmit={(e) => { e.preventDefault(); if (site) setStep(2); }}>
                  <label className="lbl" htmlFor="p-site">Your website</label>
                  <input id="p-site" className="field" placeholder="yourbrand.com" value={website} onChange={(e) => setWebsite(e.target.value)} />
                  <label className="lbl" htmlFor="p-product">Product to feature<span>Optional</span></label>
                  <input id="p-product" className="field" placeholder="e.g. Juicy Gloss Trio" value={product} onChange={(e) => setProduct(e.target.value)} />
                  <span className="lbl">Where you sell</span>
                  <Chips>{COUNTRIES.map((c) => <button type="button" key={c} aria-pressed={countries.includes(c)} onClick={() => setCountries(toggle(countries, c))}>{c}</button>)}</Chips>
                  <Primary type="submit" disabled={!site}>Continue →</Primary>
                </Form>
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
                <Nav><Primary type="button" onClick={() => setStep(3)}>Continue →</Primary><button type="button" className="back" onClick={() => setStep(1)}>Back</button></Nav>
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
                  <label className="lbl" htmlFor="p-email">Your work email</label>
                  <div className="email"><Mail size={16} aria-hidden="true" />
                    <input id="p-email" type="email" autoComplete="email" placeholder="you@yourbrand.com" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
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
