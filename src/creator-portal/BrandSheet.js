import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styled, { keyframes } from 'styled-components';
import { ExternalLink, Globe, Mail, Megaphone, X } from 'lucide-react';
import { FaInstagram, FaTiktok } from 'react-icons/fa';
import api from '../config/api';
import { creatorTokens as t } from '../theme/creatorTokens';
import { categoryEmoji, categoryLabel } from '../constants/brandCategories';
import { ReplySignalChip } from '../components/ReplySignal';

/**
 * Brand details for the Directory (Dec 2026). Tapping a card opens this, never the pitch: browsing costs no AI.
 * Bottom sheet on phones (thumb reach, drag-handle look, sticky actions), side panel on desktop.
 * What a creator needs before pitching: what they sell, who it's for, the UGC they run right now, where they post,
 * and whether we have a contact. Pitch / Save stay pinned at the bottom.
 * Data: the Directory card first (instant), then /api/public/brands/:slug fills in the rest.
 */
function fmtFollowers(n) {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return String(v);
}

function domain(url) {
  try { return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, ''); } catch { return ''; }
}

function initials(name) {
  return String(name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

function handleOf(v) {
  return String(v || '').replace(/^@/, '').replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\/@?/i, '').split(/[/?]/)[0];
}

export default function BrandSheet({ brand, hot = false, saved = false, isPro = false, onPitch, onToggleSave, onClose }) {
  const [detail, setDetail] = useState(null);
  const closeRef = useRef(null);

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [onClose]);

  useEffect(() => {
    if (!brand?.slug) return undefined;
    let live = true;
    api.get(`/api/public/brands/${encodeURIComponent(brand.slug)}`, { timeout: 20000 })
      .then(({ data }) => { if (live) setDetail(data?.brand || data || null); })
      .catch(() => {});
    return () => { live = false; };
  }, [brand?.slug]);

  const d = detail || {};
  const ugc = d.ugc || {};
  const isHot = hot || Boolean(ugc.hot);
  const ads = (ugc.adExamples || []).filter(Boolean).slice(0, 2);
  const posts = (d.examplePosts || []).filter((p) => p && p.url).slice(0, 3);
  const products = (d.productTypes || []).filter(Boolean).slice(0, 5);
  const hero = d.heroProduct || brand.heroProduct;
  const about = d.description || brand.description;
  const audience = d.targetAudience;
  const social = d.socialProfile || brand.social || null;
  const insta = handleOf(d.instagram || brand.instagram);
  const tiktok = handleOf(d.tiktok || brand.tiktok);
  const site = d.website || brand.website;
  const regions = (d.requirements?.regions || brand.regions || []).filter(Boolean);
  const minF = Number(d.requirements?.minFollowers ?? brand.minFollowers) || 0;
  const replyDays = d.stats?.avgResponseTime || brand.avgResponseTime;
  const masked = d.gated?.maskedEmail;
  const hasContact = brand.hasEmail || d.gated?.hasEmailContact;
  const cat = brand.category || d.category || '';
  const cover = brand.cover || d.coverImage;

  const facts = [
    { v: minF > 0 ? `${fmtFollowers(minF)}+` : 'Any size', k: 'min following' },
    regions.length ? { v: regions.slice(0, 3).join(', '), k: 'creators in' } : null,
    replyDays ? { v: `~${replyDays} days`, k: 'avg reply' } : null,
  ].filter(Boolean);

  const sheet = (
    <Backdrop onClick={onClose}>
      <Sheet role="dialog" aria-modal="true" aria-labelledby="brand-sheet-title" onClick={(e) => e.stopPropagation()}>
        <Grab aria-hidden="true" />
        <Scroll>
          <Cover $img={cover}>
            <CloseBtn ref={closeRef} type="button" aria-label="Close" onClick={onClose}><X size={18} /></CloseBtn>
          </Cover>
          <Head>
            <Logo>{brand.logo ? <img src={brand.logo} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : <span>{initials(brand.name)}</span>}</Logo>
            <div className="who">
              <h2 id="brand-sheet-title">{brand.name}</h2>
              <p>
                {cat ? <span>{categoryEmoji(cat)} {categoryLabel(cat)}</span> : null}
                {site ? <a href={site} target="_blank" rel="noopener noreferrer">{domain(site)} <ExternalLink size={12} aria-hidden="true" /></a> : null}
              </p>
            </div>
          </Head>

          <Badges>
            {isHot ? <Badge $tone="hot">🔥 Running UGC ads now</Badge> : null}
            {brand.microFriendly ? <Badge $tone="ok">👥 Works with micro-creators</Badge> : null}
            {brand.hasForm ? <Badge>🎁 Has a creator program</Badge> : null}
            <ReplySignalChip signal={brand.replySignal} compact />
          </Badges>

          {facts.length ? (
            <Facts $n={facts.length}>
              {facts.map((f) => <div key={f.k}><b>{f.v}</b><span>{f.k}</span></div>)}
            </Facts>
          ) : null}

          {about ? (
            <Section>
              <h3>About</h3>
              <p>{about}</p>
            </Section>
          ) : null}

          {hero || products.length || audience ? (
            <Section>
              <h3>What they sell</h3>
              {hero ? <p><b>Best seller:</b> {hero}</p> : null}
              {products.length ? <Tags>{products.map((x) => <li key={x}>{x}</li>)}</Tags> : null}
              {audience ? <p className="muted"><b>For:</b> {audience}</p> : null}
            </Section>
          ) : null}

          {ads.length ? (
            <Section>
              <h3><Megaphone size={15} aria-hidden="true" /> Their UGC ads right now</h3>
              <p className="muted">Hooks they're paying to run. Pitch a video in the same spirit.</p>
              {ads.map((a) => <Quote key={a}>“{a}”</Quote>)}
            </Section>
          ) : null}

          {insta || tiktok || posts.length ? (
            <Section>
              <h3>Where they post</h3>
              <Links>
                {tiktok ? (
                  <a href={`https://www.tiktok.com/@${tiktok}`} target="_blank" rel="noopener noreferrer">
                    <FaTiktok size={15} aria-hidden="true" /> @{tiktok}
                    {social?.platform === 'tiktok' && social.followers ? <em>{fmtFollowers(social.followers)} followers</em> : null}
                  </a>
                ) : null}
                {insta ? (
                  <a href={`https://www.instagram.com/${insta}`} target="_blank" rel="noopener noreferrer">
                    <FaInstagram size={16} aria-hidden="true" /> @{insta}
                    {social?.platform === 'instagram' && social.followers ? <em>{fmtFollowers(social.followers)} followers</em> : null}
                  </a>
                ) : null}
                {site ? <a href={site} target="_blank" rel="noopener noreferrer"><Globe size={16} aria-hidden="true" /> {domain(site)}</a> : null}
              </Links>
              {posts.length ? (
                <Posts aria-label="Recent posts">
                  <li className="k">Recent posts</li>
                  {posts.map((p) => (
                    <li key={p.url}><a href={p.url} target="_blank" rel="noopener noreferrer">{p.title || 'Recent post'}</a></li>
                  ))}
                </Posts>
              ) : null}
            </Section>
          ) : null}

          {hasContact ? (
            <Contact>
              <Mail size={16} aria-hidden="true" />
              <span><b>Contact found by Polly</b>{masked ? ` · ${masked}` : ''}. Your pitch goes straight to their inbox.</span>
            </Contact>
          ) : null}
        </Scroll>

        <Actions>
          <Primary type="button" onClick={onPitch}>Pitch {brand.name}</Primary>
          <Secondary type="button" aria-pressed={saved} onClick={onToggleSave}>
            {saved ? (isPro ? "✓ In Polly's plan" : '✓ Saved') : (isPro ? "+ Polly's plan" : '+ Save')}
          </Secondary>
        </Actions>
      </Sheet>
    </Backdrop>
  );
  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
}

const fade = keyframes`from { opacity: 0; } to { opacity: 1; }`;
const up = keyframes`from { transform: translateY(24px); opacity: .6; } to { transform: none; opacity: 1; }`;
const side = keyframes`from { transform: translateX(24px); opacity: .6; } to { transform: none; opacity: 1; }`;

const Backdrop = styled.div`
  position: fixed; inset: 0; z-index: 1100; background: rgba(18, 20, 26, 0.45); animation: ${fade} .15s ease-out;
  display: flex; align-items: flex-end; justify-content: center;
  @media (min-width: 768px) { align-items: stretch; justify-content: flex-end; }
`;
const Sheet = styled.div`
  position: relative; width: 100%; max-height: 92vh; background: #fff; color: ${t.ink}; font-family: ${t.fontSans};
  border-radius: 22px 22px 0 0; display: flex; flex-direction: column; overflow: hidden; animation: ${up} .22s ease-out;
  @media (min-width: 768px) { width: 480px; max-height: none; height: 100%; border-radius: 0; animation-name: ${side}; }
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const Grab = styled.span`
  position: absolute; z-index: 3; top: 8px; left: 50%; margin-left: -20px; width: 40px; height: 5px; border-radius: 3px;
  background: rgba(255,255,255,.85); box-shadow: 0 0 0 1px rgba(0,0,0,.08);
  @media (min-width: 768px) { display: none; }
`;
const Scroll = styled.div`flex: 1; min-width: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; padding-bottom: 12px;`;
const Cover = styled.div`
  position: relative; height: 120px; flex: none;
  background: ${(p) => (p.$img ? `#eee url("${p.$img}") center/cover no-repeat` : `linear-gradient(135deg, #e3f4ec, #f3efe7)`)};
`;
const CloseBtn = styled.button`
  position: absolute; top: 12px; right: 12px; width: 40px; height: 40px; border-radius: 50%; border: 0;
  background: rgba(255,255,255,.92); box-shadow: 0 2px 8px rgba(0,0,0,.15); display: grid; place-items: center; cursor: pointer; color: ${t.ink};
  &:focus-visible { outline: 3px solid ${t.accent}; outline-offset: 2px; }
`;
const Head = styled.div`
  display: flex; gap: 14px; align-items: flex-end; padding: 0 20px; margin-top: -34px; position: relative;
  .who { min-width: 0; padding-bottom: 2px; }
  h2 { margin: 0; font-size: 22px; line-height: 1.2; letter-spacing: -0.01em; }
  p { margin: 4px 0 0; display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 13.5px; color: ${t.muted}; }
  a { color: ${t.accentDeep}; text-decoration: none; display: inline-flex; align-items: center; gap: 3px; font-weight: 600; }
`;
const Logo = styled.div`
  width: 72px; height: 72px; flex: none; border-radius: 18px; background: #fff; border: 3px solid #fff; overflow: hidden;
  box-shadow: 0 4px 14px rgba(0,0,0,.12); display: grid; place-items: center;
  img { width: 100%; height: 100%; object-fit: contain; }
  span { font-weight: 800; font-size: 22px; color: ${t.accentDeep}; }
`;
const Badges = styled.div`display: flex; flex-wrap: wrap; gap: 6px; padding: 16px 20px 0;`;
const Badge = styled.span`
  display: inline-flex; align-items: center; gap: 4px; padding: 5px 10px; border-radius: 999px; font-size: 12.5px; font-weight: 650;
  background: ${(p) => (p.$tone === 'hot' ? '#fff1ea' : p.$tone === 'ok' ? t.accentSoft : t.subtle)};
  color: ${(p) => (p.$tone === 'hot' ? '#b4410e' : p.$tone === 'ok' ? t.accentDeep : t.inkSoft)};
`;
const Facts = styled.div`
  display: grid; grid-template-columns: repeat(${(p) => p.$n}, minmax(0, 1fr)); gap: 8px; margin: 16px 20px 0;
  div { background: ${t.subtle}; border-radius: 14px; padding: 10px 12px; display: grid; gap: 2px; min-width: 0; }
  b { font-size: 14.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  span { font-size: 12px; color: ${t.muted}; }
`;
const Section = styled.section`
  margin: 20px 20px 0; padding-top: 18px; border-top: 1px solid ${t.line}; min-width: 0; overflow-wrap: anywhere;
  h3 { margin: 0 0 8px; font-size: 12px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: ${t.muted};
    display: flex; align-items: center; gap: 6px; }
  p { margin: 0 0 8px; font-size: 15px; line-height: 1.55; color: ${t.inkSoft}; }
  p.muted { font-size: 13.5px; color: ${t.muted}; }
`;
const Tags = styled.ul`
  list-style: none; margin: 0 0 8px; padding: 0; display: flex; flex-wrap: wrap; gap: 6px;
  li { padding: 5px 10px; border-radius: 999px; border: 1px solid ${t.line}; font-size: 13px; color: ${t.inkSoft}; }
`;
const Quote = styled.blockquote`
  margin: 0 0 8px; padding: 10px 12px; border-left: 3px solid #f59e0b; background: #fffaf0; border-radius: 0 10px 10px 0;
  font-size: 14px; line-height: 1.45; color: ${t.inkSoft};
`;
const Links = styled.div`
  display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px;
  a { min-width: 0; display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 12px; border: 1px solid ${t.line};
    color: ${t.ink}; text-decoration: none; font-size: 14.5px; font-weight: 600; }
  a:hover { border-color: #cfd8d4; }
  em { margin-left: auto; font-style: normal; font-weight: 500; font-size: 13px; color: ${t.muted}; }
`;
const Posts = styled.ul`
  list-style: none; margin: 10px 0 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px;
  li { min-width: 0; }
  li.k { font-size: 12px; font-weight: 700; color: ${t.muted}; margin-top: 4px; }
  a { font-size: 13.5px; color: ${t.accentDeep}; text-decoration: none; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;
const Contact = styled.div`
  display: flex; gap: 10px; align-items: flex-start; margin: 20px 20px 0; padding: 12px 14px; border-radius: 14px;
  background: ${t.accentSoft}; color: ${t.accentDeep}; font-size: 13.5px; line-height: 1.45;
  svg { flex: none; margin-top: 2px; }
`;
const Actions = styled.div`
  flex: none; display: flex; gap: 8px; padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid ${t.line}; background: #fff;
`;
const btn = `min-height: 50px; border-radius: 14px; font: inherit; font-size: 15.5px; font-weight: 700; cursor: pointer;`;
const Primary = styled.button`
  ${btn} flex: 1; min-width: 0; border: 0; background: ${t.ink}; color: #fff; padding: 0 14px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  &:focus-visible { outline: 3px solid ${t.accent}; outline-offset: 2px; }
`;
const Secondary = styled.button`
  ${btn} flex: none; border: 1px solid ${t.line}; background: #fff; color: ${t.ink}; padding: 0 16px; white-space: nowrap;
  &[aria-pressed='true'] { background: ${t.accentSoft}; border-color: ${t.accentBorder}; color: ${t.accentDeep}; }
`;
