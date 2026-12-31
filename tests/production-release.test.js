import test from 'node:test';
import assert from 'node:assert/strict';
import { verify } from '../release/verify.mjs';
import { integrate } from '../release/integrate.mjs';
import { readFileSync } from 'node:fs';

const files = {
  '/index.html': '<script type="module" src="/assets/index.js"></script>',
  '/assets/index.js': 'import("./admin.js"); import("./partners.js"); import("./instant.js"); import("./support.js"); /api/customer/workspace /api/payments /rules /legal/terms-and-conditions 2-Step exposure rules (V3) 50% margin cap /two-step-exposure Accept rules Review both phases and Master Existing Challenges and Masters I accept these rules for this Master account.',
  '/assets/admin.js': 'Command Center Trading Accounts /api/admin /overview Read-only payout history /audit?view=payout-history No owner email approval recorded',
  '/assets/partners.js': 'StudentMonitor.Record instituteManagement ACG Partners Partnership management Create & Send Invitation SUPER_ADMIN aal2 /partners#institutional /partners#affiliate Partner Login partners-mobile-links partners-desktop-links /partners/portal /partners/invitations /partners/claims',
  '/assets/instant.js': '/api/instant/catalog /api/instant/checkout ACG Rewards',
  '/assets/support.js': '/api/support/message /api/support/conversations/ /escalate humanOwned In the human support queue Talk to a person',
};
test('reachability gate accepts a complete graph and rejects orphaned partner, admin, Instant and support code', () => {
  assert.equal(verify(path => files[path]).length, 5);
  assert.throws(() => verify(path => files[path].replace('I accept these rules for this Master account.', '')), /Missing 2-Step/);
  assert.throws(() => verify(path => files[path].replace('Accept rules', '')), /Missing 2-Step/);
  assert.throws(() => verify(path => files[path].replace('Partner Login', '')), /Public partner navigation/);
  for (const name of ['admin', 'partners', 'instant', 'support']) {
    assert.throws(() => verify(path => files[path].replace('import("./' + name + '.js");', '')), /Release blocked/);
  }
  assert.throws(() => verify(path => files[path].replace('instituteManagement', '')), /Partner administration/);
});
test('a tampered production asset stops recovery before widget edits', () => {
  const pins = JSON.parse(readFileSync(new URL('../release/baseline.json', import.meta.url)));
  const files = new Map(Object.keys(pins).map(path => [path, Buffer.from('wrong')]));
  assert.throws(() => integrate(files, pins), /Unexpected production asset/);
});

import { includePartners, addStyles } from '../release/partners.mjs';
test('the public menu adapter rejects missing or ambiguous navigation hooks', () => {
  const prop = 'partnersEnabled:!!D?.publicPage,partnerReferral:A';
  assert.throws(() => includePartners(''), /Unexpected Partners boundary/);
  assert.throws(() => includePartners(prop + prop), /Unexpected Partners boundary/);
  assert.throws(() => addStyles('<body></body>'));
  assert.match(addStyles('<head><\/head>'), /acgp-desktop/);
});

import { extendCurrentRelease } from '../release/currentRelease.mjs';
test('student monitor production graph cannot be skipped or replaced', () => {
  assert.throws(() => extendCurrentRelease(new Map(), new Map()), /Unexpected live asset/);
});
