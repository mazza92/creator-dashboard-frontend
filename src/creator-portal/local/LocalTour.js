// New feature tour for local pitching (Dec 2026): shown once to every creator on the Matches home. Step 1 says what
// it is, step 2 asks where they create (country + city, with suggestions from the spots we have), step 3 shows the
// real spots we found near them, or a "notify me" when their city isn't covered yet.
import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { MapPin, X } from 'lucide-react';
import api from '../../config/api';
import { creatorTokens as t } from '../../theme/creatorTokens';
import { SpotThumb } from './SpotThumb';

export const COUNTRIES = [
  ['US', 'United States'], ['GB', 'United Kingdom'], ['CA', 'Canada'], ['AU', 'Australia'], ['IE', 'Ireland'],
  ['NZ', 'New Zealand'], ['FR', 'France'], ['DE', 'Germany'], ['ES', 'Spain'], ['IT', 'Italy'], ['OTHER', 'Other'],
];

const LABELS = { spa: 'Spas', salon: 'Salons', restaurant: 'Restaurants', cafe: 'Cafés', fitness: 'Studios & gyms',
  boutique: 'Boutiques' };

export default function LocalTour({ summary, startStep = 1, onClose, onOpenSpots }) {
  const [step, setStep] = useState(startStep);
  const [country, setCountry] = useState(summary?.country || 'US');
  const [city, setCity] = useState(summary?.city || summary?.city_hint || '');
  const [sugs, setSugs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState(null);
  const dialog = useRef(null);

  useEffect(() => { dialog.current?.focus(); }, [step]);

  useEffect(() => {
    if (step !== 2) return undefined;
    const q = city.split(',')[0].trim();
    if (q.length < 2) { setSugs([]); return undefined; }
    let live = true;
    const id = setTimeout(() => {
      api.get('/api/local/cities', { params: { q, country: country === 'OTHER' ? '' : country } })
        .then(({ data }) => { if (live) setSugs(Array.isArray(data?.cities) ? data.cities : []); })
        .catch(() => {});
    }, 200);
    return () => { live = false; clearTimeout(id); };
  }, [city, country, step]);

  const finish = (notify) => {
    api.post('/api/local/tour/seen', notify ? { notify: true } : {}).catch(() => {});
    onClose(found);
  };

  const save = async (e) => {
    e?.preventDefault();
    if (!city.trim()) { setError('Add your city.'); return; }
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/api/local/location', { country: country === 'OTHER' ? '' : country, city: city.trim() });
      setFound(data);
      setStep(3);
    } catch (err) {
      setError(err?.response?.data?.error || 'That did not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const enough = found && found.reachable >= (found.min_to_promise || 3);
  const place = (found?.city || city).split(',')[0];

  return (
    <Overlay role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) finish(); }}>
      <Dialog role="dialog" aria-modal="true" aria-labelledby="local-tour-title" tabIndex={-1} ref={dialog}>
        <Hero>
          {step === 3 && found?.preview?.length ? (
            <Photos>
              {found.preview.slice(0, 3).map((s) => <SpotThumb key={s.id} spot={s} big />)}
            </Photos>
          ) : <MapArt aria-hidden="true"><i /><i /><i /><i /></MapArt>}
          <span className="badge">New feature</span>
          <button type="button" className="close" aria-label="Close" onClick={() => finish()}><X size={18} /></button>
          <Dots aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} className={n === step ? 'on' : n < step ? 'done' : ''} />)}</Dots>
        </Hero>

        {step === 1 ? (
          <Body>
            <h2 id="local-tour-title">Pitch local spots near you</h2>
            <p>Spas, restaurants, salons and studios around you need fresh videos for their socials and ads. They're often the easiest yes for creators your size.</p>
            <Steps>
              <li><b>1 · Find</b><span>Spots near you, on a map</span></li>
              <li><b>2 · Save</b><span>Pick the ones you love</span></li>
              <li><b>3 · Send</b><span>Short pitches, written for you</span></li>
            </Steps>
            <Row>
              <Primary type="button" onClick={() => setStep(2)}>Set my city</Primary>
              <Ghost type="button" onClick={() => finish()}>Maybe later</Ghost>
            </Row>
          </Body>
        ) : null}

        {step === 2 ? (
          <Body as="form" onSubmit={save}>
            <h2 id="local-tour-title">Where do you create?</h2>
            <p>We use it only to find spots near you. You can change it anytime.</p>
            <Fields>
              <label>Country
                <select value={country} onChange={(e) => setCountry(e.target.value)}>
                  {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </select>
              </label>
              <label>City or neighborhood
                <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Brooklyn" autoComplete="off" />
              </label>
            </Fields>
            {sugs.length ? (
              <Sugs aria-label="Suggestions">
                {sugs.slice(0, 4).map((s) => (
                  <button key={`${s.city}-${s.metro}`} type="button" onClick={() => setCity(s.area && s.area !== s.city ? `${s.city}, ${s.area}` : s.city)}>
                    <span><MapPin size={14} aria-hidden="true" /> <b>{s.city}</b>{s.area && s.area !== s.city ? `, ${s.area}` : ''}</span>
                    <em>{s.spots} spots</em>
                  </button>
                ))}
              </Sugs>
            ) : null}
            {error ? <Err role="alert">{error}</Err> : null}
            <Row>
              <Ghost type="button" className="back" onClick={() => setStep(1)}>Back</Ghost>
              <Primary type="submit" disabled={busy}>{busy ? 'Finding spots…' : 'Find spots near me'}</Primary>
            </Row>
          </Body>
        ) : null}

        {step === 3 && found ? (
          <Body>
            {enough ? (
              <>
                <h2 id="local-tour-title">{found.reachable} spots near {place} can hear from you</h2>
                <p>We found a way to reach each one. Your first 3 local pitches are free, on top of your brand picks.</p>
                <Counts>
                  {Object.entries(found.counts || {}).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => (
                    <li key={k}>{LABELS[k] || k} · {n}</li>
                  ))}
                </Counts>
                <Row>
                  <Primary type="button" className="go" onClick={() => { finish(); onOpenSpots(); }}>See spots near me</Primary>
                  <Ghost type="button" onClick={() => finish()}>Back to my matches</Ghost>
                </Row>
              </>
            ) : (
              <>
                <h2 id="local-tour-title">We're not in {place} yet</h2>
                <p>We're adding cities every week. We'll email you as soon as spots near you are ready.</p>
                <Row>
                  <Primary type="button" onClick={() => finish(true)}>Notify me</Primary>
                  <Ghost type="button" onClick={() => setStep(2)}>Change city</Ghost>
                </Row>
              </>
            )}
          </Body>
        ) : null}
      </Dialog>
    </Overlay>
  );
}

const Overlay = styled.div`
  position: fixed; inset: 0; z-index: 1200; background: rgba(18, 20, 26, 0.5);
  display: flex; align-items: center; justify-content: center; padding: 16px;
  @media (max-width: 600px) { align-items: flex-end; padding: 0; }
`;
const Dialog = styled.div`
  width: 100%; max-width: 560px; max-height: calc(100vh - 32px); overflow: auto; background: #fff; border-radius: 28px;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.3); font-family: ${t.fontSans}; color: ${t.ink}; outline: none;
  @media (max-width: 600px) { border-radius: 28px 28px 0 0; max-height: 92vh; }
`;
const Hero = styled.div`
  position: relative; height: 190px; overflow: hidden; background: #e9efe6;
  .badge {
    position: absolute; left: 18px; top: 16px; font-size: 11px; font-weight: 800; letter-spacing: 0.08em;
    text-transform: uppercase; background: ${t.ink}; color: #fff; border-radius: 999px; padding: 6px 11px;
  }
  .close {
    position: absolute; right: 12px; top: 12px; width: 40px; height: 40px; border-radius: 50%; border: 0;
    background: rgba(255, 255, 255, 0.92); display: grid; place-items: center; cursor: pointer; color: ${t.ink};
  }
  @media (max-width: 600px) { height: 150px; }
`;
const MapArt = styled.div`
  position: absolute; inset: 0;
  background-color: #e9efe6;
  background-image: linear-gradient(#fff 3px, transparent 3px), linear-gradient(90deg, #fff 3px, transparent 3px);
  background-size: 46px 46px;
  &::after { content: ''; position: absolute; right: -40px; top: 0; width: 170px; height: 100%; background: #d7e2f6; transform: skewX(-14deg); }
  i {
    position: absolute; width: 22px; height: 22px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg);
    background: ${t.accent}; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2); z-index: 1;
  }
  i::after { content: ''; position: absolute; inset: 7px; border-radius: 50%; background: #fff; }
  i:nth-child(1) { left: 14%; top: 30%; } i:nth-child(2) { left: 36%; top: 60%; }
  i:nth-child(3) { left: 58%; top: 26%; } i:nth-child(4) { left: 72%; top: 58%; background: ${t.hot}; }
`;
const Photos = styled.div`
  position: absolute; inset: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 3px;
`;
const Dots = styled.span`
  position: absolute; left: 18px; bottom: 14px; display: flex; gap: 6px; z-index: 2;
  i { width: 6px; height: 6px; border-radius: 6px; background: rgba(18, 20, 26, 0.25); }
  i.done { background: ${t.ink}; }
  i.on { width: 22px; background: ${t.ink}; }
`;
const Body = styled.div`
  padding: 24px 28px 26px; display: flex; flex-direction: column; gap: 14px;
  h2 { margin: 0; font-size: 26px; line-height: 1.15; letter-spacing: -0.025em; }
  p { margin: 0; font-size: 15px; line-height: 1.55; color: ${t.muted}; }
  @media (max-width: 600px) { padding: 20px 18px 24px; h2 { font-size: 22px; } }
`;
const Steps = styled.ul`
  list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px;
  li { background: #f6f5f2; border-radius: 16px; padding: 12px; display: flex; flex-direction: column; gap: 3px; }
  b { font-size: 13px; } span { font-size: 12.5px; line-height: 1.4; color: ${t.muted}; }
  @media (max-width: 420px) { grid-template-columns: 1fr; }
`;
const Row = styled.div`
  display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 4px;
`;
const Primary = styled.button`
  flex: 1 1 200px; min-height: 52px; border-radius: 16px; border: 0; background: ${t.ink}; color: #fff;
  font: inherit; font-size: 15px; font-weight: 700; cursor: pointer;
  &.go { background: ${t.pro}; }
  &:disabled { opacity: 0.6; cursor: default; }
`;
const Ghost = styled.button`
  min-height: 52px; padding: 0 16px; border-radius: 16px; border: 0; background: transparent; color: ${t.muted};
  font: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
  &.back { border: 1px solid ${t.line}; color: ${t.ink}; background: #fff; }
`;
const Fields = styled.div`
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;
  label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600; min-width: 0; }
  select, input {
    font: inherit; font-size: 15px; height: 50px; box-sizing: border-box; padding: 0 12px; width: 100%;
    border: 1px solid ${t.line}; border-radius: 14px; background: #f6f5f2; color: ${t.ink};
  }
  input:focus, select:focus { outline: 2px solid ${t.ink}; outline-offset: 0; background: #fff; }
  @media (max-width: 480px) { grid-template-columns: 1fr; }
`;
const Sugs = styled.div`
  border: 1px solid ${t.line}; border-radius: 14px; overflow: hidden; margin-top: -4px;
  button {
    width: 100%; min-height: 44px; display: flex; justify-content: space-between; align-items: center; gap: 8px;
    padding: 10px 14px; border: 0; border-top: 1px solid #f0efea; background: #fff; font: inherit; font-size: 14px;
    cursor: pointer; text-align: left; color: ${t.ink};
  }
  button:first-child { border-top: 0; background: #f3fbf6; }
  span { display: inline-flex; align-items: center; gap: 4px; }
  em { font-style: normal; color: ${t.accentDeep}; font-weight: 600; white-space: nowrap; }
`;
const Counts = styled.ul`
  list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px;
  li { font-size: 13px; font-weight: 600; background: #f3fbf6; color: #065f46; border-radius: 999px; padding: 8px 12px; }
`;
const Err = styled.p`color: #b42318 !important; font-size: 13px !important;`;
