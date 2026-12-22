import process from 'node:process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { createServer } from 'vite';
import { STEP_TYPES, RULE_BOUNDS, ACCOUNT_SIZE_CONFIG, PROFIT_SPLIT_OPTIONS, PAYOUT_FREQUENCY_OPTIONS } from '../src/utils/challengeRules.js';
import { challengeFloors } from '../src/utils/tradingLimits.js';

const one = { step: STEP_TYPES.ONE_STEP, size: 100000, opening: 101200, dailyLoss: 3, maxLoss: 6 };

test('the higher equity floor applies and the maximum loss floor never trails', () => {
  assert.deepEqual(challengeFloors(one), { daily: 98200, maximum: 94000, threshold: 98200 });
  assert.deepEqual(challengeFloors({ ...one, opening: '95500.25' }),
    { daily: 92500.25, maximum: 94000, threshold: 94000 });
  assert.deepEqual(challengeFloors({ ...one, step: STEP_TYPES.TWO_STEP, size: 200000, opening: 200000, dailyLoss: 5, maxLoss: 10 }),
    { daily: 190000, maximum: 180000, threshold: 190000 });
});

test('the calculator rejects out-of-range sizes, invalid equity and invalid loss settings', () => {
  for (const change of [{ size: 100500 }, { size: 5100 }, { opening: '' }, { opening: -1 }, { opening: 1.001 },
    { dailyLoss: 1 }, { maxLoss: 13 }, { maxLoss: 5.5 }, { step: 'instant' }]) {
    assert.equal(challengeFloors({ ...one, ...change }), null);
  }
  assert.equal(challengeFloors({ ...one, size: 5500, opening: 5500 }).threshold, 5335);
});

test('the published comparison and agreement distinguish phases, products and review rules', async (t) => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }, appType: 'custom',
  });
  t.after(() => vite.close());
  const { default: Rules } = await vite.ssrLoadModule('/src/components/ui/RulesPage.jsx');
  const { default: Terms } = await vite.ssrLoadModule('/src/components/ui/TermsAndConditions.jsx');
  const html = renderToStaticMarkup(createElement(Rules));
  const terms = renderToStaticMarkup(createElement(Terms));
  const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(plain, /Phase 1 target 8% 8%–12% Phase 2 target 6% 6%–12%/);
  assert.match(plain, /both balance and equity must reach/i);
  assert.match(plain, /touches or falls below/);
  assert.match(plain, /Instant V5 permits hedging within the same Instant account/);
  assert.match(terms, /allow hedging within the same Instant account/);
  assert.match(terms, /specific terms govern that difference/);
  for (const text of [terms, plain]) {
    assert.match(text, /more than 10%/i);
    assert.match(text, /at or below 10%/);
  }
  for (const [,, fragment] of html.matchAll(/href="(\/legal\/terms-and-conditions)?#([^"]+)"/g)) {
    assert.ok((html + terms).includes('id="' + fragment + '"'), fragment);
  }
  for (const frequency of PAYOUT_FREQUENCY_OPTIONS) assert.ok(plain.includes(frequency));
});

// Use the paired pricing modules already checked out in CI. Local standalone
// runs still exercise the rendered defaults and floor calculations above.
if (process.env.BACKEND_PRICING_ENGINE) {
  test('the paired backend accepts the displayed size steps, bounds and commercial options', async () => {
    const { pathToFileURL } = await import('node:url');
    const backend = await import(new URL('./challengeRules.js', pathToFileURL(process.env.BACKEND_PRICING_ENGINE)));
    assert.deepEqual(RULE_BOUNDS, backend.RULE_BOUNDS);
    assert.deepEqual(PROFIT_SPLIT_OPTIONS, backend.PROFIT_SPLIT_OPTIONS);
    assert.deepEqual(PAYOUT_FREQUENCY_OPTIONS, backend.PAYOUT_FREQUENCY_OPTIONS);
    for (const [key, { min, max, step }] of Object.entries(ACCOUNT_SIZE_CONFIG)) {
      assert.deepEqual({ min, max, step }, backend.ACCOUNT_SIZE_CONFIG[key]);
    }
  });
}
