// The map in the "Spots near you" drawer: MapLibre with OpenFreeMap tiles (free, no key). Loaded on demand, so the
// Matches page doesn't carry it. Green pin = an email we can reach, grey = Instagram DM only; selected pins are dark.
import React, { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

const STYLE = 'https://tiles.openfreemap.org/styles/positron';

function pinEl(spot, selected) {
  const el = document.createElement('button');
  el.type = 'button';
  el.setAttribute('aria-label', spot.name);
  const color = selected ? '#12141a' : spot.reachable ? '#0d7a5f' : '#9ca3af';
  el.style.cssText = `width:24px;height:24px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid #fff;
    background:${color};box-shadow:0 2px 6px rgba(0,0,0,.25);cursor:pointer;padding:0;`;
  return el;
}

export default function LocalMap({ spots, center, selected, onPick, onMoved }) {
  const box = useRef(null);
  const map = useRef(null);
  const markers = useRef([]);
  const fitted = useRef('');
  const moved = useRef(onMoved);
  moved.current = onMoved;

  useEffect(() => {
    if (!box.current || map.current) return undefined;
    const m = new maplibregl.Map({
      container: box.current, style: STYLE, center: [center?.lng || 0, center?.lat || 0], zoom: 13,
      attributionControl: { compact: true },
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.on('dragend', () => { const c = m.getCenter(); if (moved.current) moved.current({ lat: c.lat, lng: c.lng }); });
    map.current = m;
    return () => { m.remove(); map.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current = spots.map((s) => {
      const el = pinEl(s, selected.has(s.id));
      el.addEventListener('click', (e) => { e.stopPropagation(); onPick(s); });
      return new maplibregl.Marker({ element: el }).setLngLat([s.lng, s.lat]).addTo(m);
    });
    const key = spots.map((s) => s.id).join(',');
    if (key === fitted.current) return;  // a selection change only recolours pins, it never moves the map
    fitted.current = key;
    if (spots.length > 1) {
      const b = new maplibregl.LngLatBounds();
      spots.forEach((s) => b.extend([s.lng, s.lat]));
      m.fitBounds(b, { padding: 40, maxZoom: 15, duration: 0 });
    } else if (center) {
      m.jumpTo({ center: [center.lng, center.lat] });
    }
  }, [spots, selected, center, onPick]);

  return <div ref={box} style={{ position: 'absolute', inset: 0 }} />;
}
