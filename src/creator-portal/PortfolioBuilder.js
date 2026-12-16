import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { message } from 'antd';
import { FaEye, FaLock } from 'react-icons/fa';
import { Play } from 'lucide-react';
import { apiClient, getRuntimeApiUrl } from '../config/api';
import UpgradeModal from './UpgradeModal';
import KitStudioEditor, { STUDIO_FONT, cleanSocialHandle, primarySocial, seedSocialProfiles } from '../kit-builder/KitStudioEditor';
import { matchOfferId, ratesFromDraft } from '../kit-builder/pricingOffers';
import { COVER_SAMPLES, normalizeExamples, normalizeKitTheme, resolveCoverUrl } from '../kit-builder/themes';
import KitLoading from '../kit-builder/KitLoading';
import { normalizeKitLayout } from '../kit-builder/templates';
import { clearKitDraft, readKitDraft } from '../kit-builder/draft';
import PortfolioCoach from '../kit-builder/PortfolioCoach';
import PortfolioStrengthCard from '../kit-builder/PortfolioStrengthCard';
import { introDone, portfolioStrength } from '../kit-builder/portfolioStrength';
import IntroRecorder from './intro/IntroRecorder';
import { INTRO_NAME, introStatusBadge } from './intro/introScript';

const COACH_SEEN_KEY = 'nc_portfolio_coach_seen';

function coachSeen() {
  try { return !!window.localStorage.getItem(COACH_SEEN_KEY); } catch { return true; }
}

function markCoachSeen() {
  try { window.localStorage.setItem(COACH_SEEN_KEY, String(Date.now())); } catch { /* private mode */ }
}

function followerString(user, settings) {
  const n = Number(
    settings?.social_follower_count
    || settings?.follower_count
    || user?.social_follower_count
    || user?.followers_count
    || user?.followers
    || 0
  ) || 0;
  return n ? String(n) : '';
}

function seedKitSocialProfiles(theme, settings, user) {
  const officialPlatform = String(settings?.social_platform || user?.social_platform || '').toLowerCase();
  const officialHandle = String(settings?.social_handle || user?.social_handle || '').replace(/^@+/, '');
  const officialFollowers = followerString(user, settings);
  const existing = Array.isArray(theme?.social_profiles) ? theme.social_profiles : [];
  if (existing.length) {
    return existing.map((row) => {
      if ((row.platform || '').toLowerCase() !== 'tiktok') return row;
      return {
        ...row,
        handle: row.handle || officialHandle,
        followers: String(row.followers || '').replace(/[^\d]/g, '') || officialFollowers,
      };
    });
  }
  if (officialPlatform === 'tiktok' && officialHandle) {
    return [{
      platform: 'tiktok',
      handle: officialHandle,
      followers: officialFollowers,
    }];
  }
  return existing;
}

function draftToSettingsPatch(draft, currentUser) {
  const profiles = seedSocialProfiles(draft.socialProfiles || draft.social_profiles, draft);
  const primary = primarySocial(profiles);
  const profileFollowers = profiles
    .map((row) => Number(String(row.followers || '').replace(/[^\d]/g, '')) || 0)
    .filter(Boolean);
  const followers = profileFollowers.length
    ? Math.max(...profileFollowers)
    : Number(String(draft.followers || '').replace(/[^\d]/g, ''))
      || Number(currentUser?.social_follower_count || currentUser?.followers_count || currentUser?.followers || 0)
      || 0;
  const rates = ratesFromDraft(draft, followers);
  const social_handle = cleanSocialHandle(primary.handle || draft.handle);
  const social_platform = primary.platform || draft.socialPlatform || '';
  const social_profiles = profiles
    .filter((row) => cleanSocialHandle(row.handle))
    .map((row) => ({
      platform: row.platform,
      handle: cleanSocialHandle(row.handle),
      followers: String(row.followers || '').replace(/[^\d]/g, '').slice(0, 10),
      url: row.platform === 'tiktok'
        ? `https://tiktok.com/@${cleanSocialHandle(row.handle)}`
        : row.platform === 'youtube'
          ? `https://youtube.com/@${cleanSocialHandle(row.handle)}`
          : `https://instagram.com/${cleanSocialHandle(row.handle)}`,
    }));
  return {
    kit_layout: normalizeKitLayout(draft.layout),
    rates_reel: rates.reel || null,
    rates_tiktok: rates.tiktok || null,
    rates_photo: rates.photo || null,
    rates_gifted: rates.gifted,
    kit_theme: normalizeKitTheme({
      look: draft.look,
      font: draft.font,
      accent: draft.accent,
      cover_url: draft.cover_url,
      display_name: draft.name,
      headline: draft.headline,
      about: draft.about,
      location: draft.location,
      email: draft.email,
      social_platform,
      social_handle,
      social_profiles,
      examples: Array.isArray(draft.example_posts) && draft.example_posts.length
        ? draft.example_posts
        : draft.examples,
      example_posts: Array.isArray(draft.example_posts) && draft.example_posts.length
        ? draft.example_posts
        : draft.examples,
      brand_logos: draft.brand_logos,
      testimonials: draft.testimonials,
      services: draft.services,
    }),
  };
}

const PortfolioBuilder = ({ currentUser }) => {
  const [loading, setLoading] = useState(true);
  const [kitSettings, setKitSettings] = useState(null);
  const [kitViews, setKitViews] = useState({ views_this_week: 0, recent: [] });
  const [subscriptionTier, setSubscriptionTier] = useState('free');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [studioReady, setStudioReady] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  // 30-second intro (GET /api/creator/intro): drives the intro card, the coach step and the strength score.
  const [intro, setIntro] = useState(null);
  const [introOpen, setIntroOpen] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('intro') === '1',
  );
  const saveTimer = useRef(null);
  const latestDraft = useRef(null);
  const saveChain = useRef(Promise.resolve());

  const isPro = subscriptionTier === 'pro' || subscriptionTier === 'elite';
  const kitTheme = normalizeKitTheme(kitSettings?.kit_theme);

  const fetchKitViews = async () => {
    try {
      const [portfolioRes, crmRes] = await Promise.all([
        apiClient.get('/api/portfolio/views').catch(() => null),
        apiClient.get('/api/pr-crm/kit-views').catch(() => null),
      ]);
      const portfolio = portfolioRes?.data || {};
      const crm = crmRes?.data || {};
      setKitViews({
        ...portfolio,
        views_this_week: crm.views_this_week != null ? crm.views_this_week : (portfolio.views_this_week || 0),
        brands_this_week: crm.brands_this_week || 0,
        teaser_brand_name: crm.teaser_brand_name || null,
        views: crm.views || [],
        is_pro: crm.is_pro,
      });
    } catch (e) { /* silent */ }
  };

  useEffect(() => {
    (async () => {
      try {
        const [settingsRes, postsRes, subRes, introRes] = await Promise.all([
          apiClient.get('/api/portfolio/settings').catch(() => null),
          apiClient.get('/api/portfolio/posts').catch(() => null),
          apiClient.get('/api/subscription/status').catch(() => null),
          apiClient.get('/api/creator/intro').catch(() => null),
        ]);
        const savedIntro = introRes?.data?.intro || null;
        setIntro(savedIntro);
        setSubscriptionTier(subRes?.data?.tier || 'free');
        const loadedPosts = Array.isArray(postsRes?.data) ? postsRes.data : [];

        let settings = settingsRes?.data || {};
        const draft = readKitDraft();
        if (draft?.touched) {
          await apiClient.patch('/api/portfolio/settings', draftToSettingsPatch(draft, currentUser));
          const refreshed = await apiClient.get('/api/portfolio/settings');
          settings = refreshed.data || settings;
          clearKitDraft();
        }
        const theme = normalizeKitTheme(settings.kit_theme);
        const postUrls = loadedPosts.map((post) => post.post_url).filter(Boolean);
        if (!theme.examples.length && postUrls.length) {
          await apiClient.patch('/api/portfolio/settings', {
            kit_theme: { ...theme, examples: normalizeExamples(postUrls) },
          });
          const refreshed = await apiClient.get('/api/portfolio/settings');
          settings = refreshed.data || settings;
        }
        setKitSettings(settings);
        await fetchKitViews();
        setStudioReady(true);
        // Open the coach by itself once for portfolios brands would barely act on, or on ?coach=1 (dashboard card).
        const wantCoach = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('coach') === '1';
        const avatar = settings.avatar_url || currentUser?.image_profile || currentUser?.avatar_url || '';
        if (wantCoach || (!coachSeen() && portfolioStrength(settings, { avatarUrl: avatar, hasIntro: introDone(savedIntro) }).score < 50)) {
          setCoachOpen(true);
        }
      } catch (e) {
        setKitSettings({});
        setStudioReady(true);
      } finally {
        setLoading(false);
      }
    })();
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  const saveDraft = (draft) => {
    if (draft) latestDraft.current = draft;
    const run = async () => {
      const current = latestDraft.current;
      if (!current) return;
      await apiClient.patch('/api/portfolio/settings', draftToSettingsPatch(current, currentUser));
    };
    saveChain.current = saveChain.current.then(run, run).catch((e) => {
      message.error(e.response?.data?.error || 'Could not save kit');
    });
    return saveChain.current;
  };

  const persist = (draft) => {
    latestDraft.current = draft;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveDraft(draft), 450);
  };

  const flushSave = async () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    if (latestDraft.current) await saveDraft(latestDraft.current);
  };

  const slug = kitSettings?.kit_slug || currentUser?.username || '';
  const kitPath = `/kit/${slug}`;
  const publicUrl = slug ? `${window.location.origin}${kitPath}` : '';
  const hasWork = !!(kitTheme.examples.length || kitTheme.display_name || kitSettings?.kit_published);

  const handleViewPortfolio = async () => {
    if (!slug) {
      message.info('Publish your portfolio first to get a public URL.');
      return;
    }
    if (!hasWork && !kitSettings?.kit_published) {
      message.info('Add a post or publish to view your live portfolio.');
      return;
    }
    await flushSave();
    window.open(kitSettings?.kit_published ? publicUrl : kitPath, '_blank', 'noopener,noreferrer');
  };

  const handleUploadLogo = async (file) => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await fetch(`${getRuntimeApiUrl()}/api/portfolio/upload-thumbnail`, {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });
      const data = await response.json();
      if (!data.thumbnail_url) throw new Error(data.error || 'Upload failed');
      return data.thumbnail_url;
    } catch (e) {
      message.error('Could not upload logo');
      return '';
    }
  };

  const niche = (currentUser?.niches?.[0] || currentUser?.niche || 'beauty').toLowerCase();
  const followers = followerString(currentUser, kitSettings);
  const initial = useMemo(() => ({
    layout: normalizeKitLayout(kitSettings?.kit_layout),
    name: kitTheme.display_name && String(kitTheme.display_name).toLowerCase() !== 'your name'
      ? kitTheme.display_name
      : '',
    handle: kitTheme.social_handle
      ? `@${kitTheme.social_handle}`
      : (kitSettings?.social_handle
        ? `@${kitSettings.social_handle}`
        : (currentUser?.username ? `@${currentUser.username}` : '')),
    socialPlatform: kitTheme.social_platform || kitSettings?.social_platform || 'instagram',
    socialProfiles: seedKitSocialProfiles(kitTheme, kitSettings, currentUser),
    niche: ['beauty', 'skincare', 'fashion', 'fitness', 'wellness', 'food', 'lifestyle'].includes(niche) ? niche : 'lifestyle',
    followers: followers || '',
    email: kitTheme.email || '',
    headline: kitTheme.headline || kitSettings?.kit_tagline || 'Honest product-in-real-life content.',
    about: kitTheme.about || kitSettings?.bio || '',
    location: kitTheme.location || '',
    offerId: matchOfferId(kitSettings || {}, Number(followers || 0)),
    customRates: {
      reel: kitSettings?.rates_reel || '',
      tiktok: kitSettings?.rates_tiktok || '',
      photo: kitSettings?.rates_photo || '',
      gifted: kitSettings?.rates_gifted !== false,
    },
    look: kitTheme.look,
    font: kitTheme.font,
    accent: kitTheme.accent,
    cover_url: resolveCoverUrl(kitTheme.cover_url || COVER_SAMPLES[0].url),
    examples: (Array.isArray(kitTheme.example_posts) && kitTheme.example_posts.length)
      ? kitTheme.example_posts
      : kitTheme.examples,
    example_posts: (Array.isArray(kitTheme.example_posts) && kitTheme.example_posts.length)
      ? kitTheme.example_posts
      : kitTheme.examples,
    brand_logos: kitTheme.brand_logos,
    testimonials: kitTheme.testimonials,
    services: kitTheme.services,
  }), [kitSettings, kitTheme, currentUser, niche, followers]);

  const extras = {
    username: slug || currentUser?.username || 'you',
    displayName: kitTheme.display_name && String(kitTheme.display_name).toLowerCase() !== 'your name'
      ? kitTheme.display_name
      : (slug || currentUser?.username || ''),
    niches: Array.isArray(currentUser?.niches) && currentUser.niches.length
      ? currentUser.niches
      : [initial.niche],
    avatarUrl: kitSettings?.avatar_url || currentUser?.image_profile || currentUser?.avatar_url || currentUser?.profile_photo_url || '',
    posts: [],
    tiktokVideos: Array.isArray(kitSettings?.tiktok_videos) ? kitSettings.tiktok_videos : [],
    officialFollowers: Number(kitSettings?.social_follower_count || kitSettings?.follower_count || currentUser?.followers_count || 0) || 0,
    officialHandle: kitSettings?.social_handle || currentUser?.social_handle || '',
    officialPlatform: kitSettings?.social_platform || currentUser?.social_platform || '',
    likesCount: Number(kitSettings?.likes_count || currentUser?.total_likes || 0) || 0,
    videoCount: Number(kitSettings?.video_count || currentUser?.social_media_count || currentUser?.total_posts || 0) || 0,
    avgViews: Number(kitSettings?.avg_views || 0) || (() => {
      const views = (Array.isArray(kitSettings?.tiktok_videos) ? kitSettings.tiktok_videos : [])
        .map((row) => Number(row?.views || 0))
        .filter((n) => n > 0);
      return views.length ? Math.round(views.reduce((a, b) => a + b, 0) / views.length) : 0;
    })(),
    bio: kitSettings?.bio || '',
    engagementRate: Number(kitSettings?.engagement_rate || currentUser?.engagement_rate || 0) || undefined,
    followerCount: Number(followers || 0) || undefined,
  };

  const avatarUrl = extras.avatarUrl;
  const hasIntro = introDone(intro) || (!intro && kitSettings?.has_intro === true);
  // Optional portfolio step for approved creators (server: intro_eligible); anyone who already recorded keeps it.
  const introEligible = kitSettings?.intro_eligible === true || hasIntro;
  const introBadge = introStatusBadge(intro, kitSettings || {});
  const strength = portfolioStrength(kitSettings || {}, { avatarUrl, hasIntro, introEligible });
  if (typeof window !== 'undefined' && kitSettings) {
    const sig = `${strength.score}`;
    if (window.__ncKitStrengthSig !== sig) {
      window.__ncKitStrengthSig = sig;
      setTimeout(() => window.dispatchEvent(new CustomEvent('nc-portfolio-strength', { detail: strength })), 0);
    }
  }
  const scoreDraft = (draft) => portfolioStrength(
    { ...draftToSettingsPatch(draft, currentUser), avatar_url: avatarUrl, kit_tagline: kitSettings?.kit_tagline },
    { avatarUrl, hasIntro, introEligible },
  );

  const coachSave = async (draft) => {
    latestDraft.current = draft;
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null; }
    await saveDraft(draft);
    try { window.dispatchEvent(new CustomEvent('nc-portfolio-strength', { detail: scoreDraft(draft) })); } catch (_) { /* ignore */ }
  };

  const closeCoach = async () => {
    markCoachSeen();
    setCoachOpen(false);
    try {
      const refreshed = await apiClient.get('/api/portfolio/settings');
      if (refreshed?.data) setKitSettings(refreshed.data);
    } catch { /* keep what we have */ }
    setEditorKey((k) => k + 1);
    if (typeof window !== 'undefined' && window.location.search.includes('coach=1')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('coach');
      window.history.replaceState(null, '', url.toString());
    }
  };

  if (loading || !studioReady || !kitSettings) {
    return <KitLoading label="Loading portfolio" />;
  }

  return (
    <Page>
      <DashHeader>
        {/* Portfolios publish automatically (approved creators, on open): no View / Publish row. Edits autosave,
            Save in the Edit / Preview bar writes them now. The link opens the live page. */}
        <div>
          <DashTitle>Portfolio</DashTitle>
          {slug ? (
            <DashUrl as="button" type="button" onClick={handleViewPortfolio}>newcollab.co/kit/{slug} ↗</DashUrl>
          ) : null}
        </div>
      </DashHeader>

      {introEligible ? (
      <IntroCard>
        {hasIntro && intro?.thumb_url ? <img src={intro.thumb_url} alt="" /> : <IntroIcon aria-hidden="true"><Play size={18} fill="currentColor" /></IntroIcon>}
        <div>
          <b>
            {INTRO_NAME}
            {introBadge ? <IntroBadge $tone={introBadge.tone}>{introBadge.tone === 'redo' ? 'Needs a new take' : introBadge.label}</IntroBadge> : null}
          </b>
          <span>
            {introBadge && introBadge.tone === 'redo'
              ? (introBadge.label.replace(/^Needs a new take:?\s*/, '') || 'Our team asked for a new take.')
              : introBadge && introBadge.tone === 'review'
                ? 'We’re checking it. It goes live on your portfolio once approved.'
                : introBadge ? 'Brands see it first on your portfolio.' : '⚡ Boost brand replies: brands reply more to creators they’ve already seen on camera. Optional, 30 seconds.'}
          </span>
        </div>
        {!introBadge || introBadge.tone === 'redo' ? (
          <button type="button" onClick={() => setIntroOpen(true)}>
            {!introBadge ? 'Record' : 'Record a new take'}
          </button>
        ) : (
          // Live or in review: nothing to do. Watching is the main action; re-recording stays possible but quiet.
          <IntroActions>
            {introBadge.tone === 'live' && slug ? (
              <a href={`https://newcollab.co/kit/${slug}?intro`} target="_blank" rel="noopener noreferrer">Watch it ▶</a>
            ) : null}
            <IntroRedo type="button" onClick={() => setIntroOpen(true)}>Record a new version</IntroRedo>
          </IntroActions>
        )}
      </IntroCard>
      ) : null}

      {strength.score < 100 && !coachOpen ? (
        <PortfolioStrengthCard score={strength.score} onStart={() => setCoachOpen(true)} />
      ) : null}

      <KitStudioEditor
        key={editorKey}
        embedded
        startInPreview
        initial={initial}
        extras={extras}
        persist={persist}
        onUploadLogo={handleUploadLogo}
        onSave={flushSave}
        formTop={(
          <>
            {isPro && (kitViews.views_this_week > 0 || kitViews.portfolio_clicks > 0) && (
              <StatsCard>
                <StatsNum>{kitViews.views_this_week || 0}</StatsNum>
                <StatsLabel>kit views this week</StatsLabel>
              </StatsCard>
            )}
            {!isPro && (
              <ViewsTeaserCard type="button" onClick={() => setShowUpgradeModal(true)}>
                <ViewsTeaserLeft>
                  <FaEye size={18} style={{ color: '#9CA3AF' }} />
                  <ViewsTeaserText>
                    <ViewsTeaserTitle>
                      {kitViews.teaser_brand_name
                        ? `${kitViews.teaser_brand_name} reviewed your application`
                        : 'See which brands viewed your portfolio'}
                    </ViewsTeaserTitle>
                    <ViewsTeaserSub>
                      {kitViews.teaser_brand_name
                        ? (kitViews.brands_this_week > 1
                          ? `${kitViews.brands_this_week - 1} more brand${kitViews.brands_this_week - 1 === 1 ? '' : 's'} this week. Pro shows every view.`
                          : 'Pro shows every brand that opens your kit.')
                        : 'Brand view tracking is the Pro add-on. Building and publishing your portfolio is free.'}
                    </ViewsTeaserSub>
                  </ViewsTeaserText>
                </ViewsTeaserLeft>
                <ProBadge><FaLock size={10} /> Pro</ProBadge>
              </ViewsTeaserCard>
            )}
          </>
        )}
      />

      {coachOpen ? (
        <PortfolioCoach
          initial={initial}
          extras={extras}
          onSave={coachSave}
          scoreDraft={scoreDraft}
          kitUrl={slug ? `https://newcollab.co/kit/${slug}` : ''}
          hasIntro={hasIntro}
          introEligible={introEligible}
          onIntroSaved={setIntro}
          onClose={closeCoach}
          onCustomize={async () => { await closeCoach(); setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 50); }}
        />
      ) : null}

      {introOpen ? (
        <IntroRecorder
          onClose={() => {
            setIntroOpen(false);
            if (typeof window !== 'undefined' && window.location.search.includes('intro=1')) {
              const url = new URL(window.location.href);
              url.searchParams.delete('intro');
              window.history.replaceState(null, '', url.toString());
            }
          }}
          onSaved={setIntro}
        />
      ) : null}

      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        feature="kit_views"
      />
    </Page>
  );
};

export default PortfolioBuilder;

const Page = styled.div`
  font-family: ${STUDIO_FONT};
  color: #0f172a;
  max-width: 1180px;
  margin: 0 auto;
  min-width: 0;
  padding: 0 16px 24px;
  @media (max-width: 840px) {
    padding: 0 12px 24px;
  }
`;
const IntroCard = styled.div`
  display: flex; align-items: center; gap: 14px; background: #fff; border: 1px solid #E5E7EB; border-radius: 18px;
  padding: 12px 14px; margin: 0 0 12px;
  img { width: 40px; height: 71px; object-fit: cover; border-radius: 8px; flex-shrink: 0; background: #111827; }
  div { flex: 1; min-width: 0; }
  b { display: block; font-size: 15px; font-weight: 800; color: #111827; }
  span { display: block; font-size: 13px; color: #4B5563; margin-top: 2px; line-height: 1.35; }
  button {
    flex-shrink: 0; border: 0; cursor: pointer; background: #111827; color: #fff; border-radius: 999px;
    padding: 11px 16px; font: 700 13.5px/1 inherit; font-family: inherit;
  }
  @media (max-width: 520px) { flex-wrap: wrap; button { width: 100%; } }
`;
const IntroActions = styled.div`
  flex: 0 0 auto !important; display: flex; flex-direction: column; align-items: flex-end; gap: 6px;
  a {
    background: #111827; color: #fff; border-radius: 999px; padding: 10px 16px; font-weight: 700; font-size: 13.5px;
    text-decoration: none; white-space: nowrap;
  }
  @media (max-width: 520px) { width: 100%; flex-direction: row; justify-content: space-between; align-items: center; }
`;
const IntroRedo = styled.button`
  && { background: none; color: #6B7280; padding: 4px 2px; width: auto; font-weight: 600; font-size: 12.5px;
       text-decoration: underline; text-underline-offset: 3px; }
`;
const IntroBadge = styled.em`
  display: inline-block; margin-left: 8px; vertical-align: 2px; font-style: normal; font-size: 11.5px; font-weight: 800;
  border-radius: 999px; padding: 3px 8px;
  background: ${(p) => (p.$tone === 'live' ? '#ECFDF5' : p.$tone === 'redo' ? '#FEF2F2' : '#FFFBEB')};
  color: ${(p) => (p.$tone === 'live' ? '#065F46' : p.$tone === 'redo' ? '#B91C1C' : '#92400E')};
`;
// Not a span/div: IntroCard styles every span and div inside it (text and layout), which broke this icon.
const IntroIcon = styled.figure`
  margin: 0; width: 44px; height: 44px; border-radius: 12px; background: #ECFDF5; color: #0D7A5F;
  display: grid; place-items: center; flex-shrink: 0;
  svg { display: block; margin-left: 2px; }
`;

const DashHeader = styled.div`
  padding: 8px 0 16px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
  @media (max-width: 640px) {
    flex-direction: column;
    align-items: stretch;
  }
`;
const DashTitle = styled.h1`
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -.03em;
  margin: 0;
`;
const DashUrl = styled.div`
  font-size: 12px;
  color: #64748b;
  margin-top: 4px;
  padding: 0;
  border: 0;
  background: none;
  font-family: inherit;
  cursor: pointer;
  text-align: left;
  &:hover { color: #0f172a; text-decoration: underline; }
`;
const StatsCard = styled.div`
  margin-bottom: 16px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  padding: 14px 16px;
`;
const StatsNum = styled.div`
  font-size: 28px;
  font-weight: 800;
  line-height: 1;
`;
const StatsLabel = styled.div`
  font-size: 13px;
  color: #64748b;
  margin-top: 4px;
`;
const ViewsTeaserCard = styled.button`
  width: 100%;
  margin-bottom: 8px;
  background: linear-gradient(135deg, #F9FAFB, #F3F4F6);
  border-radius: 16px;
  padding: 16px;
  border: 1.5px dashed #E5E7EB;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
  text-align: left;
  font: inherit;
  &:hover {
    border-color: #7C3AED;
    background: linear-gradient(135deg, #F5F3FF, #EDE9FE);
  }
`;
const ViewsTeaserLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
`;
const ViewsTeaserText = styled.div`
  min-width: 0;
`;
const ViewsTeaserTitle = styled.div`
  font-size: 14px;
  font-weight: 700;
  color: #374151;
`;
const ViewsTeaserSub = styled.div`
  font-size: 12px;
  color: #9CA3AF;
  margin-top: 2px;
`;
const ProBadge = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  background: linear-gradient(135deg, #7C3AED, #EC4899);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  padding: 5px 10px;
  border-radius: 20px;
  text-transform: uppercase;
  flex-shrink: 0;
`;
