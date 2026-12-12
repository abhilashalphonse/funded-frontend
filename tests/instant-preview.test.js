import assert from "node:assert/strict";
import test from "node:test";
import {
  getInstantPreview,
  INSTANT_PREVIEW_QUANTITIES,
  INSTANT_PREVIEW_TIERS,
} from "../src/utils/instantPreview.js";

test("the $5,000 Instant preview uses exact cents and per-account reward amounts", () => {
  assert.deepEqual(getInstantPreview(5_000, 1), {
    combinedAllocation: 5_000,
    quantityPrices: [
      { discountPercent: 0, priceCents: 10_985 },
      { discountPercent: 10, priceCents: 9_887 },
      { discountPercent: 15, priceCents: 9_337 },
    ],
    promoTotalCents: 10_985,
    standardTotalCents: 16_900,
    savingsCents: 5_915,
    onDemandMinimum: 250,
    regularMinimum: 50,
    grossCycleCap: 300,
    initialRewardMaximum: 240,
    advancedRewardMaximum: 270,
    avgRewardUsdCents: 47_462,
  });
});

test("quantity scales price and savings while per-account reward amounts and limits stay fixed", () => {
  assert.deepEqual(INSTANT_PREVIEW_QUANTITIES, [1, 2, 3]);
  for (const { allocation } of INSTANT_PREVIEW_TIERS) {
    const single = getInstantPreview(allocation, 1);
    for (const count of INSTANT_PREVIEW_QUANTITIES) {
      const pack = getInstantPreview(allocation, count);
      assert.equal(pack.combinedAllocation, allocation * count);
      const selectedPrices = single.quantityPrices.slice(0, count);
      assert.equal(pack.promoTotalCents, selectedPrices.reduce((total, row) => total + row.priceCents, 0));
      assert.equal(pack.standardTotalCents, single.standardTotalCents * count);
      assert.equal(pack.savingsCents, pack.standardTotalCents - pack.promoTotalCents);
      assert.equal(pack.avgRewardUsdCents, single.avgRewardUsdCents);
      assert.equal(pack.onDemandMinimum, single.onDemandMinimum);
      assert.equal(pack.regularMinimum, single.regularMinimum);
      assert.equal(pack.grossCycleCap, single.grossCycleCap);
    }
  }
  assert.throws(() => getInstantPreview(5_000, 5), RangeError);
});

test("Instant displays the supplied average reward for each account size", () => {
  const expected = new Map([
    [1_000, 13_840],
    [2_500, 29_475],
    [5_000, 47_462],
    [10_000, 82_692],
    [20_000, 141_850],
  ]);
  for (const [allocation, avgRewardUsdCents] of expected) {
    assert.equal(getInstantPreview(allocation, 1).avgRewardUsdCents, avgRewardUsdCents);
  }
});

test("each extra-account discount applies to the launch price and each line rounds to cents", () => {
  const two = getInstantPreview(5_000, 2);
  const three = getInstantPreview(5_000, 3);
  assert.equal(two.promoTotalCents, 20_872);
  assert.equal(two.savingsCents, 12_928);
  assert.equal(three.promoTotalCents, 30_209);
  assert.equal(three.savingsCents, 20_491);
});
