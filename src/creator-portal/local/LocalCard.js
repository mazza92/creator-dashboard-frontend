// The one local card in the Matches grid: real photos of spots near the creator, same size as a brand card, the
// only card with a map pin, so it stands out without pushing brands down.
import React from 'react';
import styled from 'styled-components';
import { MapPin } from 'lucide-react';
import { creatorTokens as t } from '../../theme/creatorTokens';
import { SpotThumb } from './SpotThumb';

const LABELS = { spa: 'spas', salon: 'salons', restaurant: 'restaurants', cafe: 'cafés', fitness: 'studios',
  boutique: 'boutiques' };

export function cardTitle(summary) {
  const top = Object.entries(summary?.counts || {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => LABELS[k] || k);
  const what = top.length ? top.join(' & ') : 'spots';
  const city = String(summary?.city || '').split(',')[0];
  return `${what[0].toUpperCase()}${what.slice(1)} near ${city || 'you'}`;
}

export default function LocalCard({ summary, onOpen, onSetCity, onHide }) {
  const hasCity = Boolean(summary.city);
  const preview = (summary.preview || []).slice(0, 3);
  return (
    <Card aria-label="Local spots near you">
      <Top>
        {preview.length ? (
          <div className="photos" style={{ gridTemplateColumns: `repeat(${preview.length}, minmax(0, 1fr))` }}>
            {preview.map((s) => <SpotThumb key={s.id} spot={s} big />)}
          </div>
        ) : <div className="map" aria-hidden="true" />}
        <span className="badge"><MapPin size={12} aria-hidden="true" /> New · Near you</span>
        {hasCity ? <span className="count">{summary.reachable} reachable</span> : null}
      </Top>
      <Body>
        <h2>{hasCity ? cardTitle(summary) : 'Local spots want creators like you'}</h2>
        <span className="meta">{hasCity ? 'Local · emails found · independent spots' : 'Spas, restaurants, salons near you'}</span>
        <p>They need fresh videos for their socials and ads. Offer an honest review video, as a visit or paid.</p>
        <span className="why">
          {summary.pro ? 'Unlimited local pitches with Pro' : `${summary.free_left ?? 3} free local pitches, on top of your brand picks`}
        </span>
        <div className="acts">
          {hasCity ? (
            <button type="button" className="go" onClick={onOpen}>See spots near you</button>
          ) : (
            <button type="button" className="go" onClick={onSetCity}>Set my city</button>
          )}
          <button type="button" className="later" onClick={onHide}>Not now</button>
        </div>
      </Body>
    </Card>
  );
}

const Card = styled.article`
  background: #fff; border: 2px solid ${t.accent}; border-radius: 18px; overflow: hidden;
  display: flex; flex-direction: column; min-width: 0;
`;
const Top = styled.div`
  position: relative; height: 168px; background: #e9efe6;
  .photos { position: absolute; inset: 0; display: grid; gap: 3px; }
  .map {
    position: absolute; inset: 0; background-color: #e9efe6;
    background-image: linear-gradient(#fff 3px, transparent 3px), linear-gradient(90deg, #fff 3px, transparent 3px);
    background-size: 40px 40px;
  }
  .badge {
    position: absolute; left: 10px; top: 10px; display: inline-flex; align-items: center; gap: 4px; z-index: 1;
    font-size: 10.5px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
    background: ${t.accent}; color: #fff; border-radius: 999px; padding: 5px 10px;
  }
  .count {
    position: absolute; right: 10px; top: 10px; z-index: 1; font-size: 11.5px; font-weight: 700; background: #fff;
    border-radius: 999px; padding: 5px 10px; color: ${t.ink};
  }
`;
const Body = styled.div`
  padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 8px; flex: 1;
  h2 { margin: 0; font-size: 16px; }
  .meta { font-size: 12px; color: ${t.muted}; margin-top: -4px; }
  p { margin: 0; font-size: 13.5px; line-height: 1.45; color: ${t.inkSoft}; }
  .why { font-size: 12.5px; font-weight: 600; color: ${t.accentDeep}; }
  .acts { display: flex; gap: 8px; margin-top: auto; padding-top: 4px; }
  button { min-height: 44px; border-radius: 12px; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
  .go { flex: 1; border: 0; background: ${t.accent}; color: #fff; }
  .later { padding: 0 14px; border: 1px solid ${t.line}; background: #fff; color: ${t.muted}; }
`;
