import { useCallback, useRef, useState } from "react";
import { Brand, DataState, Facts, Feedback, Journey } from "./components.jsx";
import { useResource } from "./hooks.js";
import { dateTime, label, moneyMinor, pathPart } from "./model.js";
import { partnerRequest } from "./transport.js";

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

export function PartnerReferralPage({ slug, onContinue, campaignId, voucherCode }) {
  const read = useCallback(signal => partnerRequest("/referrals/" + pathPart(slug), { signal }), [slug]);
  const resource = useResource(slug, read);
  return <Journey title="See your ACG Funded offer" brand={resource.data?.partner}>
    <DataState resource={resource}>{data => {
      const offer = campaignId ? data.campaigns?.find(campaign => campaign.campaignId === campaignId) : null;
      const unavailable = campaignId && !voucherCode && (!offer || offer.state && offer.state !== "ACTIVE")
        ? { code: "PARTNER_CAMPAIGN_UNAVAILABLE", message: "This offer is no longer available. You can review standard pricing for an eligible account." }
        : null;
      const referral = { attributionRef: data.attributionRef, expiresAt: data.expiresAt,
        ...(campaignId && { campaignId, voucherCode, unavailable }) };
      return <>
        {unavailable && <Feedback error={unavailable} />}
        {offer && !unavailable && <Facts facts={[["Approved discount", Number.isInteger(offer.discountBps) ? offer.discountBps / 100 + "%" : null],
          ["Audience", offer.audience && label(offer.audience)], ["Offer ends", offer.endsAt && dateTime(offer.endsAt)]]} />}
        <div className="px-actions">
          {onContinue && <button className="px-button" type="button" onClick={() => onContinue(referral)}>{unavailable ? "Review standard products" : "Explore eligible accounts"}</button>}
          <a className="px-button px-secondary" href="/partners">About ACG Partners</a>
        </div>
      </>;
    }}</DataState>
    {resource.error && <a className="px-button px-secondary" href="/">Explore ACG Funded</a>}
  </Journey>;
}
