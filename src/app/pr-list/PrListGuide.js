// Visible, unique content for /pr-list (Dec 2026). The page used to show the same list as /directory with only a
// hidden heading, so Google treated it as a near-duplicate. This answers what people search on the way here:
// "pr list application", "pr forms", "how to get on pr lists", plus links to the country guides.

export const PR_LIST_FAQ = [
  {
    q: 'What is a PR list?',
    a: "A PR list is a brand's list of creators who receive new products, usually for free, in the hope they share them. Brands fill it from application forms, direct pitches and creators they already follow.",
  },
  {
    q: 'How do I apply to a PR list?',
    a: "Use the brand's PR or creator application form if it has one, or email its creator or marketing team. Include your niche, where your audience is, two or three sample posts, and one specific video idea for their product. Each brand page on Newcollab shows the route in.",
  },
  {
    q: 'How many followers do I need to get on a PR list?',
    a: 'There is no fixed number. Many smaller brands accept creators from around 1,000 followers when the niche fits, and paid UGC does not depend on followers at all because the brand posts the video.',
  },
  {
    q: 'Are PR forms better than emailing the brand?',
    a: 'A form is the brand\'s preferred route when it has one, so fill it in first. If you hear nothing in two to three weeks, a short email to the creator or marketing team with your samples is a reasonable follow-up.',
  },
  {
    q: 'Do I have to disclose PR packages?',
    a: 'Yes. Free products are a material connection, so label the post with #gifted or #ad or the platform\'s paid partnership tag, in the US, UK, Canada and Australia alike.',
  },
];

const wrap = { maxWidth: 880, margin: '0 auto', padding: '48px 20px 24px', fontFamily: 'Inter, system-ui, sans-serif', color: '#1f2937', lineHeight: 1.65 };
const h2 = { fontSize: 26, lineHeight: 1.25, margin: '36px 0 12px', color: '#111827' };
const h3 = { fontSize: 17, margin: '20px 0 6px', color: '#111827' };
const link = { color: '#0d7a5f', fontWeight: 600 };

export default function PrListGuide() {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: PR_LIST_FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
  return (
    <section style={wrap} aria-labelledby="pr-list-guide">
      <h2 id="pr-list-guide" style={{ ...h2, marginTop: 0 }}>How to get on a brand&apos;s PR list</h2>
      <p>
        Every brand above has a page with how it works with creators, what it sends, and the route in: its PR application
        form, its creator program, or the right team to email. Getting on the list comes down to five steps.
      </p>
      <ol>
        <li><strong>Pick brands you already post about.</strong> A brand wants to see its product type in your feed.</li>
        <li><strong>Use the PR form first</strong> when the brand has one; it is the route its team actually reads.</li>
        <li><strong>Show 2 to 3 samples</strong> in one portfolio link instead of a list of social links.</li>
        <li><strong>Pitch one specific video idea</strong> for their product, not &quot;I&apos;d love to collaborate&quot;.</li>
        <li><strong>Follow up once</strong> after 4 or 5 days, then move on to the next brand.</li>
      </ol>
      <p>
        Pitch wording: <a style={link} href="/blog/brand-pitch-email-templates-micro-creators-2026">pitch email templates for small creators</a>.
        Brands that answer small accounts: <a style={link} href="/blog/brands-accepting-creators-with-no-followers-2026">brands accepting creators with no followers</a>.
      </p>

      <h2 style={h2}>PR lists by country</h2>
      <ul>
        <li><a style={link} href="/blog/uk-brands-that-send-pr-packages-2026">UK brands that send PR packages</a></li>
        <li><a style={link} href="/blog/how-i-got-on-pr-lists-australia-2026">How to get PR packages in Australia</a></li>
        <li><a style={link} href="/blog/how-to-get-pr-packages-canada-2026">How to get PR packages in Canada</a></li>
        <li><a style={link} href="/directory/us">US brands working with creators</a></li>
      </ul>

      <h2 style={h2}>From PR list to paid work</h2>
      <p>
        A gifted box is often a trial. When the video performs, many brands come back with a paid UGC brief. See{' '}
        <a style={link} href="/blog/ugc-rates-how-much-to-charge-2026">what to charge for UGC</a> and{' '}
        <a style={link} href="/brands-looking-for-ugc-creators">brands looking for UGC creators</a>.
      </p>

      <h2 style={h2}>PR list FAQ</h2>
      {PR_LIST_FAQ.map((f) => (
        <div key={f.q}>
          <h3 style={h3}>{f.q}</h3>
          <p style={{ margin: 0 }}>{f.a}</p>
        </div>
      ))}
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </section>
  );
}
