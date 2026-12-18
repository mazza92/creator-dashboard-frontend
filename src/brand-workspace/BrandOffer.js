// /for-brands?creator=<username> (the portfolio's "Get in touch"): send first, account as a side effect (Dec 2026).
// The creator stays on screen; the brand picks Paid UGC or a product send, keeps or edits a ready note, gives a work email
// (or Google) and sends. Email senders confirm with a one-click link (it delivers the request and opens their
// workspace, no password). The confirmation offers to turn the note into an open campaign other creators apply to.
import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { Check, CheckCircle2, Loader2, Mail } from 'lucide-react';
import api from '../config/api';
import { auth, firebaseConfigured } from '../components/firebase';
import { UserContext, persistLoggedInUser } from '../contexts/UserContext';
import {
  consumeGoogleRedirectResult, googleRedirectPending, googleSignInErrorMessage, inAppBrowserName,
  inAppGoogleMessage, startGoogleSignIn,
} from '../utils/googleSignIn';

const FREE = ['gmail', 'googlemail', 'yahoo', 'ymail', 'hotmail', 'outlook', 'live', 'msn', 'icloud', 'me', 'mac',
  'aol', 'proton', 'protonmail', 'gmx', 'mail', 'yandex', 'zoho', 'qq', 'hey', 'fastmail'];
const DRAFT_KEY = 'nc_offer_draft';

export function defaultNote(first, type) {
  const who = first || 'there';
  return type === 'paid'
    ? `Hi ${who}, we're looking for 2-3 UGC videos for an upcoming campaign and love your style. Could we share our brief and budget?`
    : `Hi ${who}, we love your content and would love to send you our product for an honest video. Interested?`;
}

/** 'sarah@glossier.com' -> 'glossier.com'; '' for personal inboxes and anything that isn't an email yet. */
export function brandDomain(email) {
  const m = String(email || '').trim().toLowerCase().match(/^[^\s@]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/);
  if (!m) return '';
  return FREE.includes(m[1].split('.')[0]) ? '' : m[1];
}

const GOOGLE_WORK_ERROR = "Use your brand's Google Workspace account, not a personal Gmail.";

// A personal Google account is signed out again and refused, like a personal email.
async function workIdToken(googleUser) {
  if (brandDomain(googleUser?.email)) return googleUser.getIdToken();
  try { await auth?.signOut?.(); } catch { /* ignore */ }
  const err = new Error(GOOGLE_WORK_ERROR);
  err.response = { data: { error: GOOGLE_WORK_ERROR } };
  throw err;
}

function errorText(err) {
  return err?.response?.data?.error || 'Something went wrong. Please try again.';
}

function firstName(kit, username) {
  const name = String(kit?.first_name || kit?.display_name || '').trim().split(/\s+/)[0];
  return name && name.toLowerCase() !== String(username).toLowerCase() ? name : '';
}

export function useCreator(username) {
  const [kit, setKit] = useState(null);
  useEffect(() => {
    let live = true;
    api.get(`/api/portfolio/public/${encodeURIComponent(username)}`)
      .then(({ data }) => { if (live) setKit(data || {}); })
      .catch(() => { if (live) setKit({}); });
    return () => { live = false; };
  }, [username]);
  return kit;
}

/** What this creator offers, from their portfolio settings: paid UGC, product sends, or both. */
export function offers(kit) {
  const k = kit || {};
  const paid = [k.rates_reel, k.rates_tiktok, k.rates_photo].some((v) => Number(v) > 0)
    || (Array.isArray(k.rates) && k.rates.some((r) => Number(r?.price ?? r?.amount ?? r?.value) > 0));
  const gifted = k.rates_gifted === true || k.accepts_gifted === true;
  // Nothing set yet: UGC by default, products welcome too.
  if (!paid && !gifted) return { paid: true, gifted: true };
  return { paid, gifted };
}

function openLabel(o) {
  if (o.paid && o.gifted) return 'Open to UGC & product sends';
  return o.paid ? 'Open to paid UGC' : 'Open to product sends';
}

export function CreatorCard({ kit, username, label }) {
  const niches = (Array.isArray(kit?.niches) ? kit.niches : String(kit?.niches || '').split(','))
    .map((n) => String(n).trim()).filter(Boolean).slice(0, 2);
  const regions = (Array.isArray(kit?.regions) ? kit.regions : String(kit?.regions || '').split(','))
    .map((r) => String(r).trim()).filter(Boolean).slice(0, 1);
  const meta = [...regions, niches.join(' & ')].filter(Boolean).join(' · ');
  return (
    <Who>
      <div className="me">
        {kit?.avatar_url ? <img src={kit.avatar_url} alt="" /> : <span className="ph">{(username[0] || '?').toUpperCase()}</span>}
        <div className="txt">
          <b>@{username}</b>
          {meta ? <span>{meta}</span> : null}
        </div>
      </div>
      <span className="open"><i aria-hidden="true" />{label || openLabel(offers(kit))}</span>
    </Who>
  );
}

function Sent({ result, first, username, onUpsell, upsell }) {
  const google = result.status === 'sent';
  return (
    <>
      <Card className="center">
        <span className="tick" aria-hidden="true"><Check size={24} strokeWidth={3} /></span>
        {google ? (
          <>
            <h1>Request sent to @{username}!</h1>
            <p className="sub">{first || 'They'} will get it by email now. Replies come straight to {result.email}.</p>
          </>
        ) : (
          <>
            <h1>One tap to send it</h1>
            <p className="sub">
              We emailed <b>{result.email}</b> a link. Tap it to deliver your request to @{username}. It also opens your
              free brand workspace, no password needed.
            </p>
          </>
        )}
      </Card>
      <Upsell first={first} result={result} done={upsell} onDone={onUpsell} />
    </>
  );
}

function Upsell({ first, result, done, onDone }) {
  const [product, setProduct] = useState('');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [skipped, setSkipped] = useState(false);
  const more = Number(result.similar) || 0;
  if (skipped) return null;
  if (done) {
    return (
      <Card className="center">
        <span className="pill">🎉 Campaign submitted</span>
        <h2>We'll review it within a day</h2>
        <p className="sub">Once it's live, matching creators can apply and you pick who gets a box. We'll email you as they apply.</p>
      </Card>
    );
  }
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!product.trim() || !(Number(value) > 0)) { setError('Add the product and its value.'); return; }
    setBusy(true);
    try {
      await api.post('/api/brand-workspace/creator-request/campaign', {
        token: result.request_token, product_name: product.trim(), pr_value_usd: Number(value),
      });
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <UpsellCard>
      <span className="pill">Free · 1-click</span>
      <h2>{more > 1 ? `Want ${more} more creators like ${first || 'them'} to apply?` : `Want more creators like ${first || 'them'} to apply?`}</h2>
      <p className="sub">Your note is written. Turn it into an open campaign: creators in this niche request your product and you choose who gets it.</p>
      <blockquote>"{result.note}"</blockquote>
      <form onSubmit={submit}>
        <div className="row">
          <label>What are you sending?<input value={product} onChange={(e) => setProduct(e.target.value)} placeholder="e.g. Glow serum" /></label>
          <label className="val">Value ($)<input value={value} onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" placeholder="40" /></label>
        </div>
        {error ? <Err role="alert">{error}</Err> : null}
        <Primary type="submit" disabled={busy}>{busy ? 'Creating…' : 'Turn into an open campaign (free) →'}</Primary>
      </form>
      <button type="button" className="skip" onClick={() => {
        if (result.status === 'sent') window.location.assign('/brand/workspace');
        else setSkipped(true);
      }}>
        {result.status === 'sent' ? 'No thanks, take me to my workspace' : 'No thanks'}
      </button>
    </UpsellCard>
  );
}

export default function BrandOffer({ username }) {
  const handle = String(username || '').replace(/^@/, '');
  const kit = useCreator(handle);
  const first = firstName(kit, handle);
  const { setUser } = useContext(UserContext) || {};
  const [type, setType] = useState('paid');
  const [note, setNote] = useState('');
  const [edited, setEdited] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [campaignDone, setCampaignDone] = useState(false);
  const domain = useMemo(() => brandDomain(email), [email]);
  const googleEnabled = Boolean(firebaseConfigured && auth);

  useEffect(() => { if (!edited) setNote(defaultNote(first, type)); }, [first, type, edited]);
  const offer = useMemo(() => offers(kit), [kit]);
  // A creator who only takes product sends starts on that option.
  useEffect(() => { if (kit && !offer.paid && offer.gifted) setType('gifted'); }, [kit, offer]);

  const send = useCallback(async (extra) => {
    setError('');
    const payload = { creator: handle, collab_type: type, note: note.trim(), ...extra };
    const { data } = await api.post('/api/brand-workspace/creator-request', payload);
    if (data.user_role === 'brand' && setUser) persistLoggedInUser(setUser, data);
    setResult({ ...data, note: payload.note });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [handle, note, type, setUser]);

  // Google on phones redirects away: the draft comes back from sessionStorage.
  useEffect(() => {
    if (!googleEnabled || !googleRedirectPending()) return undefined;
    let cancelled = false;
    (async () => {
      setBusy('google');
      try {
        const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || '{}');
        if (draft.type) setType(draft.type);
        if (draft.note) { setNote(draft.note); setEdited(true); }
        const googleUser = await consumeGoogleRedirectResult(auth, () => cancelled);
        if (!cancelled && googleUser) {
          const idToken = await workIdToken(googleUser);
          const { data } = await api.post('/api/brand-workspace/creator-request', {
            creator: handle, collab_type: draft.type || 'paid', note: draft.note || '', idToken,
          });
          if (setUser) persistLoggedInUser(setUser, data);
          setResult({ ...data, note: draft.note || '' });
        }
      } catch (err) {
        if (!cancelled) setError(err?.response ? errorText(err) : googleSignInErrorMessage(err));
      } finally {
        if (!cancelled) setBusy('');
      }
    })();
    return () => { cancelled = true; };
  }, [googleEnabled, handle, setUser]);

  const submit = async (e) => {
    e.preventDefault();
    if (!brandDomain(email)) {
      setError("Use your brand's work email (like you@yourbrand.com).");
      return;
    }
    setBusy('email');
    try { await send({ email: email.trim() }); } catch (err) { setError(errorText(err)); } finally { setBusy(''); }
  };

  const google = async () => {
    setError('');
    const inApp = inAppBrowserName();
    if (inApp) { setError(inAppGoogleMessage(inApp)); return; }
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ type, note: note.trim() })); } catch { /* blocked */ }
    setBusy('google');
    let redirected = false;
    try {
      const res = await startGoogleSignIn(auth);
      redirected = res.redirected;
      if (!redirected && res.user) await send({ idToken: await workIdToken(res.user) });
    } catch (err) {
      setError(err?.response ? errorText(err) : googleSignInErrorMessage(err));
    } finally {
      if (!redirected) setBusy('');
    }
  };

  const who = first || `@${handle}`;
  return (
    <Page>
      <Top>
        <a className="logo" href="https://newcollab.co">newcollab</a>
        <a className="login" href="/login?returnTo=%2Fbrand%2Fworkspace">Have an account? <b>Log in</b></a>
      </Top>
      <Main>
        {result ? (
          <Sent result={result} first={first} username={handle} upsell={campaignDone} onUpsell={() => setCampaignDone(true)} />
        ) : (
          <>
            <Card>
              <CreatorCard kit={kit} username={handle} />
              <h1>{offer.paid ? 'Send a UGC brief' : 'Send your product'} to @{handle}</h1>
              <p className="sub center">{who} gets your request straight away. No back-and-forth to start.</p>
              {offer.paid && offer.gifted && (
                <Toggle role="radiogroup" aria-label="Collab type">
                {offer.paid && <button type="button" role="radio" aria-checked={type === 'paid'} onClick={() => setType('paid')}>💰 Paid UGC</button>}
                {offer.gifted && <button type="button" role="radio" aria-checked={type === 'gifted'} onClick={() => setType('gifted')}>🎁 Send product</button>}
              </Toggle>
              )}
              <form onSubmit={submit}>
                <label className="lbl" htmlFor="offer-note">Quick note to {who}<span>Editable</span></label>
                <textarea id="offer-note" rows={3} value={note} onChange={(e) => { setNote(e.target.value); setEdited(true); }} />
                <label className="lbl" htmlFor="offer-email">Your work email</label>
                <div className="email">
                  <Mail size={16} aria-hidden="true" />
                  <input id="offer-email" type="email" autoComplete="email" placeholder="you@yourbrand.com" value={email}
                    onChange={(e) => setEmail(e.target.value)} />
                </div>
                {domain ? <Detected><CheckCircle2 size={14} aria-hidden="true" />Brand detected: {domain}</Detected> : null}
                {error ? <Err role="alert">{error}</Err> : null}
                <Primary type="submit" disabled={Boolean(busy)}>
                  {busy === 'email' ? <><Loader2 size={16} className="spin" /> Sending…</> : `Send request to ${who} →`}
                </Primary>
              </form>
              {googleEnabled ? (
                <>
                  <Or><span>or</span></Or>
                  <GoogleBtn type="button" onClick={google} disabled={Boolean(busy)}>
                    {busy === 'google' ? 'Connecting…' : 'Continue with Google'}
                  </GoogleBtn>
                  <GoogleHint>Work Google accounts only (you@yourbrand.com)</GoogleHint>
                </>
              ) : null}
              <Trust><b>✓ Free to contact creators</b> · No credit card · We email you when they reply</Trust>
            </Card>
            <Escape>
              Want to reach many creators at once? <a href="/for-brands?ref=offer_escape">Start a free campaign →</a>
            </Escape>
          </>
        )}
      </Main>
    </Page>
  );
}

// ---------------------------------------------------------------------------
const ink = '#111827';
const muted = '#6b7280';
const line = '#e5e7eb';

const Page = styled.div`min-height: 100vh; background: #fafafa; color: ${ink}; font-family: Inter, system-ui, -apple-system, sans-serif;`;
const Top = styled.header`
  max-width: 1024px; margin: 0 auto; padding: 20px; display: flex; justify-content: space-between; align-items: center;
  .logo { font-weight: 800; font-size: 20px; color: ${ink}; text-decoration: none; letter-spacing: -0.02em; }
  .login { font-size: 14px; color: ${muted}; text-decoration: none; } .login b { color: ${ink}; }
`;
const Main = styled.main`max-width: 520px; margin: 0 auto; padding: 0 16px 64px; display: flex; flex-direction: column; gap: 18px;`;
const Card = styled.section`
  background: #fff; border: 1px solid ${line}; border-radius: 24px; padding: 24px;
  box-shadow: 0 1px 3px rgba(17,24,39,.04), 0 8px 24px -6px rgba(17,24,39,.06);
  h1 { margin: 20px 0 6px; font-size: 25px; line-height: 1.2; letter-spacing: -0.02em; text-align: center; }
  h2 { margin: 10px 0 6px; font-size: 20px; line-height: 1.25; }
  .sub { margin: 0; color: ${muted}; font-size: 14px; line-height: 1.5; }
  .center { text-align: center; }
  &.center { text-align: center; }
  .tick { width: 48px; height: 48px; border-radius: 50%; background: #ecfdf5; border: 1px solid #a7f3d0; color: #059669;
    display: inline-flex; align-items: center; justify-content: center; }
  .pill { display: inline-block; font-size: 12px; font-weight: 700; color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 4px 10px; border-radius: 999px; }
  form { display: flex; flex-direction: column; gap: 8px; margin-top: 18px; }
  .lbl { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; margin-top: 6px; }
  .lbl span { font-weight: 400; color: ${muted}; font-size: 12px; }
  textarea { font: inherit; font-size: 14px; line-height: 1.5; border: 1px solid ${line}; background: #fafafa; border-radius: 16px; padding: 12px 14px; resize: vertical; color: ${ink}; }
  textarea:focus, input:focus { outline: none; border-color: ${ink}; background: #fff; }
  .email { position: relative; }
  .email svg { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: ${muted}; }
  .email input { width: 100%; box-sizing: border-box; min-height: 48px; border: 1px solid ${line}; background: #fafafa; border-radius: 999px; padding: 0 16px 0 40px; font: inherit; font-size: 14px; }
`;
export const Who = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 12px; border: 1px solid ${line}; border-radius: 16px; background: #fafafa;
  .me { display: flex; align-items: center; gap: 12px; min-width: 0; }
  img, .ph { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; flex: none; }
  .ph { background: ${ink}; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; }
  .txt { display: flex; flex-direction: column; min-width: 0; }
  .txt b { font-size: 14px; } .txt span { font-size: 12px; color: ${muted}; }
  .open { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; color: #047857;
    background: #ecfdf5; border: 1px solid #a7f3d0; padding: 4px 10px; border-radius: 999px; }
  .open i { width: 6px; height: 6px; border-radius: 50%; background: #10b981; }
`;
const Toggle = styled.div`
  display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; margin-top: 18px; border: 1px solid ${line}; background: #fafafa; border-radius: 999px;
  button { min-height: 40px; border: 0; border-radius: 999px; background: transparent; font: inherit; font-size: 13px; font-weight: 600; color: ${muted}; cursor: pointer; }
  button[aria-checked='true'] { background: #fff; color: ${ink}; box-shadow: 0 1px 3px rgba(0,0,0,.1); border: 1px solid ${line}; }
`;
const Detected = styled.span`
  align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: #047857;
  background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 999px; padding: 4px 10px;
`;
const Err = styled.p`margin: 4px 0 0; color: #b42318; font-size: 13px;`;
const Primary = styled.button`
  margin-top: 10px; min-height: 52px; border-radius: 999px; border: 0; background: ${ink}; color: #fff; font: inherit; font-size: 15px; font-weight: 700; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  &:disabled { opacity: .6; cursor: default; }
  .spin { animation: spin 1s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }
`;
const Or = styled.div`
  display: flex; align-items: center; gap: 10px; margin: 16px 0; color: ${muted}; font-size: 12px;
  &::before, &::after { content: ''; flex: 1; height: 1px; background: ${line}; }
`;
const GoogleHint = styled.p`margin: 6px 0 0; text-align: center; font-size: 12px; color: #9ca3af;`;
const GoogleBtn = styled.button`
  width: 100%; min-height: 48px; border-radius: 999px; border: 1px solid ${line}; background: #fff; font: inherit; font-size: 14px; font-weight: 600; color: ${ink}; cursor: pointer;
`;
const Trust = styled.p`
  margin: 18px 0 0; padding-top: 14px; border-top: 1px solid ${line}; text-align: center; font-size: 12px; color: ${muted};
  b { color: #047857; }
`;
const Escape = styled.p`
  margin: 0; text-align: center; font-size: 13px; color: ${muted};
  a { color: ${ink}; font-weight: 600; }
`;
const UpsellCard = styled(Card)`
  border: 1.5px solid #a7f3d0;
  blockquote { margin: 14px 0 0; padding: 12px 14px; background: #fafafa; border: 1px solid ${line}; border-radius: 14px; font-size: 13px; color: ${muted}; font-style: italic; }
  .row { display: grid; grid-template-columns: 1fr 110px; gap: 8px; }
  .row label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; }
  .row label { min-width: 0; }
  .row input { width: 100%; min-width: 0; box-sizing: border-box; min-height: 44px; border: 1px solid ${line}; background: #fafafa; border-radius: 12px; padding: 0 12px; font: inherit; font-size: 14px; }
  .skip { display: block; margin: 12px auto 0; border: 0; background: none; font: inherit; font-size: 13px; color: ${muted}; cursor: pointer; }
`;
