// A local spot's picture: its own website photo, else its logo, else its category's icon. Never a fake logo.
import React, { useState } from 'react';
import styled from 'styled-components';
import { Coffee, Dumbbell, Flower2, Scissors, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import { creatorTokens as t } from '../../theme/creatorTokens';

export const CATEGORY_ICON = {
  spa: Flower2, salon: Scissors, restaurant: UtensilsCrossed, cafe: Coffee, fitness: Dumbbell, boutique: ShoppingBag,
};

export function SpotThumb({ spot, big = false, size = 44 }) {
  const [imgOk, setImgOk] = useState(Boolean(spot.image_url));
  const [logoOk, setLogoOk] = useState(Boolean(spot.logo_url));
  const Icon = CATEGORY_ICON[spot.category] || Flower2;
  if (big) {
    return (
      <Big>
        {imgOk ? <img src={spot.image_url} alt="" loading="lazy" onError={() => setImgOk(false)} />
          : logoOk ? <img className="logo" src={spot.logo_url} alt="" loading="lazy" onError={() => setLogoOk(false)} />
            : <Icon size={28} aria-hidden="true" />}
        <span className="name">{spot.name}</span>
      </Big>
    );
  }
  return (
    <Small style={{ width: size, height: size }}>
      {logoOk ? <img src={spot.logo_url} alt="" loading="lazy" onError={() => setLogoOk(false)} />
        : imgOk ? <img className="cover" src={spot.image_url} alt="" loading="lazy" onError={() => setImgOk(false)} />
          : <Icon size={Math.round(size * 0.45)} aria-hidden="true" />}
    </Small>
  );
}

const Big = styled.div`
  position: relative; overflow: hidden; background: #e7f0ea; color: ${t.accentDeep};
  display: flex; align-items: center; justify-content: center; min-width: 0;
  img { width: 100%; height: 100%; object-fit: cover; display: block; }
  img.logo { width: 60%; height: 60%; object-fit: contain; }
  .name {
    position: absolute; left: 6px; bottom: 6px; right: 6px; font-size: 11px; font-weight: 700; color: #fff;
    background: rgba(0, 0, 0, 0.55); padding: 3px 7px; border-radius: 6px; white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; width: fit-content; max-width: calc(100% - 12px); box-sizing: border-box;
  }
`;
const Small = styled.span`
  flex: none; border-radius: 12px; overflow: hidden; background: #e7f0ea; color: ${t.accentDeep};
  display: inline-flex; align-items: center; justify-content: center; border: 1px solid #eef0ec;
  img { width: 100%; height: 100%; object-fit: contain; background: #fff; }
  img.cover { object-fit: cover; }
`;
