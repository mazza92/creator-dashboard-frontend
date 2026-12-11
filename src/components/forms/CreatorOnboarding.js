import React, { useState, useContext, useEffect, useRef } from 'react';
import styled from 'styled-components';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../utils/api';
import { getOAuthApiOrigin } from '../../config/api';
import { UserContext } from '../../contexts/UserContext';
import { Helmet } from 'react-helmet-async';
import { FaInstagram, FaTiktok, FaYoutube } from 'react-icons/fa6';
import { SocialVerificationStep } from '../SocialVerification';
import ProfileScrapingLoader from '../ProfileScrapingLoader';
import { scrapeHelpFromError } from '../../utils/scrapeHelp';
import { needsWaitlistGate, WAITLIST_PATH } from '../../utils/creatorApproval';
import CountryCombobox from './CountryCombobox';
import GoalSetup from '../../creator-portal/tracker/GoalSetup';
import IntroRecorder from '../../creator-portal/intro/IntroRecorder';
import { hasIntro } from '../intro/IntroReel';
import { OTHER_COUNTRY, detectCountry } from '../../utils/countries';
import {
  OnboardingSurveyStep1,
  OnboardingSurveyStep2,
  OnboardingSurveyStep3,
  OnboardingCelebration,
} from './OnboardingSurveyPhase';

// ============================================================================
// USERNAME VALIDATION HELPERS
// Only allow: letters, numbers, underscores, periods (like Instagram/Twitter)
// Block: URLs, spaces, special characters
// ============================================================================
const sanitizeUsername = (value, platform) => {
  // Remove any URL-like patterns first (http://, https://, www.)
  let cleaned = value.replace(/https?:\/\//gi, '').replace(/www\./gi, '');
  // YouTube handles allow hyphens; IG/TikTok do not
  const extra = platform === 'youtube' ? '-' : '';
  cleaned = cleaned.replace(new RegExp(`[^a-zA-Z0-9_.${extra}]`, 'g'), '');
  // Limit to 30 characters (Instagram / YouTube standard)
  return cleaned.slice(0, 30).toLowerCase();
};

const looksLikeUrl = (value) => {
  const v = String(value || '').trim();
  if (/https?:\/\//i.test(v) || /www\./i.test(v) || /[/?#]/.test(v)) return true;
  // Pasted profile host. A handle may itself end in .co or .com (newcollab.co).
  return /(?:^|@)(?:instagram|tiktok|youtube|facebook|twitter|x)\.[a-z]{2,}(?:\/|$)/i.test(v);
};

const validateUsername = (value) => {
  if (!value || !value.trim()) {
    return { valid: false, error: 'Username is required' };
  }
  if (looksLikeUrl(value)) {
    return { valid: false, error: 'Please enter a username, not a URL' };
  }
  // Allow letters, numbers, underscores, or periods at start (TikTok allows _username)
  if (!/^[a-zA-Z0-9_.]/.test(value)) {
    return { valid: false, error: 'Username contains invalid characters' };
  }
  // Minimum length
  if (value.length < 3) {
    return { valid: false, error: 'Username must be at least 3 characters' };
  }
  // Instagram disallows consecutive periods; consecutive underscores are valid (e.g. jerricalee__)
  if (/\.{2,}/.test(value)) {
    return { valid: false, error: 'Username cannot have consecutive periods' };
  }
  return { valid: true, error: null };
};

// ============================================================================
// V4 ONBOARDING - 3-step flow
// Step 1: Username + Platform + Followers
// Step 2: Bio + Audience age range
// Step 3: Niche selection
// ============================================================================

const colors = {
  rose: '#E11D48',
  black: '#0F0F0F',
  violet: '#7C3AED',
  green: '#059669',
  amber: '#D97706',
  border: '#EBEBEB',
  text: '#0F0F0F',
  text2: '#5A5A5A',
  text3: '#A0A0A0',
};

const PageWrapper = styled.div`
  min-height: 100vh;
  background:
    radial-gradient(ellipse at 15% 10%, rgba(225,29,72,.10) 0%, transparent 50%),
    radial-gradient(ellipse at 85% 90%, rgba(124,58,237,.08) 0%, transparent 45%),
    radial-gradient(ellipse at 75% 5%, rgba(251,146,60,.08) 0%, transparent 40%),
    #FBF8F6;
  display: flex;
  flex-direction: column;
  align-items: center;
`;

const TopBar = styled.div`
  width: 100%;
  padding: 18px 24px;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  box-sizing: border-box;
`;

const Logo = styled.a`
  display: flex;
  align-items: center;
  gap: 8px;
  text-decoration: none;
`;

const LogoImg = styled.img`
  height: 24px;
  width: auto;
  display: block;
`;

const Card = styled.div`
  background: #fff;
  border: 1px solid rgba(0,0,0,.07);
  border-radius: 22px;
  padding: 38px 36px;
  width: 100%;
  max-width: 420px;
  margin: 0 auto 40px;
  box-shadow: 0 1px 3px rgba(0,0,0,.04), 0 8px 32px rgba(0,0,0,.07);

  @media (max-width: 480px) {
    padding: 28px 22px;
    border-radius: 18px;
    margin: 0 16px 32px;
    width: auto;
  }
`;

const ProgressWrap = styled.div`
  margin-bottom: 26px;
`;

const ProgressTop = styled.div`
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: ${colors.text3};
  margin-bottom: 7px;
`;

const ProgressPct = styled.span`
  color: ${colors.black};
`;

const ProgressTrack = styled.div`
  height: 3px;
  background: ${colors.border};
  border-radius: 3px;
  overflow: hidden;
`;

const ProgressFill = styled.div`
  height: 100%;
  border-radius: 3px;
  background: ${colors.black};
  transition: width 0.4s ease;
  width: ${props => props.$pct}%;
`;

const Headline = styled.h2`
  font-size: 22px;
  font-weight: 900;
  letter-spacing: -0.5px;
  margin-bottom: 8px;
  color: ${colors.black};
`;

const Subline = styled.p`
  font-size: 14px;
  color: ${colors.text2};
  line-height: 1.6;
  margin-bottom: 18px;
`;

const FormGroup = styled.div`
  margin-bottom: 14px;
`;

const FormLabel = styled.label`
  display: block;
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 5px;
  color: ${colors.text};
`;

const InputWrap = styled.div`
  position: relative;
`;

const InputPre = styled.span`
  position: absolute;
  left: 13px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 14px;
  color: ${colors.text3};
  pointer-events: none;
`;

const FormInput = styled.input`
  width: 100%;
  padding: 12px 14px;
  padding-left: ${props => props.$hasPrefix ? '38px' : '14px'};
  border: 1.5px solid ${props => props.$invalid ? '#FECDD3' : colors.border};
  border-radius: 11px;
  font-size: 14px;
  font-family: 'Inter', sans-serif;
  color: ${colors.text};
  background: ${props => props.$invalid ? '#FFF8F8' : '#fff'};
  outline: none;
  transition: border-color 0.15s, box-shadow 0.15s;
  box-sizing: border-box;

  &:focus {
    border-color: ${props => props.$invalid ? colors.rose : colors.black};
    box-shadow: ${props => props.$invalid
      ? '0 0 0 3px rgba(225,29,72,.08)'
      : '0 0 0 3px rgba(15,15,15,.06)'};
  }
  &::placeholder { color: ${colors.text3}; }
`;

const PlatformGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 14px;
`;

const PlatformChip = styled.div`
  border: 1.5px solid ${props => props.$selected ? colors.black : colors.border};
  background: ${props => props.$selected ? '#F8F8F8' : '#fff'};
  border-radius: 12px;
  padding: 12px 8px;
  text-align: center;
  cursor: pointer;
  transition: all 0.15s;
  position: relative;

  &:hover { border-color: #ccc; }

  ${props => props.$selected && `
    &::after {
      content: '\\2713';
      position: absolute;
      top: 6px;
      right: 7px;
      font-size: 9px;
      font-weight: 900;
      color: ${colors.black};
    }
  `}
`;

const PlatformIcon = styled.div`
  font-size: 19px;
  margin-bottom: 4px;
`;

const PlatformName = styled.div`
  font-size: 10.5px;
  font-weight: 700;
  color: ${colors.text2};
`;


const VerificationNote = styled.div`
  font-size: 13px;
  color: ${colors.text2};
  padding: 10px 14px;
  background: #F9F9F9;
  border-radius: 8px;
  margin-top: 12px;
  text-align: center;
`;

const BtnRow = styled.div`
  display: flex;
  gap: 9px;
  margin-top: 16px;
`;

const BackBtn = styled.button`
  background: transparent;
  color: ${colors.text2};
  border: 1.5px solid ${colors.border};
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  padding: 12px 16px;
  cursor: pointer;
  font-family: 'Inter', sans-serif;
  flex-shrink: 0;

  &:hover { background: #f5f5f5; }
  &:active { transform: scale(0.98); }
`;

const ContinueBtn = styled.button`
  flex: 1;
  padding: 13px 16px;
  border-radius: 12px;
  border: none;
  background: ${colors.black};
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  font-family: 'Inter', sans-serif;
  transition: all 0.15s;
  opacity: ${props => props.disabled ? 0.6 : 1};

  &:hover:not(:disabled) { background: #1a1a1a; }
  &:active:not(:disabled) { transform: scale(0.98); }
`;

const SkipLink = styled.span`
  display: block;
  text-align: center;
  font-size: 12.5px;
  font-weight: 600;
  color: ${colors.text3};
  margin-top: 10px;
  cursor: pointer;
  &:hover { color: ${colors.text2}; }
`;

// Step 2 styles
const Teaser = styled.div`
  background: #FFF8F9;
  border: 1px solid #FECDD3;
  border-radius: 12px;
  padding: 13px 15px;
  margin-bottom: 18px;
  font-size: 13px;
  color: ${colors.text2};
  line-height: 1.5;
  strong { color: ${colors.rose}; font-weight: 800; }
`;

const NicheGrid = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 18px;
`;

const NicheChip = styled.div`
  padding: 8px 13px;
  border: 1.5px solid ${props => props.$selected ? colors.black : colors.border};
  background: ${props => props.$selected ? colors.black : '#fff'};
  color: ${props => props.$selected ? '#fff' : colors.text2};
  border-radius: 20px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s;
  user-select: none;
  display: flex;
  align-items: center;
  gap: 5px;
  opacity: ${props => props.$disabled ? 0.4 : 1};
  cursor: ${props => props.$disabled ? 'not-allowed' : 'pointer'};

  &:hover { border-color: ${props => props.$selected ? colors.black : '#bbb'}; }
`;

const NicheCount = styled.p`
  margin: 10px 0 0;
  font-size: 12px;
  color: ${colors.text2};
`;

const Textarea = styled.textarea`
  width: 100%;
  padding: 12px 14px;
  border: 1.5px solid ${colors.border};
  border-radius: 11px;
  font-size: 14px;
  font-family: 'Inter', sans-serif;
  color: ${colors.text};
  background: #fff;
  outline: none;
  resize: vertical;
  min-height: 90px;
  transition: border-color 0.15s, box-shadow 0.15s;
  box-sizing: border-box;
  &:focus {
    border-color: ${colors.black};
    box-shadow: 0 0 0 3px rgba(15,15,15,.06);
  }
  &::placeholder { color: ${colors.text3}; }
`;

const AgeGrid = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 4px;
`;

const AgeChip = styled.div`
  padding: 7px 13px;
  border: 1.5px solid ${props => props.$selected ? colors.black : colors.border};
  background: ${props => props.$selected ? colors.black : '#fff'};
  color: ${props => props.$selected ? '#fff' : colors.text2};
  border-radius: 20px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s;
  user-select: none;
  &:hover { border-color: ${props => props.$selected ? colors.black : '#bbb'}; }
`;

const CharCount = styled.span`
  font-size: 11px;
  color: ${colors.text3};
  float: right;
  margin-top: 4px;
`;

const AvatarUpload = styled.label`
  display: flex;
  align-items: center;
  gap: 14px;
  cursor: pointer;
`;

const AvatarCircle = styled.div`
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: ${props => props.$hasPhoto ? 'transparent' : '#F3F3F3'};
  border: 2px dashed ${props => props.$hasPhoto ? colors.black : colors.border};
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
  transition: border-color 0.15s;
  &:hover { border-color: ${colors.black}; }
`;

const AvatarImg = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 50%;
`;

const AvatarHint = styled.div`
  font-size: 13px;
  color: ${colors.text2};
  line-height: 1.5;
  strong { display: block; font-size: 13px; font-weight: 700; color: ${colors.text}; margin-bottom: 2px; }
`;

const ErrorMsg = styled.div`
  color: ${colors.rose};
  font-size: 12px;
  margin-top: 8px;
  text-align: center;
`;

const ScrapeHelpCard = styled.div`
  margin-top: 14px;
  padding: 14px 16px 16px;
  background: ${props => props.$tone === 'wait' ? '#FFFBEB' : '#FFF8F8'};
  border: 1px solid ${props => props.$tone === 'wait' ? '#FDE68A' : '#FECDD3'};
  border-radius: 12px;
  text-align: left;
`;

const ScrapeHelpTitle = styled.div`
  font-size: 14px;
  font-weight: 700;
  color: ${colors.text};
  margin-bottom: 4px;
`;

const ScrapeHelpMessage = styled.div`
  font-size: 13px;
  color: ${colors.text2};
  line-height: 1.45;
  margin-bottom: 10px;
`;

const ScrapeHelpList = styled.ul`
  margin: 0;
  padding: 0 0 0 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const ScrapeHelpItem = styled.li`
  font-size: 13px;
  color: ${colors.text};
  line-height: 1.4;
`;

const ScrapeHelpLink = styled.a`
  display: inline-block;
  margin-top: 12px;
  font-size: 13px;
  font-weight: 600;
  color: ${colors.black};
  text-decoration: underline;
  text-underline-offset: 2px;

  &:hover { color: ${colors.rose}; }
`;

const RequirementsHint = styled.div`
  margin-top: 12px;
  padding: 10px 12px;
  background: #F7F7F8;
  border: 1px solid ${colors.border};
  border-radius: 10px;
  font-size: 12px;
  color: ${colors.text2};
  line-height: 1.45;

  strong {
    display: block;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    color: ${colors.text3};
    margin-bottom: 4px;
  }
`;

// Region blocked UI
const RegionBlockedCard = styled.div`
  background: #fff;
  border: 1px solid rgba(0,0,0,.07);
  border-radius: 22px;
  padding: 48px 36px;
  width: 100%;
  max-width: 420px;
  margin: 60px auto;
  box-shadow: 0 1px 3px rgba(0,0,0,.04), 0 8px 32px rgba(0,0,0,.07);
  text-align: center;

  @media (max-width: 480px) {
    padding: 36px 22px;
    margin: 40px 16px;
    width: auto;
  }
`;

const RegionIcon = styled.div`
  font-size: 56px;
  margin-bottom: 20px;
`;

const RegionTitle = styled.h2`
  font-size: 22px;
  font-weight: 900;
  letter-spacing: -0.5px;
  margin-bottom: 12px;
  color: ${colors.black};
`;

const RegionMessage = styled.p`
  font-size: 15px;
  color: ${colors.text2};
  line-height: 1.6;
  margin-bottom: 24px;
`;

const RegionNote = styled.div`
  font-size: 13px;
  color: ${colors.text3};
  padding: 16px;
  background: #F9F9F9;
  border-radius: 12px;
  margin-bottom: 20px;
  line-height: 1.5;
`;

const TikTokFollowBtn = styled.a`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  font-size: 15px;
  font-weight: 700;
  color: #fff;
  background: ${colors.black};
  text-decoration: none;
  padding: 14px 24px;
  border-radius: 12px;
  margin-bottom: 12px;
  transition: all 0.15s;

  &:hover {
    background: #222;
    transform: translateY(-1px);
  }

  svg {
    font-size: 18px;
  }
`;

const RegionBackLink = styled.a`
  display: inline-block;
  font-size: 14px;
  font-weight: 600;
  color: ${colors.text3};
  text-decoration: none;
  padding: 12px 24px;
  border: 1.5px solid ${colors.border};
  border-radius: 12px;
  transition: all 0.15s;

  &:hover {
    background: #F5F5F5;
    border-color: #ccc;
    color: ${colors.text2};
  }
`;

// Loading screen
const IntroTakes = styled.ol`
  list-style: none; margin: 4px 0 24px; padding: 0; display: grid; gap: 10px;
  li { display: flex; align-items: flex-start; gap: 12px; font-size: 14px; color: ${colors.text2}; line-height: 1.4; }
  li b {
    flex-shrink: 0; width: 28px; height: 28px; border-radius: 99px; background: ${colors.black}; color: #fff;
    display: grid; place-items: center; font-size: 13px;
  }
  li strong { display: block; color: ${colors.text}; font-size: 14.5px; }
`;

const LoadingWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
`;

const LoadingSpinner = styled.div`
  width: 40px;
  height: 40px;
  border: 3px solid ${colors.border};
  border-top-color: ${colors.black};
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  margin-bottom: 16px;

  @keyframes spin {
    to { transform: rotate(360deg); }
  }
`;

const LoadingText = styled.div`
  font-size: 14px;
  color: ${colors.text2};
`;

const PLATFORMS = [
  { id: 'instagram', icon: <FaInstagram color="#E4405F" />, name: 'Instagram', label: 'Followers' },
  { id: 'tiktok', icon: <FaTiktok color="#000000" />, name: 'TikTok', label: 'Followers' },
  { id: 'youtube', icon: <FaYoutube color="#FF0000" />, name: 'YouTube', label: 'Subscribers' },
];

// Keep in sync with CANONICAL_CATEGORIES in constants/brandCategories.js
const MAX_NICHES = 3;
const NICHES = [
  { id: 'beauty', label: '💄 Beauty' },
  { id: 'skincare', label: '🧴 Skincare' },
  { id: 'haircare', label: '💇 Haircare' },
  { id: 'fashion', label: '👗 Fashion' },
  { id: 'jewelry', label: '💍 Jewelry' },
  { id: 'activewear', label: '🏃 Activewear' },
  { id: 'fitness', label: '💪 Fitness' },
  { id: 'wellness', label: '🌿 Wellness' },
  { id: 'supplements', label: '💊 Supplements' },
  { id: 'food', label: '🍽️ Food & Beverage' },
  { id: 'travel', label: '✈️ Travel' },
  { id: 'lifestyle', label: '🏠 Lifestyle' },
  { id: 'home', label: '🏡 Home & Living' },
  { id: 'tech', label: '💻 Tech' },
  { id: 'gaming', label: '🎮 Gaming' },
  { id: 'pet', label: '🐾 Pet' },
  { id: 'baby', label: '🍼 Baby & Parenting' },
  { id: 'sustainable', label: '♻️ Sustainable' },
  { id: 'luxury', label: '✨ Luxury' },
];

const AGE_RANGES = [
  { id: '13-17', label: '13–17' },
  { id: '18-24', label: '18–24' },
  { id: '25-34', label: '25–34' },
  { id: '35-44', label: '35–44' },
  { id: '45-54', label: '45–54' },
  { id: '55+',   label: '55+' },
];

// Platforms that support AI scraping + the brand-ready quality bar
const SCRAPABLE_PLATFORMS = ['instagram', 'tiktok', 'youtube'];

export default function CreatorOnboarding() {
  const [searchParams] = useSearchParams();
  const [phase, setPhase] = useState('profile'); // profile | goal | survey | intro | celebration
  const [introOpen, setIntroOpen] = useState(false);
  const [surveyStep, setSurveyStep] = useState(1);
  const [profileStep, setProfileStep] = useState(1);
  const [surveyDone, setSurveyDone] = useState(false);
  // Survey answers
  const [segment, setSegment] = useState('');
  const [intent, setIntent] = useState([]);
  const [intentOther, setIntentOther] = useState('');
  const [pain, setPain] = useState([]);
  const [painOther, setPainOther] = useState('');
  const [firstName, setFirstName] = useState('');
  const [onboardingCompleteRes, setOnboardingCompleteRes] = useState(null);
  const [username, setUsername] = useState('');
  const [platform, setPlatform] = useState('');
  const [verificationStatus, setVerificationStatus] = useState(null); // null | 'verifying' | 'verified' | 'failed'
  const [takenInfo, setTakenInfo] = useState(null); // handle already on another Newcollab account
  const [verificationError, setVerificationError] = useState(null);
  const [igHandleFallback, setIgHandleFallback] = useState(false);
  const [instagramOauthOn, setInstagramOauthOn] = useState(false);
  const [verifiedProfile, setVerifiedProfile] = useState(null);
  // Scraping state
  const [showScraping, setShowScraping] = useState(false);
  const [scrapeHelp, setScrapeHelp] = useState(null);
  const handleInputRef = useRef(null);
  // Test mode: allow country override via ?_test_country=IN
  const testCountry = searchParams.get('_test_country');
  // Step 2
  const [bio, setBio] = useState('');
  const [ageRange, setAgeRange] = useState('');
  // Where they're based (ISO code or OTHER). Pre-filled from the browser's language / time zone.
  const [country, setCountry] = useState(() => detectCountry());
  const [countryOther, setCountryOther] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  // Step 3
  const [niches, setNiches] = useState([]);

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isCheckingRegion, setIsCheckingRegion] = useState(true);
  const [regionBlocked, setRegionBlocked] = useState(false);
  const navigate = useNavigate();
  const { refreshUser } = useContext(UserContext);

  const applySurveyPayload = (survey = {}) => {
    if (survey.segment) setSegment(survey.segment);
    if (Array.isArray(survey.intent)) setIntent(survey.intent);
    if (survey.intent_other) setIntentOther(survey.intent_other);
    if (Array.isArray(survey.pain)) setPain(survey.pain);
    if (survey.pain_other) setPainOther(survey.pain_other);
  };

  const saveSurvey = async (payload) => {
    const res = await apiClient.post('/api/user/onboarding/survey', payload);
    if (res.data?.first_name) setFirstName(res.data.first_name);
    if (res.data?.survey) applySurveyPayload(res.data.survey);
    return res.data;
  };

  // Load survey status — skip the survey later if already completed or skipped
  useEffect(() => {
    const loadSurvey = async () => {
      try {
        const res = await apiClient.get('/api/user/onboarding/survey');
        if (res.data?.first_name) setFirstName(res.data.first_name);
        if (res.data?.survey) applySurveyPayload(res.data.survey);
        if (res.data?.done) setSurveyDone(true);
      } catch (err) {
        console.error('Survey status check failed:', err);
      }
    };
    loadSurvey();
  }, []);

  const toggleIntent = (id) => {
    setIntent((prev) => {
      if (prev.includes(id)) return prev.filter((v) => v !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
    setError('');
  };

  const togglePain = (id) => {
    setPain((prev) => {
      if (prev.includes(id)) return prev.filter((v) => v !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
    setError('');
  };

  // End of onboarding. Creators who go to the waitlist land straight on it (it confirms "Application received");
  // "You're all set" is only for creators who really get in now (Pro or already approved). Nothing is saved
  // here: profile and survey are stored before this runs.
  const finishOnboarding = async () => {
    setLoading(true);
    try {
      const profile = await apiClient.get('/profile', { withCredentials: true });
      if (needsWaitlistGate(profile.data?.approval_status ?? null)) {
        await completeOnboarding(onboardingCompleteRes, { welcome: true });
        return;
      }
    } catch (e) {
      // fall through to the celebration; its button runs the same routing
    } finally {
      setLoading(false);
    }
    setPhase('celebration');
  };

  // Required last step before the creator is submitted for review: the 30-second intro (3 live takes).
  // Someone who already saved one (e.g. reloaded the page) goes straight through.
  const goToIntro = async () => {
    setError('');
    try {
      const res = await apiClient.get('/api/creator/intro');
      if (hasIntro(res.data?.intro)) {
        finishOnboarding();
        return;
      }
    } catch (e) {
      // show the step; saving the intro is what lets them continue
    }
    setPhase('intro');
  };

  const finishSurveyAndCelebrate = () => {
    setSurveyDone(true);
    goToIntro();
  };

  const skipSurvey = async (atStep) => {
    setLoading(true);
    setError('');
    try {
      await saveSurvey({ skipped: true, skipped_at_step: atStep });
      finishSurveyAndCelebrate();
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleSurveyStep1 = async () => {
    setError('');
    if (!segment) {
      setError('Please select an option');
      return;
    }
    if (segment === 'is_brand') {
      navigate('/register/brand');
      return;
    }
    setLoading(true);
    try {
      await saveSurvey({ segment });
      setSurveyStep(2);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleSurveyStep2 = async () => {
    setError('');
    if (intent.length === 0) {
      setError('Pick at least one goal');
      return;
    }
    setLoading(true);
    try {
      await saveSurvey({ intent, intent_other: intentOther });
      setSurveyStep(3);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleSurveyStep3 = async () => {
    setError('');
    if (pain.length === 0) {
      setError('Pick at least one challenge');
      return;
    }
    setLoading(true);
    try {
      await saveSurvey({
        pain,
        pain_other: painOther,
        complete: true,
      });
      finishSurveyAndCelebrate();
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  // TikTok Login Kit is the official source of creator TikTok stats and videos.
  const VERIFIABLE_PLATFORMS = ['tiktok', 'instagram'];
  const instagramOauthBlocked = platform === 'instagram' && (!instagramOauthOn || igHandleFallback);
  const oauthConnect = VERIFIABLE_PLATFORMS.includes(platform) && !instagramOauthBlocked;

  // Check region on mount - block users from restricted regions
  useEffect(() => {
    const checkRegion = async () => {
      try {
        const res = await apiClient.get('/api/social/check-region');
        setInstagramOauthOn(res.data.instagram_oauth === true);
        if (!res.data.allowed) {
          setRegionBlocked(true);
        }
      } catch (err) {
        console.error('Error checking region:', err);
        // Continue on error - don't block users if check fails
      } finally {
        setIsCheckingRegion(false);
      }
    };
    checkRegion();
  }, []);

  // A verified TikTok/Instagram connection: save step 1 and carry on. Runs on the platform's return, or on load
  // when the connection was verified in another browser (phones often return to TikTok's in-app or the default
  // browser; the server keeps that proof by user: /api/user/onboarding/oauth-proof).
  const continueVerified = (handle, oauthPlatform, followersParam, postsParam) => {
    // OAuth succeeded - set the username and platform, then auto-proceed
    setUsername(handle);
    setPlatform(oauthPlatform);
    setVerificationStatus('verified');

    const followerCount = parseInt(followersParam, 10) || 0;
    const postCount = parseInt(postsParam, 10) || 0;

    setVerifiedProfile({
      username: handle,
      follower_count: followerCount,
      media_count: postCount,
    });

    // Save to backend and proceed to step 2
    const saveAndProceed = async () => {
      try {
        await apiClient.post('/api/user/onboarding/step1', {
          username: handle,
          platform: oauthPlatform,
          followers: followerCount,
        });
        setProfileStep(2);
      } catch (err) {
        const data = err?.response?.data || {};
        if (err?.response?.status === 409 && data.error === 'handle_taken') {
          // Not a failed check: they already have an account with this handle. Say so, and offer the way back in.
          setTakenInfo({ handle, message: data.message, hint: data.account_hint });
          setVerificationStatus('taken');
          setError('');
          return;
        }
        console.error('Error saving profile after OAuth:', err);
        setError('Failed to complete verification. Please try again.');
        setVerificationStatus('failed');
      }
    };

    saveAndProceed();
  };

  // Connected TikTok/Instagram in another browser (phones): pick the verified connection up here.
  useEffect(() => {
    if (searchParams.get('social')) return;
    let live = true;
    apiClient.get('/api/user/onboarding/oauth-proof').then(({ data }) => {
      const proof = data?.proof;
      if (!live || !proof?.handle || !proof?.platform) return;
      continueVerified(proof.handle, proof.platform, String(proof.followers || 0), String(proof.posts || 0));
    }).catch(() => {});
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle OAuth callback from Instagram/TikTok
  useEffect(() => {
    const socialStatus = searchParams.get('social');
    const oauthPlatform = searchParams.get('platform');
    const handle = searchParams.get('handle');
    const followersParam = searchParams.get('followers');
    const postsParam = searchParams.get('posts');
    const reason = searchParams.get('reason');

    if (socialStatus === 'success' && handle && oauthPlatform) {
      continueVerified(handle, oauthPlatform, followersParam, postsParam);

      // Clean up URL params
      window.history.replaceState({}, '', window.location.pathname);
    } else if (socialStatus === 'failed') {
      // OAuth failed - show error
      setPlatform(oauthPlatform || 'instagram');
      setVerificationStatus('failed');
      // Instagram Login only works for Professional accounts and can be cancelled
      // or denied by Meta; fall back to the public-profile scrape so signup never stalls.
      const igQualityFailure = ['private', 'below_follower_min', 'below_post_min', 'inactive', 'restricted_region'];
      if (oauthPlatform === 'instagram' && !igQualityFailure.includes(reason)) {
        setIgHandleFallback(true);
      }

      const errorMessages = {
        'private': 'Your account appears to be private. Please make it public and try again.',
        'below_follower_min': 'You need at least 500 followers to join.',
        'below_post_min': 'You need at least 12 public posts to join.',
        'restricted_region': 'newcollab is not available in your region.',
        'oauth_error': oauthPlatform === 'instagram'
          ? 'Instagram login was cancelled or failed. Enter your @username below to continue.'
          : 'Connection was cancelled or failed. Please try again.',
        'need_professional': 'Instagram Login needs a Creator or Business account. Enter your @username below to continue with your public profile.',
        'need_instagram_tester': 'Instagram signed you in, but Meta did not return your profile. Enter your @username below to finish.',
        'instagram_graph_denied': 'Instagram signed you in, but Meta did not return your profile. Enter your @username below to finish.',
        'instagram_login_paused': 'Enter your Instagram @username below to continue.',
        'scrape_failed': 'We could not load your Instagram profile. Enter your @username below to try again.',
        'inactive': oauthPlatform === 'instagram'
          ? 'Your Instagram needs a public post from the last 30 days.'
          : 'Your TikTok needs a public video posted in the last 30 days.',
        'no_username': oauthPlatform === 'instagram'
          ? 'Instagram did not return your username. Enter your @username below to continue.'
          : 'The platform did not return a username. Reconnect and grant profile access.',
      };
      setError(
        errorMessages[reason]
        || (oauthPlatform === 'instagram'
          ? 'Instagram login failed. Enter your @username below to continue.'
          : 'Verification failed. Please try again.')
      );

      // Clean up URL params
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [searchParams]);

  // Same cap as Account Settings: the creator record holds at most 3 niches.
  const toggleNiche = (id) => {
    setNiches(prev => {
      if (prev.includes(id)) return prev.filter(n => n !== id);
      return prev.length >= MAX_NICHES ? prev : [...prev, id];
    });
    setError('');
  };

  const handleStep1 = async () => {
    setError('');
    setVerificationError(null);
    setScrapeHelp(null);

    if (!platform) { setError('Please select your main platform'); return; }

    if (!SCRAPABLE_PLATFORMS.includes(platform) && !VERIFIABLE_PLATFORMS.includes(platform)) {
      setError('Join with a public Instagram, TikTok, or YouTube account.');
      return;
    }

    // Official OAuth. Instagram falls back to handle scrape if Graph is denied.
    if (oauthConnect) {
      setLoading(true);
      setVerificationStatus('verifying');

      const apiBase = getOAuthApiOrigin();
      const returnUrl = encodeURIComponent(window.location.origin + '/onboarding');
      if (platform === 'instagram') {
        window.location.href = `${apiBase}/api/social/connect/instagram?return_url=${returnUrl}`;
      } else if (platform === 'tiktok') {
        window.location.href = `${apiBase}/api/social/connect/tiktok?return_url=${returnUrl}`;
      }
      return;
    }

    const usernameValidation = validateUsername(username);
    if (!usernameValidation.valid) { setError(usernameValidation.error); return; }

    // For scrapable platforms (Instagram/TikTok/YouTube), show verification UI and save
    if (SCRAPABLE_PLATFORMS.includes(platform)) {
      // Check handle uniqueness first
      try {
        const handleCheck = await apiClient.post('/api/check-social-handle', {
          handle: username.trim().toLowerCase(),
          platform,
        });
        if (handleCheck.data?.exists) {
          setError('This social handle is already registered with another account.');
          return;
        }
      } catch (err) {
        if (err.response?.status !== 404) {
          console.error('Handle check error:', err);
        }
      }

      // Show verification UI and trigger scrape
      setShowScraping(true);
      return;
    }

    setError('Join with a public Instagram, TikTok, or YouTube account.');
  };

  // Handle scrape completion - extract data and save to DB
  const handleScrapeComplete = async (scrapeData) => {
    try {
      // Extract follower count from scrape result (use 1000 as fallback for pending scrapes)
      const followerCount = scrapeData?.summary?.follower_count ||
                           scrapeData?.profile?.followers_count;
      // Instagram check is paused: the handle goes through and the team reviews it by hand.
      const manualReview = Boolean(scrapeData?.manual_review);
      if (!followerCount && !manualReview) {
        setError('We could not verify your profile stats. Please try again.');
        setShowScraping(false);
        return;
      }

      // Save to backend
      await apiClient.post('/api/user/onboarding/step1', {
        username: username.trim().toLowerCase(),
        platform,
        followers: followerCount || 0,
      });

      // Proceed to profile step 2
      setShowScraping(false);
      setProfileStep(2);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong saving your profile');
      setShowScraping(false);
    }
  };

  // Handle scrape error - block on private profiles, show error to user
  const handleScrapeError = async (err) => {
    console.error('Scrape error during onboarding:', err);
    const help = scrapeHelpFromError(err, { handle: username, platform });
    setScrapeHelp(help);
    setShowScraping(false);
    setTimeout(() => handleInputRef.current?.focus(), 50);
  };

  const compressImage = (file, maxSizeBytes = 3 * 1024 * 1024) => {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        // Scale down if too large
        const MAX_DIM = 1200;
        if (width > MAX_DIM || height > MAX_DIM) {
          const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        // Try progressively lower quality until under maxSizeBytes
        let quality = 0.85;
        const tryCompress = () => {
          canvas.toBlob((blob) => {
            if (blob.size <= maxSizeBytes || quality <= 0.3) {
              resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }));
            } else {
              quality -= 0.1;
              tryCompress();
            }
          }, 'image/jpeg', quality);
        };
        tryCompress();
      };
      img.src = url;
    });
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    // Compress before storing — keeps upload under Vercel's 4.5MB limit
    const compressed = await compressImage(file);
    setPhotoFile(compressed);
    setPhotoPreview(URL.createObjectURL(compressed));
  };

  const handleStep2 = async () => {
    setError('');
    // Photo upload is optional - profile image is scraped from social during onboarding
    if (!bio.trim()) { setError('Please write a short bio'); return; }
    if (!ageRange) { setError('Please select your audience age range'); return; }
    if (!country) { setError('Please choose your country'); return; }
    if (country === OTHER_COUNTRY && !countryOther.trim()) { setError('Please tell us which country you\'re in'); return; }
    setLoading(true);
    try {
      // Upload photo first
      if (photoFile) {
        const formData = new FormData();
        formData.append('image', photoFile);
        await apiClient.post('/profile/update-image', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }
      await apiClient.post('/api/user/onboarding/step2', {
        bio: bio.trim(),
        primary_age_range: ageRange,
        country,
        ...(country === OTHER_COUNTRY && { country_other: countryOther.trim() }),
      });
      setProfileStep(3);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleStep3 = async () => {
    setError('');
    if (niches.length === 0) { setError('Select at least one niche'); return; }
    setLoading(true);
    try {
      const res = await apiClient.post('/api/user/onboarding/step3', { niches });

      // Social verification is now done in step 1 for Instagram/TikTok
      // Just check if region blocked (for non-verifiable platforms)
      try {
        const verifyRes = await apiClient.get('/api/social/requires-verification');
        if (verifyRes.data?.blocked) {
          // Region blocked - show error and don't proceed
          setError('newcollab is not available in your region.');
          setLoading(false);
          return;
        }
      } catch (verifyErr) {
        // If verification check fails, continue without blocking
        console.log('Social verification check failed, continuing:', verifyErr);
      }

      // Profile data is saved. The monthly goal (skippable) comes next, then the skippable survey.
      setOnboardingCompleteRes(res);
      setPhase('goal');
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const afterGoal = () => {
    setError('');
    if (surveyDone) {
      goToIntro();
    } else {
      setSurveyStep(1);
      setPhase('survey');
    }
  };

  const completeOnboarding = async (res, { welcome = false } = {}) => {
    // Refresh user context so creator_id + approval_status are set before navigating
    // This prevents the incomplete-profile guard from redirecting back to /onboarding
    await refreshUser();
    sessionStorage.setItem('justCompletedOnboarding', 'true');
    // Paid UGC is the #1 onboarding intent — land them on open gigs, not gifted Matches.
    if (Array.isArray(intent) && intent.includes('paid_ugc')) {
      sessionStorage.setItem('foryouForceOpportunities', '1');
    }

    // New creators land on waitlist until admin/Pro approval
    let approvalStatus = null;
    try {
      const profile = await apiClient.get('/profile', { withCredentials: true });
      approvalStatus = profile.data?.approval_status ?? null;
    } catch (e) {
      // fall through — App.js gate still catches pending
    }

    if (needsWaitlistGate(approvalStatus)) {
      navigate(welcome ? `${WAITLIST_PATH}?welcome=1` : WAITLIST_PATH, { replace: true });
      return;
    }

    const defaultPath = '/creator/dashboard/matches';
    const baseRedirect = res?.data?.redirect || defaultPath;
    try {
      const urlObj = new URL(baseRedirect, window.location.origin);
      urlObj.pathname = '/creator/dashboard/matches';
      urlObj.searchParams.set('onboarding', 'complete');
      navigate(urlObj.pathname + urlObj.search + urlObj.hash, { replace: true });
    } catch (e) {
      navigate('/creator/dashboard/matches?onboarding=complete', { replace: true });
    }
  };

  const handleSocialVerificationSuccess = async () => {
    // Social verification passed, complete onboarding
    await completeOnboarding(null);
  };

  const handleSocialVerificationSkip = async () => {
    // Grandfathered user skipping - complete onboarding
    await completeOnboarding(null);
  };

  // Show loading while checking region
  if (isCheckingRegion) {
    return (
      <PageWrapper>
        <TopBar>
          <Logo href="#">
            <LogoImg src="/newcollab-logo-dark.png" alt="newcollab" />
          </Logo>
        </TopBar>
        <LoadingWrapper>
          <LoadingSpinner />
          <LoadingText>Checking eligibility...</LoadingText>
        </LoadingWrapper>
      </PageWrapper>
    );
  }

  // Show region blocked screen
  if (regionBlocked) {
    return (
      <>
        <Helmet>
          <title>Not Available in Your Region | NewCollab</title>
        </Helmet>
        <PageWrapper>
          <TopBar>
            <Logo href="#">
              <LogoImg src="/newcollab-logo-dark.png" alt="newcollab" />
            </Logo>
          </TopBar>
          <RegionBlockedCard>
            <RegionIcon>🌍</RegionIcon>
            <RegionTitle>newcollab isn't available in your region yet</RegionTitle>
            <RegionMessage>
              We're currently focused on serving creators in the US, UK, Canada, Australia, New Zealand, and Europe.
              Follow us on TikTok to be the first to know when we expand to your region!
            </RegionMessage>
            <TikTokFollowBtn
              href="https://www.tiktok.com/@newcollabco"
              target="_blank"
              rel="noopener noreferrer"
            >
              <FaTiktok /> Follow @newcollabco on TikTok
            </TikTokFollowBtn>
            <RegionNote>
              If you believe this is an error, try connecting from a different network
              or contact us at team@newcollab.co
            </RegionNote>
            <RegionBackLink href="/">← Back to Home</RegionBackLink>
          </RegionBlockedCard>
        </PageWrapper>
      </>
    );
  }

  return (
    <>
      <Helmet>
        <title>Complete Your Profile | NewCollab</title>
        <meta name="description" content="Tell us about yourself so we can match you with the right brands." />
      </Helmet>

      <PageWrapper>
        <TopBar>
          <Logo href="#">
            <LogoImg src="/newcollab-logo-dark.png" alt="newcollab" />
          </Logo>
        </TopBar>

        {phase === 'goal' && (
          <Card>
            <ProgressWrap>
              <ProgressTop>
                <span>Your goal</span>
                <ProgressPct>Optional</ProgressPct>
              </ProgressTop>
              <ProgressTrack>
                <ProgressFill $pct={95} />
              </ProgressTrack>
            </ProgressWrap>
            <Headline>How much do you want to make from brands each month?</Headline>
            <Subline>Paid videos and free products both count. Polly plans how many brands to pitch to get you there.</Subline>
            <GoalSetup
              variant="onboarding"
              saveLabel="Set my goal →"
              onSaved={afterGoal}
              onSkip={afterGoal}
              onUnavailable={afterGoal}
            />
          </Card>
        )}

        {phase === 'survey' && surveyStep === 1 && (
          <Card>
            <OnboardingSurveyStep1
              segment={segment}
              setSegment={(v) => { setSegment(v); setError(''); }}
              error={error}
              loading={loading}
              onBack={() => { setError(''); setPhase('goal'); }}
              onContinue={handleSurveyStep1}
              onSkip={() => skipSurvey(1)}
            />
          </Card>
        )}

        {phase === 'survey' && surveyStep === 2 && (
          <Card>
            <OnboardingSurveyStep2
              intent={intent}
              toggleIntent={toggleIntent}
              intentOther={intentOther}
              setIntentOther={setIntentOther}
              error={error}
              loading={loading}
              onBack={() => setSurveyStep(1)}
              onContinue={handleSurveyStep2}
              onSkip={() => skipSurvey(2)}
            />
          </Card>
        )}

        {phase === 'survey' && surveyStep === 3 && (
          <Card>
            <OnboardingSurveyStep3
              pain={pain}
              togglePain={togglePain}
              painOther={painOther}
              setPainOther={setPainOther}
              error={error}
              loading={loading}
              onBack={() => setSurveyStep(2)}
              onContinue={handleSurveyStep3}
              onSkip={() => skipSurvey(3)}
            />
          </Card>
        )}

        {phase === 'intro' && (
          <Card>
            <ProgressWrap>
              <ProgressTop>
                <span>Last step</span>
                <ProgressPct>Required</ProgressPct>
              </ProgressTop>
              <ProgressTrack>
                <ProgressFill $pct={98} />
              </ProgressTrack>
            </ProgressWrap>
            <Headline>Record your 30-second intro</Headline>
            <Subline>Brands watch this first, and our team uses it to review your profile. Three short takes, we write what to say.</Subline>
            <IntroTakes>
              <li><b>1</b><span><strong>Say hi</strong> Face to camera, 10 seconds.</span></li>
              <li><b>2</b><span><strong>Show a product</strong> Hold one you own close to the camera.</span></li>
              <li><b>3</b><span><strong>Your offer</strong> What brands can book you for.</span></li>
            </IntroTakes>
            {error ? <ErrorMsg>{error}</ErrorMsg> : null}
            <BtnRow>
              <ContinueBtn type="button" disabled={loading} onClick={() => setIntroOpen(true)}>
                Start recording
              </ContinueBtn>
            </BtnRow>
            {introOpen ? (
              <IntroRecorder
                onClose={() => setIntroOpen(false)}
                onSaved={() => { setIntroOpen(false); finishOnboarding(); }}
              />
            ) : null}
          </Card>
        )}

        {phase === 'celebration' && (
          <Card>
            <OnboardingCelebration
              firstName={firstName}
              loading={loading}
              onContinue={() => completeOnboarding(onboardingCompleteRes)}
            />
          </Card>
        )}

        {phase === 'profile' && profileStep === 1 && (
          <Card>
            <ProgressWrap>
              <ProgressTop>
                <span>Step 1 of 3</span>
                <ProgressPct>33%</ProgressPct>
              </ProgressTop>
              <ProgressTrack>
                <ProgressFill $pct={33} />
              </ProgressTrack>
            </ProgressWrap>

            {/* Show scraping loader when analyzing profile */}
            {showScraping ? (
              <>
                <Headline>Analyzing your profile...</Headline>
                <ProfileScrapingLoader
                  handle={username}
                  platform={platform}
                  onComplete={handleScrapeComplete}
                  onError={handleScrapeError}
                  endpoint="/api/user/onboarding/scrape"
                />
              </>
            ) : (
              <>
                <Headline>Quick, where do you create?</Headline>
                <Subline>Instagram, TikTok, or YouTube. We'll verify your public profile so brands get real creators.</Subline>

                <FormGroup>
                  <FormLabel>Main platform</FormLabel>
                  <PlatformGrid>
                    {PLATFORMS.map(p => (
                      <PlatformChip
                        key={p.id}
                        $selected={platform === p.id}
                        onClick={() => {
                          setPlatform(p.id);
                          setVerificationStatus(null);
                          setVerificationError(null);
                          setScrapeHelp(null);
                          setIgHandleFallback(false);
                          setError('');
                        }}
                      >
                        <PlatformIcon>
                          {p.icon}
                        </PlatformIcon>
                        <PlatformName>{p.name}</PlatformName>
                      </PlatformChip>
                    ))}
                  </PlatformGrid>

                  {/* For scrapable platforms, show username only - stats will be scraped */}
                  {platform && SCRAPABLE_PLATFORMS.includes(platform) && !oauthConnect && (
                    <div style={{ marginTop: '16px' }}>
                      <FormLabel>Your creator handle</FormLabel>
                      <InputWrap>
                        <InputPre>@</InputPre>
                        <FormInput
                          $hasPrefix
                          $invalid={!!scrapeHelp && scrapeHelp.tone !== 'wait'}
                          ref={handleInputRef}
                          type="text"
                          placeholder="yourcreatorname"
                          value={username}
                          onChange={(e) => { setUsername(sanitizeUsername(e.target.value, platform)); setError(''); setScrapeHelp(null); }}
                          disabled={loading}
                          maxLength={30}
                          aria-invalid={!!scrapeHelp}
                        />
                      </InputWrap>
                      <VerificationNote style={{ marginTop: '12px' }}>
                        {igHandleFallback
                          ? "Enter your Instagram @username and we'll load your public profile."
                          : "We'll verify your profile and fetch your stats automatically"}
                      </VerificationNote>
                      <RequirementsHint>
                        <strong>What brands need</strong>
                        {platform === 'youtube'
                          ? 'Public channel · 12+ videos · Posted in the last 30 days'
                          : platform === 'tiktok'
                            ? 'Public account · 12+ videos · Posted in the last 30 days'
                            : 'Public account · 12+ posts · Posted in the last 30 days'}
                      </RequirementsHint>
                    </div>
                  )}

                  {/* For Instagram/TikTok OAuth flow (if VERIFIABLE_PLATFORMS is enabled), show OAuth connect info */}
                  {platform && oauthConnect && (
                    <>
                      <VerificationNote>
                        {verificationStatus === 'verifying' ? (
                          <>⏳ Connecting to {platform === 'instagram' ? 'Instagram' : 'TikTok'}...</>
                        ) : verificationStatus === 'verified' ? (
                          <>✓ Verified: {verifiedProfile?.follower_count?.toLocaleString()} followers</>
                        ) : verificationStatus === 'taken' && takenInfo ? (
                          <span style={{ display: 'grid', gap: 10 }}>
                            <span>
                              <b>{takenInfo.message || `@${takenInfo.handle} is already linked to another Newcollab account.`}</b>
                              {takenInfo.hint ? <> It was created with <b>{takenInfo.hint}</b>.</> : null}
                              {' '}Log in to that account to pick up where you left off, or connect a different account.
                            </span>
                            <span style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                              <button
                                type="button"
                                onClick={async () => {
                                  try { await apiClient.post('/logout', {}, { withCredentials: true }); } catch (_) { /* still go */ }
                                  window.location.href = '/login';
                                }}
                                style={{ minHeight: 40, padding: '8px 14px', borderRadius: 10, border: 0, background: '#12141a', color: '#fff', font: 'inherit', fontWeight: 700, cursor: 'pointer' }}
                              >
                                Log in to that account
                              </button>
                              <button
                                type="button"
                                onClick={() => { setTakenInfo(null); setVerificationStatus(null); setError(''); }}
                                style={{ minHeight: 40, padding: '8px 14px', borderRadius: 10, border: '1px solid #e4e2dc', background: '#fff', color: '#12141a', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}
                              >
                                Use a different account
                              </button>
                            </span>
                          </span>
                        ) : verificationStatus === 'failed' ? (
                          <>❌ Verification failed. Please try again.</>
                        ) : (
                          <>Connect {platform === 'instagram' ? 'Instagram' : 'TikTok'} to pull your official stats and posts. We never ask for your password.</>
                        )}
                      </VerificationNote>
                      {platform === 'instagram' && verificationStatus !== 'verifying' && verificationStatus !== 'verified' && (
                        <VerificationNote style={{ marginTop: '8px' }}>
                          Personal account?{' '}
                          <button
                            type="button"
                            onClick={() => { setIgHandleFallback(true); setVerificationStatus(null); setError(''); }}
                            style={{ background: 'none', border: 0, padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
                          >
                            Enter your @username instead
                          </button>
                        </VerificationNote>
                      )}
                      {verificationStatus !== 'verified' && (
                        <RequirementsHint>
                          <strong>What brands need</strong>
                          {platform === 'instagram'
                            ? 'Public account · 12+ posts · Posted in the last 30 days'
                            : 'Public account · 12+ videos · Posted in the last 30 days'}
                        </RequirementsHint>
                      )}
                    </>
                  )}
                </FormGroup>

                {error && <ErrorMsg>{error}</ErrorMsg>}
                {scrapeHelp && (
                  <ScrapeHelpCard role="alert" $tone={scrapeHelp.tone || 'error'}>
                    <ScrapeHelpTitle>{scrapeHelp.title}</ScrapeHelpTitle>
                    {scrapeHelp.message && (
                      <ScrapeHelpMessage>{scrapeHelp.message}</ScrapeHelpMessage>
                    )}
                    <ScrapeHelpList>
                      {(scrapeHelp.tips || []).map((tip) => (
                        <ScrapeHelpItem key={tip}>{tip}</ScrapeHelpItem>
                      ))}
                    </ScrapeHelpList>
                    {scrapeHelp.profileUrl && (
                      <ScrapeHelpLink
                        href={scrapeHelp.profileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {scrapeHelp.profileLabel || 'Open profile'} ↗
                      </ScrapeHelpLink>
                    )}
                  </ScrapeHelpCard>
                )}

                <BtnRow>
                  <ContinueBtn
                    onClick={handleStep1}
                    disabled={
                      loading ||
                      !platform ||
                      (oauthConnect ? false : !username.trim())
                    }
                  >
                    {loading ? (
                      verificationStatus === 'verifying' ? 'Connecting...' : 'Saving...'
                    ) : oauthConnect ? (
                      `Connect ${platform === 'instagram' ? 'Instagram' : 'TikTok'} →`
                    ) : (
                      'Continue →'
                    )}
                  </ContinueBtn>
                </BtnRow>
              </>
            )}
          </Card>
        )}

        {phase === 'profile' && profileStep === 2 && (
          <Card>
            <ProgressWrap>
              <ProgressTop>
                <span>Step 2 of 3</span>
                <ProgressPct>66%</ProgressPct>
              </ProgressTop>
              <ProgressTrack>
                <ProgressFill $pct={66} />
              </ProgressTrack>
            </ProgressWrap>

            <Headline>Tell brands about yourself</Headline>
            <Subline>Complete your profile so brands know who they're working with.</Subline>

            <FormGroup>
              <FormLabel htmlFor="onboarding-country">Where are you based?</FormLabel>
              <CountryCombobox
                id="onboarding-country"
                value={country}
                onChange={(code) => { setCountry(code); setError(''); }}
                otherName={countryOther}
                onOtherNameChange={(v) => { setCountryOther(v); setError(''); }}
                otherMessage="Thanks for telling us. We don't have brands shipping there yet, so your profile goes on our waitlist and we'll email you as soon as brands open up in your country."
              />
            </FormGroup>

            <FormGroup>
              <FormLabel>Your bio</FormLabel>
              <Textarea
                placeholder="e.g. Beauty & skincare creator based in NYC. I help brands connect with women 25–34 who care about clean ingredients."
                value={bio}
                onChange={(e) => setBio(e.target.value.slice(0, 200))}
                disabled={loading}
              />
              <CharCount>{bio.length}/200</CharCount>
            </FormGroup>

            <FormGroup>
              <FormLabel>Audience age range</FormLabel>
              <AgeGrid>
                {AGE_RANGES.map(a => (
                  <AgeChip
                    key={a.id}
                    $selected={ageRange === a.id}
                    onClick={() => setAgeRange(prev => prev === a.id ? '' : a.id)}
                  >
                    {a.label}
                  </AgeChip>
                ))}
              </AgeGrid>
            </FormGroup>

            {error && <ErrorMsg>{error}</ErrorMsg>}

            <BtnRow>
              <BackBtn onClick={() => setProfileStep(1)} disabled={loading}>← Back</BackBtn>
              <ContinueBtn onClick={handleStep2} disabled={loading || !bio.trim() || !ageRange || !country || (country === OTHER_COUNTRY && !countryOther.trim())}>
                {loading ? 'Saving...' : 'Continue →'}
              </ContinueBtn>
            </BtnRow>
          </Card>
        )}

        {phase === 'profile' && profileStep === 3 && (
          <Card>
            <ProgressWrap>
              <ProgressTop>
                <span>Step 3 of 3</span>
                <ProgressPct>Almost done</ProgressPct>
              </ProgressTop>
              <ProgressTrack>
                <ProgressFill $pct={90} />
              </ProgressTrack>
            </ProgressWrap>

            <Headline>What kind of content do you make?</Headline>
            <Subline>Pick up to 3 niches and we'll show you brands actively looking for your type of content.</Subline>

            <Teaser>
              Creators who select a niche see <strong>3× more relevant brands</strong> in their feed — and get replies faster.
            </Teaser>

            <NicheGrid>
              {NICHES.map(n => (
                <NicheChip
                  key={n.id}
                  $selected={niches.includes(n.id)}
                  $disabled={!niches.includes(n.id) && niches.length >= MAX_NICHES}
                  onClick={() => toggleNiche(n.id)}
                >
                  {n.label}
                </NicheChip>
              ))}
            </NicheGrid>
            <NicheCount>{niches.length}/{MAX_NICHES} niches selected</NicheCount>

            {error && <ErrorMsg>{error}</ErrorMsg>}

            <BtnRow>
              <BackBtn onClick={() => setProfileStep(2)} disabled={loading}>← Back</BackBtn>
              <ContinueBtn onClick={handleStep3} disabled={loading || niches.length === 0}>
                {loading ? 'Finishing...' : 'Show my brand matches →'}
              </ContinueBtn>
            </BtnRow>
          </Card>
        )}

        {/* Social verification is now integrated into step 1 for Instagram/TikTok */}
      </PageWrapper>
    </>
  );
}
