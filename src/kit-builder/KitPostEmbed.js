import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { FaInstagram, FaTiktok, FaYoutube } from 'react-icons/fa';
import { getProxiedMediaUrl, getRuntimeApiUrl } from '../config/api';
import { sanitizeExampleUrl } from './themes';
import TikTokVideo from '../components/TikTokVideo';
import { tiktokHandleFromUrl, useTikTokMedia } from '../lib/tiktokMedia';

function tiktokPlayerSrc(id, autoplay) {
  const chrome = [
    'music_info=0',
    'description=0',
    'native_context_menu=0',
    'closed_caption=0',
    'progress_bar=0',
    'play_button=0',
    'volume_control=0',
    'fullscreen_button=0',
    'timestamp=0',
    'rel=0',
    'loop=0',
  ].join('&');
  return `https://www.tiktok.com/player/v1/${id}?${chrome}&autoplay=${autoplay ? 1 : 0}`;
}

function instagramEmbedSrc(path, shortcode) {
  const kind = /\/reels?\//i.test(path) ? 'reel' : /\/tv\//i.test(path) ? 'tv' : 'p';
  return `https://www.instagram.com/${kind}/${shortcode}/embed/`;
}

export function parseSocialUrl(raw) {
  const href = sanitizeExampleUrl(raw);
  if (!href) return null;
  let parsed;
  try {
    parsed = new URL(href);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  const path = parsed.pathname;

  if (host === 'youtu.be') {
    const id = path.replace(/^\//, '').split('/')[0];
    return id ? youtubeMeta(href, id) : { platform: 'youtube', href };
  }
  if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    const id = parsed.searchParams.get('v')
      || (path.match(/\/(?:embed|shorts|live)\/([^/?]+)/) || [])[1];
    return id ? youtubeMeta(href, id) : { platform: 'youtube', href };
  }
  if (host.endsWith('instagram.com') || host === 'instagr.am') {
    const shortcode = (path.match(/\/(?:p|reel|reels|tv)\/([^/?]+)/i) || [])[1];
    const embed = shortcode ? instagramEmbedSrc(path, shortcode) : null;
    return {
      platform: 'instagram',
      href,
      profile: shortcode ? null : (path.split('/').filter(Boolean)[0] || null),
      poster: null,
      posterPlayer: embed,
      playerSrc: embed,
    };
  }
  if (host.endsWith('tiktok.com')) {
    const id = (path.match(/\/video\/(\d+)/) || [])[1];
    return {
      platform: 'tiktok',
      href,
      profile: id ? null : ((path.match(/\/@([^/?]+)/) || [])[1] || null),
      id: id || null,
      poster: null,
      posterPlayer: id ? tiktokPlayerSrc(id, false) : null,
      playerSrc: id ? tiktokPlayerSrc(id, true) : null,
    };
  }
  return null;
}

function youtubeMeta(href, id) {
  return {
    platform: 'youtube',
    href,
    poster: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
    playerSrc: `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`,
  };
}

function previewStillSrc(parsed) {
  if (!parsed?.href) return '';
  if (parsed.platform === 'youtube' && parsed.poster) return parsed.poster;
  const base = getRuntimeApiUrl() || '';
  return `${base}/api/portfolio/media-preview?url=${encodeURIComponent(parsed.href)}&as=img`;
}

const PLATFORM_LABEL = { tiktok: 'TikTok', youtube: 'YouTube', instagram: 'Instagram' };

function PlatformMark({ platform, size = 12 }) {
  if (platform === 'tiktok') return <FaTiktok size={size} />;
  if (platform === 'youtube') return <FaYoutube size={size} />;
  return <FaInstagram size={size} />;
}

/** The overlay every playable tile shares: a soft bottom fade, a centered glass play button, the platform badge. */
function Overlay({ platform, label, onClick }) {
  return (
    <Hit type="button" onClick={onClick} aria-label={label}>
      <Shade aria-hidden="true" />
      <Play aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" /></svg>
      </Play>
      <Badge aria-hidden="true"><PlatformMark platform={platform} size={11} /><i>{PLATFORM_LABEL[platform] || ''}</i></Badge>
    </Hit>
  );
}

/**
 * A tile with exactly the example-video look for something that is not a social post (the creator's 30s intro):
 * same card, still, fade, play button; `badge` replaces the platform badge. `children` replaces the still (playing).
 */
export function KitVideoTile({ poster, fallback = '', badge, label = 'Play video', onPlay, children }) {
  const [ok, setOk] = useState(false);
  const [src, setSrc] = useState(poster || fallback);
  return (
    <Card data-testid="kit-video-tile">
      {children || (
        <>
          {!ok ? <Empty /> : null}
          {src ? (
            <Still $on={ok} src={src} alt="" loading="lazy" decoding="async" onLoad={() => setOk(true)}
              // Server-rendered: the still can finish loading before React listens for onLoad.
              ref={(img) => { if (img && img.complete && img.naturalWidth > 0 && !ok) setOk(true); }}
              onError={() => setSrc(src !== fallback ? fallback : '')} />
          ) : null}
          <Hit type="button" onClick={onPlay} aria-label={label}>
            <Shade aria-hidden="true" />
            <Play aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" /></svg>
            </Play>
            {badge ? <Badge aria-hidden="true"><i>{badge}</i></Badge> : null}
          </Hit>
        </>
      )}
    </Card>
  );
}

/** A profile link (not a single post) pasted as an example: a clean "see my work" tile, never a black player. */
function ProfileTile({ parsed }) {
  const label = PLATFORM_LABEL[parsed.platform] || 'profile';
  return (
    <Card as="a" href={parsed.href} target="_blank" rel="noopener noreferrer" $profile
      aria-label={`See more on ${label}`}>
      <ProfileInner>
        <ProfileIcon><PlatformMark platform={parsed.platform} size={22} /></ProfileIcon>
        {parsed.profile ? <ProfileHandle>@{parsed.profile}</ProfileHandle> : null}
        <ProfileCta>See my videos on {label} →</ProfileCta>
      </ProfileInner>
    </Card>
  );
}

/**
 * One example video in a kit: a 9:16 still with a play button; plays in place on tap.
 * Still order: the thumbnail we saved for the post, then our media preview, then a platform mark.
 */
export default function KitPostEmbed({ url, poster: posterProp }) {
  const parsed = parseSocialUrl(url);
  const saved = posterProp ? getProxiedMediaUrl(posterProp) : '';
  const fallback = parsed ? (parsed.poster || previewStillSrc(parsed)) : '';
  const [src, setSrc] = useState(saved || fallback);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setSrc(saved || fallback);
    setReady(false);
    setFailed(false);
    setPlaying(false);
  }, [saved, fallback]);

  if (!parsed) return null;
  if (parsed.profile && !parsed.playerSrc) return <ProfileTile parsed={parsed} />;
  // TikTok's embedded player fails ("Player authentication failed"): play our stored copy instead.
  if (parsed.platform === 'tiktok' && parsed.id) {
    return <TikTokKitPost parsed={parsed} still={saved || fallback} />;
  }

  const onError = (e) => {
    if (parsed.platform === 'youtube' && !e.currentTarget.dataset.fallback && src.includes('maxresdefault')) {
      e.currentTarget.dataset.fallback = '1';
      setSrc(src.replace('maxresdefault', 'hqdefault'));
      return;
    }
    if (src === saved && fallback && fallback !== saved) {
      setSrc(fallback);
      return;
    }
    setFailed(true);
  };
  const open = () => {
    if (parsed.playerSrc) setPlaying(true);
    else window.open(parsed.href, '_blank', 'noopener,noreferrer');
  };
  // Instagram with no still at all: its own embed is the only picture we can show; it plays natively.
  const nativeOnly = parsed.platform === 'instagram' && failed && !!parsed.posterPlayer;

  return (
    <Card>
      {playing && parsed.playerSrc ? (
        <Frame
          $ig={parsed.platform === 'instagram'}
          src={parsed.playerSrc}
          title="Creator video"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      ) : nativeOnly ? (
        <>
          <Frame $ig src={parsed.posterPlayer} title="Creator video"
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture" />
          <Badge aria-hidden="true"><PlatformMark platform={parsed.platform} size={11} /><i>Instagram</i></Badge>
        </>
      ) : (
        <>
          {!failed && src ? (
            <Still $on={ready} src={src} alt="" loading="lazy" decoding="async"
              onLoad={() => setReady(true)} onError={onError} />
          ) : null}
          {!ready ? <Empty $platform={parsed.platform}><PlatformMark platform={parsed.platform} size={20} /></Empty> : null}
          <Overlay platform={parsed.platform} label={parsed.playerSrc ? 'Play video' : `Watch on ${PLATFORM_LABEL[parsed.platform]}`} onClick={open} />
        </>
      )}
    </Card>
  );
}

function TikTokKitPost({ parsed, still }) {
  const handle = tiktokHandleFromUrl(parsed.href);
  const media = useTikTokMedia(parsed.id, handle);
  const [playing, setPlaying] = useState(false);
  const [stillOk, setStillOk] = useState(false);
  const [stillFailed, setStillFailed] = useState(false);
  const hasVideo = !!(media && media.video);
  const cover = (media && media.cover) || '';
  const open = () => {
    if (hasVideo) setPlaying(true);
    else window.open(parsed.href, '_blank', 'noopener,noreferrer');
  };
  return (
    <Card>
      {playing && hasVideo ? (
        <video src={media.video} poster={cover || still || undefined} controls autoPlay playsInline
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', background: '#111' }} />
      ) : (
        <>
          {!stillOk && !cover ? <Empty $platform="tiktok"><PlatformMark platform="tiktok" size={20} /></Empty> : null}
          {still && !stillFailed ? (
            <Still $on={stillOk} src={still} alt="" loading="lazy" decoding="async"
              onLoad={() => setStillOk(true)} onError={() => setStillFailed(true)} />
          ) : null}
          {/* Our stored copy: a muted loop while on screen, over the still once it loads. */}
          <TikTokVideo id={parsed.id} handle={handle} autoPlay={false} style={{ zIndex: 1 }} />
          <Overlay platform="tiktok" label={hasVideo ? 'Play video' : 'Watch on TikTok'} onClick={open} />
        </>
      )}
    </Card>
  );
}

const Card = styled.div`
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 9 / 16;
  overflow: hidden;
  isolation: isolate;
  background: ${p => (p.$profile ? 'linear-gradient(160deg, #2B2B2E 0%, #111113 100%)' : '#141416')};
  border-radius: 16px;
  box-shadow: 0 1px 2px rgba(17, 17, 17, .06), 0 10px 28px -12px rgba(17, 17, 17, .35);
  color: #fff;
  text-decoration: none;
  transform: translateZ(0);
  transition: transform .25s ease, box-shadow .25s ease;
  @media (hover: hover) {
    &:hover { transform: translateY(-2px); box-shadow: 0 1px 2px rgba(17,17,17,.06), 0 18px 36px -14px rgba(17,17,17,.45); }
    &:hover img { transform: scale(1.03); }
  }
  iframe, img, video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
    object-fit: cover;
    background: transparent;
  }
  img { transition: opacity .3s ease, transform .5s ease; }
`;

const Frame = styled.iframe`
  ${p => p.$ig ? `
    /* Instagram's embed has a header and caption: show only the video area, scaled to the card. */
    inset: auto !important;
    width: 326px !important;
    height: 640px !important;
    left: 50% !important;
    top: -54px !important;
    transform: translateX(-50%) scale(max(calc(100cqw / 326px), calc(100cqh / 326px)));
    transform-origin: top center;
  ` : ''}
`;

const Still = styled.img`
  z-index: 0;
  opacity: ${p => p.$on ? 1 : 0};
`;

const Empty = styled.span`
  position: absolute;
  inset: 0;
  z-index: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255,255,255,.45);
  background: radial-gradient(120% 80% at 50% 0%, rgba(255,255,255,.08), transparent 60%), #141416;
`;

const Hit = styled.button`
  position: absolute;
  inset: 0;
  z-index: 2;
  display: block;
  margin: 0;
  padding: 0;
  border: 0;
  cursor: pointer;
  background: transparent;
  -webkit-tap-highlight-color: transparent;
  &:focus-visible { outline: 3px solid rgba(255,255,255,.9); outline-offset: -3px; border-radius: 16px; }
  @media (hover: hover) { &:hover > span:nth-child(2) { transform: translate(-50%, -50%) scale(1.06); } }
`;

const Shade = styled.span`
  position: absolute;
  inset: 0;
  display: block;
  margin: 0;
  background: linear-gradient(180deg, rgba(0,0,0,.18) 0%, transparent 22%, transparent 60%, rgba(0,0,0,.42) 100%);
  pointer-events: none;
`;

const Play = styled.span`
  position: absolute;
  left: 50%;
  top: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  margin: 0;
  border-radius: 999px;
  transform: translate(-50%, -50%);
  background: rgba(255,255,255,.22);
  -webkit-backdrop-filter: blur(10px) saturate(140%);
  backdrop-filter: blur(10px) saturate(140%);
  border: 1px solid rgba(255,255,255,.45);
  color: #fff;
  box-shadow: 0 6px 20px rgba(0,0,0,.25);
  transition: transform .2s ease;
  pointer-events: none;
  svg { display: block; margin-left: 3px; filter: drop-shadow(0 1px 2px rgba(0,0,0,.25)); }
`;

const Badge = styled.span`
  position: absolute;
  left: 10px;
  top: 10px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  margin: 0;
  padding: 0 9px 0 8px;
  border-radius: 999px;
  background: rgba(0,0,0,.38);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  color: #fff;
  font: 600 11px/1 -apple-system, system-ui, 'Segoe UI', sans-serif;
  letter-spacing: .01em;
  pointer-events: none;
  svg { display: block; flex-shrink: 0; }
  i { font-style: normal; }
`;

const ProfileInner = styled.span`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin: 0;
  padding: 18px;
  text-align: center;
`;

const ProfileIcon = styled.span`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  margin: 0;
  border-radius: 999px;
  background: rgba(255,255,255,.12);
  border: 1px solid rgba(255,255,255,.22);
`;

const ProfileHandle = styled.span`
  display: block;
  margin: 0;
  font: 700 15px/1.2 -apple-system, system-ui, 'Segoe UI', sans-serif;
  color: #fff;
  word-break: break-word;
`;

const ProfileCta = styled.span`
  display: block;
  margin: 0;
  font: 500 12px/1.4 -apple-system, system-ui, 'Segoe UI', sans-serif;
  color: rgba(255,255,255,.72);
`;
