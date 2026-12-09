import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import TikTokVideo from '../components/TikTokVideo';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import styled, { keyframes } from 'styled-components';
import api, { getProxiedMediaUrl } from '../config/api';
import UpgradeModal from '../creator-portal/UpgradeModal';
import VerificationLock, { useOutreachLocked, useVerification } from '../components/creator/VerificationLock';
import OpportunitiesTab from '../creator-portal/OpportunitiesTab';
import SegmentTabs from '../components/creator/SegmentTabs';
import PickedBrands from '../components/creator/PickedBrands';
import BrandSocialHeader, { parseSocial } from '../components/creator/BrandSocialHeader';
import { ColdBrandNote, ReplySignalChip } from '../components/ReplySignal';
import {
  ApplyExamplesSkeleton,
  CreditChipSkeleton,
  DirMoreSkeleton,
  PrFeedSkeleton,
} from '../components/creator/PrSkeletons';
import { CANONICAL_CATEGORIES, categoryEmoji, categoryLabel } from '../constants/brandCategories';
import { SERVED_COUNTRY_GROUPS, normalizeServedCountry } from '../constants/servedCountries';
import { consumeUpgradeDeeplink, dismissUpgradeDeeplink, stripUpgradeQuery } from '../utils/upgradeDeeplink';
import { trackApplyEvent } from '../utils/applyAnalytics';
import SentCheck from '../creator-portal/SentCheck';
import DirectPitch, { BrandMini } from '../components/creator/DirectPitch';
import HotTag from '../creator-portal/HotTag';
import { isHotBrand, useHotBrandIds } from '../creator-portal/hotBrands';
import PitchDrawer from '../creator-portal/matches/PitchDrawer';
import BrandSheet from '../creator-portal/BrandSheet';

/** A post the creator pasted: full TikTok or Instagram post link, cleaned, with a preview still. */
export function ownPostFromLink(raw) {
  const text = String(raw || '').trim();
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch (_) {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^m\./, 'www.');
  let clean = '';
  const tt = url.pathname.match(/^\/@([\w.]+)\/(video|photo)\/(\d+)/i);
  const ig = url.pathname.match(/^\/(p|reel|reels|tv)\/([\w-]+)/i);
  if ((host === 'www.tiktok.com' || host === 'tiktok.com') && tt) {
    clean = `https://www.tiktok.com/@${tt[1].toLowerCase()}/${tt[2].toLowerCase()}/${tt[3]}`;
  } else if ((host === 'www.instagram.com' || host === 'instagram.com') && ig) {
    clean = `https://www.instagram.com/${ig[1].toLowerCase() === 'reels' ? 'reel' : ig[1].toLowerCase()}/${ig[2]}/`;
  }
  if (!clean) return null;
  return { post_url: clean, thumbnail_url: getProxiedMediaUrl(`/api/media-proxy?post=${encodeURIComponent(clean)}`), added: true };
}
import { PRO_OFFER } from '../config/proOffer';
import { creatorTokens as tokens } from '../theme/creatorTokens';

const ROSE = '#E11D48';
const INK = tokens.ink;
const MUTED = tokens.muted;
const LINE = tokens.line;
const BG = tokens.paper;
const GREEN = tokens.accent;
const GREEN_BG = tokens.accentSoft;
const GREEN_DEEP = tokens.accentDeep;
const HOT = tokens.hot;
const CREAM = tokens.cream;
const FONT = tokens.fontSans;
const DISPLAY = tokens.fontDisplay;

function fallbackDirCategories() {
  return CANONICAL_CATEGORIES
    .filter((id) => id !== 'other')
    .map((value) => ({ value, label: categoryLabel(value), count: 0 }));
}

function sortDirCategories(list) {
  return [...list].sort((a, b) => {
    if (a.value === 'other') return 1;
    if (b.value === 'other') return -1;
    return (Number(b.count) || 0) - (Number(a.count) || 0)
      || String(a.label).localeCompare(String(b.label));
  });
}

function scrollPageTop() {
  if (typeof window === 'undefined') return;
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

const TRACK_STEPS = [
  { label: 'Applied', emoji: '✅' },
  { label: 'Ships', emoji: '📦' },
  { label: 'Content', emoji: '📸' },
];

function statusToStage(status) {
  if (status === 'posted') return 2;
  if (status === 'ships') return 1;
  return 0;
}

function formatApplicants(n, { afterApply } = {}) {
  const count = Number(n) || 0;
  if (afterApply) {
    if (count <= 1) return { value: '1', label: 'creator applied — you’re first' };
    return { value: count.toLocaleString('en-US'), label: 'creators applied, including you' };
  }
  if (count <= 0) return { value: '0', label: 'creators on this list yet' };
  return {
    value: count.toLocaleString('en-US'),
    label: count === 1 ? 'creator already applied' : 'creators already applied',
  };
}

function formatReplyRate(rate) {
  const n = Number(rate);
  if (Number.isFinite(n) && n > 0) {
    return { value: `${Math.round(n)}%`, label: 'avg brand reply rate' };
  }
  return { value: 'New', label: 'reply rate still building' };
}

function ApplyTransparency({ stats, afterApply = false }) {
  if (!stats) return null;
  const applicants = formatApplicants(stats.applicants, { afterApply });
  const reply = formatReplyRate(stats.response_rate);
  const days = Number(stats.avg_response_days);
  return (
    <TransparencyBox>
      <StatPair>
        <StatCell>
          <b>{applicants.value}</b>
          <em>{applicants.label}</em>
        </StatCell>
        <StatCell>
          <b>{reply.value}</b>
          <em>{reply.label}</em>
        </StatCell>
      </StatPair>
      {afterApply ? (
        <TransparencyNote>
          We’ll email you when they pick or pass. Track every step on your Tracker.
          {Number.isFinite(days) && days > 0 ? ` Typical reply window is about ${days} day${days === 1 ? '' : 's'}.` : ''}
        </TransparencyNote>
      ) : (
        <TransparencyNote>
          {Number(stats.applicants) > 0
            ? 'Live count for this campaign. Reply rate is this brand’s history — not a guarantee.'
            : 'You’ll be first on this list. Reply rate is this brand’s history when we have it.'}
        </TransparencyNote>
      )}
    </TransparencyBox>
  );
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function logoHue(name) {
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 42% 38%)`;
}

function fmtFollowers(n) {
  const num = Number(n) || 0;
  if (num >= 1000) return `${Math.round(num / 1000)}K+`;
  if (num > 0) return `${num.toLocaleString()}+`;
  return 'Open to all sizes';
}

function asList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [value];
    } catch {
      return value.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

function shipsUS(regions) {
  return asList(regions).some((r) => /^(us|usa|united states|worldwide)$/i.test(String(r)));
}

function regionLabel(regions) {
  const list = asList(regions);
  if (!list.length) return '';
  return list.map((r) => (String(r).toUpperCase() === 'UNITED STATES' ? 'US' : r)).join(', ');
}

function collabLabel(type) {
  const t = String(type || 'gifted').toLowerCase();
  if (t.includes('gift')) return 'gifted';
  return t;
}

function cardStats(brand) {
  const stats = [];
  const min = Number(brand.minFollowers) || 0;
  stats.push({
    value: min > 0 ? fmtFollowers(min) : 'Any size',
    label: 'min following',
  });

  const rate = Number(brand.responseRate);
  if (brand.replySignal?.tier === 'cold') {
    stats.push({ value: `${Math.round(rate) || 0}%`, label: 'creators heard back' });
  } else if (Number.isFinite(rate) && rate > 0) {
    stats.push({ value: `${Math.round(rate)}%`, label: 'reply rate' });
  } else if (brand.avgResponseTime) {
    stats.push({ value: `~${brand.avgResponseTime}d`, label: 'avg reply' });
  }

  const ships = regionLabel(brand.regions);
  if (ships) stats.push({ value: ships, label: 'creators in' });


  const namedPlatforms = (brand.platforms || []).filter((p) => p && !/^socials?$/i.test(String(p)));
  if (namedPlatforms.length && stats.length < 4) {
    stats.push({ value: namedPlatforms.slice(0, 2).join(' + '), label: 'they want' });
  }

  return stats.slice(0, 4);
}

function productLine(brand) {
  const hero = brand.heroProduct;
  const value = brand.estimatedValue;
  if (hero && value) return `Product to feature: ${hero} · ~$${value}`;
  if (hero) return `Product to feature: ${hero}`;
  if (value) return `Product value ~$${value}`;
  return 'Product sent if they pick you';
}

// What the card says about a brand: UGC signals only (Dec 2026: no more "PR box" promises).
export function ugcSignals(brand, hot) {
  const out = [];
  if (hot) out.push({ id: 'hot', label: 'Running UGC ads now' });
  if (brand.microFriendly) out.push({ id: 'creators', label: 'Works with micro-creators' });
  if (brand.hasForm) out.push({ id: 'gifting', label: 'Has a creator program' });
  if (brand.hasEmail) out.push({ id: 'active', label: 'Contact found by Polly' });
  return out.slice(0, 3);
}

// The Matches pitch drawer, fed from a Directory card.
export function drawerCard(brand, hot) {
  return {
    brand: { id: brand.id, name: brand.name, logo_url: brand.logo, has_email: brand.hasEmail, category: brand.category },
    posts: [],
    signals: ugcSignals(brand, hot),
    why: '',
    description: brand.description || '',
  };
}

function brandMatchesCreatorNiches(brand, niches) {
  const set = new Set((niches || []).map((n) => String(n || '').toLowerCase()).filter(Boolean));
  if (!set.size) return false;
  const cat = String(brand?.category || '').toLowerCase();
  if (cat && set.has(cat)) return true;
  return asList(brand?.niches).some((n) => set.has(String(n || '').toLowerCase()));
}

function observedRate(signal) {
  if (!signal || signal.tier !== 'cold' || !Number(signal.pitched)) return null;
  return Math.round((100 * (Number(signal.replied) || 0)) / Number(signal.pitched));
}

function normalizeBrand(raw, appliedMap) {
  if (!raw) return null;
  const id = raw.id;
  const regions = asList(raw.regions);
  const platforms = asList(raw.platforms);
  const applied = appliedMap.get(id);
  return {
    id,
    slug: raw.slug,
    name: raw.name || raw.brand_name,
    logo: raw.logo || raw.logo_url,
    category: raw.category,
    description: raw.description,
    cover: raw.cover || raw.coverImage || raw.cover_image_url,
    website: raw.website,
    niches: asList(raw.niches),
    instagram: raw.instagram || raw.instagram_handle,
    tiktok: raw.tiktok || raw.tiktok_handle,
    avgResponseTime: raw.avg_response_time ?? raw.avgResponseTime,
    heroProduct: raw.hero_product || raw.heroProduct,
    minFollowers: raw.min_followers ?? raw.minFollowers ?? 0,
    microFriendly: !!(raw.micro_friendly ?? raw.microFriendly),
    hot: !!(raw.meta_ads || raw.hot),
    regions,
    platforms,
    collaborationType: collabLabel(raw.collaboration_type || raw.collaborationType),
    estimatedValue: raw.estimated_value ?? raw.estimatedValue ?? raw.avg_product_value ?? raw.price_point ?? raw.pricePoint,
    matchScore: raw.match_score ?? raw.matchScore ?? null,
    hasForm: !!(raw.has_application_form || raw.hasApplication),
    hasEmail: !!(raw.has_email_contact || raw.hasEmailContact),
    responseRate: observedRate(raw.reply_signal || raw.replySignal) ?? raw.response_rate ?? raw.responseRate,
    replySignal: raw.reply_signal || raw.replySignal || null,
    applyStatus: applied?.apply_status || raw.apply_status || null,
    // 'confirm': applied on an old listing; applying again confirms it (posts, address, terms), no credit used.
    needsConfirm: (applied?.apply_status || raw.apply_status) === 'confirm',
    applied: Boolean(applied || raw.apply_status) && (applied?.apply_status || raw.apply_status) !== 'confirm',
    applyStale: Boolean(applied?.stale ?? raw.stale),
    social: parseSocial(raw.social || raw.pr_social_profile),
    rosterHunger: Number(raw.roster_hunger || raw.rosterHunger) || 0,
    rosterFillCount: Number(raw.roster_fill_count || raw.rosterFillCount) || 0,
    rosterFillTarget: Number(raw.roster_fill_target || raw.rosterFillTarget) || 0,
    rosterSlotLimit: Number(raw.roster_slot_limit || raw.rosterSlotLimit) || 0,
    brandViewedAt: raw.roster_brand_viewed_at || raw.brandViewedAt || null,
    brandEmailedAt: raw.roster_brand_emailed_at || raw.brandEmailedAt || null,
    rosterOpen: !!(
      raw.roster_open
      || raw.rosterOpen
      || Number(raw.roster_is_open || raw.rosterIsOpen || 0) > 0
      || Number(raw.roster_spotlighted || raw.rosterSpotlighted || 0) > 0
      || Number(raw.roster_fill_count || raw.rosterFillCount || raw.roster_hunger || raw.rosterHunger) > 0
    ),
    rosterSpotlighted: !!(
      raw.roster_spotlighted
      || raw.rosterSpotlighted
      || Number(raw.roster_spotlighted || raw.rosterSpotlighted || 0) > 0
    ),
    // Real opportunity (brand-submitted or admin-pushed). Everything else is pitched directly.
    rosterLive: !!(
      raw.rosterLive
      || Number(raw.roster_spotlighted || raw.rosterSpotlighted || 0) > 0
      || Number(raw.roster_inbound || raw.rosterInbound || 0) > 0
    ),
  };
}

function daysAgoText(value) {
  const t = value ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(t)) return '';
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

// Only states we can prove: brand opened the list, we emailed it, or not sent yet.
function listStatus(brand) {
  const viewed = daysAgoText(brand?.brandViewedAt);
  if (viewed) return { tone: 'open', label: 'Brand viewed list', line: `Opened ${viewed}, no picks yet` };
  const emailed = daysAgoText(brand?.brandEmailedAt);
  if (emailed) return { tone: 'mid', label: 'Sent to brand', line: `Emailed ${emailed}, no reply yet` };
  const joined = Number(brand?.rosterFillCount) || 0;
  return { tone: 'open', label: 'Open list', line: joined >= 3 ? '' : 'We send it once 3 creators join' };
}

// No cap on applicants: show how many creators already applied.
function listFill(brand) {
  const n = Number(brand?.rosterFillCount) || 0;
  return n ? `${n} ${n === 1 ? 'creator' : 'creators'} applied` : 'Be the first to apply';
}

function creditCopy(quota) {
  if (!quota) return 'Free pitches';
  if (quota.is_unlimited) return 'Pro';
  const n = Number(quota.remaining);
  if (!Number.isFinite(n)) return 'Free pitches';
  if (n <= 0) return 'No free pitches left';
  return n === 1 ? '1 free pitch left' : `${n} free pitches left`;
}

function creditLimit(quota) {
  const limit = Number(quota?.limit);
  return Number.isFinite(limit) && limit > 0 ? Math.min(limit, 6) : 3;
}

function upgradeFeature(quota) {
  if (!quota || quota.is_unlimited) return 'credits';
  const n = Number(quota.remaining);
  if (n <= 0) return 'limit_reached';
  if (n === 1) return 'last_unlock';
  return 'credits';
}

function emitCredits(quota) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('nc-credits-changed', { detail: quota || null }));
}

function phoneDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function shipReady(ship) {
  return Boolean(
    String(ship?.full_name || '').trim().length >= 2
    && String(ship?.address_line1 || '').trim()
    && String(ship?.city || '').trim()
    && String(ship?.state || '').trim()
    && String(ship?.zip || '').trim()
    && String(ship?.country || '').trim()
    && phoneDigits(ship?.phone).length >= 8
  );
}

function Paywall({ quota, isOpen, onClose }) {
  return (
    <UpgradeModal
      isOpen={isOpen}
      onClose={() => {
        dismissUpgradeDeeplink();
        onClose();
      }}
      currentCount={quota?.used || 0}
      limit={quota?.limit || 3}
      unlockRemaining={quota?.remaining ?? 0}
      feature={upgradeFeature(quota)}
    />
  );
}

export default function BrandPRHome() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = location.pathname.includes('pr-brands') ? 'dir' : 'foryou';

  const [quota, setQuota] = useState(null);
  const [pickedApps, setPickedApps] = useState([]);
  const [appliedMap, setAppliedMap] = useState(() => new Map());
  const [matched, setMatched] = useState([]);
  const [openLists, setOpenLists] = useState([]);
  const [recruiting, setRecruiting] = useState([]);
  const [dirBrands, setDirBrands] = useState([]);
  const [dirTotal, setDirTotal] = useState(0);
  const [userNiches, setUserNiches] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDir, setLoadingDir] = useState(false);
  const [dirQuery, setDirQuery] = useState('');
  const [dirCat, setDirCat] = useState('all');
  const [dirCategories, setDirCategories] = useState(fallbackDirCategories);
  const [catOpen, setCatOpen] = useState(false);
  const [skipReview, setSkipReview] = useState(false);
  const outreachLocked = useOutreachLocked();
  // Their one pitch while being verified is used: the lock shows at the button, not after the whole flow.
  const previewUsed = Boolean(useVerification(outreachLocked)?.preview_used);
  const [catQuery, setCatQuery] = useState('');
  const [dirMicro, setDirMicro] = useState(false);
  const [dirUS, setDirUS] = useState(false);
  const [dirRecruiting, setDirRecruiting] = useState(false);
  const [dirHot, setDirHot] = useState(false);
  const [dirSaved, setDirSaved] = useState(false); // only the brands this creator saved
  const hotIds = useHotBrandIds();
  const [dirPage, setDirPage] = useState(1);
  const [suggestions, setSuggestions] = useState([]);
  const [showAc, setShowAc] = useState(false);
  const [acIndex, setAcIndex] = useState(-1);
  const acRef = useRef(null);
  const catPickerRef = useRef(null);
  const debounceRef = useRef(null);
  const sentinelRef = useRef(null);
  const fetchingDirRef = useRef(false);
  const dirReqRef = useRef(0);
  const dirFiltersRef = useRef({
    dirCat: 'all',
    dirMicro: false,
    dirUS: false,
    dirRecruiting: false,
    dirHot: false,
    dirSaved: false,
    dirQuery: '',
    userNiches: [],
  });
  dirFiltersRef.current = {
    dirCat,
    dirMicro,
    dirUS,
    dirRecruiting,
    dirHot,
    dirSaved,
    dirQuery,
    userNiches,
  };

  const [view, setView] = useState('list');
  // Dec 2026: the For you feed moved to the Matches home; Brands is the directory.
  const [step, setStep] = useState(1);
  const [current, setCurrent] = useState(null);
  const [pitchMode, setPitchMode] = useState(false);
  const [coldWarn, setColdWarn] = useState(null);
  const [pack, setPack] = useState(null);
  const [packLoading, setPackLoading] = useState(false);
  const [extraPosts, setExtraPosts] = useState([]);
  const [postLink, setPostLink] = useState('');
  const [postLinkError, setPostLinkError] = useState('');
  const [mediaLoading, setMediaLoading] = useState(false);
  const [picked, setPicked] = useState([]);
  const [ship, setShip] = useState({
    full_name: '',
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    zip: '',
    country: 'United States',
    phone: '',
  });
  const [saveShip, setSaveShip] = useState(true);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Direct pitch (brand without a live roster): Polly writes it here, the creator edits and sends it here.
  const [pitchDraft, setPitchDraft] = useState(null); // { status, pitch, message, paywall, cold, gmail }
  const [pitchSubject, setPitchSubject] = useState('');
  const [pitchBody, setPitchBody] = useState('');
  const [pitchSending, setPitchSending] = useState(false);
  const [pitchStreaming, setPitchStreaming] = useState(false);
  const streamRef = useRef(null);
  const [submitError, setSubmitError] = useState('');
  const [doneBrand, setDoneBrand] = useState(null);
  const [relatedRemote, setRelatedRemote] = useState([]);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [drawer, setDrawer] = useState(null); // { card, tab }: Polly's pitch drawer, same as Matches
  const [sheet, setSheet] = useState(null); // { brand, hot }: brand details (no AI), Pitch / Save inside
  const [saved, setSaved] = useState(() => new Set()); // brands added to Polly's plan (Directory or Matches)
  const savedRef = useRef(saved);
  savedRef.current = saved;
  useEffect(() => {
    let live = true;
    api.get('/api/pr-crm/targets')
      .then(({ data }) => { if (live && Array.isArray(data?.ids)) setSaved(new Set(data.ids.map(Number))); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  const [forYouLane, setForYouLane] = useState(() => {
    try {
      if (sessionStorage.getItem('foryouForceOpportunities')) {
        sessionStorage.removeItem('foryouForceOpportunities');
        return 'jobs';
      }
    } catch {
      /* ignore */
    }
    return 'gifts';
  });
  const [jobCount, setJobCount] = useState(0);
  const applySourceRef = useRef('foryou');
  const applyReqRef = useRef(0);

  const setTab = (name) => {
    navigate(name === 'dir' ? '/creator/dashboard/pr-brands' : '/creator/dashboard/for-you');
  };

  function selectForYouLane(id) {
    setForYouLane(id);
    try {
      sessionStorage.setItem('foryouTabPicked', id === 'jobs' ? 'opportunities' : 'matches');
    } catch {
      /* ignore */
    }
  }

  function onJobLimitsChange(used) {
    setQuota((q) => {
      if (!q || typeof used !== 'number') return q;
      const limit = Number(q.limit) || 3;
      const next = {
        ...q,
        used,
        remaining: q.is_unlimited ? q.remaining : Math.max(0, limit - used),
      };
      emitCredits(next);
      return next;
    });
  }

  const mergeApplied = useCallback((list, map) => (
    (list || []).map((b) => normalizeBrand(b, map)).filter(Boolean)
  ), []);

  const onPickDelivered = useCallback((applicationId, delivered) => {
    setPickedApps((prev) => prev.map((a) => (
      a.application_id === applicationId
        ? { ...a, apply_status: 'posted', pick: { ...a.pick, delivered } }
        : a
    )));
    setAppliedMap((prev) => {
      const next = new Map(prev);
      next.forEach((a, id) => {
        if (a.application_id === applicationId) next.set(id, { ...a, apply_status: 'posted' });
      });
      return next;
    });
  }, []);

  const loadCore = useCallback(async () => {
    setLoadingList(true);
    try {
      const [initRes, appsRes, forYouRes] = await Promise.all([
        api.get('/api/pr-crm/dashboard-init'),
        api.get('/api/pr-crm/applications'),
        api.get('/api/pr-crm/for-you'),
      ]);
      const nextQuota = initRes.data?.unlock_balance || null;
      setQuota(nextQuota);
      emitCredits(nextQuota);
      const niches = initRes.data?.user_niches || [];
      setUserNiches((prev) => (
        prev.length === niches.length && prev.every((n, i) => n === niches[i]) ? prev : niches
      ));

      const apps = appsRes.data?.applications || [];
      const map = new Map(apps.map((a) => [a.id, a]));
      setAppliedMap(map);
      setPickedApps(apps.filter((a) => a.pick));

      const liveMatched = mergeApplied(forYouRes.data?.matched || [], map)
        .filter((b) => b.applied || Number(b.matchScore) > 0);
      const dropped = apps
        .filter((a) => !liveMatched.some((b) => b.id === a.id))
        .map((a) => normalizeBrand(a, map))
        .filter((a) => brandMatchesCreatorNiches(a, niches));
      setMatched([...dropped, ...liveMatched]);
      setOpenLists(
        mergeApplied(forYouRes.data?.open_lists || [], map).filter((b) => !b.applied)
      );
      const fromApi = mergeApplied(forYouRes.data?.recruiting || [], map).filter((b) => !b.applied);
      const fromLists = mergeApplied(forYouRes.data?.open_lists || [], map)
        .filter((b) => b.rosterSpotlighted && !b.applied);
      setRecruiting(fromApi.length ? fromApi : fromLists);
    } catch (err) {
      console.error('Brand PR home load failed', err);
    } finally {
      setLoadingList(false);
    }
  }, [mergeApplied]);

  const loadDirectory = useCallback(async (page = 1, append = false, queryOverride) => {
    if (append && fetchingDirRef.current) return;
    const req = ++dirReqRef.current;
    fetchingDirRef.current = true;
    if (!append) setLoadingDir(true);
    try {
      const f = dirFiltersRef.current;
      const params = {
        page,
        limit: 24,
        rank: 'ugc', // brands running UGC ads first; open gift lists no longer lead (Dec 2026)
      };
      const q = (queryOverride !== undefined ? queryOverride : f.dirQuery).trim();
      if (q) params.search = q;
      if (f.dirCat !== 'all') params.category = f.dirCat;
      if (f.dirUS) params.region = 'US';
      if (f.dirMicro) params.micro_friendly = '1';
      if (f.dirRecruiting) params.recruiting = '1';
      if (f.dirHot) params.hot = '1';
      if (f.dirSaved) {
        const ids = [...savedRef.current];
        if (!ids.length) {
          setDirBrands([]);
          setDirTotal(0);
          setDirPage(page);
          return;
        }
        params.ids = ids.join(',');
      }
      if (f.userNiches.length) params.prefer_niches = f.userNiches.join(',');
      const { data } = await api.get('/api/public/brands', { params });
      if (dirReqRef.current !== req) return;
      const mapped = mergeApplied(data.brands || [], new Map());
      setDirBrands((prev) => (append ? [...prev, ...mapped.filter((b) => !prev.some((p) => p.id === b.id))] : mapped));
      const total = Number(data.pagination?.total);
      setDirTotal(Number.isFinite(total) ? total : mapped.length);
      setDirPage(page);
    } catch (err) {
      if (dirReqRef.current !== req) return;
      console.error('Directory load failed', err);
    } finally {
      if (dirReqRef.current === req) {
        fetchingDirRef.current = false;
        setLoadingDir(false);
      }
    }
  }, [mergeApplied]);

  useEffect(() => {
    loadCore();
  }, [loadCore]);

  useEffect(() => {
    if (view !== 'list') return;
    trackApplyEvent('apply_home_view', { source: tab === 'dir' ? 'directory' : 'foryou' });
  }, [tab, view]);

  useEffect(() => {
    if (view !== 'done' || !doneBrand?.id) {
      setRelatedRemote([]);
      return;
    }
    let cancelled = false;
    api.get(`/api/pr-crm/related/${doneBrand.id}`)
      .then(({ data }) => {
        if (cancelled) return;
        const list = (data?.brands || []).map((b) => normalizeBrand(b, appliedMap)).filter(Boolean);
        setRelatedRemote(list.slice(0, 4));
      })
      .catch(() => {
        if (!cancelled) setRelatedRemote([]);
      });
    return () => { cancelled = true; };
  }, [view, doneBrand, appliedMap]);

  useEffect(() => {
    if (view !== 'apply' && view !== 'done') return undefined;
    let inner = 0;
    scrollPageTop();
    const outer = requestAnimationFrame(() => {
      scrollPageTop();
      inner = requestAnimationFrame(scrollPageTop);
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [view, step, current?.id, doneBrand?.id]);

  useEffect(() => {
    if (tab !== 'dir' || view !== 'list') return;
    const delay = dirQuery.trim() ? 280 : 0;
    const t = setTimeout(() => loadDirectory(1, false), delay);
    return () => clearTimeout(t);
  }, [tab, view, dirCat, dirMicro, dirUS, dirRecruiting, dirHot, dirSaved, dirQuery, loadDirectory]);

  // In the Saved view, saving or removing a brand (or the saved list arriving) refreshes the list.
  const savedKey = [...saved].sort((x, y) => x - y).join(',');
  useEffect(() => {
    if (tab === 'dir' && view === 'list' && dirSaved) loadDirectory(1, false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);

  useEffect(() => {
    if (tab !== 'dir') {
      setCatOpen(false);
      setCatQuery('');
      return undefined;
    }
    let cancelled = false;
    api.get('/api/public/categories')
      .then(({ data }) => {
        if (cancelled) return;
        const list = Array.isArray(data?.categories) ? data.categories : [];
        setDirCategories(list.length ? sortDirCategories(list) : fallbackDirCategories());
      })
      .catch(() => {
        if (!cancelled) setDirCategories(fallbackDirCategories());
      });
    return () => { cancelled = true; };
  }, [tab]);

  useEffect(() => {
    if (!catOpen) return undefined;
    const onPointerDown = (event) => {
      if (!catPickerRef.current?.contains(event.target)) {
        setCatOpen(false);
        setCatQuery('');
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setCatOpen(false);
        setCatQuery('');
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [catOpen]);

  useEffect(() => {
    const feature = consumeUpgradeDeeplink(searchParams);
    if (!feature) return;
    applySourceRef.current = 'deeplink';
    trackApplyEvent('apply_paywall', { source: 'deeplink', meta: { reason: feature } });
    setShowUpgrade(true);
    const { next, changed } = stripUpgradeQuery(searchParams);
    if (changed) setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const slug = searchParams.get('brand');
    if (!slug || loadingList) return;
    const want = String(slug).toLowerCase();
    const slugMatches = (b) => String(b?.slug || '').toLowerCase() === want;
    const fromLists = [...recruiting, ...openLists, ...matched, ...dirBrands].find(slugMatches);
    const open = async () => {
      let brand = fromLists;
      if (!brand) {
        try {
          const { data } = await api.get(`/api/public/brands/${encodeURIComponent(slug)}`);
          brand = normalizeBrand(data.brand || data, appliedMap);
        } catch (err) {
          console.error('Deep-link brand failed', err);
        }
      }
      if (brand) openApply(brand, 'deeplink');
      const next = new URLSearchParams(searchParams);
      next.delete('brand');
      setSearchParams(next, { replace: true });
    };
    open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, loadingList]);

  async function openApply(brand, source) {
    if (!brand) return;
    if (brand.applied) return;
    const req = ++applyReqRef.current;
    applySourceRef.current = source || (tab === 'dir' ? 'directory' : 'foryou');
    const remaining = quota?.is_unlimited ? 99 : Number(quota?.remaining);
    if (Number.isFinite(remaining) && remaining <= 0 && !brand.needsConfirm) {
      trackApplyEvent('apply_paywall', {
        source: applySourceRef.current,
        brand_id: brand.id,
        meta: { reason: 'no_credits' },
      });
      setShowUpgrade(true);
      return;
    }
    trackApplyEvent('apply_opened', { source: applySourceRef.current, brand_id: brand.id });
    setCurrent(brand);
    setPitchMode(!brand.rosterLive);
    setColdWarn(null);
    if (!brand.rosterLive && !quota?.is_unlimited) {
      api.get(`/api/pr-crm/brands/${brand.id}/reply-signal`)
        .then(({ data }) => {
          if (applyReqRef.current === req && data?.warn) {
            setColdWarn(data);
            trackApplyEvent('apply_cold_warned', { source: applySourceRef.current, brand_id: brand.id });
          }
        })
        .catch(() => {});
    }
    setView('apply');
    setStep(1);
    setPicked([]);
    setExtraPosts([]);
    setPostLink('');
    setPostLinkError('');
    setAgreed(false);
    setSubmitError('');
    setPitchDraft(null);
    setPitch(null);
    setPack(null);
    setPackLoading(true);
    setMediaLoading(true);
    scrollPageTop();
    try {
      const { data } = await api.get(`/api/pr-crm/apply-pack/${brand.id}`);
      if (applyReqRef.current !== req) return;
      setPack(data);
      if (data.brand) {
        setCurrent((prev) => normalizeBrand({
          ...data.brand,
          social: data.social || data.brand.social,
          match_score: prev?.matchScore ?? data.brand.match_score,
          apply_status: prev?.applyStatus,
          reply_signal: data.brand.reply_signal || prev?.replySignal,
        }, appliedMap) || prev);
      }
      if (data.already_applied) {
        setAppliedMap((prev) => {
          const next = new Map(prev);
          next.set(brand.id, { ...brand, apply_status: data.apply_status || 'review' });
          return next;
        });
        setMatched((prev) => prev.map((b) => (b.id === brand.id ? { ...b, applied: true, applyStatus: data.apply_status || 'review' } : b)));
        setDirBrands((prev) => prev.map((b) => (b.id === brand.id ? { ...b, applied: true, applyStatus: data.apply_status || 'review' } : b)));
        setView('list');
        setMediaLoading(false);
        return;
      }
      const saved = data.shipping || {};
      setShip((prev) => ({
        ...prev,
        full_name: saved.full_name || prev.full_name,
        address_line1: saved.address_line1 || prev.address_line1,
        address_line2: saved.address_line2 || prev.address_line2,
        city: saved.city || prev.city,
        state: saved.state || saved.region || prev.state,
        zip: saved.zip || saved.postal_code || prev.zip,
        country: normalizeServedCountry(saved.country || prev.country),
        phone: saved.phone || prev.phone,
      }));
      if (data.media_pending) {
        api.get(`/api/pr-crm/apply-pack/${brand.id}/media`)
          .then(({ data: media }) => {
            if (applyReqRef.current !== req) return;
            setPack((prev) => (
              prev
                ? {
                  ...prev,
                  examples: media.examples || prev.examples,
                  social: media.social || prev.social,
                  media_pending: false,
                }
                : prev
            ));
            if (media.social) {
              setCurrent((prev) => (
                prev && prev.id === brand.id
                  ? { ...prev, social: parseSocial(media.social) || prev.social }
                  : prev
              ));
            }
          })
          .catch((err) => {
            console.error('Apply media failed', err);
          })
          .finally(() => {
            if (applyReqRef.current === req) setMediaLoading(false);
          });
      } else {
        setMediaLoading(false);
      }
    } catch (err) {
      console.error('Apply pack failed', err);
      if (applyReqRef.current === req) {
        setSubmitError('Could not load this apply. Try again.');
        setMediaLoading(false);
      }
    } finally {
      if (applyReqRef.current === req) setPackLoading(false);
    }
  }

  function addPostLink(e) {
    e.preventDefault();
    const post = ownPostFromLink(postLink);
    if (!post) {
      setPostLinkError('Paste the full link to one of your TikTok or Instagram posts, like tiktok.com/@you/video/123.');
      return;
    }
    const all = [...extraPosts, ...(pack?.posts || [])];
    if (!all.some((p) => p.post_url === post.post_url)) setExtraPosts((prev) => [post, ...prev]);
    setPicked((prev) => (prev.some((p) => p.post_url === post.post_url) || prev.length >= 3 ? prev : [...prev, post]));
    setPostLink('');
    setPostLinkError('');
  }

  function togglePost(post) {
    const key = post.post_url;
    setPicked((prev) => {
      if (prev.some((p) => p.post_url === key)) return prev.filter((p) => p.post_url !== key);
      if (prev.length >= 3) return prev;
      return [...prev, post];
    });
  }

  function setPitch(pitch, { stream = false } = {}) {
    if (streamRef.current) {
      clearInterval(streamRef.current);
      streamRef.current = null;
    }
    const body = pitch?.body || '';
    setPitchSubject(pitch?.subject || '');
    if (!stream || !body) {
      setPitchBody(body);
      setPitchStreaming(false);
      return;
    }
    // Stream the pitch in like the Polly chat: word-sized chunks, about a second and a half in total.
    const words = body.split(/(\s+)/);
    const perTick = Math.max(1, Math.ceil(words.length / 70));
    let i = 0;
    setPitchBody('');
    setPitchStreaming(true);
    streamRef.current = setInterval(() => {
      i += perTick;
      setPitchBody(words.slice(0, i).join(''));
      if (i >= words.length) {
        clearInterval(streamRef.current);
        streamRef.current = null;
        setPitchStreaming(false);
      }
    }, 22);
  }

  useEffect(() => () => {
    if (streamRef.current) clearInterval(streamRef.current);
  }, []);

  async function writePitch({ confirmCold = false } = {}) {
    if (!current) return;
    if (picked.length !== 3) {
      setSubmitError('Select 3 posts to continue.');
      setStep(2);
      return;
    }
    const brand = current;
    const source = applySourceRef.current || defaultApplySource();
    setStep(3);
    setSubmitError('');
    setPitchDraft({ status: 'writing' });
    scrollPageTop();
    const samples = picked.map((p) => p.post_url);
    api.post(`/api/pr-crm/brands/${brand.id}/pitch-prep`, {
      selected_posts: samples.map((post_url) => ({ post_url })),
      source,
    }).catch(() => {});
    try {
      const { data } = await api.post('/api/polly/pitch/draft', {
        brand_id: brand.id,
        sample_posts: samples,
        confirm_cold: confirmCold,
        source,
      }, { timeout: 60000 });
      if (data.balance) {
        setQuota((prev) => ({ ...(prev || {}), ...data.balance }));
        emitCredits(data.balance);
      }
      if (data.verification_locked) {
        // Being verified and the one preview pitch is used: the lock card, never "try again".
        setPitchDraft({ status: 'locked' });
        return;
      }
      if (data.paywall) {
        setPitchDraft({ status: 'paywall', message: data.message || '' });
        showPaywall('pitch_draft', source);
        return;
      }
      if (data.pitch) {
        setPitch(data.pitch, { stream: true });
        setPitchDraft({ status: 'ready', pitch: data.pitch, gmail: !!data.gmail_connected });
        trackApplyEvent('pitch_written', { source, brand_id: brand.id });
        return;
      }
      setPitchDraft({
        status: data.cold ? 'cold' : 'note',
        message: data.message || 'Polly could not write this pitch. Try again.',
        alternatives: data.alternatives || [],
      });
    } catch (err) {
      setPitchDraft({ status: 'error', message: err.response?.data?.error || 'Could not write the pitch. Try again.' });
    }
  }

  function pitchMailto() {
    const to = pitchDraft?.pitch?.email || '';
    return `mailto:${to}?subject=${encodeURIComponent(pitchSubject)}&body=${encodeURIComponent(pitchBody)}`;
  }

  function finishPitch(method) {
    const brand = current;
    trackApplyEvent('pitch_sent_from_flow', { source: applySourceRef.current || defaultApplySource(), brand_id: brand.id, meta: { method } });
    const mark = (b) => (b.id === brand.id ? { ...b, pitched: true } : b);
    setMatched((prev) => prev.map(mark));
    setDirBrands((prev) => prev.map(mark));
    setDoneBrand({ ...brand, pitched: true, sentVia: method });
    setView('done');
    scrollPageTop();
    try { window.dispatchEvent(new Event('nc-tracker-changed')); } catch (_) { /* ignore */ }
  }

  function sendByEmailApp() {
    if (!current) return;
    api.post('/api/polly/pitch/handoff', {
      method: 'open_email', brand_id: current.id, brand_name: current.name || '',
    }).catch(() => {});
    finishPitch('email_app');
  }

  async function sendFromGmail() {
    if (!current || pitchSending) return;
    setPitchSending(true);
    setSubmitError('');
    try {
      const { data } = await api.post('/api/polly/pitch/send', {
        brand_id: current.id, subject: pitchSubject, body: pitchBody,
      }, { timeout: 45000 });
      if (data && data.success === false) throw new Error(data.error || 'send failed');
      finishPitch('gmail');
    } catch (err) {
      setSubmitError(err.response?.data?.error || 'Gmail could not send it. Use Send email instead.');
    } finally {
      setPitchSending(false);
    }
  }

  async function submitApply() {
    if (!current) return;
    if (picked.length !== 3) {
      setSubmitError('Select 3 posts to continue.');
      setStep(2);
      return;
    }
    if (!shipReady(ship)) {
      setSubmitError('Add a complete shipping address and phone number.');
      return;
    }
    if (!agreed) {
      setSubmitError('Agree to the content requests to apply.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const { data } = await api.post(`/api/pr-crm/brands/${current.id}/apply`, {
        selected_posts: picked.map((p) => ({
          post_url: p.post_url,
          thumbnail_url: p.thumbnail_url || '',
        })),
        shipping: ship,
        save_shipping: saveShip,
        agreed: true,
        source: applySourceRef.current || (tab === 'dir' ? 'directory' : 'foryou'),
      });
      trackApplyEvent('apply_submitted', {
        source: applySourceRef.current,
        brand_id: current.id,
        meta: { application_id: data.application_id || null },
      });
      if (data.quota) {
        setQuota(data.quota);
        emitCredits(data.quota);
      }
      const nextApp = { ...current, apply_status: data.status || 'review' };
      setAppliedMap((prev) => {
        const next = new Map(prev);
        next.set(current.id, nextApp);
        return next;
      });
      const mark = (b) => (b.id === current.id ? { ...b, applied: true, applyStatus: data.status || 'review' } : b);
      setMatched((prev) => {
        const exists = prev.some((b) => b.id === current.id);
        return exists ? prev.map(mark) : [{ ...current, applied: true, applyStatus: data.status || 'review' }, ...prev];
      });
      setDirBrands((prev) => prev.map(mark));
      setDoneBrand({
        ...current,
        transparency: data.transparency || pack?.transparency || null,
      });
      setView('done');
    } catch (err) {
      const status = err.response?.status;
      const payload = err.response?.data || {};
      if (status === 402 || payload.paywall) {
        const nextQuota = { ...(quota || {}), remaining: 0, used: quota?.limit || 3, is_unlimited: false };
        setQuota(nextQuota);
        emitCredits(nextQuota);
        showPaywall('submit_402', applySourceRef.current);
        return;
      }
      if (status === 409 && payload.needs_pitch) {
        // The brand doesn't run a list with us, so nobody would read a request: pitch them instead.
        setPitchMode(true);
        setCurrent((prev) => (prev ? { ...prev, rosterLive: false } : prev));
        setSubmitError('');
        writePitch();
        return;
      }
      if (status === 409) {
        setMatched((prev) => prev.map((b) => (b.id === current.id ? { ...b, applied: true, applyStatus: 'review' } : b)));
        setView('list');
        return;
      }
      setSubmitError(payload.error || 'Could not apply. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const relatedLocal = useMemo(() => {
    if (!doneBrand) return [];
    const pool = [...dirBrands, ...matched].filter((b) => b.id !== doneBrand.id && !b.applied);
    const same = pool.filter((b) => b.category && b.category === doneBrand.category);
    const rest = pool.filter((b) => !same.includes(b));
    return [...same, ...rest].slice(0, 4);
  }, [doneBrand, dirBrands, matched]);
  const related = relatedRemote.length ? relatedRemote : relatedLocal;

  function defaultApplySource() {
    return tab === 'dir' ? 'directory' : 'foryou';
  }

  function showPaywall(reason, source) {
    trackApplyEvent('apply_paywall', {
      source: source || applySourceRef.current || defaultApplySource(),
      brand_id: current?.id || doneBrand?.id || null,
      meta: { reason: reason || 'credits' },
    });
    setShowUpgrade(true);
  }

  const remaining = quota?.is_unlimited ? 99 : Number(quota?.remaining);
  const noCredits = Number.isFinite(remaining) && remaining <= 0 && !quota?.is_unlimited;
  const forYouCards = useMemo(() => mergeApplied(matched, appliedMap), [matched, appliedMap, mergeApplied]);
  const recruitingCampaigns = useMemo(
    () => (recruiting.length ? recruiting : openLists.filter((b) => b.rosterSpotlighted))
      .filter((b) => !b.applied)
      .slice(0, 8),
    [recruiting, openLists],
  );
  const recruitingIds = useMemo(
    () => new Set(recruitingCampaigns.map((b) => b.id)),
    [recruitingCampaigns],
  );
  const openCampaigns = useMemo(() => {
    const rank = (b) => (b.rosterFillCount || b.rosterHunger || 0);
    const source = openLists.length
      ? openLists
      : forYouCards.filter((b) => (b.rosterOpen || b.rosterFillCount > 0) && !b.rosterSpotlighted);
    return source
      .filter((b) => b.rosterLive && !b.applied && !recruitingIds.has(b.id) && !b.rosterSpotlighted)
      .sort((a, b) => rank(b) - rank(a))
      .slice(0, 8);
  }, [openLists, forYouCards, recruitingIds]);
  const campaignIds = useMemo(
    () => new Set([...openCampaigns, ...recruitingCampaigns].map((b) => b.id)),
    [openCampaigns, recruitingCampaigns],
  );
  const restForYou = useMemo(
    () => forYouCards.filter((b) => !campaignIds.has(b.id)),
    [forYouCards, campaignIds],
  );
  const dirCards = useMemo(() => mergeApplied(dirBrands, appliedMap), [dirBrands, appliedMap, mergeApplied]);
  const dirRecruitingCampaigns = useMemo(
    () => dirCards
      .filter((b) => b.rosterSpotlighted && !b.applied)
      .slice(0, 8),
    [dirCards]
  );
  const dirOpenCampaigns = useMemo(
    () => dirCards
      .filter((b) => b.rosterLive && !b.applied && !b.rosterSpotlighted)
      .sort((a, b) => (b.rosterFillCount || b.rosterHunger || 0) - (a.rosterFillCount || a.rosterHunger || 0))
      .slice(0, 8),
    [dirCards]
  );
  const hasMoreDir = dirCards.length > 0 && dirCards.length < dirTotal;
  const dirFiltersOn = dirCat !== 'all' || dirMicro || dirUS || dirRecruiting || dirHot || dirSaved || Boolean(dirQuery.trim());
  const filteredDirCategories = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return dirCategories;
    return dirCategories.filter((c) => `${c.label} ${c.value}`.toLowerCase().includes(q));
  }, [dirCategories, catQuery]);
  const dirCatLabel = dirCat !== 'all'
    ? (dirCategories.find((c) => c.value === dirCat)?.label || categoryLabel(dirCat))
    : '';

  useEffect(() => {
    if (tab !== 'dir' || !hasMoreDir) return;
    const node = sentinelRef.current;
    if (!node) return;
    const io = new IntersectionObserver((entries) => {
      if (!entries[0]?.isIntersecting) return;
      if (fetchingDirRef.current) return;
      loadDirectory(dirPage + 1, true);
    }, { rootMargin: '560px 0px' });
    io.observe(node);
    return () => io.disconnect();
  }, [tab, hasMoreDir, dirPage, loadDirectory]);

  function pitchDirectly(brand) {
    trackApplyEvent('stale_pitch_direct', { source: 'stale_application', brand_id: brand.id });
    const params = new URLSearchParams({
      chip: 'pitch_brand',
      brand_id: String(brand.id),
      brand_name: brand.name || '',
    });
    navigate(`/creator/dashboard/for-you?${params.toString()}`);
  }

  function openSheet(brand, hot) {
    trackApplyEvent('apply_opened', { source: 'directory_details', brand_id: brand.id });
    setSheet({ brand, hot });
  }

  function openPitch(brand, hot) {
    trackApplyEvent('apply_opened', { source: 'directory_pitch', brand_id: brand.id });
    setDrawer({ card: drawerCard(brand, hot), tab: 'email' });
  }

  async function toggleSaved(brand) {
    const on = !saved.has(Number(brand.id));
    const flip = (yes) => setSaved((prev) => {
      const next = new Set(prev);
      if (yes) next.add(Number(brand.id)); else next.delete(Number(brand.id));
      return next;
    });
    flip(on);
    try {
      if (on) await api.post(`/api/pr-crm/targets/${brand.id}`, { source: 'directory' });
      else await api.delete(`/api/pr-crm/targets/${brand.id}`);
    } catch (_) {
      flip(!on);
    }
  }

  function renderCard(brand, variant) {
    const stats = cardStats(brand);
    const cat = brand.category || '';
    const catEmoji = categoryEmoji(cat);
    const catName = categoryLabel(cat);
    const live = brand.rosterLive && !brand.applied;
    const isRecruiting = brand.rosterSpotlighted && !brand.applied;
    const hot = isHotBrand(brand, hotIds);
    return (
      <Card key={brand.id} $live={live} $recruit={isRecruiting}>
        {brand.cover && (
          <CardMedia onClick={variant === 'dir' ? () => openSheet(brand, hot) : undefined} $tap={variant === 'dir'}>
            <CardCover src={brand.cover} alt="" />
            <CoverChips>
              {hot && <HotTag variant="chip" />}
              {catName && (
                <CatChip>
                  <span aria-hidden="true">{catEmoji}</span> {catName}
                </CatChip>
              )}
              {brand.microFriendly && (
                <CatChip $tone="ok">
                  <span aria-hidden="true">🌱</span> Micro
                </CatChip>
              )}
              {isRecruiting ? (
                <CatChip $tone="recruit">Recruiting</CatChip>
              ) : live ? (
                <CatChip $tone="hot">Recruiting</CatChip>
              ) : null}
              <ReplySignalChip signal={brand.replySignal} compact />
            </CoverChips>
          </CardMedia>
        )}
        <CardBody>
          <CardHit
            {...(variant === 'dir' ? {
              role: 'button', tabIndex: 0, 'aria-label': `See ${brand.name} details`,
              onClick: () => openSheet(brand, hot),
              onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSheet(brand, hot); } },
            } : {})}
            $tap={variant === 'dir'}
          >
          <Row1>
            {brand.logo ? (
              <LogoImg src={brand.logo} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            ) : (
              <LogoFallback style={{ background: logoHue(brand.name) }}>{initials(brand.name)}</LogoFallback>
            )}
            <Meta>
              <h3>{brand.name}</h3>
              {!brand.cover && (
                <ChipRow>
                  {hot && <HotTag variant="chip" />}
                  {catName && (
                    <CatChip>
                      <span aria-hidden="true">{catEmoji}</span> {catName}
                    </CatChip>
                  )}
                  {brand.microFriendly && (
                    <CatChip $tone="ok">
                      <span aria-hidden="true">🌱</span> Micro
                    </CatChip>
                  )}
                  {isRecruiting ? (
                    <CatChip $tone="recruit">Recruiting</CatChip>
                  ) : live ? (
                    <CatChip $tone="hot">Recruiting</CatChip>
                  ) : null}
                  <ReplySignalChip signal={brand.replySignal} compact />
                </ChipRow>
              )}
            </Meta>
            <Badges>
              {brand.matchScore != null && Number(brand.matchScore) > 0 && (
                <Score><b>{Math.round(brand.matchScore)}%</b> fit</Score>
              )}
              {brand.applied && <AppliedBadge>{brand.applyStale ? 'No pick yet' : 'Applied'}</AppliedBadge>}
              {brand.needsConfirm && <AppliedBadge>Confirm your spot</AppliedBadge>}
            </Badges>
          </Row1>
          {variant === 'dir' && brand.description && <Blurb>{brand.description}</Blurb>}
          {ugcSignals(brand, hot).length > 0 && (
            <Signals>
              {ugcSignals(brand, hot).map((sg) => (
                <li key={sg.id}><span aria-hidden="true">{SIGNAL_ICONS[sg.id]}</span>{sg.label}</li>
              ))}
            </Signals>
          )}
          {stats.length > 0 && (
            <StatGrid>
              {stats.map((s) => (
                <Stat key={`${s.value}-${s.label}`}>
                  <b>{s.value}</b>
                  <em>{s.label}</em>
                </Stat>
              ))}
            </StatGrid>
          )}
          {variant === 'dir' && <SeeDetails aria-hidden="true">See details ›</SeeDetails>}
          </CardHit>
          {brand.applied && brand.applyStale ? (
            <StaleNote>
              <p>
                No pick from {brand.name} after 2 weeks. Lists that go quiet this long rarely pick, so
                {brand.hasEmail || brand.hasForm ? ' pitch them directly instead.' : ' try a brand with an open list.'}
              </p>
              {(brand.hasEmail || brand.hasForm) && (
                <Cta type="button" onClick={() => pitchDirectly(brand)}>Pitch them directly</Cta>
              )}
            </StaleNote>
          ) : brand.applied ? (
            <Tracker stage={statusToStage(brand.applyStatus)} compact />
          ) : brand.needsConfirm ? (
            <Cta type="button" onClick={() => openApply(brand)}>Confirm my spot</Cta>
          ) : isRecruiting || live ? (
            noCredits
              ? <Cta type="button" onClick={() => showPaywall('card_credits')}>{PRO_OFFER.ctaShort}</Cta>
              : <Cta type="button" onClick={() => openApply(brand)}>Apply</Cta>
          ) : (
            <CtaRow>
              <Cta type="button" onClick={() => openPitch(brand, hot)}>Pitch {brand.name}</Cta>
              <SaveBtn type="button" aria-pressed={saved.has(Number(brand.id))} onClick={() => toggleSaved(brand)}
                title={quota?.is_unlimited ? 'Polly pitches it on her next run' : 'Saved brands are pitched first'}>
                {saved.has(Number(brand.id))
                  ? (quota?.is_unlimited ? "✓ In Polly's plan" : '✓ Saved')
                  : (quota?.is_unlimited ? "+ Polly's plan" : '+ Save')}
              </SaveBtn>
            </CtaRow>
          )}
        </CardBody>
      </Card>
    );
  }

  function renderOpenDesk(brands, source, variant = 'live') {
    if (!brands.length) return null;
    const recruit = variant === 'recruit';
    return (
      <CampaignDesk aria-label="Brands recruiting creators now" $recruit={recruit}>
        <CampaignHead>
          <CampaignLive $recruit={recruit}>
            <i /> Recruiting now
          </CampaignLive>
          <h2>Brands recruiting creators</h2>
          <p>
            These brands asked for creators. Apply and we send them your portfolio with the other applicants. One free pitch.
          </p>
        </CampaignHead>
        <CampaignRail $count={brands.length}>
          {brands.map((brand) => {
            const status = listStatus(brand);
            const applied = listFill(brand);
            const catName = categoryLabel(brand.category || '');
            return (
              <CampaignCard key={brand.id} $heat={status.tone} $solo={brands.length === 1} $recruit={recruit}>
                <CampaignTop>
                  <CampaignPulse $heat={status.tone}>{status.label}</CampaignPulse>
                  {brand.matchScore != null && Number(brand.matchScore) > 0 && (
                    <CampaignFit><b>{Math.round(brand.matchScore)}%</b> fit</CampaignFit>
                  )}
                </CampaignTop>
                <CampaignBrand>
                  {brand.logo ? (
                    <LogoImg src={brand.logo} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                  ) : (
                    <LogoFallback style={{ background: logoHue(brand.name) }}>{initials(brand.name)}</LogoFallback>
                  )}
                  <div>
                    <h3>{isHotBrand(brand, hotIds) && <HotTag />}{brand.name}</h3>
                    <em>{[catName, status.line].filter(Boolean).join(' · ')}</em>
                  </div>
                </CampaignBrand>
                {brand.heroProduct ? (
                  <CampaignOffer>
                    <span>Product to feature</span>
                    <strong>{brand.heroProduct}</strong>
                  </CampaignOffer>
                ) : null}
                <ListFill $recruit={recruit}>
                  <span>{applied}</span>
                </ListFill>
                {noCredits ? (
                  <Cta type="button" onClick={() => showPaywall(recruit ? 'recruit_credits' : 'campaign_credits')}>{PRO_OFFER.ctaShort}</Cta>
                ) : (
                  <Cta type="button" onClick={() => openApply(brand, source)}>Apply</Cta>
                )}
              </CampaignCard>
            );
          })}
        </CampaignRail>
      </CampaignDesk>
    );
  }

  const fetchSuggestions = useCallback(async (query) => {
    if (query.trim().length < 2) {
      setSuggestions([]);
      setShowAc(false);
      return;
    }
    try {
      const { data } = await api.get('/api/pr-crm/brands/search-suggestions', { params: { q: query.trim() } });
      const list = data?.suggestions || [];
      setSuggestions(list);
      setShowAc(true);
      setAcIndex(-1);
    } catch (err) {
      setSuggestions([]);
    }
  }, []);

  function onSearchChange(value) {
    setDirQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(value), 150);
  }

  function pickSuggestion(suggestion) {
    setShowAc(false);
    setSuggestions([]);
    setDirQuery(suggestion.name);
    loadDirectory(1, false, suggestion.name);
  }

  function clearDirSearch() {
    setDirQuery('');
    setSuggestions([]);
    setShowAc(false);
    setAcIndex(-1);
    loadDirectory(1, false, '');
  }

  function clearDirFilters() {
    setDirCat('all');
    setDirMicro(false);
    setDirUS(false);
    setDirRecruiting(false);
    setDirHot(false);
    setDirSaved(false);
    setDirQuery('');
    setSuggestions([]);
    setShowAc(false);
    setAcIndex(-1);
    setCatOpen(false);
    setCatQuery('');
    loadDirectory(1, false, '');
  }

  function pickDirCategory(value) {
    setDirCat(value || 'all');
    setCatOpen(false);
    setCatQuery('');
  }

  function toggleCatOpen() {
    setCatOpen((open) => {
      const next = !open;
      if (next) {
        setShowAc(false);
        setCatQuery('');
      }
      return next;
    });
  }

  function onSearchKeyDown(e) {
    if (!showAc || !suggestions.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAcIndex((i) => (i < suggestions.length - 1 ? i + 1 : i));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setAcIndex((i) => (i > 0 ? i - 1 : -1));
    } else if (e.key === 'Enter' && acIndex >= 0 && suggestions[acIndex]) {
      e.preventDefault();
      pickSuggestion(suggestions[acIndex]);
    } else if (e.key === 'Escape') {
      setShowAc(false);
      setAcIndex(-1);
    }
  }

  useEffect(() => {
    const onDoc = (event) => {
      if (acRef.current && !acRef.current.contains(event.target)) {
        setShowAc(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  function runDirSearch(e) {
    e.preventDefault();
    setShowAc(false);
    loadDirectory(1, false);
  }

  if (view === 'apply' && current) {
    const posts = [...extraPosts, ...(pack?.posts || []).filter((p) => !extraPosts.some((x) => x.post_url === p.post_url))];
    const examples = pack?.examples || [];
    return (
      <Page $narrow>
        <ApplyTop>
          <Back
            type="button"
            aria-label={step === 1 ? 'Back to brand list' : 'Previous step'}
            onClick={() => (step === 1 ? setView('list') : setStep(step - 1))}
          >
            ←
          </Back>
          <Stepper role="list" aria-label={`Step ${step} of 3`}>
            <Dot $on={step === 1} role="listitem" aria-current={step === 1 ? 'step' : undefined} aria-label="Step 1" />
            <StepLine aria-hidden="true" />
            <Dot $on={step === 2} role="listitem" aria-current={step === 2 ? 'step' : undefined} aria-label="Step 2" />
            <StepLine aria-hidden="true" />
            <Dot $on={step === 3} role="listitem" aria-current={step === 3 ? 'step' : undefined} aria-label="Step 3" />
          </Stepper>
          <span style={{ width: 28 }} />
        </ApplyTop>
        <StepLabel>{pitchMode ? 'Pitch this brand in 3 steps' : 'Apply in 3 steps'}</StepLabel>
        {step === 3 && pitchMode ? (
          <Block style={{ marginTop: 8, padding: '12px 14px' }}>
            <BrandMini name={current.name} logo={current.logo} handle={current.instagram || current.tiktok} />
          </Block>
        ) : (
        <Block style={{ marginTop: 8 }}>
          {step === 1 && current.cover && (
            <Cover src={current.cover} alt="" />
          )}
          <BrandSocialHeader
            name={current.name}
            logo={current.logo}
            initials={initials(current.name)}
            logoHue={logoHue(current.name)}
            tiktok={current.tiktok}
            instagram={current.instagram}
            website={current.website}
            bio={current.description}
            kicker={`${categoryEmoji(current.category || '')} ${categoryLabel(current.category || '')} · ${productLine(current)}`}
            social={current.social}
            loading={mediaLoading && !(current.social?.followers)}
          />
        </Block>
        )}

        {step === 1 && (
          <>
            {coldWarn?.warn && (
              <ColdBrandNote
                brandName={current.name}
                signal={coldWarn.signal}
                remaining={coldWarn.remaining}
                alternatives={coldWarn.alternatives || []}
                pickLabel={pitchMode ? 'Pitch instead' : 'Apply instead'}
                onPick={(alt) => {
                  trackApplyEvent('apply_cold_switched', { source: applySourceRef.current, brand_id: alt.id });
                  openApply(normalizeBrand(alt, appliedMap), applySourceRef.current);
                }}
              />
            )}
            {current.description && current.description.trim() !== String(current.social?.bio || '').trim() && current.description.trim().length > 220 && (
              <Block>
                <h2>About</h2>
                <AboutText>{current.description}</AboutText>
              </Block>
            )}
            <Block>
              <h2>What they look for</h2>
              <FactGrid>
                {current.responseRate != null && Number(current.responseRate) > 0 && (
                  <Fact><b>{Math.round(Number(current.responseRate))}%</b><em>reply rate</em></Fact>
                )}
                <Fact><b>{current.estimatedValue ? `~$${current.estimatedValue}` : 'Gifted'}</b><em>Product value</em></Fact>
                <Fact><b>{fmtFollowers(current.minFollowers)}</b><em>min followers</em></Fact>
                {current.avgResponseTime ? (
                  <Fact><b>~{current.avgResponseTime}d</b><em>avg reply</em></Fact>
                ) : null}
              </FactGrid>
              <Pills>
                <Pill>{current.collaborationType || 'gifted'}</Pill>
                {current.microFriendly && <Pill>Works with micro-creators</Pill>}
                {current.hasForm && <Pill>Program form</Pill>}
                {regionLabel(current.regions) && <Pill>Ships {regionLabel(current.regions)}</Pill>}
                {(current.platforms || []).map((p) => <Pill key={p}>{p}</Pill>)}
                {(current.niches || []).slice(0, 4).map((n) => <Pill key={n}>{categoryEmoji(n)} {categoryLabel(n)}</Pill>)}
              </Pills>
            </Block>
            {(packLoading || mediaLoading) && !examples.length ? (
              <ApplyExamplesSkeleton />
            ) : (
            <Block>
              <h2>Their latest posts</h2>
              {examples.length ? (
                <EmbedRow>
                  {examples.map((ex) => {
                    const isTikTok = (ex.platform === 'tiktok' || /^\d{8,}$/.test(String(ex.id || ''))) && String(ex.id || '').length >= 8;
                    if (isTikTok) {
                      return (
                        <Embed key={ex.id}>
                          <div className="vid"><TikTokVideo id={String(ex.id)} handle={String(ex.handle || '').replace(/^@/, '')} controls /></div>
                          <div className="cap"><b>{ex.title}</b>{ex.handle}</div>
                        </Embed>
                      );
                    }
                    return (
                      <ThumbCard key={ex.id} href={ex.url} target="_blank" rel="noopener noreferrer">
                        {ex.thumbnail_url ? <img src={ex.thumbnail_url} alt="" /> : <div className="ph" />}
                        <div className="cap"><b>{ex.title}</b>{ex.handle || 'Instagram'}</div>
                      </ThumbCard>
                    );
                  })}
                </EmbedRow>
              ) : (
                <EmptyNote>No recent posts yet</EmptyNote>
              )}
            </Block>
            )}
            <Foot>
              {outreachLocked && !pitchMode ? (
                <VerificationLock title="Applications unlock once your profile is verified"
                  note="Brands send product to creators who are ready for collabs. Skip the wait with Pro to apply today, or keep exploring brands while we check your profile."
                  onSkip={() => setSkipReview(true)} />
              ) : outreachLocked && previewUsed ? (
                <VerificationLock title="More pitches unlock once your profile is verified"
                  note={`You've seen your first pitch. Skip the wait with Pro and Polly writes and sends your pitch to ${current?.brand_name || 'this brand'} today.`}
                  onSkip={() => setSkipReview(true)} />
              ) : (
                <Cta type="button" onClick={() => setStep(2)}>{pitchMode ? 'Email brand' : 'Apply for Brand PR'}</Cta>
              )}
            </Foot>
          </>
        )}

        {step === 2 && (
          <>
            <Block>
              <h2>Choose your best 3</h2>
              <Sub>
                {pitchMode
                  ? 'Polly puts these 3 in your pitch so the brand sees your style. Lead with your strongest.'
                  : 'This is what the brand sees when they review your request. Lead with posts that show your style — you can pick different ones next time.'}
                {' '}Pick from your recent posts below, or add any post from your profile with its link.
              </Sub>
              {packLoading ? (
                <EmptyNote>Loading your posts…</EmptyNote>
              ) : posts.length ? (
                <Picker>
                  {posts.map((post) => {
                    const on = picked.some((p) => p.post_url === post.post_url);
                    return (
                      <Post
                        key={post.post_url}
                        type="button"
                        $on={on}
                        style={{ backgroundImage: post.thumbnail_url ? `url(${post.thumbnail_url})` : undefined }}
                        onClick={() => togglePost(post)}
                      >
                        <span className="tick">{on ? '✓' : ''}</span>
                      </Post>
                    );
                  })}
                </Picker>
              ) : (
                <EmptyNote>We could not load posts from your connected account yet. Paste links to your posts below, or reconnect TikTok or Instagram.</EmptyNote>
              )}
              <LinkAdd onSubmit={addPostLink}>
                <Lab htmlFor="post-link">Want a different post? Paste its link</Lab>
                <div className="row">
                  <Input
                    id="post-link"
                    type="url"
                    inputMode="url"
                    value={postLink}
                    onChange={(e) => { setPostLink(e.target.value); setPostLinkError(''); }}
                    placeholder="https://www.tiktok.com/@you/video/…"
                  />
                  <button type="submit" disabled={!postLink.trim()}>Add</button>
                </div>
                {postLinkError ? <FieldHint role="alert">{postLinkError}</FieldHint> : (
                  <FieldHint>Any TikTok or Instagram post from your own profile.</FieldHint>
                )}
              </LinkAdd>
            </Block>
            <Foot>
              <Cta
                type="button"
                disabled={picked.length !== 3}
                onClick={() => (pitchMode ? writePitch() : setStep(3))}
              >
                {pitchMode ? 'Write my pitch' : 'Continue'}
              </Cta>
              <Note>{picked.length === 3 ? 'Ready — 3 of 3 selected' : `${picked.length} of 3 selected`}</Note>
            </Foot>
          </>
        )}

        {step === 3 && pitchMode && (
          <Block>
            <DirectPitch
              brandName={current.name}
              draft={pitchDraft}
              subject={pitchSubject}
              body={pitchBody}
              onSubject={setPitchSubject}
              onBody={setPitchBody}
              streaming={pitchStreaming}
              sending={pitchSending}
              error={submitError}
              mailtoHref={pitchMailto()}
              isFree={!quota?.is_unlimited}
              onSendEmail={sendByEmailApp}
              onSendGmail={sendFromGmail}
              onRetry={() => writePitch()}
              onWriteAnyway={() => writePitch({ confirmCold: true })}
              onPickAnother={() => setView('list')}
              onUpgrade={() => showPaywall(pitchDraft?.status === 'paywall' ? 'pitch_draft_retry' : 'pitch_autopilot')}
              onSkipReview={() => setSkipReview(true)}
            />
          </Block>
        )}

        {step === 3 && !pitchMode && (
          <>
            <Block>
              <h2>Where should they send the product?</h2>
              <Sub>Only used if they pick you. Saved after the first apply.</Sub>
              <Lab htmlFor="ship-name">Full name <Req>*</Req></Lab>
              <Input
                id="ship-name"
                name="name"
                autoComplete="name"
                required
                aria-required="true"
                value={ship.full_name}
                onChange={(e) => setShip({ ...ship, full_name: e.target.value })}
                placeholder="Maya Chen"
              />
              <Lab htmlFor="ship-line1">Address line 1 <Req>*</Req></Lab>
              <Input
                id="ship-line1"
                name="address-line1"
                autoComplete="address-line1"
                required
                aria-required="true"
                value={ship.address_line1}
                onChange={(e) => setShip({ ...ship, address_line1: e.target.value })}
                placeholder="1847 Barton Springs Rd"
              />
              <Lab htmlFor="ship-line2">Address line 2 <HintLabel>optional</HintLabel></Lab>
              <Input
                id="ship-line2"
                name="address-line2"
                autoComplete="address-line2"
                value={ship.address_line2}
                onChange={(e) => setShip({ ...ship, address_line2: e.target.value })}
                placeholder="Apt, suite, unit"
              />
              <Grid2>
                <div>
                  <Lab htmlFor="ship-city">City <Req>*</Req></Lab>
                  <Input
                    id="ship-city"
                    name="address-level2"
                    autoComplete="address-level2"
                    required
                    aria-required="true"
                    value={ship.city}
                    onChange={(e) => setShip({ ...ship, city: e.target.value })}
                    placeholder="Austin"
                  />
                </div>
                <div>
                  <Lab htmlFor="ship-state">State / region <Req>*</Req></Lab>
                  <Input
                    id="ship-state"
                    name="address-level1"
                    autoComplete="address-level1"
                    required
                    aria-required="true"
                    value={ship.state}
                    onChange={(e) => setShip({ ...ship, state: e.target.value })}
                    placeholder="TX"
                  />
                </div>
              </Grid2>
              <Grid2>
                <div>
                  <Lab htmlFor="ship-zip">Postal code <Req>*</Req></Lab>
                  <Input
                    id="ship-zip"
                    name="postal-code"
                    autoComplete="postal-code"
                    required
                    aria-required="true"
                    value={ship.zip}
                    onChange={(e) => setShip({ ...ship, zip: e.target.value })}
                    placeholder="78704"
                  />
                </div>
                <div>
                  <Lab htmlFor="ship-country">Country <Req>*</Req></Lab>
                  <Select
                    id="ship-country"
                    name="country"
                    autoComplete="country-name"
                    required
                    aria-required="true"
                    value={normalizeServedCountry(ship.country)}
                    onChange={(e) => setShip({ ...ship, country: e.target.value })}
                  >
                    {SERVED_COUNTRY_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.countries.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </optgroup>
                    ))}
                  </Select>
                </div>
              </Grid2>
              <Lab htmlFor="ship-phone">Phone number <Req>*</Req></Lab>
              <Input
                id="ship-phone"
                name="tel"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                aria-required="true"
                aria-describedby="ship-phone-hint"
                value={ship.phone}
                onChange={(e) => setShip({ ...ship, phone: e.target.value })}
                placeholder="+1 512 555 0199"
              />
              <FieldHint id="ship-phone-hint">For delivery updates, or if the courier can’t find you.</FieldHint>
              <SaveRow>
                <input type="checkbox" checked={saveShip} onChange={(e) => setSaveShip(e.target.checked)} />
                Save for the next apply
              </SaveRow>
            </Block>
            {(
            <Block>
              <h2>What you’re agreeing to</h2>
              <Agree>
                <li><strong>Gifted product only.</strong> No cash fee — the box is the collab.</li>
                <li>If they ship: <strong>one organic post</strong> on your account, plus <strong>one UGC file</strong> (photo or video) they can download. That’s the full ask.</li>
                <li>Post and send the file within <strong>4 days of package receipt</strong>.</li>
                <li><strong>6-month usage.</strong> They can reuse that UGC in ads and on their channels for 6 months. You keep ownership. No exclusivity.</li>
              </Agree>
              <Chk>
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                I agree to the gifted terms and 6-month UGC usage
              </Chk>
            </Block>
            )}
            {pack?.transparency && (
              <Block>
                <h2>Before you send</h2>
                <ApplyTransparency stats={pack.transparency} />
              </Block>
            )}
            <Foot>
              <Cta type="button" disabled={submitting || !agreed || !shipReady(ship)} onClick={submitApply}>
                {submitting ? 'Applying…' : 'Apply for Brand PR'}
              </Cta>
              {submitError && <Note style={{ color: ROSE }}>{submitError}</Note>}
              <Note>We add you to their list. The brand never gets a cold email from you.</Note>
            </Foot>
          </>
        )}
        <Paywall quota={quota} isOpen={showUpgrade} onClose={() => setShowUpgrade(false)} />
        <UpgradeModal isOpen={skipReview} onClose={() => setSkipReview(false)} feature="waitlist_skip" />
      </Page>
    );
  }

  if (view === 'done' && doneBrand) {
    return (
      <Page $narrow>
        <Done>
          <CheckMark>✓</CheckMark>
          {doneBrand.pitched ? (
            <>
              <h2>Pitch sent to {doneBrand.name}</h2>
              <p>
                It’s on your Tracker. Polly checks on day 4 whether they replied and writes the follow-up for you.
              </p>
            </>
          ) : (
            <>
              <h2>You’re in the running</h2>
              <p>
                {doneBrand.name} will see your posts and where to ship. If they pick you, the box comes to your address. We’ll email you either way.
              </p>
            </>
          )}
        </Done>
        {doneBrand.pitched && doneBrand.sentVia === 'email_app' && (
          <SentCheck brandId={doneBrand.id} brandName={doneBrand.name} method="open_email" logged />
        )}
        {!doneBrand.pitched && doneBrand.transparency && (
          <ApplyTransparency stats={doneBrand.transparency} afterApply />
        )}
        <DoneActions>
          <Cta type="button" onClick={() => navigate(`/creator/dashboard/tracker/${doneBrand.id}`)}>
            Track this on your Tracker
          </Cta>
        </DoneActions>
        {noCredits && (
          <OutBanner type="button" onClick={() => showPaywall('done_last_credit')}>
            <b>That was your last free pitch</b>
            <span>{PRO_OFFER.outOfCredits}</span>
          </OutBanner>
        )}
        {!doneBrand.pitched && <Tracker stage={0} />}
        <Related>
          <h3>More brands like this</h3>
          <p className="sub">Same kind of brand. Tap a row to apply.</p>
          <RelGrid>
            {related.length ? related.map((b) => (
              <Rel
                key={b.id}
                type="button"
                onClick={() => {
                  trackApplyEvent('apply_related_click', { source: 'related', brand_id: b.id });
                  openApply(b, 'related');
                }}
              >
                {b.logo ? (
                  <RelMark src={b.logo} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                ) : (
                  <RelFallback style={{ background: logoHue(b.name) }}>{initials(b.name)}</RelFallback>
                )}
                <RelMeta>
                  <h4>{b.name}</h4>
                  <CatChip>
                    <span aria-hidden="true">{categoryEmoji(b.category || '')}</span>
                    {categoryLabel(b.category || '') || 'Brand'}
                  </CatChip>
                </RelMeta>
                <RelGo>{b.rosterLive ? 'Apply →' : 'Pitch →'}</RelGo>
              </Rel>
            )) : (
              <EmptyNote className="empty">Browse the Directory for more brands in your niche.</EmptyNote>
            )}
          </RelGrid>
          <DirBrowse type="button" onClick={() => { setView('list'); setTab('dir'); }}>
            Browse Directory
          </DirBrowse>
        </Related>
        <Paywall quota={quota} isOpen={showUpgrade} onClose={() => setShowUpgrade(false)} />
        <UpgradeModal isOpen={skipReview} onClose={() => setSkipReview(false)} feature="waitlist_skip" />
      </Page>
    );
  }

  return (
    <Page>
      <ListHead>
        <Hero $compact={tab === 'dir'}>
          <div>
            <Eyebrow>
              {tab === 'foryou'
                ? (forYouLane === 'jobs' ? 'Paid collaborations' : 'For your following')
                : 'Brand directory'}
            </Eyebrow>
            <h1>
              {tab === 'foryou'
                ? (forYouLane === 'jobs'
                  ? <>UGC jobs for your <em>niche</em></>
                  : <>Brands waiting to <em>gift you</em></>)
                : <>Find brands that work with <em>creators</em></>}
            </h1>
            {tab === 'foryou' && (
            <p>
              {forYouLane === 'jobs'
                ? 'Paid briefs from brands hiring creators. Same monthly credits as Brand PR.'
                : (noCredits
                  ? PRO_OFFER.outOfCredits
                  : remaining === 1
                    ? 'Last free credit this month. Pick a brand you’d actually post.'
                    : 'Pick a brand and your best 3 posts. Polly writes the pitch for you.')}
            </p>
            )}
          </div>
          {tab === 'foryou' && (quota ? (
            <CreditMeter quota={quota} onClick={() => { if (!quota?.is_unlimited) showPaywall('meter'); }} />
          ) : (
            <CreditChipSkeleton />
          ))}
        </Hero>
      </ListHead>

      <PickedBrands
        apps={pickedApps}
        focusId={searchParams.get('picked')}
        openChat={searchParams.get('chat') === '1'}
        onDelivered={onPickDelivered}
      />

      {tab === 'foryou' && (
        <>
          <SegmentTabs
            aria-label="For You sections"
            value={forYouLane}
            onChange={selectForYouLane}
            tabs={[
              { id: 'gifts', label: 'Gifted PR', panelId: 'foryou-gifts' },
              { id: 'jobs', label: 'UGC jobs', count: jobCount, panelId: 'foryou-jobs' },
            ]}
          />
          <div
            role="tabpanel"
            id="foryou-gifts"
            aria-labelledby="seg-tab-gifts"
            hidden={forYouLane !== 'gifts'}
          >
            {renderOpenDesk(recruitingCampaigns, 'recruiting', 'recruit')}
            {renderOpenDesk(openCampaigns, 'open_list')}
            <List aria-busy={loadingList} aria-label="Brands that gift your following">
              {loadingList && !forYouCards.length && (
                <PrFeedSkeleton count={4} label="Finding brands that gift your following" />
              )}
              {!loadingList && !forYouCards.length && (
                <EmptyNote>No matches yet. Open Directory and request a box from a brand you like.</EmptyNote>
              )}
              {restForYou.map((b) => renderCard(b, 'foryou'))}
            </List>
          </div>
          <div
            role="tabpanel"
            id="foryou-jobs"
            aria-labelledby="seg-tab-jobs"
            hidden={forYouLane !== 'jobs'}
          >
            {tab === 'foryou' && (
              <OpportunitiesTab
                pitchLimits={{ used: quota?.used || 0 }}
                isPro={!!quota?.is_unlimited}
                onShowUpgrade={() => showPaywall('ugc_jobs', 'ugc_jobs')}
                onCountChange={setJobCount}
                onLimitsChange={onJobLimitsChange}
              />
            )}
          </div>
        </>
      )}

      {tab === 'dir' && (
        <>
          <StickyDock>
            <SearchTools>
            <SearchRow role="search" onSubmit={runDirSearch} ref={acRef}>
              <SearchIconWrap aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.2-3.2" />
                </svg>
              </SearchIconWrap>
              <SearchField
                type="search"
                value={dirQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={onSearchKeyDown}
                onFocus={() => dirQuery.trim().length >= 2 && suggestions.length > 0 && setShowAc(true)}
                placeholder={dirTotal > 0 ? `Search ${dirTotal.toLocaleString()} brands` : 'Search brands'}
                autoComplete="off"
                enterKeyHint="search"
                aria-label="Search brands"
                aria-autocomplete="list"
                aria-expanded={showAc && dirQuery.trim().length >= 2}
                aria-controls="dir-search-results"
              />
              {dirQuery && (
                <ClearSearch type="button" onClick={clearDirSearch} aria-label="Clear search">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </ClearSearch>
              )}
              <AcDropdown
                id="dir-search-results"
                role="listbox"
                $open={showAc && dirQuery.trim().length >= 2}
              >
                {suggestions.length > 0 ? (
                  suggestions.map((s, idx) => (
                    <AcItem
                      key={s.id}
                      type="button"
                      role="option"
                      aria-selected={acIndex === idx}
                      className={acIndex === idx ? 'active' : ''}
                      onMouseDown={() => pickSuggestion(s)}
                      onMouseEnter={() => setAcIndex(idx)}
                    >
                      <AcLogo $hasImage={!!s.logo}>
                        {s.logo ? (
                          <img src={s.logo} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                        ) : initials(s.name)[0]}
                      </AcLogo>
                      <span>
                        <b>{s.name}</b>
                        <em>{s.category ? `${categoryEmoji(s.category)} ${categoryLabel(s.category)}` : 'Brand'}</em>
                      </span>
                    </AcItem>
                  ))
                ) : (
                  <AcEmpty>Searching “{dirQuery}”…</AcEmpty>
                )}
              </AcDropdown>
            </SearchRow>
              <CatPicker ref={catPickerRef} $open={catOpen}>
                <CatTrigger
                  type="button"
                  $active={dirCat !== 'all'}
                  $open={catOpen}
                  aria-haspopup="listbox"
                  aria-expanded={catOpen}
                  aria-controls="dir-category-list"
                  aria-label={dirCatLabel ? `Category, ${dirCatLabel}` : 'Category'}
                  onClick={toggleCatOpen}
                >
                  <CatTriggerText $active={dirCat !== 'all'}>
                    {dirCat !== 'all' && (
                      <CatEmoji aria-hidden="true">{categoryEmoji(dirCat)}</CatEmoji>
                    )}
                    {dirCatLabel || 'Category'}
                  </CatTriggerText>
                  <CatChevron $open={catOpen} aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </CatChevron>
                </CatTrigger>
                {catOpen && (
                  <CatMenu>
                    <CatSearchWrap>
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                        <circle cx="11" cy="11" r="7" />
                        <path d="M20 20l-3.2-3.2" />
                      </svg>
                      <CatSearchInput
                        autoFocus
                        type="search"
                        placeholder="Find a category"
                        value={catQuery}
                        onChange={(e) => setCatQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter') return;
                          e.preventDefault();
                          const first = filteredDirCategories[0];
                          if (first) pickDirCategory(first.value);
                        }}
                        aria-label="Find a category"
                      />
                    </CatSearchWrap>
                    <CatList id="dir-category-list" role="listbox">
                      <CatOption
                        type="button"
                        role="option"
                        aria-selected={dirCat === 'all'}
                        $active={dirCat === 'all'}
                        onClick={() => pickDirCategory('all')}
                      >
                        <CatOptionMain>
                          <CatEmoji aria-hidden="true">✨</CatEmoji>
                          <span>All categories</span>
                        </CatOptionMain>
                        {dirCat === 'all' && <CatCheck aria-hidden="true">✓</CatCheck>}
                      </CatOption>
                      {filteredDirCategories.map((c) => (
                        <CatOption
                          key={c.value}
                          type="button"
                          role="option"
                          aria-selected={dirCat === c.value}
                          $active={dirCat === c.value}
                          onClick={() => pickDirCategory(c.value)}
                        >
                          <CatOptionMain>
                            <CatEmoji aria-hidden="true">{categoryEmoji(c.value)}</CatEmoji>
                            <span>
                              {c.label}
                              {c.count > 0 && <CatCount>{c.count.toLocaleString()}</CatCount>}
                            </span>
                          </CatOptionMain>
                          {dirCat === c.value && <CatCheck aria-hidden="true">✓</CatCheck>}
                        </CatOption>
                      ))}
                      {filteredDirCategories.length === 0 && (
                        <CatEmpty>No categories match</CatEmpty>
                      )}
                    </CatList>
                  </CatMenu>
                )}
              </CatPicker>
            </SearchTools>
            <FilterRow>
              <FilterToggles role="group" aria-label="Directory filters">
                <FilterToggle
                  type="button"
                  $on={dirHot}
                  aria-pressed={dirHot}
                  title="Brands found running ads in the last 30 days"
                  onClick={() => setDirHot((v) => !v)}
                >
                  🔥 Hot brands
                </FilterToggle>
                <FilterToggle
                  type="button"
                  $on={dirSaved}
                  aria-pressed={dirSaved}
                  title="Brands you saved here or in Matches. Polly pitches them first."
                  onClick={() => setDirSaved((v) => !v)}
                >
                  {`★ Saved${saved.size ? ` (${saved.size})` : ''}`}
                </FilterToggle>
                <FilterToggle
                  type="button"
                  $on={dirRecruiting}
                  $accent
                  aria-pressed={dirRecruiting}
                  onClick={() => setDirRecruiting((v) => !v)}
                >
                  Recruiting now
                </FilterToggle>
                <FilterToggle
                  type="button"
                  $on={dirMicro}
                  aria-pressed={dirMicro}
                  onClick={() => setDirMicro((v) => !v)}
                >
                  Micro-friendly
                </FilterToggle>
                <FilterToggle
                  type="button"
                  $on={dirUS}
                  aria-pressed={dirUS}
                  onClick={() => setDirUS((v) => !v)}
                >
                  US creators
                </FilterToggle>
              </FilterToggles>
              <DirMeta>
                <DirCount>
                  {loadingDir && !dirCards.length
                    ? 'Searching…'
                    : dirCards.length > 0
                      ? `${dirTotal.toLocaleString()} ${dirTotal === 1 ? 'brand' : 'brands'}`
                      : 'No brands match'}
                </DirCount>
                {dirFiltersOn && (
                  <ClearFilters type="button" onClick={clearDirFilters}>
                    Clear
                  </ClearFilters>
                )}
              </DirMeta>
            </FilterRow>
          </StickyDock>
          {/* Gift lists are a filter now, not the top of the page: shown only with "Open lists" on. */}
          {dirRecruiting && renderOpenDesk(dirRecruitingCampaigns, 'directory_recruiting', 'recruit')}
          {dirRecruiting && renderOpenDesk(dirOpenCampaigns, 'directory_open_list')}
          <List aria-busy={loadingDir} aria-label="Brand directory">
            {loadingDir && !dirCards.length && (
              <PrFeedSkeleton count={6} label="Searching brands" />
            )}
            {!loadingDir && !dirCards.length && (
              <EmptyNote as="div">
                {dirRecruiting
                  ? 'No brands recruiting right now. New ones appear when a brand asks for creators.'
                  : dirSaved
                    ? 'No saved brands yet. Tap + Save on any brand and it shows up here. Polly pitches saved brands first.'
                    : 'No brands match.'}
                {dirFiltersOn && (
                  <>
                    {' '}
                    <EmptyAction type="button" onClick={clearDirFilters}>Clear filters</EmptyAction>
                  </>
                )}
              </EmptyNote>
            )}
            {dirCards.map((b) => renderCard(b, 'dir'))}
            {hasMoreDir && (
              <MoreSentinel ref={sentinelRef}>
                {loadingDir ? <DirMoreSkeleton /> : 'Scroll for more'}
              </MoreSentinel>
            )}
            {!hasMoreDir && dirCards.length > 0 && (
              <MoreSentinel as="p">That’s all {dirTotal.toLocaleString()} brands for this search.</MoreSentinel>
            )}
          </List>
        </>
      )}

      {sheet ? (
        <BrandSheet
          brand={sheet.brand}
          hot={sheet.hot}
          saved={saved.has(Number(sheet.brand.id))}
          isPro={!!quota?.is_unlimited}
          onClose={() => setSheet(null)}
          onToggleSave={() => toggleSaved(sheet.brand)}
          onPitch={() => { const { brand: b, hot: h } = sheet; setSheet(null); openPitch(b, h); }}
        />
      ) : null}

      {drawer ? (
        <PitchDrawer card={drawer.card} tab={drawer.tab} source="directory"
          onTab={(tab) => setDrawer((d) => ({ ...d, tab }))}
          onClose={() => setDrawer(null)}
          onTargeted={(id) => setSaved((prev) => new Set(prev).add(Number(id)))}
          onOpenBrand={(b) => setDrawer({ card: { brand: { id: b.id, name: b.name, logo_url: b.logo_url }, posts: [], signals: [], why: '', description: '' }, tab: 'email' })}
          onSent={() => { try { window.dispatchEvent(new Event('nc-credits-changed')); } catch (_) { /* ignore */ } }} />
      ) : null}

      <Paywall quota={quota} isOpen={showUpgrade} onClose={() => setShowUpgrade(false)} />
      <UpgradeModal isOpen={skipReview} onClose={() => setSkipReview(false)} feature="waitlist_skip" />
    </Page>
  );
}

function CreditMeter({ quota, onClick }) {
  const remaining = quota?.is_unlimited ? null : Number(quota?.remaining);
  const limit = creditLimit(quota);
  const out = remaining != null && Number.isFinite(remaining) && remaining <= 0;
  const low = remaining != null && Number.isFinite(remaining) && remaining <= 1;
  return (
    <QuotaBtn
      type="button"
      onClick={onClick}
      $out={out}
      $low={low}
      $pro={!!quota?.is_unlimited}
      aria-label={creditCopy(quota)}
    >
      {!quota?.is_unlimited && Number.isFinite(remaining) && (
        <Dots aria-hidden="true">
          {Array.from({ length: limit }).map((_, i) => (
            <i key={i} className={i < remaining ? 'on' : ''} />
          ))}
        </Dots>
      )}
      <span>{creditCopy(quota)}</span>
      {!quota?.is_unlimited && Number.isFinite(remaining) && remaining > 0 && (
        <CreditHint>this month · Polly writes each one</CreditHint>
      )}
    </QuotaBtn>
  );
}

function Tracker({ stage = 0, compact = false }) {
  const fill = Math.max(0, stage) * 33.333;
  return (
    <TrackerBox $compact={compact}>
      <Track>
        <Bar />
        <Fill style={{ width: `${fill}%` }} />
        {TRACK_STEPS.map((step, i) => (
          <Tcol key={step.label} className={i < stage ? 'done' : i === stage ? 'now' : ''}>
            <Node aria-hidden="true">{i < stage ? '✓' : step.emoji}</Node>
            <span>{step.label}</span>
          </Tcol>
        ))}
      </Track>
      {!compact && <TrackNote>They only ship if they pick you.</TrackNote>}
    </TrackerBox>
  );
}

const Page = styled.div`
  --page-pad-x: ${(p) => (p.$narrow ? '16px' : 'clamp(16px, 4vw, 32px)')};
  width: 100%;
  max-width: ${(p) => (p.$narrow ? '560px' : '1120px')};
  margin: 0 auto;
  padding: ${(p) => (p.$narrow ? '8px var(--page-pad-x) 48px' : '16px var(--page-pad-x) 72px')};
  background: transparent;
  min-height: calc(100vh - 80px);
  font-family: ${FONT};
  color: ${INK};
  box-sizing: border-box;
`;
const ListHead = styled.div`
  padding-bottom: 4px;
`;
const Hero = styled.div`
  display: grid;
  grid-template-columns: ${(p) => (p.$compact ? '1fr' : 'minmax(0, 1fr) auto')};
  align-items: start;
  gap: 20px 28px;
  padding: ${(p) => (p.$compact ? '4px 0 10px' : '12px 0 22px')};

  h1 {
    font-family: ${DISPLAY};
    font-size: ${(p) => (p.$compact ? 'clamp(22px, 3.6vw, 34px)' : 'clamp(26px, 4.2vw, 42px)')};
    font-weight: 400;
    letter-spacing: -.03em;
    line-height: 1.1;
    margin: 0;
  }
  h1 em {
    font-style: italic;
    color: ${GREEN_DEEP};
  }
  p {
    font-size: clamp(14px, 1.6vw, 16px);
    color: ${MUTED};
    margin: 10px 0 0;
    max-width: 34rem;
    line-height: 1.5;
  }

  @media (max-width: 800px) {
    grid-template-columns: 1fr;
    padding: ${(p) => (p.$compact ? '2px 0 8px' : '8px 0 16px')};
  }
`;
const Eyebrow = styled.div`
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${GREEN_DEEP};
  margin-bottom: 8px;
`;
const QuotaBtn = styled.button`
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
  background: ${(p) => (p.$out ? '#FFF1F2' : p.$low ? '#FFF7ED' : CREAM)};
  border: 1px solid ${(p) => (p.$out ? ROSE : p.$low ? '#FDBA74' : tokens.accentBorder)};
  color: ${(p) => (p.$out ? ROSE : GREEN_DEEP)};
  border-radius: 16px;
  padding: 12px 14px;
  white-space: nowrap;
  cursor: ${(p) => (p.$pro ? 'default' : 'pointer')};
  box-shadow: ${tokens.shadowCard};
  min-width: 156px;

  @media (max-width: 800px) {
    flex-direction: row;
    align-items: center;
    width: 100%;
    min-width: 0;
    white-space: normal;
    padding: 10px 12px;
  }
`;
const Dots = styled.span`
  display: inline-flex;
  gap: 5px;
  i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #e4e2dc;
    display: block;
  }
  i.on { background: ${GREEN}; }
`;
const CreditHint = styled.span`
  font-size: 10px;
  font-weight: 600;
  color: ${MUTED};
  white-space: normal;
  line-height: 1.3;
  max-width: 140px;

  @media (max-width: 800px) { display: none; }
`;
const OutBanner = styled.button`
  display: block;
  width: 100%;
  margin: 0 0 12px;
  text-align: left;
  border: 1px solid #FECDD3;
  background: #FFF1F2;
  border-radius: 14px;
  padding: 12px 14px;
  cursor: pointer;
  b { display: block; font-size: 13px; color: ${INK}; }
  span { display: block; margin-top: 3px; font-size: 12px; color: ${MUTED}; line-height: 1.35; }
`;
const pulseLive = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.72); }
`;
const CampaignDesk = styled.section`
  margin: 8px 0 8px;
  padding: 8px 0 12px;
  color: ${INK};

  @media (max-width: 640px) {
    padding: 4px 0 8px;
  }
`;
const CampaignHead = styled.div`
  padding: 0 6px 14px;
  max-width: 36rem;

  h2 {
    font-family: ${DISPLAY};
    font-size: clamp(24px, 3.6vw, 34px);
    font-weight: 400;
    letter-spacing: -.03em;
    line-height: 1.12;
    margin: 8px 0 0;
    color: ${INK};
  }
  p {
    margin: 8px 0 0;
    font-size: 14px;
    line-height: 1.5;
    color: ${MUTED};
  }
`;
const CampaignLive = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: ${(p) => (p.$recruit ? ROSE : HOT)};

  i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${(p) => (p.$recruit ? ROSE : HOT)};
    box-shadow: 0 0 0 4px ${(p) => (p.$recruit ? 'rgba(225, 29, 72, 0.16)' : 'rgba(232, 93, 59, 0.16)')};
    animation: ${pulseLive} 1.6s ease-in-out infinite;
  }
`;
const CampaignRail = styled.div`
  display: grid;
  gap: 12px;
  align-items: start;
  grid-template-columns: ${(p) => (p.$count === 1 ? '1fr' : 'repeat(2, minmax(0, 1fr))')};

  @media (max-width: 800px) {
    display: flex;
    gap: 10px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding-inline: 2px;
    padding: 0 2px 2px;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;

    &::-webkit-scrollbar { display: none; }
  }
`;
const CampaignCard = styled.article`
  background: ${CREAM};
  border: 1.5px solid ${(p) => (p.$recruit || p.$heat === 'recruit' ? ROSE : HOT)};
  border-radius: 18px;
  padding: 14px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  height: auto;
  align-self: start;
  color: ${INK};
  box-shadow: 0 10px 24px ${(p) => (p.$recruit ? 'rgba(225, 29, 72, 0.1)' : 'rgba(232, 93, 59, 0.1)')};

  > button {
    margin-top: 2px;
  }

  @media (max-width: 800px) {
    flex: ${(p) => (p.$solo ? '1 0 100%' : '0 0 min(82vw, 300px)')};
    width: ${(p) => (p.$solo ? '100%' : 'min(82vw, 300px)')};
    max-width: ${(p) => (p.$solo ? '100%' : 'min(82vw, 300px)')};
    scroll-snap-align: start;
    scroll-snap-stop: always;
  }
`;
const CampaignTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
`;
const CampaignPulse = styled.span`
  display: inline-flex;
  align-items: center;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${(p) => (p.$heat === 'recruit' ? '#9F1239' : p.$heat === 'late' ? HOT : p.$heat === 'mid' ? '#c2410c' : GREEN_DEEP)};
  background: ${(p) => (p.$heat === 'recruit' ? '#FFE4E6' : p.$heat === 'late' ? 'rgba(232, 93, 59, 0.1)' : p.$heat === 'mid' ? '#fff4e8' : GREEN_BG)};
  border-radius: 999px;
  padding: 4px 9px;
`;
const CampaignFit = styled.span`
  font-size: 12px;
  font-weight: 650;
  color: ${MUTED};
  b { color: ${INK}; font-weight: 800; }
`;
const CampaignBrand = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;

  h3 {
    margin: 0;
    font-size: 17px;
    letter-spacing: -.02em;
    line-height: 1.2;
    display: -webkit-box;
    -webkit-line-clamp: 1;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  em {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin-top: 3px;
    font-style: normal;
    font-size: 13px;
    color: ${MUTED};
    line-height: 1.35;
  }
`;
const CampaignOffer = styled.div`
  span {
    display: block;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${MUTED};
  }
  strong {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin-top: 4px;
    font-size: 15px;
    letter-spacing: -.02em;
    line-height: 1.3;
  }
`;
const ListFill = styled.div`
  display: grid;
  gap: 5px;

  div {
    height: 4px;
    border-radius: 99px;
    background: #e8e2d6;
    overflow: hidden;
  }
  i {
    display: block;
    height: 100%;
    min-width: 4px;
    border-radius: 99px;
    background: ${(p) => (p.$recruit ? ROSE : GREEN)};
  }
  span {
    font-size: 11.5px;
    color: #7a7468;
  }
`;
const List = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
  padding: 8px 0 24px;

  @media (min-width: 720px) {
    grid-template-columns: 1fr 1fr;
    gap: 20px;
  }
`;
const Card = styled.article`
  background: ${CREAM};
  border: 1.5px solid ${(p) => (p.$recruit ? ROSE : p.$live ? HOT : LINE)};
  border-radius: 20px;
  overflow: hidden;
  box-shadow: ${(p) => (p.$recruit
    ? '0 10px 28px rgba(225, 29, 72, 0.14)'
    : p.$live ? '0 10px 28px rgba(232, 93, 59, 0.12)' : tokens.shadowCard)};
  display: flex;
  flex-direction: column;
  min-width: 0;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;

  @media (hover: hover) {
    &:hover {
      transform: translateY(-2px);
      border-color: ${(p) => (p.$recruit ? ROSE : p.$live ? HOT : tokens.accentBorder)};
      box-shadow: ${(p) => (p.$recruit
    ? '0 14px 32px rgba(225, 29, 72, 0.18)'
    : p.$live ? '0 14px 32px rgba(232, 93, 59, 0.16)' : tokens.shadowHover)};
    }
  }
`;
const CardMedia = styled.div`
  ${(p) => (p.$tap ? 'cursor: pointer;' : '')}
  position: relative;
  isolation: isolate;

  &::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    height: 56%;
    background: linear-gradient(180deg, transparent, rgba(17, 17, 17, 0.28));
    pointer-events: none;
  }
`;
const CardCover = styled.img`
  width: 100%;
  height: clamp(96px, 16vw, 140px);
  object-fit: cover;
  background: ${tokens.subtle};
  display: block;
`;
const CoverChips = styled.div`
  position: absolute;
  left: 12px;
  bottom: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: calc(100% - 24px);
  z-index: 1;
`;
const ChipRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
`;
const CatChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: -.01em;
  white-space: nowrap;
  border-radius: 999px;
  padding: 5px 10px 5px 8px;
  background: ${(p) => (p.$tone === 'recruit' ? '#FFE4E6' : p.$tone === 'hot' ? '#FDE8E2' : p.$tone === 'ok' ? GREEN_BG : CREAM)};
  color: ${(p) => (p.$tone === 'recruit' ? '#9F1239' : p.$tone === 'hot' ? '#9A3412' : p.$tone === 'ok' ? GREEN_DEEP : INK)};
  border: 1px solid ${(p) => (p.$tone === 'recruit' ? 'rgba(225, 29, 72, 0.28)' : p.$tone === 'hot' ? 'rgba(232, 93, 59, 0.22)' : p.$tone === 'ok' ? tokens.accentBorder : 'rgba(17,17,17,0.08)')};
  box-shadow: 0 1px 2px rgba(17, 17, 17, 0.06);

  ${CoverChips} & {
    background: ${(p) => (p.$tone === 'recruit' ? '#FFE4E6' : p.$tone === 'hot' ? '#FDE8E2' : p.$tone === 'ok' ? GREEN_BG : 'rgba(255,252,247,0.94)')};
    backdrop-filter: blur(8px);
  }
`;
const CardBody = styled.div`
  padding: 20px 20px 18px;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;

  @media (max-width: 640px) {
    padding: 16px 16px 14px;
  }
`;
const Row1 = styled.div`
  display: flex;
  gap: 12px;
  align-items: flex-start;
  min-width: 0;
`;
const LogoImg = styled.img`
  width: 44px;
  height: 44px;
  border-radius: 12px;
  object-fit: cover;
  background: #f4f4f4;
  flex-shrink: 0;
`;
const LogoFallback = styled.div`
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  font-weight: 800;
  color: #fff;
  font-size: 13px;
  flex-shrink: 0;
`;
const Meta = styled.div`
  min-width: 0;
  flex: 1;
  h3 {
    font-size: 16px;
    font-weight: 700;
    margin: 0;
    letter-spacing: -.02em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  p { font-size: 13px; color: ${MUTED}; margin-top: 3px; }
`;
const Badges = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
`;
const Score = styled.span`
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: ${GREEN_DEEP};
  background: ${GREEN_BG};
  border-radius: 999px;
  padding: 6px 10px;
  white-space: nowrap;
  b { font-size: 15px; font-weight: 750; letter-spacing: -.02em; }
`;
const AppliedBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 750;
  letter-spacing: -.01em;
  color: ${GREEN_DEEP};
  background: ${GREEN_BG};
  border: 1px solid ${tokens.accentBorder};
  border-radius: 999px;
  padding: 5px 10px 5px 8px;
  white-space: nowrap;

  &::before {
    content: '✓';
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: ${GREEN};
    color: #fff;
    font-size: 10px;
    font-weight: 800;
    display: grid;
    place-items: center;
    line-height: 1;
  }
`;
const StatGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 18px;
`;
const Stat = styled.div`
  background: ${tokens.subtle};
  border-radius: 12px;
  padding: 10px 12px;
  min-width: 0;
  b {
    display: block;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: -.01em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  em {
    display: block;
    margin-top: 2px;
    font-style: normal;
    font-size: 11px;
    color: ${MUTED};
    font-weight: 600;
  }
`;

const Pills = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
`;
const Pill = styled.span`
  font-size: 12px;
  font-weight: 600;
  border-radius: 8px;
  padding: 6px 10px;
  background: ${(p) => (
    p.$tone === 'ok' ? GREEN_BG
      : p.$tone === 'hot' ? '#FDE8E2'
        : p.$tone === 'form' ? '#EFF6FF'
          : tokens.subtle
  )};
  color: ${(p) => (
    p.$tone === 'ok' ? GREEN_DEEP
      : p.$tone === 'hot' ? '#9A3412'
        : p.$tone === 'form' ? '#1D4ED8'
          : '#3f3f3f'
  )};
`;
const Cta = styled.button`
  margin-top: 20px;
  width: 100%;
  border: ${(p) => (p.$ghost ? `1px solid ${LINE}` : 0)};
  background: ${(p) => (p.$ghost ? CREAM : INK)};
  color: ${(p) => (p.$ghost ? INK : '#fff')};
  border-radius: 12px;
  padding: 13px 12px;
  font-weight: 650;
  font-size: 14px;
  cursor: pointer;
  font-family: inherit;
  grid-column: ${(p) => (p.$ghost ? '1 / -1' : 'auto')};
  &:disabled { background: #e5e5e5; color: #888; cursor: default; }
  &:hover:not(:disabled) { background: ${(p) => (p.$ghost ? tokens.subtle : tokens.actionHover)}; }
`;
const CardHit = styled.div`
  display: flex; flex-direction: column; border-radius: 12px;
  ${(p) => (p.$tap ? 'cursor: pointer;' : '')}
  &:focus-visible { outline: 3px solid ${tokens.accent || '#0d7a5f'}; outline-offset: 4px; }
`;
const SeeDetails = styled.span`
  margin-top: 12px; font-size: 13.5px; font-weight: 650; color: ${tokens.accentDeep || '#095a46'};
`;
const SIGNAL_ICONS = { hot: '🔥', creators: '👥', gifting: '🎁', active: '✉️' };
const Signals = styled.ul`
  list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 6px;
  li { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: ${INK}; font-weight: 550; }
  li span { width: 22px; height: 22px; border-radius: 7px; display: grid; place-items: center; background: #f4f4f2; font-size: 12px; }
`;
const CtaRow = styled.div`
  display: flex; gap: 8px; margin-top: auto; padding-top: 20px;
  > button:first-child { margin-top: 0; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;
const SaveBtn = styled.button`
  flex: none; border: 1px solid ${LINE}; background: #fff; color: ${INK}; border-radius: 12px; padding: 0 14px;
  font: inherit; font-size: 13.5px; font-weight: 650; cursor: pointer; white-space: nowrap;
  &[aria-pressed='true'] { background: #eef6f3; border-color: #b8d5cb; color: #095a46; }
`;
const Blurb = styled.p`
  margin-top: 12px;
  font-size: 13px;
  color: ${MUTED};
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;
const Stats = styled.div`
  display: flex;
  gap: 14px;
  margin-top: 10px;
  b { display: block; font-size: 13px; }
  em { font-style: normal; font-size: 10px; color: ${MUTED}; font-weight: 600; }
`;
// Search + filters sit at the top of the directory and scroll away with it (not sticky).
const StickyDock = styled.div`
  position: relative;
  z-index: 5;
  margin: 0 calc(-1 * var(--page-pad-x));
  padding: 8px var(--page-pad-x) 10px;
  overflow: visible;
`;
const SearchTools = styled.div`
  display: flex;
  align-items: stretch;
  gap: 8px;
  margin: 0 0 8px;
`;
const SearchRow = styled.form`
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px 4px 14px;
  margin: 0;
  background: ${CREAM};
  border: 1px solid ${LINE};
  border-radius: 999px;
  box-shadow: ${tokens.shadowCard};
  flex: 1;
  min-width: 0;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &:focus-within {
    border-color: ${tokens.accentBorder};
    box-shadow: 0 0 0 4px ${GREEN_BG};
  }
`;
const SearchIconWrap = styled.span`
  display: grid;
  place-items: center;
  color: ${MUTED};
  flex-shrink: 0;
`;
const SearchField = styled.input`
  flex: 1;
  border: 0;
  background: transparent;
  box-shadow: none;
  min-width: 0;
  padding: 11px 8px;
  font-size: 16px;
  font-family: inherit;
  outline: none;

  &::-webkit-search-cancel-button { display: none; }
`;
const ClearSearch = styled.button`
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  margin-right: 4px;
  border: 0;
  border-radius: 50%;
  background: ${tokens.subtle};
  color: ${INK};
  cursor: pointer;
  flex-shrink: 0;
  &:hover { background: #e8e2d6; }
  &:focus-visible { outline: 2px solid ${GREEN}; outline-offset: 2px; }
`;
const AcDropdown = styled.div`
  display: ${(p) => (p.$open ? 'block' : 'none')};
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  background: ${CREAM};
  border: 1px solid ${LINE};
  border-radius: 16px;
  box-shadow: ${tokens.shadowHover};
  z-index: 45;
  max-height: min(360px, 60vh);
  overflow-y: auto;
`;
const AcItem = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
  font-family: inherit;
  border-bottom: 1px solid ${LINE};

  &:last-child { border-bottom: 0; }
  &:hover, &.active { background: ${tokens.subtle}; }

  b { display: block; font-size: 14px; color: ${INK}; }
  em { display: block; font-size: 12px; color: ${MUTED}; font-style: normal; margin-top: 2px; }
`;
const AcLogo = styled.span`
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: ${(p) => (p.$hasImage ? '#fff' : GREEN)};
  color: #fff;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
  overflow: hidden;
  flex-shrink: 0;
  border: 1px solid ${LINE};
  img { width: 100%; height: 100%; object-fit: contain; }
`;
const AcEmpty = styled.div`
  padding: 14px 16px;
  font-size: 13px;
  color: ${MUTED};
`;
const CatPicker = styled.div`
  position: relative;
  flex: 0 0 158px;
  min-width: 0;
  z-index: ${(p) => (p.$open ? 6 : 1)};

  @media (max-width: 520px) {
    flex-basis: 132px;
  }
`;
const CatTrigger = styled.button`
  width: 100%;
  height: 100%;
  min-height: 48px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 0 12px 0 14px;
  background: ${(p) => (p.$active ? GREEN_BG : CREAM)};
  border: 1px solid ${(p) => (p.$open || p.$active ? tokens.accentBorder : LINE)};
  border-radius: 999px;
  box-shadow: ${tokens.shadowCard};
  cursor: pointer;
  font-family: inherit;
  color: inherit;
  transition: border-color 0.15s ease, background 0.15s ease;
  &:hover { border-color: ${tokens.accentBorder}; }
  &:focus-visible { outline: 2px solid ${GREEN}; outline-offset: 2px; }
`;
const CatTriggerText = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: ${(p) => (p.$active ? 650 : 550)};
  color: ${(p) => (p.$active ? GREEN_DEEP : MUTED)};
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
`;
const CatChevron = styled.span`
  display: grid;
  place-items: center;
  color: ${MUTED};
  flex-shrink: 0;
  transition: transform 0.15s ease;
  transform: rotate(${(p) => (p.$open ? '180deg' : '0deg')});
`;
const CatMenu = styled.div`
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 50;
  width: min(280px, calc(100vw - 32px));
  background: ${CREAM};
  border: 1px solid ${LINE};
  border-radius: 16px;
  box-shadow: ${tokens.shadowHover};
  overflow: hidden;
`;
const CatSearchWrap = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid ${LINE};
  color: ${MUTED};
`;
const CatSearchInput = styled.input`
  flex: 1;
  border: 0;
  outline: none;
  background: transparent;
  font-size: 14px;
  color: ${INK};
  font-family: inherit;
  min-width: 0;
  &::placeholder { color: ${MUTED}; }
  &::-webkit-search-cancel-button { display: none; }
`;
const CatList = styled.div`
  max-height: min(320px, 50vh);
  overflow-y: auto;
  padding: 6px;
`;
const CatOption = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: 0;
  background: ${(p) => (p.$active ? GREEN_BG : 'transparent')};
  color: ${(p) => (p.$active ? GREEN_DEEP : INK)};
  border-radius: 10px;
  padding: 9px 10px;
  font-size: 13px;
  font-weight: ${(p) => (p.$active ? 650 : 500)};
  font-family: inherit;
  cursor: pointer;
  text-align: left;
  &:hover { background: ${(p) => (p.$active ? GREEN_BG : tokens.subtle)}; }
`;
const CatOptionMain = styled.span`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  text-align: left;
`;
const CatEmoji = styled.span`
  display: grid;
  place-items: center;
  width: 1.35em;
  flex-shrink: 0;
  font-size: 16px;
  line-height: 1;
`;
const CatCount = styled.span`
  margin-left: 8px;
  color: ${MUTED};
  font-weight: 500;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
`;
const CatCheck = styled.span`
  flex-shrink: 0;
  color: ${GREEN};
  font-size: 12px;
  font-weight: 700;
`;
const CatEmpty = styled.div`
  padding: 14px 10px;
  font-size: 13px;
  color: ${MUTED};
  text-align: center;
`;
const FilterRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 28px;
  padding: 2px 2px 0;
  flex-wrap: wrap;
`;
const FilterToggles = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
`;
const FilterToggle = styled.button`
  border: 1px solid ${(p) => (p.$accent && p.$on ? 'rgba(225, 29, 72, 0.28)' : p.$on ? tokens.accentBorder : 'transparent')};
  background: ${(p) => (p.$accent && p.$on ? '#FFE4E6' : p.$on ? GREEN_BG : 'transparent')};
  color: ${(p) => (p.$accent && p.$on ? '#9F1239' : p.$on ? GREEN_DEEP : MUTED)};
  border-radius: 999px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  font-family: inherit;
  &:hover { color: ${(p) => (p.$accent ? '#9F1239' : p.$on ? GREEN_DEEP : INK)}; background: ${(p) => (p.$accent ? '#FFE4E6' : p.$on ? GREEN_BG : tokens.subtle)}; }
  &:focus-visible { outline: 2px solid ${GREEN}; outline-offset: 2px; }
`;
const DirMeta = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  min-width: 0;
  flex-shrink: 0;
`;
const DirCount = styled.p`
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: ${MUTED};
`;
const ClearFilters = styled.button`
  border: 0;
  background: none;
  color: ${GREEN_DEEP};
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  font-family: inherit;
  padding: 4px 0;
  &:hover { text-decoration: underline; }
  &:focus-visible { outline: 2px solid ${GREEN}; outline-offset: 2px; }
`;
const EmptyAction = styled.button`
  border: 0;
  background: none;
  color: ${GREEN_DEEP};
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  font-family: inherit;
  padding: 0;
  text-decoration: underline;
`;
const MoreSentinel = styled.div`
  grid-column: 1 / -1;
  padding: 18px 8px 8px;
  text-align: center;
  font-size: 13px;
  font-weight: 600;
  color: ${MUTED};
`;
const ApplyTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0 0;
  gap: 8px;
`;
const Back = styled.button`
  border: 0;
  background: none;
  color: ${MUTED};
  font-size: 18px;
  font-weight: 600;
  cursor: pointer;
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  flex-shrink: 0;
  &:hover { background: ${tokens.subtle}; color: ${INK}; }
  &:focus-visible { outline: 2px solid ${GREEN}; outline-offset: 2px; }
`;
const Stepper = styled.div`
  display: flex;
  align-items: center;
  gap: 0;
  flex: 1;
  justify-content: center;
  padding: 0 4px;
  min-width: 0;
`;
const Dot = styled.span`
  width: ${(p) => (p.$on ? '18px' : '8px')};
  height: 8px;
  border-radius: ${(p) => (p.$on ? '99px' : '50%')};
  background: ${(p) => (p.$on ? INK : '#ddd')};
`;
const StepLine = styled.span`
  width: min(28px, 8vw);
  height: 2px;
  background: #e5e5e5;
`;
const StepLabel = styled.p`
  text-align: center;
  font-size: 11px;
  font-weight: 600;
  color: ${MUTED};
  padding: 8px 0 0;
`;
const Block = styled.div`
  margin: 10px 0;
  background: ${CREAM};
  border: 1px solid ${LINE};
  border-radius: 16px;
  padding: 16px;
  box-shadow: ${tokens.shadowCard};
  h2 { font-size: 16px; margin: 0 0 6px; font-family: ${DISPLAY}; font-weight: 400; }
`;
const Sub = styled.p`
  font-size: 12px;
  color: ${MUTED};
  margin: 0 0 10px;
  line-height: 1.4;
`;
const Cover = styled.img`
  width: 100%;
  height: 110px;
  object-fit: cover;
  border-radius: 12px;
  margin-bottom: 12px;
  background: #f4f4f4;
`;
const AboutText = styled.p`
  margin: 0;
  font-size: 13px;
  color: #444;
  line-height: 1.5;
`;
const FactGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin: 4px 0 14px;

  @media (max-width: 400px) {
    grid-template-columns: 1fr;
  }
`;
const Fact = styled.div`
  background: ${tokens.subtle};
  border-radius: 12px;
  padding: 10px 12px;
  b { display: block; font-size: 14px; }
  em { font-style: normal; font-size: 11px; color: ${MUTED}; font-weight: 600; margin-top: 2px; display: block; }
`;
const ThumbCard = styled.a`
  flex: 0 0 168px;
  scroll-snap-align: start;
  background: #111;
  border-radius: 14px;
  overflow: hidden;
  text-decoration: none;
  color: inherit;
  img, .ph {
    width: 168px;
    height: 210px;
    object-fit: cover;
    display: block;
    background: #222;
  }
  .cap { background: #fff; padding: 8px 10px; font-size: 11px; color: ${MUTED}; line-height: 1.3; }
  .cap b { display: block; color: ${INK}; font-size: 12px; margin-bottom: 2px; }
`;
const EmbedRow = styled.div`
  display: flex;
  gap: 10px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  padding-bottom: 6px;
`;
const Embed = styled.div`
  flex: 0 0 168px;
  scroll-snap-align: start;
  background: #111;
  border-radius: 14px;
  overflow: hidden;
  .vid { position: relative; width: 168px; height: 280px; background: #111; }
  .cap { background: #fff; padding: 8px 10px; font-size: 11px; color: ${MUTED}; line-height: 1.3; }
  .cap b { display: block; color: ${INK}; font-size: 12px; margin-bottom: 2px; }
`;
const Picker = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8px;
`;
const Post = styled.button`
  border: 2px solid ${(p) => (p.$on ? INK : LINE)};
  border-radius: 12px;
  overflow: hidden;
  min-height: 96px;
  background: #ddd center/cover no-repeat;
  position: relative;
  cursor: pointer;
  .tick {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: ${(p) => (p.$on ? INK : '#fff')};
    border: 2px solid ${(p) => (p.$on ? INK : '#ccc')};
    color: #fff;
    font-size: 11px;
    display: grid;
    place-items: center;
  }
`;
const LinkAdd = styled.form`
  margin-top: 14px;
  .row { display: flex; gap: 8px; }
  .row button {
    border: 0;
    border-radius: 10px;
    padding: 0 16px;
    background: ${INK};
    color: #fff;
    font-weight: 700;
    font-size: 14px;
    cursor: pointer;
  }
  .row button:disabled { opacity: 0.4; cursor: default; }
`;
const Lab = styled.label`
  display: block;
  font-size: 11px;
  font-weight: 700;
  color: ${MUTED};
  margin: 10px 0 4px;
`;
const Req = styled.span`
  color: ${ROSE};
  font-weight: 700;
`;
const HintLabel = styled.span`
  font-weight: 600;
  color: #9aa0a6;
  text-transform: lowercase;
`;
const FieldHint = styled.p`
  margin: 6px 0 0;
  font-size: 12px;
  color: ${MUTED};
  line-height: 1.35;
`;
const Input = styled.input`
  width: 100%;
  border: 1px solid ${LINE};
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 16px;
  background: #fff;
  box-sizing: border-box;
`;
const Select = styled.select`
  width: 100%;
  border: 1px solid ${LINE};
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 16px;
  background: #fff;
  box-sizing: border-box;
`;
const Grid2 = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;

  @media (max-width: 400px) {
    grid-template-columns: 1fr;
  }
`;
const SaveRow = styled.label`
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin-top: 10px;
  font-size: 12px;
  color: ${MUTED};
  line-height: 1.35;
  input { width: auto; margin-top: 2px; }
`;
const Agree = styled.ul`
  font-size: 13px;
  color: #444;
  line-height: 1.45;
  padding-left: 16px;
  margin: 0;
  li { margin: 8px 0 0; }
`;
const Chk = styled.label`
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin-top: 12px;
  font-size: 13px;
  font-weight: 600;
  input { width: auto; margin-top: 3px; }
`;
const Foot = styled.div`
  padding: 8px 0 20px;
`;
const Note = styled.p`
  font-size: 11px;
  color: ${MUTED};
  text-align: center;
  margin-top: 8px;
  line-height: 1.4;
`;
const EmptyNote = styled.p.attrs({ role: 'status' })`
  padding: 28px 8px;
  text-align: center;
  font-size: 14px;
  color: ${MUTED};
  line-height: 1.45;
  grid-column: 1 / -1;
`;
const Done = styled.div`
  margin: 36px 8px 8px;
  text-align: center;
  h2 {
    font-family: ${DISPLAY};
    font-size: clamp(24px, 7vw, 32px);
    font-weight: 400;
    letter-spacing: -.03em;
    margin: 0 0 10px;
  }
  p { font-size: 15px; color: ${MUTED}; line-height: 1.5; margin: 0; }
`;
const CheckMark = styled.div`
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: ${GREEN_BG};
  color: ${GREEN};
  display: grid;
  place-items: center;
  margin: 0 auto 14px;
  font-size: 20px;
  font-weight: 700;
`;
const TransparencyBox = styled.div`
  margin: 18px 0 8px;
  background: ${CREAM};
  border: 1px solid ${LINE};
  border-radius: 16px;
  padding: 14px;
  box-shadow: ${tokens.shadowCard};
`;
const StatPair = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
`;
const StatCell = styled.div`
  background: ${tokens.subtle};
  border-radius: 12px;
  padding: 12px 12px 11px;
  min-width: 0;
  b {
    display: block;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -.03em;
    color: ${INK};
    line-height: 1.15;
  }
  em {
    display: block;
    font-style: normal;
    font-size: 12px;
    font-weight: 600;
    color: ${MUTED};
    margin-top: 4px;
    line-height: 1.35;
  }
`;
const TransparencyNote = styled.p`
  margin: 10px 2px 0;
  font-size: 12px;
  color: ${MUTED};
  line-height: 1.45;
`;
const DoneActions = styled.div`
  margin: 4px 0 16px;
`;
const Related = styled.div`
  margin: 8px 0 24px;
  h3 { font-family: ${DISPLAY}; font-size: 22px; font-weight: 400; margin: 0; }
  .sub { font-size: 13px; color: ${MUTED}; margin: 4px 0 12px; line-height: 1.4; }
`;
const RelGrid = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;
const DirBrowse = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  margin-top: 12px;
  border: 1px solid ${LINE};
  background: ${CREAM};
  color: ${INK};
  border-radius: 12px;
  padding: 13px 16px;
  font-size: 14px;
  font-weight: 650;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: ${tokens.shadowCard};
  &:hover {
    border-color: ${tokens.accentBorder};
    background: ${tokens.subtle};
  }
  &:focus-visible { outline: 2px solid ${GREEN}; outline-offset: 2px; }
`;
const Rel = styled.button`
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 72px;
  background: ${CREAM};
  border: 1px solid ${LINE};
  border-radius: 16px;
  padding: 10px 12px;
  text-align: left;
  cursor: pointer;
  font-family: inherit;
  box-shadow: ${tokens.shadowCard};

  &:hover {
    border-color: ${tokens.accentBorder};
    background: #fff;
  }

  @media (max-width: 380px) {
    grid-template-columns: 44px minmax(0, 1fr);
  }
`;
const RelMark = styled.img`
  width: 48px;
  height: 48px;
  border-radius: 12px;
  object-fit: contain;
  background: #fff;
  border: 1px solid ${LINE};
  flex-shrink: 0;
`;
const RelFallback = styled.div`
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  font-weight: 800;
  color: #fff;
  font-size: 12px;
  flex-shrink: 0;
`;
const RelMeta = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;

  h4 {
    font-size: 14px;
    font-weight: 700;
    margin: 0;
    letter-spacing: -.02em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
  }
`;
const RelGo = styled.span`
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 700;
  color: ${GREEN_DEEP};
  white-space: nowrap;

  @media (max-width: 380px) {
    display: none;
  }
`;
const trackPulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(13, 122, 95, 0.35); }
  70% { box-shadow: 0 0 0 8px rgba(13, 122, 95, 0); }
  100% { box-shadow: 0 0 0 0 rgba(13, 122, 95, 0); }
`;
const StaleNote = styled.div`
  margin: 18px 0 0;
  background: #fbf8f2;
  border: 1px solid ${tokens.border};
  border-radius: 18px;
  padding: 14px;

  p {
    margin: 0 0 12px;
    font-size: 13px;
    line-height: 1.45;
    color: ${INK};
  }

  p:last-child {
    margin-bottom: 0;
  }
`;
const TrackerBox = styled.div`
  margin: ${(p) => (p.$compact ? '18px 0 0' : '18px 0 8px')};
  background: ${(p) => (p.$compact
    ? 'linear-gradient(180deg, #f3faf7 0%, #eef6f3 100%)'
    : 'linear-gradient(180deg, #fffdf8 0%, #f3faf7 100%)')};
  border: 1px solid ${tokens.accentBorder};
  border-radius: 18px;
  padding: ${(p) => (p.$compact ? '16px 10px 14px' : '20px 12px 16px')};
`;
const Track = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  position: relative;
`;
const Bar = styled.div`
  position: absolute;
  left: 16.666%;
  right: 16.666%;
  top: 13px;
  height: 4px;
  border-radius: 99px;
  background: #d7e8e2;
`;
const Fill = styled.div`
  position: absolute;
  left: 16.666%;
  top: 13px;
  height: 4px;
  border-radius: 99px;
  background: linear-gradient(90deg, ${GREEN}, #19a37c);
`;
const Node = styled.i`
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #e8efeC;
  display: grid;
  place-items: center;
  font-style: normal;
  font-size: 14px;
  font-weight: 800;
  color: ${INK};
  box-sizing: border-box;
  border: 2px solid #fff;
  box-shadow: 0 1px 3px rgba(18, 20, 26, 0.08);
`;
const Tcol = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  span {
    margin-top: 8px;
    font-size: 12px;
    font-weight: 600;
    color: #8a938e;
    line-height: 1.25;
  }
  &.done span { color: ${GREEN_DEEP}; font-weight: 700; }
  &.now span { color: ${INK}; font-weight: 750; }
  &.done ${Node} {
    background: ${GREEN};
    color: #fff;
    font-size: 13px;
  }
  &.now ${Node} {
    background: #fff;
    border-color: ${GREEN};
    animation: ${trackPulse} 2s infinite;
  }
`;
const TrackNote = styled.p`
  font-size: 11px;
  color: ${MUTED};
  text-align: center;
  margin-top: 12px;
  line-height: 1.4;
`;
