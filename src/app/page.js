import HomeClient from './HomeClient';
import HomeFaqSchemaScript from './HomeFaqSchemaScript';
import { jsonLd } from '@/src/lib/jsonLd';

const TITLE = 'Newcollab: AI Assistant for UGC Creators · Paid UGC Jobs, PR Packages & Free Portfolio';
const DESCRIPTION =
  'Newcollab is an AI assistant for UGC creators. Polly finds brands that gift creators, send PR packages and pay for UGC, writes and sends your pitches and follows up, every weekday. Paid UGC gigs in one feed. Free UGC portfolio. No follower minimum.';

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: 'UGC creator brand deals, paid UGC jobs, UGC creator jobs, UGC jobs for beginners, UGC portfolio, UGC rates, PR packages for creators, brand deals for small creators, gifted collaborations, free UGC portfolio, media kit for creators, micro influencer brand deals, get paid to post on TikTok',
  openGraph: {
    title: TITLE,
    description: 'The AI assistant for UGC creators: Polly finds brands that gift, send PR and pay for UGC, pitches them for you and follows up. No follower minimum.',
    type: 'website',
    url: 'https://newcollab.co',
    siteName: 'Newcollab',
    images: [{ url: 'https://newcollab.co/og-image-2026.png' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: 'Find and pitch brands on autopilot. The AI assistant for UGC creators.',
    site: '@newcollab_',
  },
  alternates: {
    canonical: 'https://newcollab.co',
  },
};

// Brand cards and the brand count refresh hourly.
export const revalidate = 3600;

// Production counts (2026-10-31). The brand count is replaced by the live directory total when the API answers.
const STATS = { brands: 2788, gigs: 323, lists: 276, creators: 3690 };

const ABOUT =
  'Newcollab is an AI assistant for UGC creators. Polly finds brands that gift creators, send PR packages and pay for UGC, writes and sends your pitches from your Gmail, follows up and tracks every one, so you spend your time creating. Paid UGC gigs in one feed and a free UGC portfolio. Built for UGC creators in the US, Canada and Europe. Brands use Newcollab to run gifted UGC rosters.';

const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Newcollab',
  url: 'https://newcollab.co',
  description: ABOUT,
  potentialAction: {
    '@type': 'SearchAction',
    target: 'https://newcollab.co/brands?q={search_term_string}',
    'query-input': 'required name=search_term_string',
  },
};

const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Newcollab',
  url: 'https://newcollab.co',
  logo: 'https://newcollab.co/logo.png',
  description: ABOUT,
  areaServed: ['US', 'CA', 'GB', 'IE', 'FR', 'DE', 'NL', 'BE', 'ES', 'IT', 'SE', 'DK'],
  sameAs: [
    'https://www.instagram.com/newcollab.co/',
    'https://www.tiktok.com/@newcollabco',
    'https://x.com/newcollab_',
    'https://www.linkedin.com/company/newcollab/',
  ],
};

async function loadBrands() {
  try {
    const res = await fetch('https://api.newcollab.co/api/public/brands?page=1&limit=12', { next: { revalidate: 3600 } });
    if (!res.ok) return { brands: [], total: 0 };
    const data = await res.json();
    const brands = (Array.isArray(data.brands) ? data.brands : [])
      .filter((b) => b && b.slug && b.name)
      .map((b) => ({ slug: b.slug, name: b.name, logo: b.logo || null, category: b.category || null }));
    return { brands, total: Number(data?.pagination?.total) || 0 };
  } catch (_) {
    return { brands: [], total: 0 };
  }
}

export default async function HomePage() {
  const { brands, total } = await loadBrands();
  const stats = { ...STATS, brands: total > 1000 ? total : STATS.brands };
  return (
    <>
      {/* JSON-LD rendered server-side so it appears in the initial HTML response */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(websiteSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(organizationSchema) }} />
      <HomeFaqSchemaScript />
      <HomeClient brands={brands} stats={stats} />
    </>
  );
}
