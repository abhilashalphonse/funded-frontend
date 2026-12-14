import { useCallback, useRef, useState } from "react";
import { Brand, Facts, Feedback, Journey } from "./components.jsx";
import { useResource } from "./hooks.js";
import { dateTime, moneyMinor, pathPart } from "./model.js";
import { partnerRequest } from "./transport.js";
import { forgetReferral, saveReferralAttribution } from "../navigation.js";

import { promotionMayFallBack, validPromotion } from "./promotionQuote.js";

export function PromotionSummary({ quote }) {
  const { price, partner, product } = quote;
  const productName = product.productType === "INSTANT" ? "Instant Account" : product.productCode === "2step" ? "2-Step Challenge" : "1-Step Challenge";
  return <section className="mb-5 rounded-2xl border border-white/10 bg-[#15171a] px-5 py-4 text-white" aria-label="Institutional offer">
    <div className="mb-3 text-xs text-zinc-300">ACG Funded × <Brand identity={partner} /></div>
    <h2 className="text-xl font-semibold">{productName} · {new Intl.NumberFormat(undefined, { style: "currency", currency: price.currency, maximumFractionDigits: 0 }).format(product.accountSize)}</h2>
    <Facts facts={[
      ["Standard price", moneyMinor(price.standardMinor, price.currency)],
      ["Discount", moneyMinor(price.discountMinor, price.currency)],
      ["Payable", moneyMinor(price.amountMinor, price.currency)],
      ["Price reserved until", dateTime(quote.expiresAt)],
      ["Offer conditions", quote.conditions?.summary],
      ["Product revision", product.revision],
    ]} />
  </section>;
}

export function PromotionBoundary({ referral, product, user, getAccessToken, onSignIn, children }) {
  const attempt = useRef(null);
  const [submittedError, setSubmittedError] = useState(null);
  const [standard, setStandard] = useState(false);
  const campaignId = referral?.campaignId;
  const voucherCode = referral?.voucherCode;
  const signature = JSON.stringify([user?.id, campaignId, voucherCode, product]);
  const reserve = useCallback(async signal => {
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
    const quote = await partnerRequest("/partner-quotes", { scope: "payments", getAccessToken, method: "POST",
      body: { ...product, campaignId, ...(voucherCode && { voucherCode }) },
      idempotencyKey: attempt.current.key, signal,
    });
    if (!validPromotion(quote, campaignId, product)) throw new Error("The institutional quote could not be verified.");
    return quote;
  }, [signature, product, campaignId, voucherCode, getAccessToken]);
  const resource = useResource(user && campaignId && !standard && !referral?.unavailable ? signature : null, reserve);
  if (!campaignId) return children({ referralRef: referral?.attributionRef });
  if (standard) return children({ referralRef: referral.attributionRef, confirmStandard: true });
  const failure = submittedError || resource.error || referral.unavailable;
  if (failure) return <Journey title="Review your offer">
    <Feedback error={failure}>{failure.message || "The selected institutional offer is unavailable."}</Feedback>
    <div className="px-actions">
      {(promotionMayFallBack(failure) || referral.unavailable) && <button className="px-button" type="button" onClick={() => setStandard(true)}>Review standard pricing</button>}
      {!referral.unavailable && <button className="px-button px-secondary" type="button" onClick={() => {
        if (submittedError || resource.error?.code === "PARTNER_QUOTE_EXPIRED") attempt.current = null;
        setSubmittedError(null);
        resource.reload();
      }}>Check offer again</button>}
    </div>
  </Journey>;
  if (!user) return <Journey title="Verify your institutional offer">
    <p>Sign in to confirm the offer for your selected account.</p>
    <button className="px-button" type="button" onClick={onSignIn}>Sign in to ACG Funded</button>
  </Journey>;
  if (resource.loading || !resource.data) return <Journey title="Checking your institutional offer"><Feedback>Verifying the offer and payable amount…</Feedback></Journey>;
  return children({ promotion: resource.data, referralRef: referral.attributionRef, onPromotionFailure: setSubmittedError });
}

export function ReferralPreference({ slug, onComplete, retained }) {
  const browser = useRef(null);
  const [saving, setSaving] = useState(false);
  const [captureError, setCaptureError] = useState(null);
  async function keepReferral() {
    if (retained) return onComplete();
    setSaving(true);
    setCaptureError(null);
    try {
      browser.current ??= crypto.randomUUID();
      const result = await partnerRequest("/referrals/" + pathPart(slug), {
        method: "POST", body: { browserId: browser.current, consent: true },
      });
      if (!saveReferralAttribution(result)) {
        throw new Error("This browser could not save the referral.");
      }
      onComplete();
    } catch (error) {
      setCaptureError(error?.status === 404 ? "This referral link is unavailable." : "The referral could not be saved. You can still browse and purchase accounts.");
      setSaving(false);
    }
  }
  return <section aria-label="Referral preference" className="my-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-4 sm:px-5">
    <div className="max-w-xl">
      <h2 className="text-sm font-semibold">Partner referral</h2>
      <p className="mt-1 text-sm leading-5 text-zinc-400">{retained
        ? "This browser has a saved referral. Clearing it does not change any referral already linked to a verified account."
        : "Save this referral on this browser for up to 30 days. If you verify a new account during that time, an eligible referral is linked to it."}</p>
      {captureError && <p className="mt-2 text-sm text-rose-300" role="alert">{captureError}</p>}
    </div>
    <div className="px-actions">
      <button className="px-button" type="button" disabled={saving} onClick={() => void keepReferral()}>
        {saving ? "Saving…" : retained ? "Keep saved referral" : "Save referral"}
      </button>
      <button className="px-button px-secondary" type="button" disabled={saving} onClick={() => {
        if (retained) forgetReferral();
        onComplete();
      }}>{retained ? "Clear saved referral" : "Continue without saving"}</button>
    </div>
  </section>;
}
