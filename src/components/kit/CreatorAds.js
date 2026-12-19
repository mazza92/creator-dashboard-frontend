// "Creator Ads" on a public portfolio: brands can invite this creator to a creator program (videos made for their
// product, run as ads, commission only while they run). Built from the portfolio's own theme (surface, line,
// accent, fonts) so it reads as part of the creator's page, not a Newcollab ad (Dec 2026).
import React from 'react';
import styled from 'styled-components';

export const PROGRAM_URL = 'https://app.newcollab.co/for-brands/program';

export function kitProgramCta(username, source = 'block') {
  const url = new URL(PROGRAM_URL);
  url.searchParams.set('ref', 'public_kit');
  url.searchParams.set('cta', `creator-program-${source}`);
  if (username) url.searchParams.set('creator', String(username).replace(/^@/, ''));
  return url.toString();
}

export function firstName(displayName) {
  const name = String(displayName || '').replace(/^@/, '').trim();
  return name.split(/\s+/)[0] || name;
}

/** The compact block after the creator's example videos. */
export function CreatorAdsBlock({ displayName, username, poster, onClick }) {
  const first = firstName(displayName);
  return (
    <Block id="creator-ads" aria-label={`Run ${first}'s videos as ads`}>
      <AdTile $poster={poster} aria-hidden="true">
        <span className="top"><i>Y</i><span><b>Your brand</b><small>Sponsored</small></span></span>
        <span className="shop">Shop now <em>›</em></span>
      </AdTile>
      <Body>
        <Kicker>For brands</Kicker>
        <Title>Run {first}’s videos as your ads</Title>
        <Copy>
          {first} makes videos for your product. You run the best ones as ads and pay a commission only while
          they run.
        </Copy>
        <Facts>
          <li>No upfront fee</li>
          <li>Commission on ad spend</li>
          <li>No posting needed</li>
        </Facts>
      </Body>
      <Cta href={kitProgramCta(username, 'block')} onClick={onClick}>
        Invite {first} to your creator program
      </Cta>
    </Block>
  );
}

/** Secondary pill next to the main "Let's work together" / "Send a brief" buttons. */
export const InviteCta = styled.a`
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  width: max-content; max-width: 100%; min-height: 44px; padding: 11px 18px; border-radius: 999px;
  font-family: ${(p) => p.theme.bodyFont} !important; font-weight: 600 !important; font-size: 13px;
  text-decoration: none; white-space: nowrap; transition: background .18s ease, border-color .18s ease, transform .18s ease;
  svg { flex: none; }
  ${(p) => (p.$onCover ? `
    color: #fff;
    background: rgba(255,255,255,.18);
    border: 1px solid rgba(255,255,255,.7);
    -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
    box-shadow: 0 6px 18px -8px rgba(0,0,0,.45);
    &:hover { background: rgba(255,255,255,.28); }
  ` : `
    color: var(--kit-ink);
    background: color-mix(in srgb, var(--kit-accent) 12%, var(--kit-surface));
    border: 1px solid color-mix(in srgb, var(--kit-accent) 45%, transparent);
    svg { color: var(--kit-accent); }
    &:hover { background: color-mix(in srgb, var(--kit-accent) 20%, var(--kit-surface)); }
  `)}
  &:hover { transform: translateY(-1px); }
`;

const Block = styled.section`
  margin: 8px 28px 0; padding: 18px; border-radius: var(--kit-radius);
  background: var(--kit-surface); border: 1px solid var(--kit-line);
  display: grid; grid-template-columns: 112px minmax(0, 1fr); grid-template-areas: 'tile body' 'tile cta';
  column-gap: 22px; align-items: center; align-content: center;
  @media (max-width: 640px) {
    margin: 8px 20px 0; padding: 16px; grid-template-columns: 84px minmax(0, 1fr);
    grid-template-areas: 'tile body' 'cta cta'; column-gap: 14px; align-items: start;
  }
`;
const AdTile = styled.div`
  grid-area: tile; position: relative; aspect-ratio: 9 / 16; border-radius: 14px; overflow: hidden;
  background: ${(p) => (p.$poster ? `#222 url(${p.$poster}) center / cover` : 'var(--kit-line)')};
  box-shadow: 0 10px 24px -12px rgba(0,0,0,.45);
  &::before { content: ''; position: absolute; inset: 0;
    background: linear-gradient(180deg, rgba(0,0,0,.42) 0%, transparent 28%, transparent 62%, rgba(0,0,0,.6) 100%); }
  .top { position: absolute; left: 7px; right: 7px; top: 7px; display: flex; gap: 5px; align-items: center; color: #fff; z-index: 1; }
  .top i { flex: none; width: 15px; height: 15px; border-radius: 50%; background: #fff; color: #111; font: 700 8px/15px sans-serif; text-align: center; font-style: normal; }
  .top b { display: block; font: 600 8px/1.1 sans-serif; } .top small { display: block; font: 400 6.5px/1.2 sans-serif; opacity: .85; }
  .shop { position: absolute; left: 7px; right: 7px; bottom: 7px; z-index: 1; display: flex; justify-content: space-between;
    background: #fff; color: #111; border-radius: 5px; padding: 4px 6px; font: 600 7.5px/1.2 sans-serif; }
  .shop em { font-style: normal; }
`;
const Body = styled.div`grid-area: body; min-width: 0; align-self: end;`;
const Kicker = styled.div`
  font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--kit-accent);
  font-family: ${(p) => p.theme.bodyFont} !important;
`;
const Title = styled.h2`
  margin: 6px 0 0; font-family: ${(p) => p.theme.headlineFont} !important;
  font-weight: ${(p) => p.theme.headlineWeight || 500} !important; font-style: ${(p) => (p.theme.headlineItalic ? 'italic' : 'normal')};
  font-size: clamp(21px, 4.6vw, 26px); line-height: 1.12; letter-spacing: -.01em;
`;
const Copy = styled.p`
  margin: 8px 0 0; color: var(--kit-muted); font-size: 14px; line-height: 1.5; max-width: 34rem;
  font-family: ${(p) => p.theme.bodyFont} !important;
`;
const Facts = styled.ul`
  list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 14px;
  li { font-size: 12.5px; color: var(--kit-ink); display: inline-flex; align-items: center; gap: 6px; font-family: ${(p) => p.theme.bodyFont} !important; }
  li::before { content: '✓'; color: var(--kit-accent); font-weight: 700; }
  @media (max-width: 640px) { li:nth-child(3) { display: none; } }
`;
const Cta = styled.a`
  grid-area: cta; justify-self: start; align-self: start; display: inline-flex; align-items: center; justify-content: center; margin-top: 14px; min-height: 42px;
  padding: 11px 18px; border-radius: 999px; text-decoration: none;
  background: var(--kit-ink); color: var(--kit-surface);
  font-family: ${(p) => p.theme.bodyFont} !important; font-weight: 600 !important; font-size: 13px;
  @media (max-width: 640px) { justify-self: stretch; }
`;
