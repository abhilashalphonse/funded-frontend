import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('public terms render the complete agreement and working policy links', async (t) => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  });
  t.after(() => vite.close());

  const { getLegalPage } = await vite.ssrLoadModule('/src/components/ui/LegalPage.jsx');
  const page = getLegalPage('/legal/terms-and-conditions');
  const html = renderToStaticMarkup(page.content);

  assert.match(html, /ACGTECHNOLOGYSOLUTIONS PRIVATE LIMITED/);
  assert.match(html, /U62099KL2026PTC102117/);
  assert.match(html, /25 June 2026/);
  assert.match(html, /22 December 2026/);
  assert.doesNotMatch(html, /FTMO|Topstep|\[INSERT|should be inserted|should not finalize|This clause is important|Other firms likewise/i);
  assert.match(html, /do not designate an exclusive forum/);
  assert.match(html, /mandatory consumer protection/);
  assert.match(html, /both percentages are at or below 10%/);

  const headings = [...html.matchAll(/<h2 id="section-(\d+)">(\d+)\./g)];
  assert.equal(headings.length, 41);
  headings.forEach(([, id, number], index) => {
    assert.equal(id, String(index + 1));
    assert.equal(id, number);
  });

  const links = new Set([...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => href));
  for (const href of links) {
    if (href.startsWith('#')) assert.ok(html.includes('id="' + href.slice(1) + '"'), href);
    else if (href.startsWith('/legal/')) assert.ok(getLegalPage(href), href);
    else assert.ok(['/rules', 'mailto:support@acgfunded.com'].includes(href), href);
  }
  for (const path of ['privacy-policy', 'complaints-policy', 'refund-policy', 'funded-account-disclaimer']) {
    assert.ok(links.has('/legal/' + path), path);
  }
  assert.ok(links.has('/rules'));
  assert.ok(links.has('mailto:support@acgfunded.com'));
});
