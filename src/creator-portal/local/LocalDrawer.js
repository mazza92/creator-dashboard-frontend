// "Spots near you" (Dec 2026): a side drawer over Matches. Find (map + list of real spots near the creator), Save
// (tick the ones they like), Send (a short review-video pitch per spot, written for the offer they make). Sends go
// through the same Gmail / Newcollab send as brand pitches, so replies land in the Tracker.
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { ArrowLeft, Check, Copy, ExternalLink, Lock, Mail, MapPin, Search, X } from 'lucide-react';
import api from '../../config/api';
import { creatorTokens as t } from '../../theme/creatorTokens';
import { startProCheckout } from '../../utils/startProCheckout';
import { SpotThumb } from './SpotThumb';

const LocalMap = React.lazy(() => import('./LocalMap'));
const MAX_PICK = 5;

export const OFFER_LABELS = {
  both: 'Visit first, then paid ads',
  invite: 'Visit, no fee',
  paid: 'Paid videos',
};

function igUrl(v) {
  const s = String(v || '');
  if (!s) return '';
  return s.startsWith('http') ? s : `https://instagram.com/${s.replace(/^@/, '')}`;
}

export default function LocalDrawer({ city, onClose, onSent, onSetCity }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('');
  const [point, setPoint] = useState(null);
  const [moved, setMoved] = useState(null);
  const [picked, setPicked] = useState([]);
  const [step, setStep] = useState('find');
  const [q, setQ] = useState('');
  const [sugs, setSugs] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { category: category || undefined, lat: point?.lat, lng: point?.lng };
      const { data: d } = await api.get('/api/local/spots', { params, timeout: 30000 });
      setData(d);
    } catch (_) {
      setError('Spots did not load. Try again.');
    } finally {
      setLoading(false);
    }
  }, [category, point]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setSugs([]); return undefined; }
    let live = true;
    const id = setTimeout(() => {
      api.get('/api/local/cities', { params: { q: term } })
        .then(({ data: d }) => { if (live) setSugs(Array.isArray(d?.cities) ? d.cities : []); })
        .catch(() => {});
    }, 200);
    return () => { live = false; clearTimeout(id); };
  }, [q]);

  const spots = data?.spots || [];
  const selected = useMemo(() => new Set(picked.map((s) => s.id)), [picked]);
  const toggle = useCallback((s) => {
    setPicked((prev) => (prev.some((p) => p.id === s.id) ? prev.filter((p) => p.id !== s.id)
      : prev.length >= MAX_PICK ? prev : [...prev, s]));
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const freeLine = data ? (data.pro ? 'Unlimited local pitches with Pro' : `${data.free_left} free local pitches left`) : '';

  return (
    <Scrim role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <Panel role="dialog" aria-modal="true" aria-labelledby="local-drawer-title">
        {step === 'find' ? (
          <>
            <Head>
              <div>
                <h2 id="local-drawer-title">Spots near you</h2>
                <p>{data?.city || city ? `Around ${(data?.city || city).split(',')[0]}` : 'Find'} · {freeLine}</p>
              </div>
              <button type="button" className="x" aria-label="Close" onClick={onClose}><X size={18} /></button>
            </Head>
            <Tools>
              <label className="search">
                <Search size={16} aria-hidden="true" />
                <input aria-label="Search another area" placeholder="Search another area" value={q}
                  onChange={(e) => setQ(e.target.value)} />
              </label>
              {sugs.length ? (
                <Sugs>
                  {sugs.slice(0, 4).map((s) => (
                    <button key={`${s.city}-${s.metro}`} type="button"
                      onClick={() => { setPoint({ lat: s.lat, lng: s.lng }); setQ(''); setSugs([]); setMoved(null); }}>
                      <MapPin size={14} aria-hidden="true" /> <b>{s.city}</b>{s.area && s.area !== s.city ? `, ${s.area}` : ''}
                      <em>{s.spots} spots</em>
                    </button>
                  ))}
                </Sugs>
              ) : null}
              <Chips role="toolbar" aria-label="Kind of spot">
                <button type="button" aria-pressed={!category} onClick={() => setCategory('')}>All</button>
                {(data?.categories || []).map((c) => (
                  <button key={c.key} type="button" aria-pressed={category === c.key} onClick={() => setCategory(c.key)}>
                    {c.label}{data?.counts?.[c.key] ? ` · ${data.counts[c.key]}` : ''}
                  </button>
                ))}
              </Chips>
            </Tools>
            <MapBox>
              {data?.center ? (
                <Suspense fallback={null}>
                  <LocalMap spots={spots} center={data.center} selected={selected} onPick={toggle} onMoved={setMoved} />
                </Suspense>
              ) : null}
              {moved ? (
                <button type="button" className="here" onClick={() => { setPoint(moved); setMoved(null); }}>Search this area</button>
              ) : null}
            </MapBox>
            <List aria-busy={loading}>
              {error ? <Note>{error} <button type="button" onClick={load}>Retry</button></Note> : null}
              {!loading && !error && !data?.center ? (
                <Note>Set your city to see spots near you. <button type="button" onClick={onSetCity}>Set my city</button></Note>
              ) : null}
              {!loading && !error && data?.center && !spots.length ? <Note>No spots here yet. Try another area or kind.</Note> : null}
              {spots.map((s) => (
                <SpotRow key={s.id} $on={selected.has(s.id)}>
                  <SpotThumb spot={s} />
                  <span className="txt">
                    <b>{s.name}</b>
                    <span>{[s.subtype || s.category_label, s.distance_mi != null ? `${s.distance_mi} mi` : ''].filter(Boolean).join(' · ')}</span>
                    {s.reachable ? <em className="ok">Email found · {s.email_hint}</em>
                      : <em>No email · Instagram DM</em>}
                  </span>
                  <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s)}
                    aria-label={`Select ${s.name}`} disabled={!selected.has(s.id) && picked.length >= MAX_PICK} />
                </SpotRow>
              ))}
            </List>
            <Foot>
              <span>{picked.length ? `${picked.length} selected` : `Pick up to ${MAX_PICK} spots`}</span>
              <button type="button" className="go" disabled={!picked.length} onClick={() => setStep('pitch')}>
                {picked.length ? `Pitch ${picked.length} spot${picked.length > 1 ? 's' : ''}` : 'Pitch spots'}
              </button>
            </Foot>
          </>
        ) : (
          <PitchStep spots={picked} onBack={() => setStep('find')} onClose={onClose} onSent={onSent} />
        )}
      </Panel>
    </Scrim>
  );
}

/** One spot at a time: the offer, the pitch, Send (or Open email / Copy DM), then the next spot. */
export function PitchStep({ spots, onBack, onClose, onSent }) {
  const [i, setI] = useState(0);
  const [drafts, setDrafts] = useState({});
  const [paywall, setPaywall] = useState(false);
  const spot = spots[i];
  const d = drafts[spot?.id] || {};

  const draft = useCallback(async (s, offer) => {
    setDrafts((prev) => ({ ...prev, [s.id]: { ...(prev[s.id] || {}), loading: true, error: '' } }));
    try {
      const { data } = await api.post('/api/local/pitch/draft', { spot_id: s.id, offer }, { timeout: 30000 });
      setDrafts((prev) => ({ ...prev, [s.id]: { pitch: data.pitch, offer: data.offer, gmail: data.gmail_connected,
        subject: data.pitch.subject, body: data.pitch.body, status: '', locked: Boolean(data.verification_locked),
        lockMessage: data.message || '' } }));
    } catch (err) {
      if (err?.response?.status === 402) setPaywall(true);
      setDrafts((prev) => ({ ...prev, [s.id]: { error: err?.response?.data?.error || 'Could not write this pitch.' } }));
    }
  }, []);

  useEffect(() => { if (spot && !drafts[spot.id]) draft(spot); }, [spot, drafts, draft]);

  const set = (patch) => setDrafts((prev) => ({ ...prev, [spot.id]: { ...prev[spot.id], ...patch } }));

  const send = async () => {
    set({ status: 'sending' });
    try {
      const { data } = await api.post('/api/polly/pitch/send', { brand_id: d.pitch.brand_id, subject: d.subject, body: d.body },
        { timeout: 60000 });
      const r = (data?.results || [])[0] || {};
      set({ status: r.status === 'sent' ? 'sent' : 'failed' });
      if (r.status === 'sent' && onSent) onSent();
    } catch (err) {
      const code = err?.response?.data?.error;
      set({ status: code === 'gmail_not_connected' ? 'no_gmail' : 'failed' });
    }
  };

  const openEmail = () => {
    const href = `mailto:${d.pitch.email}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`;
    api.post('/api/polly/pitch/handoff', { method: 'open_email', brand_id: d.pitch.brand_id, brand_name: spot.name }).catch(() => {});
    window.location.href = href;
    set({ status: 'opened' });
  };

  const copyDm = async () => {
    try { await navigator.clipboard.writeText(d.pitch.dm); set({ status: 'copied' }); } catch (_) { /* ignore */ }
  };

  if (paywall) {
    return (
      <PayBox>
        <Head>
          <button type="button" className="x" aria-label="Back" onClick={onBack}><ArrowLeft size={18} /></button>
          <button type="button" className="x" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </Head>
        <div className="in">
          <span className="kick">Pro</span>
          <h2 id="local-drawer-title">Keep the local wins coming</h2>
          <p>You've used your 3 free local pitches. Pro unlocks every spot on the map.</p>
          <ul>
            <li><Check size={16} aria-hidden="true" /> Unlimited local pitches, any area on the map</li>
            <li><Check size={16} aria-hidden="true" /> Follow-ups and next steps tracked for you</li>
            <li><Check size={16} aria-hidden="true" /> Brand pitches every day, on autopilot</li>
          </ul>
          <button type="button" className="go" onClick={() => startProCheckout('local_pitch')}>Unlock local pitching · $19/mo</button>
          <button type="button" className="later" onClick={onClose}>Not now</button>
        </div>
      </PayBox>
    );
  }

  const offer = d.offer;
  const choices = offer ? ['both', 'invite', 'paid'].filter((k) => (k === 'paid' ? offer.can_paid
    : k === 'invite' ? offer.can_invite : offer.can_paid && offer.can_invite)) : [];

  return (
    <>
      <Head>
        <button type="button" className="x" aria-label="Back to the map" onClick={onBack}><ArrowLeft size={18} /></button>
        <div className="mid">
          <h2 id="local-drawer-title">Pitch {spots.length > 1 ? `${i + 1} of ${spots.length}` : spot.name}</h2>
        </div>
        <button type="button" className="x" aria-label="Close" onClick={onClose}><X size={18} /></button>
      </Head>
      <Pitch>
        <div className="who">
          <SpotThumb spot={spot} size={48} />
          <span><b>{spot.name}</b><small>{[spot.subtype || spot.category_label, spot.distance_mi != null ? `${spot.distance_mi} mi` : ''].filter(Boolean).join(' · ')}</small></span>
        </div>
        {d.error ? <Note role="alert">{d.error}</Note> : null}
        {d.loading || (!d.pitch && !d.error) ? <Note>Writing your pitch…</Note> : null}
        {d.pitch ? (
          <>
            {choices.length > 1 ? (
              <fieldset className="offer">
                <legend>What you offer</legend>
                {choices.map((k) => (
                  <label key={k} className={offer.kind === k ? 'on' : ''}>
                    <input type="radio" name="offer" checked={offer.kind === k} onChange={() => draft(spot, k)} />
                    {k === 'paid' || k === 'both' ? `${OFFER_LABELS[k]} · from $${offer.rate}` : OFFER_LABELS[k]}
                  </label>
                ))}
              </fieldset>
            ) : null}
            {d.locked ? (
              <div className="mail">
                <label>Subject<input value={d.subject} onChange={(e) => set({ subject: e.target.value })} /></label>
                <label>Your pitch<textarea rows={10} value={d.body} onChange={(e) => set({ body: e.target.value })} /></label>
              </div>
            ) : d.pitch.email ? (
              <div className="mail">
                <label>Subject<input value={d.subject} onChange={(e) => set({ subject: e.target.value })} /></label>
                <label>Your pitch<textarea rows={10} value={d.body} onChange={(e) => set({ body: e.target.value })} /></label>
                <small>To {d.pitch.email} · one follow-up on day 4 if they don't answer. Gifted visits: tag your posts #gifted or #ad.</small>
              </div>
            ) : (
              <div className="mail">
                <label>Instagram DM<textarea rows={4} readOnly value={d.pitch.dm} /></label>
                <small>No email for this spot. Send this as a DM from your account.</small>
              </div>
            )}
            {d.locked ? (
              // Still being verified: same rule as brands, they read the pitch but can't send it yet.
              <div className="acts">
                <Note role="note"><Lock size={14} aria-hidden="true" /> {d.lockMessage || 'Sending unlocks once your profile is verified.'}</Note>
                <button type="button" className="go" onClick={() => startProCheckout('local_verify')}>Skip the wait · $19/mo</button>
              </div>
            ) : (
            <div className="acts">
              {d.pitch.email ? (
                d.status === 'sent' ? <span className="done"><Check size={16} aria-hidden="true" /> Sent. It's in your Tracker.</span> : (
                  <>
                    {d.status === 'no_gmail' || d.status === 'failed' ? null : (
                      <button type="button" className="go" disabled={d.status === 'sending'} onClick={send}>
                        {d.status === 'sending' ? 'Sending…' : 'Send pitch'}
                      </button>
                    )}
                    <button type="button" className="sec" onClick={openEmail}><Mail size={16} aria-hidden="true" /> Open in email</button>
                  </>
                )
              ) : (
                <>
                  <button type="button" className="go" onClick={copyDm}><Copy size={16} aria-hidden="true" /> {d.status === 'copied' ? 'Copied' : 'Copy DM'}</button>
                  {spot.instagram ? (
                    <a className="sec" href={igUrl(spot.instagram)} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /> Open Instagram</a>
                  ) : null}
                </>
              )}
            </div>
            )}
            {d.status === 'no_gmail' ? <Note>Connect Gmail in Polly to send from here, or use Open in email.</Note> : null}
            {d.status === 'failed' ? <Note>That didn't send. Use Open in email instead.</Note> : null}
          </>
        ) : null}
      </Pitch>
      <Foot>
        <span>{spots.length > 1 ? `Spot ${i + 1} of ${spots.length}` : ''}</span>
        {i < spots.length - 1 ? (
          <button type="button" className="go" onClick={() => setI(i + 1)}>Next spot</button>
        ) : (
          <button type="button" className="go" onClick={onClose}>Done</button>
        )}
      </Foot>
    </>
  );
}

const Scrim = styled.div`
  position: fixed; inset: 0; z-index: 1100; background: rgba(18, 20, 26, 0.38); display: flex; justify-content: flex-end;
`;
const Panel = styled.aside`
  width: 560px; max-width: 100%; height: 100%; background: #fff; display: flex; flex-direction: column;
  box-shadow: -12px 0 40px rgba(0, 0, 0, 0.16); font-family: ${t.fontSans}; color: ${t.ink};
  @media (max-width: 600px) { width: 100%; }
`;
const Head = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 16px 18px 10px;
  h2 { margin: 0; font-size: 20px; letter-spacing: -0.01em; }
  p { margin: 2px 0 0; font-size: 12.5px; color: ${t.muted}; }
  .mid { flex: 1; min-width: 0; }
  .x {
    width: 40px; height: 40px; flex: none; border-radius: 50%; border: 0; background: #f4f3ef; color: ${t.ink};
    display: grid; place-items: center; cursor: pointer;
  }
`;
const Tools = styled.div`
  padding: 0 18px 10px; display: flex; flex-direction: column; gap: 10px; position: relative;
  .search {
    display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 14px; border-radius: 12px;
    background: #f6f5f2; color: ${t.muted};
  }
  .search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 16px; color: ${t.ink}; }
`;
const Sugs = styled.div`
  position: absolute; left: 18px; right: 18px; top: 48px; z-index: 5; background: #fff; border: 1px solid ${t.line};
  border-radius: 12px; overflow: hidden; box-shadow: 0 10px 24px rgba(0, 0, 0, 0.12);
  button {
    width: 100%; min-height: 44px; display: flex; align-items: center; gap: 6px; padding: 8px 14px; border: 0;
    border-top: 1px solid #f0efea; background: #fff; font: inherit; font-size: 14px; cursor: pointer; text-align: left;
  }
  em { margin-left: auto; font-style: normal; color: ${t.accentDeep}; font-weight: 600; }
`;
const Chips = styled.div`
  display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px;
  button {
    flex: none; min-height: 36px; padding: 0 12px; border-radius: 999px; border: 1px solid ${t.line}; background: #fff;
    font: inherit; font-size: 12.5px; cursor: pointer; color: ${t.ink}; white-space: nowrap;
  }
  button[aria-pressed='true'] { background: ${t.ink}; border-color: ${t.ink}; color: #fff; font-weight: 700; }
`;
const MapBox = styled.div`
  position: relative; height: 220px; flex: none; background: #e9efe6;
  background-image: linear-gradient(#fff 3px, transparent 3px), linear-gradient(90deg, #fff 3px, transparent 3px);
  background-size: 48px 48px;
  .here {
    position: absolute; left: 50%; top: 10px; transform: translateX(-50%); z-index: 2; min-height: 36px; padding: 0 14px;
    border-radius: 999px; border: 0; background: ${t.ink}; color: #fff; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
  }
  @media (max-width: 600px) { height: 180px; }
`;
const List = styled.div`
  flex: 1; overflow-y: auto; padding: 4px 18px;
`;
const SpotRow = styled.label`
  display: flex; align-items: center; gap: 12px; padding: 11px 0; border-bottom: 1px solid #f0efea; cursor: pointer;
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  b { font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .txt > span { font-size: 12px; color: ${t.muted}; }
  em { font-style: normal; font-size: 11.5px; font-weight: 600; color: #6b7280; }
  em.ok { color: ${t.accentDeep}; }
  input { width: 22px; height: 22px; accent-color: ${t.ink}; flex: none; }
`;
const Note = styled.p`
  margin: 12px 0; font-size: 13.5px; color: ${t.muted};
  button { border: 0; background: none; color: ${t.ink}; font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
`;
const Foot = styled.div`
  display: flex; align-items: center; gap: 10px; padding: 12px 18px 18px; border-top: 1px solid #f0efea;
  span { flex: 1; font-size: 12.5px; color: ${t.muted}; }
  .go {
    min-height: 48px; padding: 0 22px; border-radius: 14px; border: 0; background: ${t.ink}; color: #fff;
    font: inherit; font-size: 14px; font-weight: 700; cursor: pointer;
  }
  .go:disabled { opacity: 0.45; cursor: default; }
`;
const Pitch = styled.div`
  flex: 1; overflow-y: auto; padding: 4px 18px 12px; display: flex; flex-direction: column; gap: 14px;
  .who { display: flex; align-items: center; gap: 12px; }
  .who span { display: flex; flex-direction: column; } .who small { font-size: 12px; color: ${t.muted}; }
  .offer { border: 0; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
  .offer legend { font-size: 13px; font-weight: 700; margin-bottom: 8px; padding: 0; }
  .offer label {
    display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 12px; border-radius: 999px;
    border: 1px solid ${t.line}; font-size: 13px; cursor: pointer;
  }
  .offer label.on { border: 2px solid ${t.ink}; font-weight: 700; }
  .offer input { accent-color: ${t.ink}; }
  .mail { display: flex; flex-direction: column; gap: 10px; }
  .mail label { display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; font-weight: 600; color: ${t.muted}; }
  .mail input, .mail textarea {
    font: inherit; font-size: 16px; line-height: 1.5; color: ${t.ink}; border: 1px solid ${t.line}; border-radius: 12px;
    padding: 10px 12px; background: #fbfbf9; resize: vertical; box-sizing: border-box; width: 100%;
  }
  .mail small { font-size: 12px; color: ${t.muted}; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; }
  .acts .go, .acts .sec {
    flex: 1 1 160px; min-height: 48px; border-radius: 14px; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px; text-decoration: none;
  }
  .acts .go { border: 0; background: ${t.pro}; color: #fff; }
  .acts .sec { border: 1px solid ${t.line}; background: #fff; color: ${t.ink}; }
  .done { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; color: ${t.accentDeep}; }
`;
const PayBox = styled.div`
  display: flex; flex-direction: column; flex: 1;
  .in { padding: 8px 24px 24px; display: flex; flex-direction: column; gap: 12px; }
  .kick { font-size: 11px; font-weight: 800; letter-spacing: 0.08em; color: ${t.accentDeep}; text-transform: uppercase; }
  h2 { margin: 0; font-size: 24px; letter-spacing: -0.02em; }
  p { margin: 0; color: ${t.muted}; font-size: 14.5px; line-height: 1.5; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  li { display: flex; gap: 8px; align-items: center; font-size: 14px; } li svg { color: ${t.accent}; }
  .go { min-height: 52px; border-radius: 16px; border: 0; background: ${t.pro}; color: #fff; font: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
  .later { min-height: 44px; border: 0; background: none; color: ${t.muted}; font: inherit; font-weight: 600; cursor: pointer; }
`;
