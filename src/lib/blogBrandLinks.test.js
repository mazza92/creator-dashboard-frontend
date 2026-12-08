import { brandKey, linkBrandPages } from './blogContent';

const index = [
  { slug: 'glossier', name: 'Glossier' },
  { slug: 'nyx-professional-makeup', name: 'NYX Cosmetics' },
  { slug: 'forme-science', name: 'Forme.Science (US)' },
];

test('directory search links go to the brand page', () => {
  const html = '<p><a href="/directory?search=NYX+Cosmetics" target="_blank" rel="noopener">NYX Cosmetics</a></p>';
  expect(linkBrandPages(html, index)).toBe('<p><a href="/brand/nyx-professional-makeup">NYX Cosmetics</a></p>');
});

test('instagram links whose text names the same brand go to the brand page', () => {
  const html = '<a href="https://www.instagram.com/glossier/" target="_blank" rel="nofollow">@glossier</a>';
  expect(linkBrandPages(html, index)).toBe('<a href="/brand/glossier">@glossier</a>');
});

test('unknown brands and mismatched handles keep their link', () => {
  const unknown = '<a href="/directory?search=Snack+Crate">Snack Crate</a>';
  const other = '<a href="https://www.instagram.com/glossier/">Glossier founder</a>';
  expect(linkBrandPages(unknown, index)).toBe(unknown);
  expect(linkBrandPages(other, index)).toBe(other);
});

test('CTA boxes are left alone, and no index means no change', () => {
  const cta = '<a class="nc-inline-cta" href="/directory?search=Glossier">Glossier</a>';
  expect(linkBrandPages(cta, index)).toBe(cta);
  expect(linkBrandPages('<a href="/directory?search=Glossier">x</a>', null)).toBe('<a href="/directory?search=Glossier">x</a>');
});

test('brandKey ignores case, accents, region tags and punctuation', () => {
  expect(brandKey('Forme.Science (US)')).toBe(brandKey('forme science'));
});

test("a brand's homepage linked by its name goes to the brand page; deeper links stay", () => {
  const home = '<a href="https://www.glossier.com/" target="_blank">Glossier</a>';
  const form = '<a href="https://www.glossier.com/pages/creator-program">Glossier</a>';
  const other = '<a href="https://www.ftc.gov/">FTC</a>';
  expect(linkBrandPages(home, index)).toBe('<a href="/brand/glossier">Glossier</a>');
  expect(linkBrandPages(form, index)).toBe(form);
  expect(linkBrandPages(other, index)).toBe(other);
});

test('bold brand labels and brand subheadings link to the brand page, once per brand', () => {
  const { linkBrandLabels } = require('./blogContent');
  const html = "<li><strong style='color:#26A69A;'>Glossier:</strong> loves UGC</li><h3>Glossier</h3><li><strong>Tips:</strong></li>";
  expect(linkBrandLabels(html, index)).toBe(
    "<li><strong style='color:#26A69A;'><a href=\"/brand/glossier\">Glossier:</a></strong> loves UGC</li><h3>Glossier</h3><li><strong>Tips:</strong></li>",
  );
  const split = '<strong>Forme.Science / Forme Labs:</strong>';
  expect(linkBrandLabels(split, index)).toBe('<strong><a href="/brand/forme-science">Forme.Science / Forme Labs:</a></strong>');
  const linked = '<a href="https://glossier.com/pr"><strong>Glossier</strong></a>';
  expect(linkBrandLabels(linked, index)).toBe(linked);
});

test('internal links drop utm tags and keep the button as cta', () => {
  const { stripInternalUtm, addSignupContext } = require('./blogContent');
  const html = "<a href='/register/creator?utm_source=blog&amp;utm_medium=organic&amp;utm_campaign=canada_cta'>Join</a>"
    + "<a href='https://partner.com/?utm_source=newcollab'>Partner</a>";
  const out = addSignupContext(stripInternalUtm(html), 'canada');
  expect(out).not.toMatch(/utm_source=blog/);
  expect(out).toMatch(/cta=canada_cta/);
  expect(out).toMatch(/source_page=canada/);
  expect(out).toMatch(/partner\.com\/\?utm_source=newcollab/); // other sites keep their tags
});

test('generic field labels are never brands', () => {
  const { linkBrandLabels } = require('./blogContent');
  const idx = [...index, { slug: 'timeline', name: 'Timeline' }, { slug: 'campaigns', name: 'Campaigns' }];
  const html = '<strong>Campaigns:</strong> reels <strong>Timeline:</strong> 2 weeks';
  expect(linkBrandLabels(html, idx)).toBe(html);
});
