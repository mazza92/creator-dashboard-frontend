// A visible link from a country directory to its how-to guide (and back from the guide), so the list page and the
// guide each own their own intent instead of competing for "how to get PR packages in <country>".
export default function CountryGuideLink({ href, label }) {
  return (
    <p style={{ maxWidth: 880, margin: '24px auto 0', padding: '0 20px', fontFamily: 'Inter, system-ui, sans-serif', fontSize: 15, color: '#374151' }}>
      New to pitching brands here? Read our guide:{' '}
      <a href={href} style={{ color: '#0d7a5f', fontWeight: 600 }}>{label}</a>
    </p>
  );
}
