import React, { useState, useContext, useEffect, useRef, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { portfolioStrength, STRENGTH_STEPS } from '../kit-builder/portfolioStrength';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, Bell, CalendarDays, Activity, Store, Clapperboard, LayoutGrid } from 'lucide-react';
import PollyDock, { openPolly } from '../creator-portal/matches/PollyDock';
import { POLLY_LINK_PARAMS } from '../creator-portal/pollyLinks';
import { heldCredits } from '../utils/heldCredits';
import UpgradeModal from '../creator-portal/UpgradeModal';
import { message, Avatar } from 'antd';
import { UserOutlined, LogoutOutlined, CheckCircleOutlined, SettingOutlined } from '@ant-design/icons';
import { motion } from 'framer-motion';
import { UserContext } from '../contexts/UserContext';
import ActivityBell from '../components/creator/ActivityBell';
import Logo from '../components/Logo';
import api from '../config/api';
import { START_CHOICE_PATH } from '../creator-portal/StartChoicePage';
import LoadingSpinner from '../components/LoadingSpinner';
import PaymentIssueBanner from '../components/PaymentIssueBanner';
import { VerificationBanner } from '../components/creator/VerificationLock';
import { GoalPrompt, GoalPlanHandoff } from '../creator-portal/tracker/GoalModal';
import { creatorTokens } from '../theme/creatorTokens';
import { usePrefetch } from '../components/PrefetchLink';

// ============================================================
// STYLED COMPONENTS
// ============================================================

// --nc-tabbar: height of the mobile bottom tab bar (0 on desktop). Pages with fixed bottom buttons add it.
const LayoutContainer = styled.div`
  --nc-tabbar: 0px;
  min-height: 100vh;
  background: ${creatorTokens.paper};
  font-family: ${creatorTokens.fontSans};
  color: ${creatorTokens.ink};
  overflow-x: clip;

  @media (max-width: 1024px) {
    --nc-tabbar: calc(62px + env(safe-area-inset-bottom, 0px));
  }

  /* Polly: the page itself never scrolls (only the chat thread does). Otherwise min-height: 100vh (the tallest
     viewport) is taller than the visible screen on phones, the page scrolls, the browser toolbar collapses and
     the composer jumps, leaving a gap above the tab bar. */
  ${p => (p.$polly ? `
    min-height: 0;
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
    overscroll-behavior: none;
  ` : '')}
`;

const TopNav = styled.nav`
  background: ${creatorTokens.cream};
  border-bottom: 1px solid ${creatorTokens.line};
  box-shadow: none;
  padding: 0 clamp(16px, 3vw, 32px);
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  column-gap: 20px;
  position: sticky;
  top: 0;
  z-index: 50;
  height: 64px;
  min-width: 0;

  @media (max-width: 1024px) {
    grid-template-columns: minmax(0, 1fr) auto;
    height: 56px;
    column-gap: 8px;
    padding: 0 12px;
  }
`;

const LogoSlot = styled.div`
  min-width: 0;
  display: flex;
  align-items: center;

  a { min-width: 0; }
  img {
    height: 28px;
    width: auto;
    max-width: 168px;
    object-fit: contain;
    object-position: left center;
  }

  @media (max-width: 1024px) {
    grid-column: 1;
    grid-row: 1;
    img { height: 22px; max-width: 132px; }
  }
`;

const NavTabs = styled.div`
  display: flex;
  align-items: center;
  justify-self: start;
  gap: 2px;
  background: ${creatorTokens.subtle};
  padding: 4px;
  border-radius: 100px;
  min-width: 0;

  @media (max-width: 1024px) {
    display: none;
  }
`;

const NavTab = styled(Link)`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 8px 14px;
  border-radius: 100px;
  font-size: 13px;
  white-space: nowrap;
  font-weight: ${p => (p.$active ? 600 : 500)};
  color: ${p => (p.$active ? '#FFFFFF' : '#4B4B4B')};
  background: ${p => (p.$active ? '#0F0F0F' : 'transparent')};
  box-shadow: ${p => (p.$active ? '0 1px 4px rgba(0,0,0,0.15)' : 'none')};
  text-decoration: none;
  transition: all 0.15s;
  font-family: inherit;

  &:hover { color: ${p => (p.$active ? '#FFFFFF' : '#0F0F0F')}; }

  svg { width: 16px; height: 16px; }

  @media (max-width: 1240px) {
    padding: 8px 12px;
    svg { display: none; }
  }
`;

// Mobile: a bottom tab bar (Instagram / TikTok pattern). Icon over label, the active tab in ink with a thicker stroke.
const TabBar = styled.nav`
  display: none;

  @media (max-width: 1024px) {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 60;
    height: var(--nc-tabbar);
    padding: 6px 4px env(safe-area-inset-bottom, 0px);
    background: rgba(255, 255, 255, 0.94);
    backdrop-filter: saturate(180%) blur(14px);
    -webkit-backdrop-filter: saturate(180%) blur(14px);
    border-top: 1px solid ${creatorTokens.line};
    box-sizing: border-box;
  }
`;

const TabItem = styled(Link)`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 3px;
  padding-top: 4px;
  min-width: 0;
  text-decoration: none;
  color: ${p => (p.$active ? '#0F0F0F' : '#8A8A8A')};
  font-size: 10.5px;
  font-weight: ${p => (p.$active ? 700 : 500)};
  letter-spacing: -0.01em;
  -webkit-tap-highlight-color: transparent;

  svg { width: 24px; height: 24px; stroke-width: ${p => (p.$active ? 2.3 : 1.7)}; }
  span.l { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  &:active svg { transform: scale(0.92); }
`;

const FreshDot = styled.span`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #0d7a5f;
  box-shadow: 0 0 0 2px rgba(13, 122, 95, 0.18);
  margin-left: 2px;
`;

const TabFreshDot = styled.span`
  position: absolute;
  top: 2px;
  left: calc(50% + 9px);
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #0d7a5f;
  border: 2px solid #fff;
`;

const TabDot = styled.span`
  position: absolute;
  top: 1px;
  left: calc(50% + 6px);
  min-width: 14px;
  height: 14px;
  padding: 0 3px;
  border-radius: 999px;
  background: #0d7a5f;
  color: #fff;
  font-size: 9px;
  font-weight: 800;
  line-height: 14px;
  text-align: center;
  border: 1.5px solid #fff;
  box-sizing: content-box;
`;

const NewBadge = styled.span`
  background: #0d7a5f;
  color: white;
  font-size: 9px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 100px;
  text-transform: uppercase;
  letter-spacing: 0.3px;
  margin-left: 2px;
`;

const NavRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  justify-self: end;

  @media (max-width: 1024px) {
    grid-column: 2;
    grid-row: 1;
    gap: 6px;
  }
`;

const CreditsChip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 12px;
  border-radius: 100px;
  border: 1px solid ${p => (p.$out ? creatorTokens.line : p.$low ? '#FDBA74' : creatorTokens.accentBorder)};
  background: ${p => (p.$out ? creatorTokens.white : p.$low ? '#FFF7ED' : creatorTokens.accentSoft)};
  color: ${p => (p.$out ? creatorTokens.ink : creatorTokens.accentDeep)};
  font-size: 12px;
  font-weight: 700;
  font-family: inherit;
  cursor: ${p => (p.$pro ? 'default' : 'pointer')};
  white-space: nowrap;

  &:hover { background: ${p => (p.$pro ? creatorTokens.accentSoft : p.$out ? creatorTokens.subtle : '#e3f0ea')}; }

  @media (max-width: 1024px) {
    height: 32px;
    padding: 0 10px;
    font-size: 12px;
  }
`;

const CreditDots = styled.span`
  display: inline-flex;
  gap: 3px;
  i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #D4D4D4;
    display: block;
  }
  i.on { background: ${creatorTokens.accent}; }

  @media (max-width: 1024px) { display: none; }
`;

const CreditsCopy = styled.span`
  .mini { display: none; }

  @media (max-width: 1024px) {
    .full { display: none; }
    .mini { display: inline; }
  }
`;

const MenuLabel = styled.div`
  padding: 10px 16px 4px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #9CA3AF;
`;

const IconBtn = styled.button`
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #F4F4F4;
  border: none;
  cursor: pointer;
  display: grid;
  place-items: center;
  color: #4B4B4B;
  transition: all 0.15s;
  position: relative;

  &:hover { background: #EBEBEB; color: #0F0F0F; }

  svg { width: 17px; height: 17px; }

  @media (max-width: 1024px) {
    width: 32px;
    height: 32px;
  }
`;

const AvatarPill = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 14px 4px 4px;
  background: #F4F4F4;
  border: none;
  border-radius: 100px;
  cursor: pointer;
  font-family: inherit;

  &:hover { background: #EBEBEB; }

  .ant-avatar {
    background: #12141a;
  }

  @media (max-width: 1024px) {
    padding: 0;
    background: transparent;
  }
`;

const AvatarName = styled.span`
  font-size: 13px;
  font-weight: 600;
  color: #0F0F0F;

  @media (max-width: 1240px) { display: none; }
`;

const MobileNewBadge = styled.span`
  position: absolute;
  top: 2px;
  right: 8px;
  background: #0d7a5f;
  color: white;
  font-size: 7px;
  font-weight: 700;
  padding: 1px 4px;
  border-radius: 100px;
  text-transform: uppercase;
  letter-spacing: 0.2px;
`;

const DesktopCountBadge = styled.span`
  min-width: 18px;
  height: 18px;
  background: #0d7a5f;
  color: white;
  font-size: 11px;
  font-weight: 700;
  padding: 0 5px;
  border-radius: 100px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-left: 4px;
`;

// Pulsing "new brands" badge — draws the eye to drive contact + upgrade
const badgePulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(225, 29, 72, 0.55); }
  70% { box-shadow: 0 0 0 6px rgba(225, 29, 72, 0); }
  100% { box-shadow: 0 0 0 0 rgba(225, 29, 72, 0); }
`;

const ForYouDesktopBadge = styled(DesktopCountBadge)`
  animation: ${badgePulse} 2s infinite;
`;

// Pool tab badge (Nov 2026 revamp: one accent, the landing green)
const PoolDesktopBadge = styled(DesktopCountBadge)`
  background: #0d7a5f;
  box-shadow: 0 1px 3px rgba(13, 122, 95, 0.4);
`;

const Content = styled.main`
  min-width: 0;
  overflow-x: clip;

  ${p => p.$polly ? `
    height: calc(100vh - 64px);
    height: calc(100dvh - 64px); /* visible viewport on phones */
    padding: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    @media (max-width: 1024px) {
      height: calc(100vh - 56px - var(--nc-tabbar));
      height: calc(100dvh - 56px - var(--nc-tabbar)); /* visible viewport on phones, above the tab bar */
    }
    > * {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
  ` : `
    min-height: calc(100vh - 64px);
    min-height: calc(100dvh - 64px); /* visible viewport on phones */
    padding-top: 8px;
    @media (max-width: 1024px) {
      min-height: calc(100vh - 56px - var(--nc-tabbar));
      min-height: calc(100dvh - 56px - var(--nc-tabbar)); /* visible viewport on phones */
      padding-top: 4px;
      padding-bottom: var(--nc-tabbar);
    }
  `}
`;

// Dropdown Menu
const DropdownMenu = styled(motion.div)`
  position: absolute;
  top: calc(100% + 6px);
  right: 12px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
  min-width: 220px;
  overflow: hidden;
  z-index: 1000;
`;

const MenuItem = styled.button`
  width: 100%;
  padding: 12px 16px;
  border: none;
  background: white;
  text-align: left;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
  font-weight: 500;
  color: #374151;
  transition: all 0.2s;

  svg {
    font-size: 18px;
    color: #6B7280;
  }

  &:hover {
    background: #F9FAFB;
  }

  ${props => props.$danger && `
    color: #EF4444;

    svg {
      color: #EF4444;
    }
  `}
`;

const MenuDivider = styled.div`
  height: 1px;
  background: #E5E7EB;
  margin: 4px 0;
`;

// ============================================================
// COMPONENT
// ============================================================

const navItems = [
  { label: 'Matches', icon: Sparkles, path: '/creator/dashboard/matches' },
  { label: 'Assistant', icon: CalendarDays, path: '/creator/dashboard/tracker' },
  { label: 'Pulse', icon: Activity, path: '/creator/dashboard/pulse' },
  { label: 'Brands', icon: Store, path: '/creator/dashboard/pr-brands' },
  { label: 'UGC gigs', icon: Clapperboard, path: '/creator/dashboard/paid-gigs' },
  { label: 'Portfolio', icon: LayoutGrid, path: '/creator/dashboard/my-kit' },
];

function navActive(pathname, path) {
  return pathname === path || pathname.startsWith(`${path}/`);
}

const moreNavItems = [];

function creditChipCopy(balance) {
  if (!balance) return 'Credits';
  if (balance.is_unlimited && balance.trial_days_left) {
    const n = Number(balance.trial_days_left);
    return n === 1 ? 'Free trial · last day' : `Free trial · ${n} days left`;
  }
  if (balance.is_unlimited) return 'Pro · unlimited';
  const n = Number(balance.remaining);
  if (!Number.isFinite(n)) return 'Credits';
  const w = heldCredits(balance);
  if (w) return w === 1 ? '1 pitch ready to send' : `${w} pitches ready to send`;
  if (n <= 0) return 'No credits left';
  return n === 1 ? '1 credit left' : `${n} credits left`;
}

const CreatorDashboardLayout = () => {
  const { handleLogout } = useContext(UserContext);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [pulseDay, setPulseDay] = useState(null);
  const [newGigs, setNewGigs] = useState(0);
  const [pulseSeen, setPulseSeen] = useState(() => {
    try { return localStorage.getItem('nc_pulse_seen') || ''; } catch (_) { return ''; }
  });
  const [userData, setUserData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [matchedRemaining, setMatchedRemaining] = useState(0);
  const [poolBadge, setPoolBadge] = useState(0);
  const [kitTodo, setKitTodo] = useState(0);
  const [credits, setCredits] = useState(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [skipReview, setSkipReview] = useState(false);
  const [yourMove, setYourMove] = useState(0);
  const isFetching = useRef(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { prefetch } = usePrefetch();

  // Back from Stripe without paying (SubscriptionCancel sends them here with ?checkout=cancelled): one quiet line,
  // then the param goes so a reload doesn't repeat it.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('checkout') !== 'cancelled') return;
    message.info({ content: "No charge made, you're still on the free plan. Pro is here whenever you're ready.", duration: 5 });
    try { api.post('/api/track-event', { event: 'checkout_cancelled', location: location.pathname }).catch(() => {}); } catch (_) { /* ignore */ }
    params.delete('checkout');
    const rest = params.toString();
    navigate(`${location.pathname}${rest ? `?${rest}` : ''}`, { replace: true });
  }, [location.pathname, location.search, navigate]);

  // Prefetch data on nav hover for instant navigation
  const handleNavHover = useCallback((path) => {
    prefetch(path);
  }, [prefetch]);

  useEffect(() => {
    const fetchUserData = async () => {
      if (isFetching.current) return;
      isFetching.current = true;
      setIsLoading(true);

      try {
        const response = await api.get('/profile');
        const data = response.data;
        const user_role = data.user_role || data.role;
        const user_id = data.user_id || data.id;
        const creator_id = data.creator_id;
        const image_profile = data.image_profile || data.avatar_url || null;

        if (user_role === 'brand') {
          navigate('/brand/workspace', { replace: true });
          return;
        }

        if (user_role === 'creator' && user_id && creator_id) {
          const userData = { ...data, user_id, user_role, creator_id, image_profile };
          setUserData(userData);
        }
      } catch (error) {
        console.error('Error fetching profile data:', error);
        if (error.response?.status === 403 || error.response?.status === 401) {
          localStorage.removeItem('userRole');
          localStorage.removeItem('userData');
          message.error('Your session has expired. Please log in again.');
          navigate('/login', { replace: true });
        } else {
          message.error('Failed to load profile. Please try again.');
        }
      } finally {
        setIsLoading(false);
        isFetching.current = false;
      }
    };

    fetchUserData();
  }, [navigate]);

  // Fetch the number of matched brands the creator still needs to contact.
  // Drives the For You badge: it starts at their match count (e.g. 8) and
  // ticks down as they pitch (8 → 6 after contacting 2), creating the
  // incentive to upgrade and pitch the rest of their matches.
  useEffect(() => {
    const fetchMatchedCount = async () => {
      try {
        const response = await api.get('/api/pr-crm/matched-brands-count');
        if (response.data?.success) {
          setMatchedRemaining(response.data.count || 0);
        }
      } catch (error) {
        // Silent — badge is a non-critical enhancement
      }
    };

    if (!isLoading) {
      fetchMatchedCount();
    }

    // Refresh after the user contacts/saves a brand so the count stays live
    window.addEventListener('savedBrandCountChanged', fetchMatchedCount);
    return () => window.removeEventListener('savedBrandCountChanged', fetchMatchedCount);
  }, [isLoading, location.pathname]);

  // Start choice test: newly approved creators in the test pick a 7-day Autopilot trial or 3 free pitches before
  // their first dashboard visit (StartChoicePage). The backend answers show: false for everyone else.
  const startChoiceChecked = useRef(false);
  const unlockedTotalRef = useRef(null);
  useEffect(() => {
    if (isLoading || startChoiceChecked.current) return;
    startChoiceChecked.current = true;
    api.get('/api/subscription/start-choice')
      .then(({ data }) => { if (data?.show) navigate(START_CHOICE_PATH, { replace: true }); })
      .catch(() => {});
  }, [isLoading, navigate]);

  useEffect(() => {
    const loadCredits = async () => {
      try {
        const response = await api.get('/api/pr-crm/dashboard-init');
        const balance = response.data?.unlock_balance || null;
        setCredits(balance);
        // GA4 apply_submitted (Dec 2026): brands are unlocked by pitches (Matches drawer, Polly), not the old apply
        // form, so the event stopped on Oct 19. Fire it when this session sees the unlocked total go up.
        const total = Number(balance?.unlocked_total);
        if (Number.isFinite(total)) {
          const prev = unlockedTotalRef.current;
          unlockedTotalRef.current = total;
          if (prev != null && total > prev && typeof window.gtag === 'function') {
            window.gtag('event', 'apply_submitted', { method: 'unlock', count: total - prev });
          }
        }
      } catch (error) {
        // Silent — chip is a non-critical enhancement
      }
    };

    if (!isLoading) loadCredits();

    // Refetch rather than trust the event: only dashboard-init knows which credits are held by unsent pitches.
    const onCredits = () => loadCredits();
    window.addEventListener('nc-credits-changed', onCredits);
    return () => window.removeEventListener('nc-credits-changed', onCredits);
  }, [isLoading, location.pathname]);

  // Portfolio badge (Dec 2026): core steps still missing (look, videos, offer, photo) until 80%. Cached for the
  // session (the settings call is not free); the coach and builder refresh it with 'nc-portfolio-strength'.
  useEffect(() => {
    if (isLoading) return undefined;
    let live = true;
    const apply = (st) => {
      if (!st || st.score >= 80) { setKitTodo(0); return; }
      setKitTodo(STRENGTH_STEPS.filter((step) => step.id !== 'brands' && step.id !== 'intro' && !st.done[step.id]).length);
    };
    try {
      const cached = JSON.parse(sessionStorage.getItem('nc_kit_strength') || 'null');
      if (cached && Date.now() - cached.at < 10 * 60 * 1000) apply(cached.st);
      else {
        api.get('/api/portfolio/settings')
          .then((res) => {
            if (!live || !res?.data) return;
            const st = portfolioStrength(res.data, { avatarUrl: res.data.avatar_url });
            try { sessionStorage.setItem('nc_kit_strength', JSON.stringify({ at: Date.now(), st })); } catch (_) { /* ignore */ }
            apply(st);
          })
          .catch(() => {});
      }
    } catch (_) { /* ignore */ }
    const onStrength = (event) => {
      const st = event.detail;
      try { sessionStorage.setItem('nc_kit_strength', JSON.stringify({ at: Date.now(), st })); } catch (_) { /* ignore */ }
      apply(st);
    };
    window.addEventListener('nc-portfolio-strength', onStrength);
    return () => { live = false; window.removeEventListener('nc-portfolio-strength', onStrength); };
  }, [isLoading]);

  // Tracker "Your move" badge: brands waiting on the creator (replies to answer, dates to set, payments due).
  useEffect(() => {
    if (isLoading) return undefined;
    let live = true;
    const load = () => {
      api.get('/api/tracker')
        .then((res) => { if (live) setYourMove(Number(res.data?.your_move_count) || 0); })
        .catch(() => {});
    };
    load();
    const onCount = (event) => setYourMove(Number(event.detail) || 0);
    window.addEventListener('nc-tracker-count', onCount);
    return () => {
      live = false;
      window.removeEventListener('nc-tracker-count', onCount);
    };
  }, [isLoading]);

  // Polly's 7am brief goes out in the creator's local time: send the browser's time zone once a session.
  useEffect(() => {
    if (isLoading || !userData?.creator_id) return;
    try {
      if (sessionStorage.getItem('nc_brief_tz_sent') === '1') return;
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!tz) return;
      sessionStorage.setItem('nc_brief_tz_sent', '1');
      api.post('/api/brief/preferences', { timezone: tz }).catch(() => {});
    } catch (_) { /* silent */ }
  }, [isLoading, userData]);

  // Fetch pool badge count (new followers since last visit)
  useEffect(() => {
    const fetchPoolBadge = async () => {
      try {
        const response = await api.get('/api/pool/badge');
        if (response.data?.badge !== undefined) {
          setPoolBadge(response.data.badge);
        }
      } catch (error) {
        // Silent — badge is a non-critical enhancement
      }
    };

    if (!isLoading) {
      fetchPoolBadge();
    }

    // Clear badge when visiting pool page
    if (location.pathname === '/creator/dashboard/pool') {
      api.post('/api/pool/visit').catch(() => {});
      setPoolBadge(0);
    }
  }, [isLoading, location.pathname]);

  const handleLogoutWithCleanup = async () => {
    try {
      await handleLogout();
      navigate('/login', { replace: true });
    } catch (error) {
      console.error('Logout error:', error);
      message.error('An error occurred during logout.');
    }
  };

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('button')) {
        setShowUserMenu(false);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const onPulse = useCallback((pulse) => setPulseDay(pulse?.day || null), []);
  useEffect(() => {
    const onSeen = (e) => setPulseSeen(e.detail || '');
    window.addEventListener('nc-pulse-seen', onSeen);
    return () => window.removeEventListener('nc-pulse-seen', onSeen);
  }, []);
  const onGigs = useCallback((n) => setNewGigs(n), []);
  const onGigsPage = location.pathname.startsWith('/creator/dashboard/paid-gigs');
  useEffect(() => {
    // Opening the UGC gigs page clears its badge (server-side, so it stays cleared on every device).
    if (!onGigsPage || !newGigs) return;
    setNewGigs(0);
    api.post('/api/activity/seen', { what: 'gigs' }).catch(() => {});
  }, [onGigsPage, newGigs]);
  const gigsBadge = onGigsPage ? 0 : newGigs;
  const pulseFresh = Boolean(pulseDay) && pulseDay > pulseSeen
    && !location.pathname.startsWith('/creator/dashboard/pulse');

  // Links that used to open Polly's full page (?polly=1 from the redirect, ?chip=, ?autopilot=) open the
  // side chat on top of the page instead; the chat reads the request from the URL, then clears it.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (!POLLY_LINK_PARAMS.some((k) => q.has(k))) return;
    openPolly();
  }, [location.search]);

  if (isLoading) {
    return (
      <LayoutContainer>
        <LoadingSpinner fullScreen text="Loading..." />
      </LayoutContainer>
    );
  }

  const onPolly = /\/dashboard\/(for-you|polly)(\/|$)/.test(location.pathname);


  return (
    <LayoutContainer $polly={onPolly}>
      <TopNav>
        <LogoSlot>
          <Logo />
        </LogoSlot>
        <NavTabs>
          {navItems.map(({ label, icon: Icon, path }) => (
            <NavTab
              key={path}
              to={path}
              $active={navActive(location.pathname, path)}
              aria-label={label === 'Assistant' && yourMove > 0 ? `Assistant, ${yourMove} waiting on you` : undefined}
              onMouseEnter={() => handleNavHover(path)}
            >
              <Icon />
              {label}
              {label === 'Matches' && matchedRemaining > 0 && (
                <ForYouDesktopBadge>{matchedRemaining}</ForYouDesktopBadge>
              )}
              {label === 'Assistant' && yourMove > 0 && (
                <DesktopCountBadge title="Your move">{yourMove}</DesktopCountBadge>
              )}
              {label === 'Pulse' && pulseFresh && <FreshDot aria-label="New today" />}
              {label === 'UGC gigs' && gigsBadge > 0 && (
                <DesktopCountBadge title="New gigs for you">{gigsBadge > 9 ? '9+' : gigsBadge}</DesktopCountBadge>
              )}
              {label === 'Portfolio' && kitTodo > 0 && (
                <DesktopCountBadge title="Finish your portfolio">{kitTodo}</DesktopCountBadge>
              )}
            </NavTab>
          ))}
        </NavTabs>
        <NavRight>
          <CreditsChip
            type="button"
            aria-busy={!credits}
            aria-label={credits ? creditChipCopy(credits) : 'Loading credits'}
            $out={Number(credits?.remaining) <= 0 && !credits?.is_unlimited}
            $low={Number(credits?.remaining) === 1 && !credits?.is_unlimited}
            $pro={!!credits?.is_unlimited}
            onClick={() => {
              if (credits?.is_unlimited && credits?.trial_days_left) {
                setShowUserMenu(false);
                navigate('/creator/dashboard/settings');
                return;
              }
              if (credits?.is_unlimited) return;
              setShowUserMenu(false);
              if (heldCredits(credits)) {
                navigate('/creator/dashboard/matches?unsent=1');
                return;
              }
              // Always the upgrade modal (Nov 2026: the waiting-room sheet here felt overwhelming; the waiting room
              // still shows in Polly's chat when free pitches run out).
              setShowUpgrade(true);
            }}
          >
            {!credits?.is_unlimited && Number.isFinite(Number(credits?.remaining)) && (
              <CreditDots aria-hidden="true">
                {Array.from({ length: Math.min(Number(credits?.limit) || 3, 6) }).map((_, i) => (
                  <i key={i} className={i < Number(credits.remaining) ? 'on' : ''} />
                ))}
              </CreditDots>
            )}
            <CreditsCopy>
              <span className="full">{creditChipCopy(credits)}</span>
              <span className="mini">
                {credits?.is_unlimited
                  ? (credits?.trial_days_left ? `Trial · ${credits.trial_days_left}d` : 'Pro')
                  : heldCredits(credits)
                    ? `${heldCredits(credits)} to send`
                  : Number.isFinite(Number(credits?.remaining))
                    ? Number(credits.remaining) <= 0
                      ? '0 left'
                      : `${credits.remaining} left`
                    : 'Credits'}
              </span>
            </CreditsCopy>
          </CreditsChip>
          <ActivityBell
            enabled={Boolean(userData?.creator_id)}
            onPulse={onPulse}
            onGigs={onGigs}
            onOpen={() => setShowUserMenu(false)}
          />
          <AvatarPill onClick={() => setShowUserMenu(!showUserMenu)}>
            <Avatar
              size={28}
              icon={<UserOutlined />}
              src={userData?.image_profile}
            />
            <AvatarName>{userData?.username || userData?.name || 'Creator'}</AvatarName>
          </AvatarPill>
        </NavRight>

        {/* User Dropdown */}
        {showUserMenu && (
          <DropdownMenu
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            {moreNavItems.length > 0 && <MenuLabel>More</MenuLabel>}
            {moreNavItems.map(({ label, icon: Icon, path, isNew }) => (
              <MenuItem
                key={path}
                onClick={() => {
                  if (path.includes('pr-ready') || location.pathname.includes('pr-ready')) {
                    sessionStorage.setItem('nc_manager_tab_clicked_at', String(Date.now()));
                  }
                  navigate(path);
                  setShowUserMenu(false);
                }}
              >
                <Icon size={16} />
                {label}
                {isNew && <NewBadge>New</NewBadge>}
                {label === 'Pool' && poolBadge > 0 && <PoolDesktopBadge>{poolBadge}</PoolDesktopBadge>}
              </MenuItem>
            ))}
            <MenuDivider />
            <MenuItem onClick={() => {
              const slug = userData?.username;
              if (slug) {
                window.open(`https://newcollab.co/kit/${slug}`, '_blank', 'noopener,noreferrer');
              }
              setShowUserMenu(false);
            }}>
              <UserOutlined />
              View public profile
            </MenuItem>
            <MenuItem onClick={() => {
              navigate('/creator/dashboard/settings');
              setShowUserMenu(false);
            }}>
              <SettingOutlined />
              Account Settings
            </MenuItem>
            {/* Hidden for now - Stripe Dashboard not needed yet
            <MenuItem onClick={() => {
              window.open('https://dashboard.stripe.com', '_blank');
              setShowUserMenu(false);
            }}>
              <CheckCircleOutlined />
              Stripe Dashboard
            </MenuItem>
            */}
            <MenuDivider />
            <MenuItem $danger onClick={handleLogoutWithCleanup}>
              <LogoutOutlined />
              Logout
            </MenuItem>
          </DropdownMenu>
        )}
      </TopNav>

      <Content $polly={onPolly}>
        <PaymentIssueBanner />
        <VerificationBanner onSkip={() => setSkipReview(true)} />
        <GoalPrompt pathname={location.pathname} />
        <GoalPlanHandoff />
        <Outlet />
      </Content>

      <TabBar aria-label="Main">
        {navItems.map(({ label, icon: Icon, path }) => (
          <TabItem
            key={path}
            to={path}
            $active={navActive(location.pathname, path)}
            aria-current={navActive(location.pathname, path) ? 'page' : undefined}
            aria-label={label === 'Assistant' && yourMove > 0 ? `Assistant, ${yourMove} waiting on you`
              : label === 'UGC gigs' && gigsBadge > 0 ? `UGC gigs, ${gigsBadge} new`
                : label === 'Portfolio' && kitTodo > 0 ? `Portfolio, ${kitTodo} steps to finish` : label}
          >
            <Icon aria-hidden="true" />
            <span className="l">{label}</span>
            {label === 'Assistant' && yourMove > 0 && <TabDot>{yourMove > 9 ? '9+' : yourMove}</TabDot>}
            {label === 'Matches' && matchedRemaining > 0 && <TabDot>{matchedRemaining > 9 ? '9+' : matchedRemaining}</TabDot>}
            {label === 'Pulse' && pulseFresh && <TabFreshDot aria-label="New today" />}
            {label === 'UGC gigs' && gigsBadge > 0 && <TabDot>{gigsBadge > 9 ? '9+' : gigsBadge}</TabDot>}
            {label === 'Portfolio' && kitTodo > 0 && <TabDot>{kitTodo}</TabDot>}
          </TabItem>
        ))}
      </TabBar>

      {/* Polly is a side chat on every tab; its own page (/for-you) stays for deep links. */}
      <PollyDock hidden={onPolly} />

      <UpgradeModal isOpen={skipReview} onClose={() => setSkipReview(false)} feature="waitlist_skip" />
      <UpgradeModal
        isOpen={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        currentCount={credits?.used || 0}
        limit={credits?.limit || 3}
        unlockRemaining={credits?.remaining ?? 0}
        feature={Number(credits?.remaining) <= 0 ? 'limit_reached' : Number(credits?.remaining) === 1 ? 'last_unlock' : 'credits'}
      />
    </LayoutContainer>
  );
};

export default CreatorDashboardLayout;
