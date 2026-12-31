// Follow the production entry, including lazy imports. Old files sitting in
// dist must never satisfy the release check for a different entry.
import { readFileSync } from 'node:fs';
import { resolve, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export function verify(read) {
  const js = new Map();
  function visit(file) {
    if (js.has(file)) return;
    assert.match(file, /^\/[\w./-]+\.js$/);
    const code = read(file);
    js.set(file, code);
    for (const [, ref] of code.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["'`]((?:\.{1,2}\/|\/)[\w./-]+\.js)["'`]/g)) {
      visit(posix.resolve(posix.dirname(file), ref));
    }
    for (const [, ref] of code.matchAll(/["'`](\/?assets\/[\w.-]+\.(?:css|png|webp))["'`]/g)) {
      read(posix.resolve('/', ref));
    }
  }
  const html = read('/index.html');
  for (const [, ref] of html.matchAll(/<script\b[^>]*\bsrc=["'](\/[^"']+\.js)["']/g)) visit(ref);
  assert(js.size, 'Missing app entry');
  const text = [...js.values()].join('\n');
  const required = {
    '2-Step': ['2-Step exposure rules (V3)', '50% margin cap', '/two-step-exposure', 'Accept rules', 'Review both phases and Master', 'Existing Challenges and Masters', 'I accept these rules for this Master account.'],
    'Partner administration': ['StudentMonitor.Record', 'instituteManagement', 'ACG Partners', 'Partnership management', 'Create & Send Invitation', 'SUPER_ADMIN', 'aal2'],
    'Public partner navigation': ['/partners#institutional', '/partners#affiliate', 'Partner Login', 'partners-mobile-links', 'partners-desktop-links'],
    'Partner portal': ['/partners/portal', '/partners/invitations', '/partners/claims'],
    'Instant': ['/api/instant/catalog', '/api/instant/checkout', 'ACG Rewards'],
    "Payout history": ["Read-only payout history", "/audit?view=payout-history", "No owner email approval recorded"],
    'Admin': ['Command Center', 'Trading Accounts', '/api/admin', '/overview'],
    'Customer': ['/api/customer/workspace', '/api/payments', '/rules', '/legal/terms-and-conditions'],
    'Support': ['/api/support/message', '/api/support/conversations/', '/escalate', 'humanOwned', 'In the human support queue', 'Talk to a person'],
  };
  for (const [area, markers] of Object.entries(required)) {
    const missing = markers.filter(marker => !text.includes(marker));
    assert(!missing.length, 'Release blocked. Missing ' + area + ' functionality — ' + missing.join(', '));
  }
  return [...js.keys()];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = resolve(process.argv[2] || 'dist');
  console.log('Verified reachable production modules', verify(file => readFileSync(folder + file, 'utf8')));
}
