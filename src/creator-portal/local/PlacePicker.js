// Where the creator works, picked from places we actually have spots in (Dec 2026). Popular places show before they
// type, "Use my location" finds the nearest covered neighbourhood, suggestions match any word and ignore accents, and a
// place we don't cover yet says so with the cities that are live, instead of an empty list.
import React, { useEffect, useId, useRef, useState } from 'react';
import styled from 'styled-components';
import { Check, LocateFixed, MapPin } from 'lucide-react';
import api from '../../config/api';
import { creatorTokens as t } from '../../theme/creatorTokens';

export function placeLabel(p) {
  if (!p) return '';
  return p.area && p.area !== p.city ? `${p.city}, ${p.area}` : p.city;
}

export default function PlacePicker({ country = '', value, onPick, onText, onMatches, autoFocus = false, label = 'City or neighborhood' }) {
  const [text, setText] = useState(value ? placeLabel(value) : '');
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [popular, setPopular] = useState([]);
  const [live, setLive] = useState([]);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState('');
  const box = useRef(null);
  const id = useId();
  const typed = text.trim();
  const searching = typed.length >= 2 && !(value && placeLabel(value) === text);

  useEffect(() => {
    let alive = true;
    api.get('/api/local/places', { params: { country: country === 'OTHER' ? '' : country } })
      .then(({ data }) => {
        if (!alive) return;
        setPopular(Array.isArray(data?.popular) ? data.popular : []);
        setLive(Array.isArray(data?.live) ? data.live : []);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [country]);

  useEffect(() => {
    if (!searching) { setItems([]); setLoading(false); if (onMatches) onMatches(null); return undefined; }
    let alive = true;
    setLoading(true);
    const timer = setTimeout(() => {
      api.get('/api/local/cities', { params: { q: typed.split(',')[0], country: country === 'OTHER' ? '' : country } })
        .then(({ data }) => {
          if (!alive) return;
          const found = Array.isArray(data?.cities) ? data.cities : [];
          setItems(found);
          setActive(0);
          if (onMatches) onMatches(found);
        })
        .catch(() => { if (alive) setItems([]); })
        .finally(() => { if (alive) setLoading(false); });
    }, 180);
    return () => { alive = false; clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed, country, searching]);

  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);

  const list = searching ? items : popular;
  const none = searching && !loading && !items.length;

  const pick = (p) => {
    setText(placeLabel(p));
    setOpen(false);
    setActive(-1);
    onPick(p);
  };

  const change = (v) => {
    setText(v);
    setOpen(true);
    if (value) onPick(null);
    if (onText) onText(v);
  };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(list.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && open && list[active]) { e.preventDefault(); pick(list[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  const locate = () => {
    if (!navigator.geolocation) { setLocating('unsupported'); return; }
    setLocating('busy');
    navigator.geolocation.getCurrentPosition((pos) => {
      api.get('/api/local/nearest', { params: { lat: pos.coords.latitude, lng: pos.coords.longitude } })
        .then(({ data }) => {
          if (data?.place) { setLocating(''); pick(data.place); }
          else { setLocating('far'); setOpen(true); }
        })
        .catch(() => setLocating('failed'));
    }, () => setLocating('denied'), { timeout: 10000, maximumAge: 600000 });
  };

  return (
    <Wrap ref={box} data-picker="">
      <label htmlFor={`${id}-in`}>{label}</label>
      <div className={`field ${value ? 'ok' : ''}`}>
        <MapPin size={18} aria-hidden="true" />
        <input id={`${id}-in`} role="combobox" aria-expanded={open && (list.length > 0 || none)} aria-controls={`${id}-list`}
          aria-autocomplete="list" aria-activedescendant={open && active >= 0 ? `${id}-o${active}` : undefined}
          autoComplete="off" autoCorrect="off" spellCheck={false} autoFocus={autoFocus}
          placeholder="Start typing your city" value={text}
          onChange={(e) => change(e.target.value)} onKeyDown={onKey}
          onFocus={(e) => {
            setOpen(true);
            // Phones: lift the field to the top so the suggestions stay above the keyboard.
            const el = e.target.closest('[data-picker]');
            if (window.innerWidth < 600 && el?.scrollIntoView) setTimeout(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250);
          }} />
        {value ? <Check size={18} className="tick" aria-label="Covered" /> : null}
      </div>
      <button type="button" className="locate" onClick={locate} disabled={locating === 'busy'}>
        <LocateFixed size={15} aria-hidden="true" />{locating === 'busy' ? 'Finding you…' : 'Use my location'}
      </button>
      {locating === 'denied' || locating === 'unsupported' || locating === 'failed' ? (
        <p className="hint">We couldn't get your location. Type your city instead.</p>
      ) : null}

      {open && (list.length > 0 || none || locating === 'far') ? (
        <Panel id={`${id}-list`} role="listbox" aria-label="Places">
          {!searching && list.length ? <li className="head" role="presentation">Popular{country && country !== 'OTHER' ? ' near you' : ''}</li> : null}
          {list.map((p, i) => (
            <li key={`${p.city}-${p.metro}`} id={`${id}-o${i}`} role="option" aria-selected={i === active}
              className={i === active ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); pick(p); }}
              onMouseEnter={() => setActive(i)}>
              <span className="name"><b>{p.city}</b>{p.area && p.area !== p.city ? <span>, {p.area}</span> : null}</span>
              <em>{p.spots} spots</em>
            </li>
          ))}
          {none || locating === 'far' ? (
            <li className="none" role="presentation">
              <b>{locating === 'far' ? "We're not near you yet" : `We're not in ${typed.split(',')[0]} yet`}</b>
              <span>Local spots are live in these cities. New ones every month.</span>
              <span className="chips">
                {live.slice(0, 6).map((p) => (
                  <button key={p.metro} type="button" onMouseDown={(e) => { e.preventDefault(); pick(p); }}>{p.city}</button>
                ))}
              </span>
            </li>
          ) : null}
        </Panel>
      ) : null}
    </Wrap>
  );
}

const Wrap = styled.div`
  position: relative; display: flex; flex-direction: column; gap: 6px; min-width: 0;
  > label { font-size: 13px; font-weight: 600; color: ${t.ink}; }
  .field {
    display: flex; align-items: center; gap: 8px; height: 52px; padding: 0 14px; box-sizing: border-box;
    border: 1px solid ${t.line}; border-radius: 14px; background: #f6f5f2; color: ${t.muted};
  }
  .field:focus-within { border: 2px solid ${t.ink}; background: #fff; padding: 0 13px; }
  .field.ok { border-color: ${t.accent}; }
  /* 16px: iOS Safari zooms the page into any smaller input */
  input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 16px; color: ${t.ink}; }
  .tick { color: ${t.accent}; flex: none; }
  .locate {
    align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 2px;
    border: 0; background: none; color: ${t.accentDeep}; font: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer;
  }
  .hint { margin: 0; font-size: 12.5px; color: ${t.muted}; }
`;
const Panel = styled.ul`
  position: absolute; left: 0; right: 0; top: 82px; z-index: 20; margin: 0; padding: 6px; list-style: none;
  background: #fff; border: 1px solid ${t.line}; border-radius: 14px; box-shadow: 0 14px 34px rgba(0, 0, 0, 0.14);
  max-height: 280px; overflow-y: auto;
  li[role='option'] {
    display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 44px; padding: 8px 10px;
    border-radius: 10px; cursor: pointer; font-size: 15px; color: ${t.ink};
  }
  li.on { background: #f3fbf6; }
  .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name span { color: ${t.muted}; }
  em { font-style: normal; font-size: 13px; font-weight: 600; color: ${t.accentDeep}; white-space: nowrap; }
  .head { padding: 6px 10px 4px; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: ${t.muted}; }
  .none { display: flex; flex-direction: column; gap: 6px; padding: 10px; font-size: 14px; }
  .none > span { color: ${t.muted}; font-size: 13px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
  .chips button {
    min-height: 36px; padding: 0 12px; border-radius: 999px; border: 1px solid #a7dcbf; background: #f3fbf6;
    color: #065f46; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
  }
`;
