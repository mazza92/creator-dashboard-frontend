import { Inter } from 'next/font/google';
import Script from 'next/script';
import './globals.css';
import StyledComponentsRegistry from './registry';
import { AnalyticsProviderNext } from './components/AnalyticsProviderNext';
import CookieSettings from '../components/CookieSettings';
import AttributionCapture from './components/AttributionCapture';

const inter = Inter({ subsets: ['latin'] });

// GA4 Measurement ID
const GA_MEASUREMENT_ID = 'G-5RET5C6MZ8';

export const metadata = {
  title: 'Newcollab: The AI Assistant for UGC Creators',
  description: 'Newcollab is an AI assistant for UGC creators. Polly finds brands that gift creators, send PR packages and pay for UGC, writes and sends your pitches and follows up. Free UGC portfolio.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <Script src="/cookie-consent-init.js" strategy="beforeInteractive" />
        {/* Broken brand logos -> clean initial tile (public/img-fallback.js) */}
        <Script src="/img-fallback.js" strategy="beforeInteractive" />
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${GA_MEASUREMENT_ID}', {
              linker: {
                domains: ['newcollab.co', 'app.newcollab.co'],
                accept_incoming: true
              }
            });
          `}
        </Script>
      </head>
      <body className={inter.className}>
        <StyledComponentsRegistry>
          <CookieSettings />
          {/* AnalyticsProviderNext handles its own internal Suspense for
              useSearchParams — children are NOT inside a Suspense boundary,
              so Next.js fully SSRs every page. */}
          <AttributionCapture />
          <AnalyticsProviderNext>{children}</AnalyticsProviderNext>
        </StyledComponentsRegistry>
      </body>
    </html>
  );
}
