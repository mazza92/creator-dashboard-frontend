import { fetchBrandIndex } from '../../../lib/brandIndex';
import { notFound } from 'next/navigation';
import { getPostBySlug, getAllPostSlugs, getRelatedPosts, getPostCanonicalUrl } from '../../../../lib/blog';
import { buildBlogPostingSchema, buildBlogBreadcrumbSchema, buildHowToSchema, buildItemListSchema, buildFaqPageSchema } from '../../../lib/blogStructuredData';
import { getPostContentHtml } from '../../../lib/blogContent';
import { buildArticle } from '../../../lib/blogArticle';
import { getAuthor } from '../../../lib/blogAuthors';
import { getTopic, topicForPost } from '../../../lib/blogTopics';
import BlogPostClient from './BlogPostClient';
import { jsonLd } from '@/src/lib/jsonLd';

// Generate static params for all blog posts at build time (SSG)
export async function generateStaticParams() {
  const slugs = getAllPostSlugs();
  return slugs.map((slug) => ({
    slug: slug,
  }));
}

// Generate metadata for SEO
export async function generateMetadata({ params }) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  
  if (!post) {
    return {
      title: 'Post Not Found | Newcollab Blog',
    };
  }

  return {
    title: `${post.title} | Newcollab Creator Blog`,
    description: post.metaDescription || post.excerpt,
    keywords: post.keywords?.join(', ') || post.tags?.join(', '),
    authors: [{ name: post.author.name }],
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.metaDescription || post.excerpt,
      images: [post.image],
      url: `https://newcollab.co/blog/${post.slug}`,
      siteName: 'Newcollab',
      publishedTime: post.date,
      modifiedTime: post.dateModified || post.date,
      authors: [post.author.name],
      section: post.category,
      tags: post.tags,
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.metaDescription || post.excerpt,
      images: [post.image],
      creator: '@newcollab',
    },
    robots: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
    alternates: {
      canonical: getPostCanonicalUrl(post),
    },
  };
}

// This page uses Static Site Generation (SSG) with Incremental Static Regeneration (ISR)
// Pages are pre-rendered at build time and can be regenerated on-demand
export const revalidate = 3600; // Revalidate every hour (ISR)
const BRAND_LINKS_FROM = Date.UTC(2026, 11, 23); // Dec 23 2026, after the UGC title test readout

export default async function BlogPostPage({ params }) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  
  if (!post) {
    notFound();
  }

  // Get related posts
  const relatedPosts = getRelatedPosts(slug, post, 3);

  const blogPostingSchema = buildBlogPostingSchema(post);
  const breadcrumbData = buildBlogBreadcrumbSchema(post);
  const howToSchema = buildHowToSchema(post);
  const itemListSchema = buildItemListSchema(post);
  // FAQPage is rendered with the page (not injected after load): AI crawlers don't run JavaScript.
  const faqSchema = buildFaqPageSchema(post);
  // Article HTML is built once on the server: title-duplicate and hand-written TOC removed, h2 ids for the
  // sticky contents, and the quick answer box.
  // Brand links in the post go to our /brand/ pages when the brand has one (hourly-cached brand index;
  // unchanged links when the index is unavailable). Held until the UGC title test readout (Dec 22): new internal
  // links to some brand pages and not others would skew test vs control. The page revalidates hourly, so the
  // links switch on by themselves on Dec 23.
  const brandIndex = Date.now() >= BRAND_LINKS_FROM ? await fetchBrandIndex({ revalidate: 3600 }) : null;
  const article = buildArticle(post, getPostContentHtml(post, { seoCtas: true, brandIndex }));
  const topic = getTopic(topicForPost(post));
  const author = getAuthor(post.author);

  // Strip fields that are unused by the client but bloat the RSC payload and
  // contain nested JSON-LD fragments (post.schema has mainEntity: FAQPage which
  // Google can extract from the serialised RSC flight data).
  const { schema: _unusedSchema, ...postForClient } = post;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(blogPostingSchema) }}
      />
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(faqSchema) }}
        />
      )}
      {howToSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(howToSchema) }}
        />
      )}
      {itemListSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(itemListSchema) }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbData) }}
      />
      <BlogPostClient
        post={{ ...postForClient, content: undefined }}
        article={article}
        topic={topic}
        author={author}
        relatedPosts={relatedPosts}
        canonicalUrl={getPostCanonicalUrl(post)}
      />
    </>
  );
}
