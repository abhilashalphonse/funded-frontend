const fallbackCodes = new Set([
  "PARTNER_CAMPAIGN_EXPIRED", "PARTNER_CAMPAIGN_EXHAUSTED", "PARTNER_CAMPAIGN_SUSPENDED",
  "PARTNER_CAMPAIGN_SCHEDULED", "PARTNER_CAMPAIGN_CANCELLED", "PARTNER_CAMPAIGN_UNAVAILABLE",
  "PARTNER_VOUCHER_EXHAUSTED", "PARTNER_VOUCHERS_UNAVAILABLE", "PARTNER_VOUCHER_INVALID",
  "PARTNER_PRODUCT_INELIGIBLE", "PARTNER_PRODUCT_CLOSED", "PARTNER_PROMOTION_PRICE_UNSUPPORTED",
  "PARTNER_QUOTE_EXPIRED", "PARTNER_PROMOTIONS_DISABLED", "PARTNER_PROMOTIONS_UNAVAILABLE",
  "PARTNER_AUDIENCE_INELIGIBLE", "PARTNER_CUSTOMER_LIMIT", "PARTNER_RECORD_NOT_FOUND",
  "PARTNER_VOUCHER_EXPIRED", "PARTNER_VOUCHER_REISSUE_REQUIRED", "PARTNER_INSTANT_PROMOTION_UNAPPROVED",
  "PARTNER_RESERVATION_MISSING", "PARTNER_QUOTE_MISMATCH",
]);
export const promotionMayFallBack = error => fallbackCodes.has(error?.code);

export function validPromotion(quote, campaignId, product) {
  const values = [quote?.price?.standardMinor, quote?.price?.discountMinor, quote?.price?.amountMinor];
  return Boolean(quote?.quoteId && quote.campaignId === campaignId && quote.partner?.displayName && quote.price?.currency === "USD"
    && values.every(value => Number.isSafeInteger(value) && value > 0) && values[0] - values[1] === values[2]
    && Date.parse(quote.expiresAt) > Date.now() && quote.product?.productType === product.productType
    && quote.product.accountSize === (product.challengeDefinition?.accountSize ?? product.allocationUsd)
    && (product.productType !== "CHALLENGE" || quote.product.productCode === product.challengeDefinition?.step));
}
