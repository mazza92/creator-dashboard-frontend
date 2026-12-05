import React, { useState, useContext, useEffect, useCallback } from 'react';
import { Form, Input, message } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { UserContext, persistLoggedInUser } from '../contexts/UserContext';
import { creatorPostAuthPath, homeForLanding, WAITLIST_PATH } from '../utils/creatorApproval';
import styled, { keyframes } from 'styled-components';
import { motion } from 'framer-motion';
import { auth, firebaseConfigured } from './firebase';
import {
  inAppBrowserName,
  inAppGoogleMessage,
  openInSystemBrowserUrl,
  googleSignInErrorMessage,
  startGoogleSignIn,
  consumeGoogleRedirectResult,
  googleRedirectPending,
  isIgnorableGoogleCancel,
  isRegionBlockedError,
  reportGoogleStep,
} from '../utils/googleSignIn';
import { apiClient } from '../config/api';
import { FaTiktok } from 'react-icons/fa6';
import { safeInternalPath } from '../utils/upgradeDeeplink';
import { getLastLoginMethod, setLastLoginMethod } from '../utils/lastLoginMethod';

// V5 design tokens — kept consistent with About / Landing pages
const colors = {
  rose: '#E11D48',
  roseLight: '#FFF1F3',
  black: '#0F0F0F',
  black2: '#1a1a1a',
  violet: '#7C3AED',
  violetLight: '#F5F3FF',
  bg: '#FAFAF9',
  surface: '#FFFFFF',
  border: '#EBEBEB',
  text: '#0F0F0F',
  text2: '#4A4A4A',
  text3: '#8A8A8A',
};

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
`;

// ── Full-page wrapper ──────────────────────────────────────
const Container = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background:
    radial-gradient(ellipse at 5% 0%, rgba(225, 29, 72, 0.08) 0%, transparent 55%),
    radial-gradient(ellipse at 95% 100%, rgba(124, 58, 237, 0.07) 0%, transparent 50%),
    ${colors.bg};
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  padding: 24px;
  position: relative;
  box-sizing: border-box;
  width: 100%;
  overflow-x: hidden;

  @media (max-width: 480px) {
    padding: 16px;
    align-items: flex-start;
    padding-top: 40px;
  }
`;

const LoginCard = styled.div`
  background: ${colors.surface};
  border: 1px solid ${colors.border};
  border-radius: 20px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04), 0 8px 32px rgba(0, 0, 0, 0.08);
  padding: 40px;
  width: 100%;
  max-width: 420px;
  z-index: 2;
  box-sizing: border-box;

  @media (max-width: 768px) {
    padding: 28px 24px;
    max-width: 100%;
    border-radius: 16px;
  }

  @media (max-width: 480px) {
    padding: 24px 20px;
    border-radius: 16px;
  }
`;

const Brand = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 24px;
`;

const BrandLogo = styled.img`
  height: 28px;
  width: auto;
  display: block;
  /* Prevent CLS by reserving space */
  aspect-ratio: auto 140 / 28;
`;

const Eyebrow = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: ${colors.rose};
  margin-bottom: 8px;

  &::before {
    content: '';
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: ${colors.rose};
  }
`;

const TitleH1 = styled.h1`
  font-size: 28px;
  font-weight: 900;
  color: ${colors.text};
  letter-spacing: -0.8px;
  line-height: 1.1;
  margin: 0 0 8px 0;
  word-wrap: break-word;

  @media (max-width: 480px) {
    font-size: 24px;
  }
`;

const Subtitle = styled.p`
  font-size: 14px;
  color: ${colors.text2};
  line-height: 1.5;
  margin: 0 0 28px 0;
  word-wrap: break-word;

  @media (max-width: 480px) {
    font-size: 13px;
    margin: 0 0 24px 0;
  }
`;

const HeaderBlock = styled.div`
  text-align: center;
`;

// ── Form ───────────────────────────────────────────────────
const StyledInput = styled(Input)`
  border-radius: 12px;
  padding: 12px 16px;
  border: 1.5px solid ${colors.border};
  font-size: 15px;
  font-family: inherit;
  background: #fff;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${colors.text3};
  }

  &:focus,
  &.ant-input-focused,
  &:focus-within {
    border-color: ${colors.black};
    box-shadow: 0 0 0 3px rgba(15, 15, 15, 0.08);
  }

  .ant-input-prefix {
    color: ${colors.text3};
    margin-right: 10px;
  }

  .ant-input {
    font-family: inherit;
    font-size: 15px;
  }
`;

const StyledPasswordInput = styled(Input.Password)`
  border-radius: 12px;
  padding: 12px 16px;
  border: 1.5px solid ${colors.border};
  font-size: 15px;
  font-family: inherit;
  background: #fff;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${colors.text3};
  }

  &:focus,
  &.ant-input-affix-wrapper-focused,
  &:focus-within {
    border-color: ${colors.black};
    box-shadow: 0 0 0 3px rgba(15, 15, 15, 0.08);
  }

  .ant-input-prefix {
    color: ${colors.text3};
    margin-right: 10px;
  }

  .ant-input {
    font-family: inherit;
    font-size: 15px;
  }
`;

const StyledLabel = styled.label`
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: ${colors.text};
  margin-bottom: 6px;
`;

const PrimaryButton = styled.button`
  width: 100%;
  padding: 13px 22px;
  background: ${colors.black};
  color: #fff;
  border: none;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 700;
  font-family: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    background: ${colors.black2};
  }

  &:disabled {
    background: ${colors.text3};
    cursor: not-allowed;
    opacity: 0.7;
  }
`;

const GoogleButton = styled.button`
  position: relative;
  width: 100%;
  padding: 12px 22px;
  background: ${(p) => (p.$highlight ? '#eef6f3' : '#fff')};
  color: ${colors.text};
  border: 1.5px solid ${(p) => (p.$highlight ? '#0d7a5f' : colors.border)};
  border-radius: 12px;
  font-size: 14.5px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    border-color: ${colors.text3};
    background: ${colors.bg};
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  svg {
    width: 18px;
    height: 18px;
  }
`;

// "Last used" pill on the sign-in method this browser used last time.
const LastUsedBadge = styled.span`
  position: absolute;
  top: -9px;
  right: 12px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #0d7a5f;
  color: #fff;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1.5;
  pointer-events: none;
`;

const BadgeAnchor = styled.div`
  position: relative;
`;

const Divider = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 20px 0;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: ${colors.text3};

  &::before,
  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: ${colors.border};
  }
`;

const LinkText = styled(Link)`
  color: ${colors.text};
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
  text-decoration-color: ${colors.border};
  transition: all 0.15s;

  &:hover {
    color: ${colors.rose};
    text-decoration-color: ${colors.rose};
  }
`;

const ErrorBanner = styled.div`
  background: ${colors.roseLight};
  color: #9F1239;
  padding: 12px 14px;
  border-radius: 10px;
  font-size: 13.5px;
  line-height: 1.5;
  margin-bottom: 20px;
  border: 1px solid #FECDD3;
  animation: ${fadeIn} 0.25s ease;
`;

const SuccessBanner = styled.div`
  background: #ECFDF5;
  color: #065F46;
  padding: 12px 14px;
  border-radius: 10px;
  font-size: 13.5px;
  line-height: 1.5;
  margin-bottom: 20px;
  border: 1px solid #A7F3D0;
  animation: ${fadeIn} 0.25s ease;
`;

const FirebaseWarning = styled.div`
  margin: 14px 0 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: #FFF7ED;
  border: 1px solid #FED7AA;
  color: #9A3412;
  font-size: 12.5px;
  line-height: 1.5;
`;

const FootRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 20px;
  font-size: 13.5px;
  color: ${colors.text2};

  @media (max-width: 480px) {
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    font-size: 13px;
  }
`;

const TextBtn = styled.button`
  background: none;
  border: none;
  padding: 0;
  font-size: inherit;
  font-family: inherit;
  font-weight: 600;
  color: ${colors.text};
  text-decoration: underline;
  text-underline-offset: 2px;
  text-decoration-color: ${colors.border};
  cursor: pointer;
  transition: all 0.15s;

  &:hover {
    color: ${colors.rose};
    text-decoration-color: ${colors.rose};
  }
`;

const BackHomeRow = styled.div`
  text-align: center;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid ${colors.border};
  font-size: 13px;
  color: ${colors.text3};
`;

// ── Google G logo (multi-color, official-looking) ──────────
const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18A10.99 10.99 0 0 0 1 12c0 1.78.43 3.46 1.18 4.94l3.66-2.84z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.07.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
    />
  </svg>
);

// ── Region blocked UI ──────────────────────────────────────
const RegionBlockedCard = styled.div`
  background: ${colors.surface};
  border: 1px solid ${colors.border};
  border-radius: 22px;
  padding: 48px 36px;
  width: 100%;
  max-width: 420px;
  margin: 0 auto;
  box-shadow: 0 1px 3px rgba(0,0,0,.04), 0 8px 32px rgba(0,0,0,.07);
  text-align: center;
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
    background: ${colors.black2};
    transform: translateY(-1px);
  }

  svg {
    font-size: 18px;
  }
`;

const RegionNote = styled.div`
  font-size: 13px;
  color: ${colors.text3};
  padding: 16px;
  background: ${colors.bg};
  border-radius: 12px;
  margin-bottom: 20px;
  line-height: 1.5;
`;

const RegionBackLink = styled(Link)`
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
    background: ${colors.bg};
    border-color: #ccc;
    color: ${colors.text2};
  }
`;

// ═══════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════
function Login({ onSuccess, showSignupLink, onSignupClick, isModal = false }) {
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [regionBlocked, setRegionBlocked] = useState(false);
  // Google sign-ups have no password; the API says so with code google_account and we point them at Google.
  const [googleHint, setGoogleHint] = useState(false);
  const [lastMethod] = useState(getLastLoginMethod);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setUser } = useContext(UserContext);
  const [form] = Form.useForm();

  const googleLoginEnabled = Boolean(firebaseConfigured && auth);
  const accountDeleted = searchParams.get('deleted') === '1';

  const postLoginPath = (data) => {
    if (data?.user_role === 'creator') {
      if (data?.email_verified === false) return '/verify-code';
      const gated = creatorPostAuthPath(data);
      if (gated === '/onboarding' || gated === WAITLIST_PATH) {
        return gated;
      }
      return homeForLanding(
        safeInternalPath(searchParams.get('redirect')) ||
        safeInternalPath(data?.redirect_url) ||
        gated
      );
    }
    return (
      safeInternalPath(searchParams.get('redirect')) ||
      safeInternalPath(data?.redirect_url) ||
      '/brand/workspace'
    );
  };

  const handleLogin = async (values) => {
    const { email, password } = values;
    setLoading(true);
    setError('');
    setGoogleHint(false);

    try {
      console.log('🟢 Attempting login for:', email);
      const response = await apiClient.post('/login', { email, password });
      const data = response.data;

      console.log('🟢 Login Response:', data);

      if (
        data.message &&
        (data.message.includes('Login successful') || data.profile_incomplete)
      ) {
        setLastLoginMethod('email');
        persistLoggedInUser(setUser, data);

        if (data.profile_incomplete) {
          console.log('🔄 User has incomplete profile, redirecting to onboarding');
          message.info("Welcome back! Let's complete your profile setup.");
        }

        if (onSuccess) {
          onSuccess();
          return;
        }

        const redirectUrl = postLoginPath(data);
        console.log('✅ Login successful, redirecting to:', redirectUrl);
        navigate(redirectUrl);
      } else {
        console.warn('🚖 Unexpected login response:', data);
        setError('Login failed. Please try again.');
      }
    } catch (err) {
      console.error('❌ Login error:', {
        message: err.message,
        status: err.response?.status,
        data: err.response?.data,
      });
      const errorMessage = err.response?.data?.error || 'An error occurred. Please try again.';
      if (
        err.response?.status === 403 &&
        (errorMessage.toLowerCase().includes('region') || errorMessage.toLowerCase().includes('restricted'))
      ) {
        setRegionBlocked(true);
      } else {
        setGoogleHint(err.response?.data?.code === 'google_account');
        setError(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const applyGoogleError = useCallback((err) => {
    reportGoogleStep('error', err);
    if (isIgnorableGoogleCancel(err)) return;
    const errorMessage = googleSignInErrorMessage(err);
    if (
      err.response?.status === 404 &&
      errorMessage.includes('Please register first')
    ) {
      message.info('No account available. Redirecting to registration.');
      navigate('/register/creator', {
        state: { email: err.response?.data?.email || '' },
      });
    } else if (isRegionBlockedError(err, errorMessage)) {
      setRegionBlocked(true);
    } else {
      message.error(errorMessage);
    }
    setError(errorMessage);
  }, [navigate]);

  const finishGoogleUser = useCallback(async (user) => {
    const idToken = await user.getIdToken();
    const response = await apiClient.post('/google-signup', {
      idToken,
      email: user.email,
      name: user.displayName,
    });
    const data = response.data;
    setLastLoginMethod('google');
    persistLoggedInUser(setUser, data);
    if (onSuccess) {
      onSuccess();
      return;
    }
    navigate(postLoginPath(data), { replace: true });
  }, [navigate, onSuccess, setUser, searchParams]);

  useEffect(() => {
    if (!googleLoginEnabled) return undefined;
    let cancelled = false;
    (async () => {
      if (googleRedirectPending()) setGoogleLoading(true);
      try {
        const user = await consumeGoogleRedirectResult(auth, () => cancelled);
        if (cancelled || !user) return;
        setGoogleLoading(true);
        await finishGoogleUser(user);
      } catch (err) {
        if (!cancelled) applyGoogleError(err);
      } finally {
        if (!cancelled) setGoogleLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [googleLoginEnabled, finishGoogleUser, applyGoogleError]);

  const handleGoogleSignIn = async () => {
    if (!googleLoginEnabled) {
      message.error('Google Sign-In is unavailable (missing Firebase configuration).');
      return;
    }
    const inApp = inAppBrowserName();
    if (inApp) {
      const chromeUrl = openInSystemBrowserUrl();
      if (chromeUrl) window.location.href = chromeUrl;
      setError(inAppGoogleMessage(inApp).replace('sign up with your email below', 'sign in with your email'));
      return;
    }
    setGoogleLoading(true);
    setError('');
    let redirected = false;
    try {
      const result = await startGoogleSignIn(auth);
      redirected = result.redirected;
      if (redirected || !result.user) return;
      await finishGoogleUser(result.user);
    } catch (err) {
      applyGoogleError(err);
    } finally {
      if (!redirected) setGoogleLoading(false);
    }
  };

  // Shared inner form markup used by both modal and full-page versions
  const renderFormBody = () => (
    <>
      {accountDeleted && (
        <SuccessBanner>
          Your account and personal data have been permanently deleted.
        </SuccessBanner>
      )}
      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Form
        form={form}
        name="login_form"
        onFinish={handleLogin}
        layout="vertical"
        requiredMark={false}
      >
        <Form.Item
          name="email"
          label={<StyledLabel htmlFor="login-email">Email</StyledLabel>}
          rules={[
            { required: true, message: 'Please enter your email' },
            { type: 'email', message: 'Please enter a valid email' },
          ]}
          style={{ marginBottom: 16 }}
        >
          <StyledInput
            id="login-email"
            prefix={<UserOutlined />}
            placeholder="you@email.com"
            autoComplete="email"
            aria-label="Email"
          />
        </Form.Item>

        <Form.Item
          name="password"
          label={<StyledLabel htmlFor="login-password">Password</StyledLabel>}
          rules={[{ required: true, message: 'Please enter your password' }]}
          style={{ marginBottom: 20 }}
        >
          <StyledPasswordInput
            id="login-password"
            prefix={<LockOutlined />}
            placeholder="Enter your password"
            autoComplete="current-password"
            aria-label="Password"
          />
        </Form.Item>

        <Form.Item style={{ marginBottom: 0 }}>
          <BadgeAnchor>
            <PrimaryButton
              type="submit"
              disabled={loading || googleLoading}
              aria-label="Sign in"
            >
              {loading ? 'Signing in…' : 'Sign in →'}
            </PrimaryButton>
            {lastMethod === 'email' && !googleHint && <LastUsedBadge>Last used</LastUsedBadge>}
          </BadgeAnchor>
        </Form.Item>
      </Form>

      <Divider>or</Divider>

      <GoogleButton
        type="button"
        onClick={handleGoogleSignIn}
        disabled={loading || googleLoading || !googleLoginEnabled}
        aria-label="Sign in with Google"
        $highlight={googleHint}
      >
        <GoogleIcon />
        {googleLoading ? 'Processing…' : 'Continue with Google'}
        {(googleHint || lastMethod === 'google') && (
          <LastUsedBadge>{googleHint ? 'Use this' : 'Last used'}</LastUsedBadge>
        )}
      </GoogleButton>

      {!googleLoginEnabled && (
        <FirebaseWarning>
          Google Sign-In is disabled because Firebase env vars are missing.
        </FirebaseWarning>
      )}
    </>
  );

  // ── Region blocked screen ────────────────────────────────
  if (regionBlocked) {
    return (
      <Container>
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
          <RegionBackLink to="/">← Back to Home</RegionBackLink>
        </RegionBlockedCard>
      </Container>
    );
  }

  // ── Modal version (used in marketplace flow) ─────────────
  if (isModal) {
    return (
      <div style={{ width: '100%', fontFamily: "'Inter', -apple-system, sans-serif" }}>
        <HeaderBlock style={{ marginBottom: 24 }}>
          <TitleH1 style={{ fontSize: 24 }}>Welcome back</TitleH1>
          <Subtitle style={{ marginBottom: 0 }}>
            Log in to continue with your PR package proposal.
          </Subtitle>
        </HeaderBlock>

        {renderFormBody()}

        {showSignupLink && (
          <FootRow style={{ justifyContent: 'center' }}>
            <span>
              Don&apos;t have an account?{' '}
              {onSignupClick ? (
                <TextBtn type="button" onClick={onSignupClick}>
                  Sign up
                </TextBtn>
              ) : (
                <LinkText to="/register/creator">Sign up</LinkText>
              )}
            </span>
          </FootRow>
        )}

        <FootRow style={{ justifyContent: 'center', marginTop: 12 }}>
          <TextBtn type="button" onClick={() => navigate('/forgot-password')}>
            Forgot password?
          </TextBtn>
        </FootRow>
      </div>
    );
  }

  // ── Full-page version (/login route) ─────────────────────
  return (
    <Container>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
      >
        <LoginCard>
          <Brand>
            <Link to="/" aria-label="newcollab home">
              <BrandLogo
                src="/newcollab-logo-dark.png"
                alt="newcollab"
                width="112"
                height="28"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </Link>
          </Brand>

          <HeaderBlock>
            <Eyebrow>Sign in</Eyebrow>
            <TitleH1>Welcome back.</TitleH1>
            <Subtitle>
              Log in to keep pitching brands and tracking your PR pipeline.
            </Subtitle>
          </HeaderBlock>

          {renderFormBody()}

          <FootRow>
            <TextBtn type="button" onClick={() => navigate('/forgot-password')}>
              Forgot password?
            </TextBtn>
            <span>
              New here?{' '}
              <LinkText to="/register/creator">Create account</LinkText>
            </span>
          </FootRow>

          <BackHomeRow>
            <LinkText to="/">← Back to home</LinkText>
          </BackHomeRow>
        </LoginCard>
      </motion.div>
    </Container>
  );
}

export default Login;
