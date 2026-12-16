'use client';

import React, { useState, useEffect } from 'react';
import { Button } from 'antd';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MenuOutlined, CloseOutlined, ArrowUpOutlined } from '@ant-design/icons';
import styled, { createGlobalStyle } from 'styled-components';
import { FaLinkedin, FaInstagram } from 'react-icons/fa';
import { FaTiktok, FaXTwitter } from 'react-icons/fa6';
import AuthNavButtons from '../../components/AuthNavButtons';
import { openCookieSettings } from '../../lib/cookieConsent';
import { tokens } from '../../theme/tokens';
import { FEATURES, FOOTER_COLUMNS } from '../features/_data';

const GlobalStyle = createGlobalStyle`
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  *:not([data-kit-root], [data-kit-root] *) {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
      'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue',
      sans-serif !important;
    font-weight: 400;
  }

  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    min-height: 100vh;
    background: transparent !important;
    overflow-x: hidden;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
      'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue',
      sans-serif !important;
    font-weight: 400;
    line-height: 1.6;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
`;

// V5 Palette
const primaryRose = tokens.primary;
const accentViolet = tokens.accent;
const offWhite = tokens.bg;
const darkCharcoal = tokens.textPrimary;

const LayoutWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: 100vh;
  background-color: ${offWhite};
  width: 100%;
  margin: 0;
  padding: 0;
  position: relative;
  overflow-x: hidden;
  scroll-behavior: smooth;

  &::before, &::after {
    content: '';
    position: fixed;
    border-radius: 50%;
    filter: blur(140px);
    z-index: -1;
    opacity: 0.08;
    pointer-events: none;
  }
  &::before {
    width: 500px;
    height: 500px;
    background: ${primaryRose};
    top: 5%;
    left: -200px;
  }
  &::after {
    width: 400px;
    height: 400px;
    background: ${accentViolet};
    bottom: 20%;
    right: -150px;
  }
`;

const HeaderWrapper = styled.header`
  background: transparent !important;
  padding: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  position: ${props => props.$isMobile ? 'fixed' : 'absolute'};
  top: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  height: 140px;
  width: 100%;

  /* Phones: one compact app-style bar (60px), always solid with a hairline edge, even 16px gutters. */
  @media (max-width: 768px) {
    height: 60px;
    padding: 0 8px 0 16px;
    -webkit-backdrop-filter: saturate(180%) blur(12px);
    backdrop-filter: saturate(180%) blur(12px);
    background: rgba(255, 255, 255, 0.9) !important;
    border-bottom: 1px solid rgba(15, 23, 42, 0.07);
    box-shadow: ${props => props.$isScrolled ? '0 6px 20px rgba(15, 23, 42, 0.06)' : 'none'};
  }
`;

const HeaderBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  flex: 1;
  min-height: 0;
`;

const ContentContainer = styled.div`
  width: 100%;
  background: transparent;
  margin: 0;
  padding: 0;
  min-height: ${props => props.$hideHeader ? '100vh' : 'auto'};
  overflow-x: hidden;
  position: relative;
  box-sizing: border-box;
  /* Pages pad their tops for the old 96px phone header; the bar is 60px now, so pull content up a little. */
  @media (max-width: 768px) {
    margin-top: ${props => props.$hideHeader ? '0' : '-20px'};
  }
`;

const ContentWrapper = styled.main`
  background: transparent;
  width: 100%;
  max-width: 100%;
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  position: relative;
`;

const LogoContainer = styled.div`
  display: flex;
  align-items: center;
  margin-left: 48px;
  text-decoration: none;

  @media (max-width: 768px) {
    margin-left: 0;
  }
`;

const LogoImg = styled.img`
  height: 30px;
  width: auto;
  display: block;

  @media (max-width: 768px) {
    height: 24px;
  }
`;

const NavLinks = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  background: transparent;
  margin-left: auto;
  margin-right: 20px;

  @media (max-width: 1024px) {
    display: none;
  }
`;

const MenuWrap = styled.div`
  position: relative;
  .caret { font-size: 11px; margin-left: 2px; opacity: .6; }
  &:hover > div, &:focus-within > div { opacity: 1; visibility: visible; transform: translateY(0); }
`;

const MenuPanel = styled.div`
  position: absolute; top: calc(100% + 6px); left: -12px; width: 340px; padding: 8px;
  background: #fff; border: 1px solid #ECE9E1; border-radius: 16px; box-shadow: 0 18px 50px rgba(18, 20, 26, .14);
  opacity: 0; visibility: hidden; transform: translateY(-4px); transition: opacity .15s, transform .15s, visibility .15s;
  z-index: 1100;
  &::before { content: ''; position: absolute; top: -8px; left: 0; right: 0; height: 8px; }
  a { display: grid; gap: 1px; padding: 9px 12px; border-radius: 10px; text-decoration: none; color: #12141a; }
  a:hover, a:focus { background: #FAF8F3; outline: none; }
  b { font-size: 14.5px; font-weight: 700; }
  span { font-size: 12.5px; color: #6B7280; }
`;

const NavLink = styled(Link)`
  color: ${props => props.$isSignupPage ? '#ffffff' : tokens.textPrimary};
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  transition: all 0.2s ease;
  padding: 8px 16px;
  border-radius: ${tokens.radiusBtn};
  background: transparent;
  position: relative;

  &::after {
    content: '';
    position: absolute;
    bottom: 4px;
    left: 50%;
    width: 0;
    height: 2px;
    background: ${tokens.primary};
    transition: all 0.2s ease;
    transform: translateX(-50%);
    border-radius: 1px;
  }

  &:hover {
    color: ${props => props.$isSignupPage ? '#ffffff' : tokens.primary};

    &::after {
      width: 60%;
    }
  }
`;

const AuthButtons = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  background: transparent;
  margin-right: 48px;

  @media (max-width: 1024px) {
    display: none;
  }
`;

const LoginButton = styled(Link)`
  color: ${props => props.$isSignupPage ? '#ffffff' : tokens.textPrimary};
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  padding: 10px 20px;
  border-radius: ${tokens.radiusBtn};
  transition: all 0.15s ease;
  border: 1px solid ${props => props.$isSignupPage ? 'rgba(255, 255, 255, 0.3)' : tokens.border};
  background: transparent;

  &:hover {
    border-color: ${props => props.$isSignupPage ? 'rgba(255, 255, 255, 0.5)' : tokens.borderHover};
    color: ${props => props.$isSignupPage ? '#ffffff' : tokens.textPrimary};
    background: ${props => props.$isSignupPage ? 'rgba(255, 255, 255, 0.1)' : tokens.subtle};
  }
`;

const SignupButton = styled(Link)`
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  padding: 10px 20px;
  border-radius: ${tokens.radiusBtn};
  background: ${tokens.action};
  transition: all 0.15s ease;
  display: block;
  text-align: center;

  &:hover {
    background: ${tokens.actionHover};
    color: #ffffff;
    transform: translateY(-1px);
  }

  &:active {
    transform: translateY(0);
  }
`;

const MobileCTAButton = styled(Link)`
  display: none;
  background: ${tokens.action};
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  padding: 8px 16px;
  border-radius: ${tokens.radiusBtn};
  transition: all 0.15s ease;
  margin-right: 16px;
  white-space: nowrap;

  &:hover {
    background: ${tokens.actionHover};
    color: #ffffff;
  }

  @media (max-width: 768px) {
    display: block;
  }
`;

const MobileMenuButton = styled(Button)`
  display: none;
  background: transparent !important;
  border: none;
  color: #1e293b;
  font-size: 24px;
  padding: 8px;
  height: auto;
  margin-right: 24px;

  @media (max-width: 1024px) {
    display: block;
  }
  @media (max-width: 768px) {
    width: 40px;
    height: 40px;
    padding: 0;
    margin-right: 0;
    font-size: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
  }
`;

// Full-screen menu on phones: fixed header, links scroll in the middle, Log in / Start free pinned at the bottom
// so they're always visible (they used to sit under 10+ links, below the fold).
const MobileMenu = styled.div`
  display: none;
  position: fixed;
  inset: 0;
  background: #fff;
  z-index: 1001;
  transform: translateX(${props => props.$isOpen ? '0' : '100%'});
  visibility: ${props => props.$isOpen ? 'visible' : 'hidden'};
  transition: transform 0.3s ease, visibility 0.3s;

  @media (max-width: 1024px) {
    display: flex;
    flex-direction: column;
    height: 100vh;
    height: 100dvh;
  }
`;

const MobileMenuHeader = styled.div`
  flex-shrink: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 60px;
  padding: 0 8px 0 16px;
  border-bottom: 1px solid ${tokens.border};
  background: #fff;
`;

const MobileNavLinks = styled.nav`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  padding: 4px 16px 12px;
`;

const MobileNavLink = styled(Link)`
  color: ${tokens.textPrimary};
  font-size: 16px;
  font-weight: 600;
  text-decoration: none;
  padding: 14px 0;
  border-bottom: 1px solid ${tokens.border};
  background: transparent;

  &:last-child { border-bottom: 0; }
  &:hover {
    color: ${tokens.primary};
  }
`;

const MobileAuthButtons = styled.div`
  flex-shrink: 0;
  padding: 14px 16px calc(14px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid ${tokens.border};
  background: #fff;
  box-shadow: 0 -8px 24px rgba(15, 23, 42, 0.06);
`;

const ScrollToTopButton = styled.button`
  position: fixed;
  bottom: 24px;
  right: 24px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: ${tokens.action};
  border: none;
  color: white;
  font-size: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: ${props => props.$visible ? '1' : '0'};
  visibility: ${props => props.$visible ? 'visible' : 'hidden'};
  transform: translateY(${props => props.$visible ? '0' : '20px'});
  transition: all 0.2s ease;
  box-shadow: ${tokens.shadowCard};
  z-index: 999;

  /* Phones: sit above the sticky signup bar instead of covering its button */
  @media (max-width: 768px) {
    bottom: calc(84px + env(safe-area-inset-bottom, 0px));
    right: 16px;
  }

  &:hover {
    background: ${tokens.actionHover};
    transform: translateY(-2px);
    box-shadow: ${tokens.shadowHover};
  }

  &:active {
    transform: translateY(0);
  }

  @media (max-width: 768px) {
    bottom: 16px;
    right: 16px;
    width: 40px;
    height: 40px;
    font-size: 16px;
  }
`;

const Footer = styled.footer`
  width: 100%;
  padding: 48px 24px 32px 24px;
  background: ${tokens.surface};
  color: ${darkCharcoal};
  text-align: center;
  border-top: 1px solid ${tokens.border};
  font-size: 14px;
  @media (max-width: 768px) {
    padding: 32px 16px 24px 16px;
  }
`;
const FooterCols = styled.nav`
  max-width: 1120px; margin: 0 auto 32px; text-align: left;
  display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 28px;
  h3 { margin: 0 0 10px; font-size: 13px; font-weight: 800; letter-spacing: .05em; text-transform: uppercase; color: ${tokens.textPrimary}; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  a { color: ${tokens.textSecondary}; text-decoration: none; font-size: 14px; line-height: 1.35; }
  a:hover { color: ${tokens.textPrimary}; text-decoration: underline; }
  @media (max-width: 960px) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  @media (max-width: 600px) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 22px 16px; }
`;
const FooterLinks = styled.div`
  display: flex;
  justify-content: center;
  gap: 24px;
  margin-bottom: 24px;
  flex-wrap: wrap;
  @media (max-width: 768px) {
    gap: 12px;
  }
`;
const FooterLink = styled.a`
  color: ${tokens.textSecondary};
  text-decoration: none;
  font-size: 14px;
  font-weight: 500;
  transition: color 0.15s;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 6px;
  &:hover {
    color: ${tokens.primary};
    background: ${tokens.primaryLight};
  }
  @media (max-width: 768px) {
    font-size: 13px;
    padding: 4px 6px;
  }
`;
const SocialIcon = styled.div`
  font-size: 20px;
  color: ${tokens.textSecondary};
  margin: 0 8px;
  cursor: pointer;
  transition: color 0.15s, transform 0.15s;
  display: inline-block;
  vertical-align: middle;
  @media (max-width: 768px) {
    font-size: 18px;
    margin: 0 6px;
  }
  &:hover {
    color: ${tokens.primary};
    transform: scale(1.1);
  }
`;

// Slim header: the four places creators go. Features, pricing and company pages live in the footer.
// Header: "Features" opens on hover/focus with CSS, so its links are plain <a> tags in the server HTML (crawlable,
// keyword link text on every page). The rest are direct links.
const FEATURE_MENU = [
  ...FEATURES.map((f) => [f.nav, `/features/${f.slug}`, f.navHint]),
  ['Free UGC portfolio', '/media-kit', 'Publish your portfolio in minutes'],
];
const NAV = [
  ['Brands', '/directory'],
  ['Free tools', '/tools'],
  ['Pricing', '/pricing'],
  ['For brands', '/brands/pr-packages'],
];
const MOBILE_EXTRA = [['Free UGC guide', '/ugc-starter-guide'], ['Blog', '/blog'], ['About', '/about']];

export default function LandingPageLayoutNext({ hideHeader, hideFooter, children, canonicalUrl: customCanonicalUrl }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const pathname = usePathname() || '/';

  const isSignupPage = pathname === '/register';
  const isLoginPage = pathname === '/login';
  const isTransparentHeader = isSignupPage || isLoginPage;

  const canonicalUrl =
    customCanonicalUrl || `https://newcollab.co${pathname === '/' ? '' : pathname}`;

  // Canonical fallback for pages without one in their metadata. Never touch a <link rel="canonical"> that
  // Next.js rendered: removing a React-managed head node makes the next client navigation crash
  // ("Cannot read properties of null (reading 'removeChild')"), so the first header click silently fails.
  useEffect(() => {
    if (typeof window === 'undefined' || !document.head) return undefined;
    const managed = Array.from(document.querySelectorAll('link[rel="canonical"]')).some((el) => !el.dataset.ncCanonical);
    if (managed) return undefined;
    const link = document.createElement('link');
    link.rel = 'canonical';
    link.href = canonicalUrl;
    link.dataset.ncCanonical = '1';
    document.head.appendChild(link);
    return () => {
      if (link.parentNode) link.parentNode.removeChild(link);
    };
  }, [canonicalUrl]);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY;
      setIsScrolled(scrollPosition > 50);
      setShowScrollTop(scrollPosition > 300);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'auto';
    }
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, [mobileMenuOpen]);

  // Scroll to #section after loading or navigating (e.g. /#paid-ugc from another page). The target may render
  // a moment after the route changes, so retry briefly; sections set scroll-margin-top for the fixed header.
  useEffect(() => {
    let timer;
    const scrollToHash = (tries = 0) => {
      const id = decodeURIComponent((window.location.hash || '').slice(1));
      if (!id) return;
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: tries === 0 ? 'smooth' : 'auto', block: 'start' });
      } else if (tries < 20) {
        timer = setTimeout(() => scrollToHash(tries + 1), 100);
      }
    };
    timer = setTimeout(() => scrollToHash(0), 60);
    const onHash = () => scrollToHash(0);
    window.addEventListener('hashchange', onHash);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('hashchange', onHash);
    };
  }, [pathname]);

  // Clicking a hash link for the page you are already on (e.g. "Paid UGC" while on the homepage) does not
  // change the route, so scroll explicitly.
  const onNavClick = (href) => (e) => {
    const [path, hash] = href.split('#');
    if (hash && (path || '/') === pathname) {
      const el = document.getElementById(hash);
      if (el) {
        e.preventDefault();
        window.history.replaceState(null, '', `#${hash}`);
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    document.body.style.overflow = 'auto';
  };

  // Brand Scan pins its own input to the bottom-right; the button would sit on its send arrow.
  const scrollTopVisible = showScrollTop && !pathname.startsWith('/brands/scan');

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <LayoutWrapper>
      <GlobalStyle />
      {!hideHeader && (
        <HeaderWrapper $isMobile={isMobile} $isScrolled={isScrolled}>
          <HeaderBar>
            <Link href="/" prefetch={false} style={{ textDecoration: 'none' }}>
              <LogoContainer>
                <LogoImg src="/newcollab-logo-dark.png" alt="newcollab" />
              </LogoContainer>
            </Link>
            <NavLinks>
              <MenuWrap>
                <NavLink href="/features" prefetch={false} $isSignupPage={isTransparentHeader} aria-haspopup="true">
                  Features <span aria-hidden="true" className="caret">▾</span>
                </NavLink>
                <MenuPanel role="menu" aria-label="Features">
                  {FEATURE_MENU.map(([label, href, hint]) => (
                    <Link key={href} href={href} prefetch={false} role="menuitem">
                      <b>{label}</b><span>{hint}</span>
                    </Link>
                  ))}
                </MenuPanel>
              </MenuWrap>
              {NAV.map(([label, href]) => (
                <NavLink key={href} href={href} prefetch={false} onClick={onNavClick(href)} $isSignupPage={isTransparentHeader}>{label}</NavLink>
              ))}
            </NavLinks>
            <AuthButtons>
              <AuthNavButtons isSignupPage={isTransparentHeader} />
            </AuthButtons>
            <AuthNavButtons variant="mobile-cta" />
            <MobileMenuButton
              type="text"
              icon={mobileMenuOpen ? <CloseOutlined /> : <MenuOutlined />}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            />
          </HeaderBar>
        </HeaderWrapper>
      )}
      <ContentContainer $hideHeader={hideHeader}>
        <ContentWrapper>
          {children}
        </ContentWrapper>
      </ContentContainer>
      <ScrollToTopButton
        $visible={scrollTopVisible}
        onClick={scrollToTop}
        aria-label="Scroll to top"
      >
        <ArrowUpOutlined />
      </ScrollToTopButton>
      <MobileMenu $isOpen={mobileMenuOpen}>
        <MobileMenuHeader>
          <Link href="/" prefetch={false} onClick={closeMobileMenu} style={{ textDecoration: 'none' }}>
            <LogoContainer style={{ marginLeft: 0 }}>
              <LogoImg src="/newcollab-logo-dark.png" alt="newcollab" />
            </LogoContainer>
          </Link>
          <MobileMenuButton
            type="text"
            icon={<CloseOutlined />}
            onClick={closeMobileMenu}
          />
        </MobileMenuHeader>
        <MobileNavLinks aria-label="Menu">
          {[...FEATURE_MENU.map(([label, href]) => [label, href]), ...NAV, ...MOBILE_EXTRA].map(([label, href]) => (
            <MobileNavLink key={href} href={href} prefetch={false} onClick={(e) => { onNavClick(href)(e); closeMobileMenu(); }}>{label}</MobileNavLink>
          ))}
        </MobileNavLinks>
        <MobileAuthButtons>
          <AuthNavButtons variant="mobile-menu" onNavigate={closeMobileMenu} />
        </MobileAuthButtons>
      </MobileMenu>
      {!hideFooter && <SiteFooter />}
    </LayoutWrapper>
  );
}

// Rendered standalone by pages that hide the layout footer so server-rendered
// sections placed after the client layout still sit above it.
export function SiteFooter() {
  const handleOpenCookieSettings = (e) => {
    if (e) e.preventDefault();
    openCookieSettings();
  };

  return (
    <Footer>
      <FooterCols>
        {FOOTER_COLUMNS.map((col) => (
          <div key={col.title}>
            <h3>{col.title}</h3>
            <ul>
              {col.links.map(([href, label]) => (
                <li key={href}><Link href={href} prefetch={false}>{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </FooterCols>
      <FooterLinks>
        <FooterLink href="#cookie-settings" onClick={handleOpenCookieSettings}>Cookie settings</FooterLink>
      </FooterLinks>
      <div style={{ marginBottom: '32px' }}>
        <SocialIcon>
          <a href="https://www.linkedin.com/company/newcollab/" target="_blank" rel="noopener noreferrer">
            <FaLinkedin />
          </a>
        </SocialIcon>
        <SocialIcon>
          <a href="https://x.com/newcollab_" target="_blank" rel="noopener noreferrer" aria-label="X">
            <FaXTwitter />
          </a>
        </SocialIcon>
        <SocialIcon>
          <a href="https://www.instagram.com/newcollab.co/" target="_blank" rel="noopener noreferrer">
            <FaInstagram />
          </a>
        </SocialIcon>
        <SocialIcon>
          <a href="https://www.tiktok.com/@newcollabco" target="_blank" rel="noopener noreferrer">
            <FaTiktok />
          </a>
        </SocialIcon>
      </div>
      <p style={{ opacity: 0.7 }}>© {new Date().getFullYear()} Newcollab. All rights reserved.</p>
    </Footer>
  );
}
