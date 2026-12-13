// The approved V5 prices are also available in the storefront while checkout
// is closed. Once checkout opens, the Funded quote remains authoritative.
export const INSTANT_PREVIEW_TIERS = Object.freeze([
  Object.freeze({ allocation: 1_000, standardFeeCents: 4_500, avgRewardUsdCents: 13_840 }),
  Object.freeze({ allocation: 2_500, standardFeeCents: 9_900, avgRewardUsdCents: 29_475 }),
  Object.freeze({ allocation: 5_000, standardFeeCents: 16_900, avgRewardUsdCents: 47_462 }),
  Object.freeze({ allocation: 10_000, standardFeeCents: 31_900, avgRewardUsdCents: 82_692 }),
  Object.freeze({ allocation: 20_000, standardFeeCents: 59_900, avgRewardUsdCents: 141_850 }),
]);

export const instantAccountsVisible = import.meta.env?.VITE_INSTANT_LIVE_ENABLED === 'true'
  || import.meta.env?.VITE_INSTANT_ACCOUNTS_PREVIEW === 'true';

export const instantCheckoutEnabled = import.meta.env?.VITE_INSTANT_LIVE_ENABLED === 'true'
  || import.meta.env?.VITE_INSTANT_STAGING_CHECKOUT === 'true';

export const INSTANT_PREVIEW_PROMO_PERCENT = 35;
export const INSTANT_SCALING_MAX = 25_000;
export const INSTANT_MINIMUM_REWARD_CREDIT = 7;

// The second and third accounts are discounted from the rounded launch price.
const previewQuantityDiscounts = [0, 10, 15];
export const INSTANT_PREVIEW_QUANTITIES = Object.freeze(previewQuantityDiscounts.map((_, index) => index + 1));

export function getInstantLaunchPriceCents(standardFeeCents) {
  return Math.round(standardFeeCents * (100 - INSTANT_PREVIEW_PROMO_PERCENT) / 100);
}

export function getInstantPreview(allocation, accountCount, approvedUnitPrices) {
  const tier = INSTANT_PREVIEW_TIERS.find(item => item.allocation === allocation);
  if (!tier || !INSTANT_PREVIEW_QUANTITIES.includes(accountCount)) {
    throw new RangeError("Choose a supported Instant account size and quantity.");
  }

  const launchPriceCents = approvedUnitPrices?.[0] ?? getInstantLaunchPriceCents(tier.standardFeeCents);
  const quantityPrices = previewQuantityDiscounts.map((discountPercent, index) => {
    const priceCents = approvedUnitPrices?.[index] ?? Math.round(launchPriceCents * (100 - discountPercent) / 100);
    return {
      discountPercent: approvedUnitPrices ? Math.max(0, Math.round(100 * (launchPriceCents - priceCents) / launchPriceCents)) : discountPercent,
      priceCents,
    };
  });
  const promoTotalCents = quantityPrices.slice(0, accountCount).reduce((total, { priceCents }) => total + priceCents, 0);
  const standardTotalCents = tier.standardFeeCents * accountCount;
  const grossCycleCap = allocation * 6 / 100;
  return {
    combinedAllocation: allocation * accountCount,
    quantityPrices,
    promoTotalCents,
    standardTotalCents,
    savingsCents: standardTotalCents - promoTotalCents,
    onDemandMinimum: allocation * 5 / 100,
    regularMinimum: allocation / 100,
    grossCycleCap,
    initialRewardMaximum: grossCycleCap * 80 / 100,
    advancedRewardMaximum: grossCycleCap * 90 / 100,
    avgRewardUsdCents: tier.avgRewardUsdCents,
  };
}
