import React from 'react';
import styled, { ThemeProvider } from 'styled-components';
import { FaInstagram, FaShare, FaYoutube } from 'react-icons/fa';
import { FaTiktok } from 'react-icons/fa6';
import { categoryEmoji, categoryLabel } from '../constants/brandCategories';
import { kitBrandCta } from '../lib/kitBrandCta';
import { formatKitNumber, normalizePublicKit } from '../lib/publicKit';
import KitOwnerBar from './KitOwnerBar';
import { EXAMPLE_SLOTS, coverStyle, resolveCoverUrl, resolveThemeTokens, servicesForNiche, useKitFonts } from '../kit-builder/themes';
import { normalizeKitLayout } from '../kit-builder/templates';
import KitPostEmbed, { parseSocialUrl } from '../kit-builder/KitPostEmbed';
import { hasIntro } from './intro/IntroReel';
import IntroSpot, { IntroWorkTile } from './intro/IntroSpot';
import { Sparkles } from 'lucide-react';
import { CreatorAdsBlock, InviteCta, kitProgramCta } from './kit/CreatorAds';

const SOCIAL_META = {
  instagram: { Icon: FaInstagram, label: 'Instagram', color: '#E4405F' },
  tiktok: { Icon: FaTiktok, label: 'TikTok', color: '#111827' },
  youtube: { Icon: FaYoutube, label: 'YouTube', color: '#FF0000' },
};

function socialMeta(platform) {
  return SOCIAL_META[platform] || SOCIAL_META.instagram;
}

function mediaKey(url) {
  const parsed = parseSocialUrl(url);
  if (!parsed) return '';
  if (parsed.platform === 'tiktok' && parsed.id) return `tiktok:${parsed.id}`;
  const href = String(parsed.href || '');
  if (parsed.platform === 'instagram') {
    const code = (href.match(/\/(?:p|reel|reels|tv)\/([^/?]+)/i) || [])[1];
    if (code) return `instagram:${code.toLowerCase()}`;
  }
  if (parsed.platform === 'youtube') {
    try {
      const parsedUrl = new URL(href);
      const id = parsedUrl.searchParams.get('v')
        || (parsedUrl.pathname.match(/\/(?:embed|shorts|live)\/([^/]+)/) || [])[1];
      if (id) return `youtube:${id}`;
    } catch {
      /* use href fallback */
    }
  }
  return href.replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/i, '').toLowerCase();
}

function exampleWorkItems(theme = {}, posts = []) {
  const byKey = new Map();
  const push = (item) => {
    const raw = typeof item === 'string' ? { url: item } : (item || {});
    const parsed = parseSocialUrl(raw.url || raw.post_url);
    if (!parsed) return;
    const key = mediaKey(parsed.href);
    if (!key) return;
    const title = String(raw.title || '').trim();
    const description = String(raw.description || raw.body || '').trim();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { url: parsed.href, title, description });
      return;
    }
    if (!existing.title && title) existing.title = title;
    if (!existing.description && description) existing.description = description;
  };
  (Array.isArray(theme.example_posts) ? theme.example_posts : []).forEach(push);
  (Array.isArray(theme.examples) ? theme.examples : []).forEach(push);
  if (!byKey.size) {
    posts.forEach((post) => push(post?.post_url));
  }
  return Array.from(byKey.values()).slice(0, EXAMPLE_SLOTS);
}

function avgViewsFrom(posts = []) {
  const videoPosts = posts.filter((p) => (
    p.post_type === 'reel' || p.platform === 'tiktok' || p.platform === 'youtube'
  ));
  return videoPosts.length
    ? Math.round(videoPosts.reduce((sum, p) => sum + (p.views || 0), 0) / videoPosts.length)
    : 0;
}

function SocialMeta({ profiles = [], location, className }) {
  const filled = (profiles || []).filter((p) => p.url || p.handle);
  if (!filled.length && !location) return null;
  return (
    <CoverMeta className={className}>
      <SocialList>
        {filled.map((profile) => {
          const { Icon, label: platformLabel } = socialMeta(profile.platform);
          const label = profile.handle || platformLabel;
          const count = profile.followers ? formatKitNumber(profile.followers) : '';
          const inner = (
            <>
              <Icon size={14} aria-hidden="true" />
              <span>{label}{count ? ` · ${count}` : ''}</span>
            </>
          );
          return profile.url ? (
            <CoverSocial
              key={`${profile.platform}-${label}`}
              href={profile.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${platformLabel}${count ? ` ${count}` : ''}`}
            >
              {inner}
            </CoverSocial>
          ) : (
            <CoverSocial as="span" key={`${profile.platform}-${label}`}>{inner}</CoverSocial>
          );
        })}
      </SocialList>
      {location ? <span>{filled.length ? ' · ' : ''}{location}</span> : null}
    </CoverMeta>
  );
}

/** Phones only: once the hero is gone, a slim bar keeps "Send a brief" one tap away (hidden near the end CTA). */
function StickyBrief({ name, href, onClick, programHref, onProgramClick }) {
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const nearEnd = window.scrollY + window.innerHeight > doc.scrollHeight - 320;
      setShow(window.scrollY > Math.min(520, window.innerHeight * 0.7) && !nearEnd);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <StickyBar $show={show} aria-hidden={!show}>
      <span><i>Work with </i><b>{name}</b></span>
      <div className="acts">
        {programHref ? (
          <a className="program" href={programHref} onClick={onProgramClick} tabIndex={show ? 0 : -1}>
            <Sparkles size={14} aria-hidden="true" /> Creator program
          </a>
        ) : null}
        <a className="brief" href={href} onClick={onClick} tabIndex={show ? 0 : -1}>Send a brief</a>
      </div>
    </StickyBar>
  );
}

function PublicKitView({
  kit: rawKit,
  username,
  copied,
  preview = false,
  onShare,
  onSocialClick: _onSocialClick,
  onContactClick,
  onProgramClick,
}) {
  const kit = normalizePublicKit(rawKit);
  useKitFonts(kit?.theme?.font || 'playfair');
  if (!kit) return null;
  const tokens = resolveThemeTokens(kit.theme);
  const layout = normalizeKitLayout(kit.layout);
  const brandCta = kitBrandCta(username || kit.username);
  const handle = `@${String(username || kit.username || '').replace(/^@/, '')}`;
  const socials = (kit.socialProfiles || []).filter((p) => p.url || p.handle);
  const social = socials[0];
  const socialLabel = social?.handle || handle;
  const displayName = kit.displayName || handle;
  const headline = kit.headline || kit.tagline || '';
  // A bio that starts with the headline repeats it right under the cover: show only the rest.
  const about = [kit.about, kit.bio]
    .map((text) => {
      const t = String(text || '').trim();
      const h = String(headline || '').trim();
      return h && t.toLowerCase().startsWith(h.toLowerCase()) ? t.slice(h.length).replace(/^[\s.,·|–—-]+/, '') : t;
    })
    .find((text) => text && text !== headline) || '';
  const posts = kit.posts || [];
  const hasRates = !!(kit.ratesReel || kit.ratesTiktok || kit.ratesPhoto);
  const niche = kit.niches[0] || 'lifestyle';
  const services = (kit.theme.services && kit.theme.services.length)
    ? kit.theme.services
    : servicesForNiche(niche);
  const cover = resolveCoverUrl(kit.coverUrl || kit.theme?.cover_url);
  const perPlatformFollowers = socials.filter((p) => p.followers);

  const posterByKey = {};
  posts.forEach((post) => {
    const key = mediaKey(post.post_url);
    if (key && post.thumbnail_url) posterByKey[key] = post.thumbnail_url;
  });
  const workItems = exampleWorkItems(kit.theme, posts);
  const shownAvgViews = kit.avgViews > 0 ? kit.avgViews : avgViewsFrom(posts);
  // Audience numbers as a stat strip (big number, small label) instead of a row of pills.
  const stats = [
    ...(perPlatformFollowers.length
      ? perPlatformFollowers.map((pr) => {
        const meta = socialMeta(pr.platform);
        return { key: `f-${pr.platform}`, value: formatKitNumber(pr.followers), label: meta.label, icon: meta.Icon, color: meta.color, href: pr.url };
      })
      : (kit.followerCount ? [{ key: 'f', value: formatKitNumber(kit.followerCount), label: 'Followers' }] : [])),
    ...(shownAvgViews > 0 ? [{ key: 'views', value: formatKitNumber(shownAvgViews), label: 'Avg views' }] : []),
    ...(kit.likesCount ? [{ key: 'likes', value: formatKitNumber(kit.likesCount), label: 'Likes' }] : []),
    ...(kit.videoCount ? [{ key: 'videos', value: formatKitNumber(kit.videoCount), label: 'Videos' }] : []),
  ].slice(0, 4);
  const logos = kit.theme.brand_logos || [];
  const testimonials = Array.isArray(kit.theme.testimonials) ? kit.theme.testimonials : [];
  // 30-second intro: a story player on the right of the hero on desktop, a story ring under the name on phones.
  const intro = hasIntro(kit.intro) ? kit.intro : null;
  const introReel = intro ? (
    <IntroCol $preview={preview}>
      <IntroSpot intro={intro} preview={preview} />
    </IntroCol>
  ) : null;


  const adsPoster = workItems.map((item) => posterByKey[mediaKey(item.url)]).find(Boolean)
    || posts.map((p) => p.thumbnail_url).find(Boolean) || cover;
  const adsBlock = !preview ? (
    <CreatorAdsBlock displayName={displayName} username={username || kit.username} poster={adsPoster}
      onClick={() => onProgramClick?.('block')} />
  ) : null;
  const workSection = (
    <>
    <Section>
      <Kicker>My work</Kicker>
      <DisplayTitle>Example videos</DisplayTitle>
      {workItems.length > 0 || intro ? (
        <VideoRow $count={workItems.length + (intro ? 1 : 0)}>
          {intro ? (
            <WorkCard key="intro">
              <IntroWorkTile intro={intro} />
            </WorkCard>
          ) : null}
          {workItems.map((item) => (
            <WorkCard key={item.url}>
              <KitPostEmbed url={item.url} poster={posterByKey[mediaKey(item.url)]} />
              {item.title ? <WorkTitle>{item.title}</WorkTitle> : null}
              {item.description ? <WorkText>{item.description}</WorkText> : null}
            </WorkCard>
          ))}
        </VideoRow>
      ) : (
        <EmptyWork>
          <strong>Your videos will live here</strong>
          <span>Paste Instagram, TikTok, or YouTube links. They show as a clean grid — not the platform player chrome.</span>
        </EmptyWork>
      )}
    </Section>
    {adsBlock}
    </>
  );

  const packagesSection = (kit.gifted || hasRates) ? (
    <Section>
      <Kicker>Packages</Kicker>
      <Title>How to work together</Title>
      <PackageGrid $count={[kit.ratesReel > 0, kit.ratesTiktok > 0, kit.ratesPhoto > 0, !!kit.gifted].filter(Boolean).length}>
        {kit.ratesReel > 0 && (
          <PackageCard>
            <em>UGC video</em>
            <b>from ${kit.ratesReel.toLocaleString()}</b>
            <span>Short-form video for your ads, site or socials.</span>
          </PackageCard>
        )}
        {kit.ratesTiktok > 0 && (
          <PackageCard>
            <em>TikTok</em>
            <b>from ${kit.ratesTiktok.toLocaleString()}</b>
            <span>TikTok-native UGC. Usage rights agreed per brief.</span>
          </PackageCard>
        )}
        {kit.ratesPhoto > 0 && (
          <PackageCard>
            <em>Stills</em>
            <b>from ${kit.ratesPhoto.toLocaleString()}</b>
            <span>Product photos for ads, site and socials.</span>
          </PackageCard>
        )}
        {kit.gifted && (
          <PackageCard>
            <em>Also open to</em>
            <b>Product seeding</b>
            <span>Send the product for an honest first video.</span>
          </PackageCard>
        )}
      </PackageGrid>
    </Section>
  ) : null;

  const aboutSection = (
    <Section>
      <AboutGrid $hasPortrait={!!kit.avatarUrl}>
        {kit.avatarUrl ? (
          <Portrait>
            <img src={kit.avatarUrl} alt={displayName} />
          </Portrait>
        ) : null}
        <div>
          <Kicker>About me</Kicker>
          <Title>{`Hi, I’m ${displayName}`}</Title>
          {about ? <Copy>{about}</Copy> : null}
          {stats.length ? (
            <StatRow>
              {stats.map((st) => (
                <Stat key={st.key} as={st.href ? 'a' : 'div'} href={st.href || undefined}
                  target={st.href ? '_blank' : undefined} rel={st.href ? 'noopener noreferrer' : undefined}>
                  <strong>{st.value}</strong>
                  <small>{st.icon ? <st.icon size={11} color={st.color} aria-hidden="true" /> : null}{st.label}</small>
                </Stat>
              ))}
            </StatRow>
          ) : null}
          <MetaRow>
            {kit.niches.slice(0, 4).map((n) => (
              <Chip key={n}><span aria-hidden="true">{categoryEmoji(n)}</span>{categoryLabel(n)}</Chip>
            ))}
            {kit.email ? <Chip as="a" href={`mailto:${kit.email}`} $email>{kit.email}</Chip> : null}
          </MetaRow>
        </div>
      </AboutGrid>
    </Section>
  );

  const servicesSection = services.length ? (
    <Section>
      <Kicker>What I make</Kicker>
      <DisplayTitle>Content brands can actually run</DisplayTitle>
      <ServiceGrid>
        {services.map((item) => (
          <ServiceCard key={item.title}>
            <b>{item.title}</b>
            <span>{item.body}</span>
          </ServiceCard>
        ))}
      </ServiceGrid>
    </Section>
  ) : null;

  const brandsSection = (logos.length || kit.brands.length) ? (
    <Section $center>
      <DisplayTitle $accent>Previously worked with</DisplayTitle>
      {logos.length ? (
        <LogoWall>
          {logos.map((item) => (
            <LogoItem key={item.logo_url} title={item.name || undefined}>
              <img src={item.logo_url} alt={item.name || 'Brand'} />
            </LogoItem>
          ))}
        </LogoWall>
      ) : (
        <Wordmarks>
          {kit.brands.map((b) => <span key={b}>{b}</span>)}
        </Wordmarks>
      )}
    </Section>
  ) : null;

  const testimonialsSection = testimonials.length ? (
    <Section>
      <Kicker>Testimonials</Kicker>
      <DisplayTitle>What brands say</DisplayTitle>
      <TestimonialGrid $count={testimonials.length}>
        {testimonials.map((item, i) => (
          <TestimonialCard key={`t-${i}`}>
            <Quote>“{item.quote}”</Quote>
            {(item.name || item.role) ? (
              <Cite>
                {item.name ? <b>{item.name}</b> : null}
                {item.name && item.role ? ' · ' : null}
                {item.role || null}
              </Cite>
            ) : null}
          </TestimonialCard>
        ))}
      </TestimonialGrid>
    </Section>
  ) : null;

  return (
    <ThemeProvider theme={tokens}>
      <Page data-kit-root $t={tokens} $preview={preview}>
        {!preview ? <KitOwnerBar username={username || kit.username} /> : null}
        {layout !== 'gallery' && (
          <Cover $preview={preview} $src={cover}>
            <CoverShade />
            <CoverBar>
              <Eyebrow>UGC portfolio</Eyebrow>
              {onShare ? (
                <ShareBtn type="button" onClick={onShare}>
                  <FaShare size={12} />
                  {copied ? 'Copied' : 'Share portfolio'}
                </ShareBtn>
              ) : <span />}
            </CoverBar>
            <CoverRow $intro={!!intro && preview}>
            <CoverCopy>
              <Name as={preview ? 'h2' : undefined}>{displayName}</Name>
              {headline ? <Lead>{headline}</Lead> : null}
              {socials.length ? (
                <SocialMeta profiles={socials} location={kit.location} />
              ) : (
                <CoverMeta>
                  {social?.url ? (
                    <CoverSocial href={social.url} target="_blank" rel="noopener noreferrer">{socialLabel}</CoverSocial>
                  ) : socialLabel}
                  {kit.location ? ` · ${kit.location}` : ''}
                  {!perPlatformFollowers.length && kit.followerCount ? ` · ${formatKitNumber(kit.followerCount)}` : ''}
                </CoverMeta>
              )}
              <CtaRow>
                <CoverCta href={brandCta} onClick={onContactClick}>Let’s work together</CoverCta>
                {!preview ? (
                  <InviteCta $onCover href={kitProgramCta(username || kit.username, 'hero')} onClick={() => onProgramClick?.('hero')}>
                    <Sparkles size={15} aria-hidden="true" /> Invite to creator program
                  </InviteCta>
                ) : null}
              </CtaRow>
              {intro && !preview ? <IntroUnderCta>{introReel}</IntroUnderCta> : null}
            </CoverCopy>
            {preview ? introReel : null}
            </CoverRow>
          </Cover>
        )}

        <Site>
          {layout === 'gallery' && (
            <GalleryHead>
              <div>
                <Name as={preview ? 'h2' : undefined}>{displayName}</Name>
                {headline ? <Lead $ink>{headline}</Lead> : null}
                <SocialMeta profiles={socials} location={kit.location} />
              </div>
              <CoverCta href={brandCta} onClick={onContactClick}>Let’s work together</CoverCta>
            </GalleryHead>
          )}
          {layout === 'gallery' && introReel ? <GalleryIntro>{introReel}</GalleryIntro> : null}

          {layout === 'ratecard' ? (
            <>
              {packagesSection}
              {aboutSection}
              {workSection}
              {servicesSection}
              {brandsSection}
              {testimonialsSection}
            </>
          ) : layout === 'gallery' ? (
            <>
              {workSection}
              {aboutSection}
              {servicesSection}
              {packagesSection}
              {brandsSection}
              {testimonialsSection}
            </>
          ) : (
            <>
              {aboutSection}
              {servicesSection}
              {workSection}
              {brandsSection}
              {testimonialsSection}
              {packagesSection}
            </>
          )}

          <CTA>
            <div>
              <CTATitle>Want to work with {displayName}?</CTATitle>
              <CTASub>
                {hasRates && kit.gifted ? 'Send a UGC brief or your product in one step.'
                  : kit.gifted ? 'Send your product in one step.' : 'Send a UGC brief in one step.'}
                {' '}{displayName} replies straight to your inbox.
              </CTASub>
            </div>
            <CtaRow $end>
              {!preview ? (
                <InviteCta href={kitProgramCta(username || kit.username, 'footer')} onClick={() => onProgramClick?.('footer')}>
                  <Sparkles size={15} aria-hidden="true" /> Invite to creator program
                </InviteCta>
              ) : null}
              <CoverCta href={brandCta} onClick={onContactClick}>Send a brief</CoverCta>
            </CtaRow>
          </CTA>
          {!preview ? (
            <StickyBrief
              name={displayName}
              href={brandCta}
              onClick={onContactClick}
              programHref={kitProgramCta(username || kit.username, 'sticky')}
              onProgramClick={() => onProgramClick?.('sticky')}
            />
          ) : null}
          <Footer>
            <span>newcollab.co/kit/{kit.username}</span>
            <BrandLink href="https://newcollab.co">Portfolio by <b>Newcollab</b></BrandLink>
          </Footer>
        </Site>
      </Page>
    </ThemeProvider>
  );
}

export default PublicKitView;

const Page = styled.div`
  --kit-bg: ${p => p.$t.bg};
  --kit-surface: ${p => p.$t.surface};
  --kit-ink: ${p => p.$t.ink};
  --kit-muted: ${p => p.$t.muted};
  --kit-line: ${p => p.$t.line};
  --kit-accent: ${p => p.$t.accent};
  --kit-overlay: ${p => p.$t.overlay};
  --kit-radius: ${p => p.$t.radius}px;
  min-height: ${p => p.$preview ? 'auto' : '100vh'};
  background: var(--kit-bg);
  color: var(--kit-ink);
  font-family: ${p => p.$t.bodyFont} !important;
  overflow-x: hidden;
  -webkit-font-smoothing: antialiased;
  -webkit-text-size-adjust: 100%;
`;

const Cover = styled.header`
  position: relative;
  overflow: hidden;
  color: #fff;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background-color: ${p => coverStyle(p.$src).backgroundColor};
  background-image: ${p => coverStyle(p.$src).backgroundImage};
  background-size: ${p => coverStyle(p.$src).backgroundSize};
  background-position: ${p => coverStyle(p.$src).backgroundPosition};
  background-repeat: ${p => coverStyle(p.$src).backgroundRepeat};
  width: 100%;
  flex-shrink: 0;
  ${p => p.$preview ? `
    min-height: 240px;
  ` : `
    min-height: 420px;
    min-height: clamp(400px, 52vh, 560px);
  `}
  @media (max-width: 640px) {
    ${p => p.$preview ? `
      min-height: 200px;
    ` : `
      min-height: 360px;
      min-height: clamp(340px, 46vh, 480px);
    `}
  }
`;
const CoverShade = styled.div`
  position: absolute; inset: 0; background: var(--kit-overlay);
`;
const CoverBar = styled.div`
  position: relative; z-index: 1;
  display: flex; justify-content: space-between; align-items: center;
  padding: 22px 28px 0;
  @media (max-width: 640px) { padding: 16px 20px 0; }
`;
const Eyebrow = styled.div`
  font-size: 11px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; opacity: .85;
  font-family: ${p => p.theme.bodyFont} !important;
`;
const ShareBtn = styled.button`
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 44px; min-width: 44px;
  background: rgba(255,255,255,.12); color: #fff; border: 1px solid rgba(255,255,255,.25);
  font: 500 13px/1 ${p => p.theme.bodyFont};
  padding: 8px 14px; border-radius: 999px; cursor: pointer;
`;
const CoverCopy = styled.div`
  position: relative; z-index: 1;
  padding: 48px 28px 56px;
  max-width: 760px;
  @media (max-width: 640px) { padding: 32px 20px 44px; }
`;
// Only used with an intro: without one the cover renders exactly as before (CoverCopy alone, display: contents).
const CoverRow = styled.div`
  ${p => p.$intro ? `
    position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 32px;
    padding-right: 28px;
    > :first-child { flex: 1; min-width: 0; }
    @media (max-width: 899px) {
      flex-direction: column; align-items: stretch; gap: 0; padding: 0 20px 28px;
      > :first-child { padding-left: 0; padding-right: 0; padding-bottom: 20px; }
    }
  ` : 'display: contents;'}
`;
// Live portfolio: the story ring sits under "Let's work together" at every width.
const IntroUnderCta = styled.div`
  margin-top: 22px;
  > div { width: auto !important; padding: 0 !important; }
`;
// Chapter buttons and the story ring sit on the dark cover here.
const IntroCol = styled.div`
  flex-shrink: 0; width: ${p => p.$preview ? '200px' : 'min(316px, 34vw)'}; padding: 28px 0 32px;
  --intro-chip-ink: #fff; --intro-chip-bg: rgba(255,255,255,.12); --intro-chip-line: rgba(255,255,255,.3);
  --intro-chip-active-bg: #fff; --intro-chip-active-ink: #111827;
  --intro-ring-ink: #fff; --intro-ring-gap: rgba(0,0,0,.55);
  @media (max-width: 899px) { width: ${p => p.$preview ? '200px' : '100%'}; padding: 0; }
`;
const GalleryIntro = styled.div`
  padding: 0 28px 8px; display: flex; justify-content: center;
  > div {
    width: min(316px, 100%); padding: 0;
    --intro-chip-ink: var(--kit-ink); --intro-chip-bg: var(--kit-surface); --intro-chip-line: var(--kit-line);
    --intro-chip-active-bg: var(--kit-ink); --intro-chip-active-ink: var(--kit-bg);
    --intro-ring-ink: var(--kit-ink); --intro-ring-gap: var(--kit-bg);
  }
  @media (max-width: 899px) { padding: 0 20px 8px; justify-content: flex-start; > div { width: 100%; } }
`;
const Name = styled.h1`
  margin: 0;
  font-family: ${p => p.theme.headlineFont} !important;
  font-weight: ${p => p.theme.headlineWeight || 500} !important;
  font-style: ${p => p.theme.headlineItalic ? 'italic' : 'normal'};
  font-size: clamp(32px, 6vw, 64px); line-height: 1.02; letter-spacing: -.03em;
`;
const Lead = styled.p`
  margin: 14px 0 0; max-width: 36rem; font-size: 18px; line-height: 1.45;
  font-family: ${p => p.theme.bodyFont} !important;
  color: ${p => p.$ink ? 'var(--kit-ink)' : 'rgba(255,255,255,.92)'};
  @media (max-width: 640px) { font-size: 16px; }
`;
const CoverMeta = styled.div`
  margin-top: 12px; font-size: 12px; letter-spacing: .04em; text-transform: uppercase; opacity: .85;
  font-family: ${p => p.theme.bodyFont} !important;
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px;
`;
const SocialList = styled.span`
  display: inline-flex; flex-wrap: wrap; align-items: center; gap: 8px 12px;
`;
const CoverSocial = styled.a`
  color: inherit; text-decoration: none;
  display: inline-flex; align-items: center; gap: 6px;
  letter-spacing: .04em;
  svg { flex-shrink: 0; display: block; }
  &:hover { text-decoration: underline; }
`;
const CoverCta = styled.a`
  display: inline-flex; align-items: center; justify-content: center;
  width: max-content; max-width: 100%;
  margin-top: 24px; min-height: 44px;
  background: ${p => p.theme.accent}; color: ${p => p.theme.accentInk};
  text-decoration: none; font-weight: 600 !important; font-size: 13px; padding: 12px 20px;
  border-radius: 999px;
  font-family: ${p => p.theme.bodyFont} !important;
`;

const CtaRow = styled.div`
  display: flex; flex-wrap: wrap; align-items: center; gap: 10px;
  margin-top: ${(p) => (p.$end ? '0' : '24px')};
  justify-content: ${(p) => (p.$end ? 'flex-end' : 'flex-start')};
  > a { margin-top: 0 !important; }
  @media (max-width: 640px) { justify-content: flex-start; }
`;
const Site = styled.div`
  max-width: 880px; margin: 0 auto; padding: 40px 0 56px;
  @media (max-width: 640px) { padding: 28px 0 40px; }
`;
const GalleryHead = styled.div`
  display: flex; justify-content: space-between; align-items: flex-end; gap: 20px;
  padding: 12px 28px 24px;
  ${CoverCta} { margin-top: 0; }
  @media (max-width: 640px) {
    flex-direction: column; align-items: flex-start; padding: 8px 20px 20px;
  }
`;
const Section = styled.section`
  padding: 40px 28px;
  & + & { border-top: 1px solid color-mix(in srgb, var(--kit-line) 55%, transparent); }
  text-align: ${p => p.$center ? 'center' : 'left'};
  @media (max-width: 640px) { padding: 28px 20px; }
`;
const Kicker = styled.div`
  font-size: 11px; font-weight: 700 !important; letter-spacing: .14em; text-transform: uppercase;
  color: var(--kit-accent); margin-bottom: 8px;
  font-family: ${p => p.theme.bodyFont} !important;
`;
const Title = styled.h2`
  margin: 0 0 14px;
  font-family: ${p => p.theme.headlineFont} !important;
  font-weight: ${p => p.theme.headlineWeight || 500} !important;
  font-style: ${p => p.theme.headlineItalic ? 'italic' : 'normal'};
  font-size: clamp(24px, 4vw, 34px); letter-spacing: -.03em; line-height: 1.15;
`;
const DisplayTitle = styled.h2`
  margin: 0 0 22px;
  font-family: ${p => p.theme.headlineFont} !important;
  font-weight: ${p => p.theme.headlineWeight || 500} !important;
  font-style: italic;
  font-size: clamp(24px, 4vw, 34px);
  letter-spacing: -.02em;
  line-height: 1.2;
  color: ${p => p.$accent ? p.theme.accent : 'var(--kit-ink)'};
`;
const Copy = styled.p`
  margin: 0 0 16px; font-size: 16px; line-height: 1.65; color: var(--kit-muted); max-width: 40rem;
  font-family: ${p => p.theme.bodyFont} !important;
`;
const AboutGrid = styled.div`
  display: grid;
  grid-template-columns: ${p => p.$hasPortrait ? '132px minmax(0, 1fr)' : '1fr'};
  gap: 28px;
  align-items: center;
  @media (max-width: 720px) {
    grid-template-columns: 1fr;
    gap: 18px;
    align-items: start;
  }
`;
// Round: social avatars arrive square or already cut to a circle, and a circle frame suits both.
const Portrait = styled.div`
  width: 132px;
  height: 132px;
  flex-shrink: 0;
  overflow: hidden;
  border-radius: 999px;
  background: var(--kit-surface);
  border: 4px solid var(--kit-surface);
  box-shadow: 0 0 0 1px var(--kit-line), 0 12px 30px -14px rgba(17, 17, 17, .35);
  img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 999px; transform: scale(1.04); }
  span { display: grid; place-items: center; height: 100%; font-size: 32px; color: var(--kit-muted); }
  @media (max-width: 720px) { width: 104px; height: 104px; }
`;
const StatRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  margin: 4px 0 18px;
  border: 1px solid var(--kit-line);
  border-radius: var(--kit-radius);
  background: var(--kit-surface);
  overflow: hidden;
  width: max-content;
  max-width: 100%;
  @media (max-width: 640px) { width: 100%; }
`;
const Stat = styled.div`
  flex: 1 1 0;
  min-width: 96px;
  padding: 12px 18px;
  color: inherit;
  text-decoration: none;
  & + & { border-left: 1px solid var(--kit-line); }
  strong {
    display: block;
    font-family: ${p => p.theme.headlineFont} !important;
    font-weight: ${p => p.theme.headlineWeight || 600} !important;
    font-size: 22px;
    line-height: 1.1;
    letter-spacing: -.02em;
  }
  small {
    display: inline-flex; align-items: center; gap: 5px; margin-top: 4px;
    font-size: 11px; font-weight: 600 !important; letter-spacing: .06em; text-transform: uppercase;
    color: var(--kit-muted);
    font-family: ${p => p.theme.bodyFont} !important;
  }
  svg { flex-shrink: 0; display: block; }
  @media (max-width: 640px) { min-width: 0; padding: 12px 12px; strong { font-size: 19px; } }
`;
const MetaRow = styled.div` display: flex; flex-wrap: wrap; gap: 8px; `;
const Chip = styled.span`
  display: inline-flex; align-items: center; gap: 6px;
  border: 1px solid ${p => p.$email ? 'var(--kit-accent)' : 'var(--kit-line)'};
  background: ${p => p.$email ? 'transparent' : 'var(--kit-surface)'};
  padding: 6px 11px; border-radius: 999px; font-size: 12px; font-weight: 600 !important;
  font-family: ${p => p.theme.bodyFont} !important;
  color: inherit; text-decoration: none;
  svg { flex-shrink: 0; display: block; }
`;
const ServiceGrid = styled.div`
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;
  @media (max-width: 720px) { grid-template-columns: 1fr; }
`;
const ServiceCard = styled.div`
  background: var(--kit-surface); border: 1px solid var(--kit-line);
  border-radius: var(--kit-radius); padding: 18px 16px;
  b {
    display: block;
    font-family: ${p => p.theme.headlineFont} !important;
    font-size: 22px;
    font-weight: ${p => p.theme.headlineWeight || 500} !important;
    margin-bottom: 8px;
  }
  span { display: block; font-size: 14px; line-height: 1.5; color: var(--kit-muted); font-family: ${p => p.theme.bodyFont} !important; }
`;
// Example videos: an even grid on wide screens (up to 4 across), a swipe row with a peek of the next card on
// phones. One or two videos stay a comfortable size instead of stretching.
const VideoRow = styled.div`
  display: grid;
  grid-template-columns: repeat(${p => Math.min(p.$count, 4)}, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
  max-width: ${p => Math.min(p.$count, 4) * 228}px;
  @media (max-width: 640px) {
    display: flex;
    gap: 12px;
    max-width: none;
    margin: 0 -20px;
    padding: 2px 20px 10px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding: 0 20px;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    &::-webkit-scrollbar { display: none; }
  }
`;
const WorkCard = styled.figure`
  margin: 0;
  min-width: 0;
  text-align: left;
  color: var(--kit-ink);
  @media (max-width: 640px) {
    flex: 0 0 min(58vw, 240px);
    scroll-snap-align: start;
  }
`;
const WorkTitle = styled.figcaption`
  display: block;
  margin-top: 10px;
  color: var(--kit-ink);
  font-family: ${p => p.theme.headlineFont} !important;
  font-size: 15px;
  font-weight: ${p => p.theme.headlineWeight || 500} !important;
  line-height: 1.25;
  word-break: break-word;
`;
const WorkText = styled.p`
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--kit-muted);
  font-family: ${p => p.theme.bodyFont} !important;
  word-break: break-word;
`;
const LogoWall = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 28px 36px;
  max-width: 820px;
  margin: 0 auto;
  padding: 8px 8px 4px;
  @media (max-width: 640px) { gap: 22px 24px; }
`;
const LogoItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 42px;
  max-width: 150px;
  img {
    display: block;
    max-height: 42px;
    max-width: 150px;
    width: auto;
    height: auto;
    object-fit: contain;
    filter: ${p => p.theme.id === 'ink' ? 'grayscale(1) invert(1)' : 'grayscale(1) contrast(1.15)'};
  }
`;
const Wordmarks = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px 28px;
  max-width: 720px;
  margin: 0 auto;
  span {
    font-family: ${p => p.theme.headlineFont} !important;
    font-size: 22px;
    font-weight: 500 !important;
    letter-spacing: -.02em;
  }
`;
const TestimonialGrid = styled.div`
  display: grid;
  grid-template-columns: ${p => (p.$count > 1 ? 'repeat(2, minmax(0, 1fr))' : '1fr')};
  gap: 28px 48px;
  @media (max-width: 640px) { grid-template-columns: 1fr; gap: 28px; }
`;
const TestimonialCard = styled.blockquote`
  margin: 0;
  padding: 0;
  background: none;
  border: 0;
`;
const Quote = styled.p`
  margin: 0;
  font-size: 18px;
  line-height: 1.5;
  color: var(--kit-ink);
  font-family: ${p => p.theme.headlineFont} !important;
  font-style: italic;
  font-weight: ${p => p.theme.headlineWeight || 500} !important;
`;
const Cite = styled.footer`
  margin-top: 14px;
  font-size: 13px;
  font-weight: 600 !important;
  color: var(--kit-muted);
  font-family: ${p => p.theme.bodyFont} !important;
  font-style: normal;
  b { color: var(--kit-ink); font-weight: 700 !important; }
`;
const EmptyWork = styled.div`
  border: 1px dashed var(--kit-line); border-radius: var(--kit-radius); padding: 22px;
  strong { display: block; margin-bottom: 6px; }
  span { color: var(--kit-muted); font-size: 14px; line-height: 1.5; }
`;
const PackageGrid = styled.div`
  display: grid; grid-template-columns: repeat(${p => (p.$count === 1 ? 1 : p.$count === 3 ? 3 : 2)}, minmax(0, 1fr)); gap: 12px;
  @media (max-width: 860px) { grid-template-columns: repeat(${p => (p.$count === 1 ? 1 : 2)}, minmax(0, 1fr)); }
  @media (max-width: 640px) { grid-template-columns: 1fr; }
`;
const PackageCard = styled.div`
  background: var(--kit-surface); border: 1px solid var(--kit-line);
  border-radius: var(--kit-radius); padding: 18px 16px;
  em { display: block; font-style: normal; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: var(--kit-accent); }
  b {
    display: block;
    font-family: ${p => p.theme.headlineFont} !important;
    font-size: 28px;
    font-weight: ${p => p.theme.headlineWeight || 500} !important;
    margin: 6px 0;
  }
  span { color: var(--kit-muted); font-size: 14px; line-height: 1.45; }
`;
const CTA = styled.div`
  margin: 24px 28px 0; padding: 28px; border-radius: var(--kit-radius);
  ${CoverCta} { white-space: nowrap; flex-shrink: 0; }
  background: var(--kit-surface); border: 1px solid var(--kit-line);
  display: flex; justify-content: space-between; align-items: center; gap: 20px;
  ${CoverCta} { margin-top: 0; }
  @media (max-width: 640px) {
    margin: 8px 20px 0; flex-direction: column; align-items: flex-start;
  }
`;
const CTATitle = styled.div`
  font-family: ${p => p.theme.headlineFont} !important;
  font-weight: ${p => p.theme.headlineWeight || 500} !important;
  font-size: clamp(22px, 5vw, 28px); line-height: 1.1;
`;
const CTASub = styled.div`
  margin-top: 6px; color: var(--kit-muted); font-size: 14px;
`;
const Footer = styled.footer`
  display: flex; justify-content: space-between; gap: 12px;
  padding: 28px 28px 0; font-size: 12px; color: var(--kit-muted);
  b { color: var(--kit-accent); font-weight: 600 !important; }
  @media (max-width: 640px) {
    padding: 22px 20px 0; flex-wrap: wrap;
  }
`;
const StickyBar = styled.div`
  display: none;
  @media (max-width: 640px) {
    position: fixed; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 50;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 7px 7px 7px 16px; border-radius: 999px;
    background: color-mix(in srgb, var(--kit-surface) 88%, transparent);
    -webkit-backdrop-filter: blur(14px) saturate(140%); backdrop-filter: blur(14px) saturate(140%);
    border: 1px solid var(--kit-line);
    box-shadow: 0 12px 32px -12px rgba(17,17,17,.35);
    transform: translateY(${p => (p.$show ? '0' : '140%')});
    opacity: ${p => (p.$show ? 1 : 0)};
    transition: transform .28s ease, opacity .28s ease;
    > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; color: var(--kit-muted); font-family: ${p => p.theme.bodyFont} !important; }
    i { font-style: normal; }
    b { color: var(--kit-ink); font-weight: 700 !important; }
    .acts { flex-shrink: 0; display: flex; align-items: center; gap: 6px; }
    a {
      display: inline-flex; align-items: center; gap: 5px; min-height: 40px; padding: 0 14px; border-radius: 999px;
      text-decoration: none; font: 600 13px/1 ${p => p.theme.bodyFont}; white-space: nowrap;
    }
    .brief { background: ${p => p.theme.accent}; color: ${p => p.theme.accentInk}; }
    .program {
      color: var(--kit-ink); padding: 0 12px;
      background: color-mix(in srgb, var(--kit-accent) 12%, var(--kit-surface));
      border: 1px solid color-mix(in srgb, var(--kit-accent) 40%, transparent);
      svg { color: var(--kit-accent); flex: none; }
    }
  }
  @media (max-width: 420px) { i { display: none; } }
  @media (max-width: 370px) { > span { display: none; } justify-content: center; padding-left: 7px; }
`;
const BrandLink = styled.a`
  color: inherit; text-decoration: none;
  &:hover b { text-decoration: underline; }
`;
