import { useEffect, useState } from "react";
import { useAuth } from "../AuthContext.jsx";
import { getAnalyticsSessionId, getAttribution } from "../utils/analytics.js";
import { instantCheckoutEnabled } from "../utils/instantPreview.js";

const checkoutPath = (import.meta.env.VITE_API_URL || "") + "/api/instant/checkout";
export const instantLiveCheckout = import.meta.env.VITE_INSTANT_LIVE_ENABLED === "true";
const environment = instantLiveCheckout ? "live" : "sandbox";

async function checkoutRequest(path, token, { body, signal } = {}) {
  const response = await fetch(checkoutPath + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    const error = new Error(result?.message || "Instant checkout is unavailable.");
    error.status = response.status;
    error.code = result?.code;
    throw error;
  }
  return result.data;
}

function requestKey(customerId, quote, quoteId) {
  return "acg:instant-" + environment + ":" + [customerId, quote.allocationUsd, quote.accountCount, quote.pricingVersion,
    quote.termsDigest, quote.priceUsdCents, ...(quoteId ? [quoteId] : [])].join(":");
}

function requestIdentity(customerId, quote, quoteId) {
  const key = requestKey(customerId, quote, quoteId);
  const existing = window.sessionStorage.getItem(key);
  if (existing) return existing;
  const id = crypto.randomUUID();
  window.sessionStorage.setItem(key, id);
  return id;
}

function rememberOrder(orderKey, order) {
  if (order) window.sessionStorage.setItem(orderKey, order.paymentId);
}

async function recoverOrder(orderKey, allocation, accountCount, token, signal) {
  const savedId = window.sessionStorage.getItem(orderKey);
  if (savedId) {
    try {
      return await checkoutRequest("/orders/" + encodeURIComponent(savedId), token, { signal });
    } catch (error) {
      if (error.status !== 404) throw error;
      window.sessionStorage.removeItem(orderKey);
    }
  }
  const params = new URLSearchParams({ allocationUsd: allocation, accountCount });
  return checkoutRequest("/orders?" + params, token, { signal });
}

export async function recoverInstantCheckout({ allocation, accountCount, customerId, getAccessToken, signal }) {
  const token = await getAccessToken();
  if (!token) throw new Error("Sign in again to continue to checkout.");
  const orderKey = ["acg:instant-order", environment, customerId, allocation, accountCount].join(":");
  return recoverOrder(orderKey, allocation, accountCount, token, signal);
}

export default function useInstantCheckout({ allocation, accountCount, quoteId, referralRef, onPromotionFailure }) {
  const { user, getAccessToken } = useAuth();
  const customerId = user?.id;
  const orderKey = ["acg:instant-order", environment, customerId, allocation, accountCount].join(":");
  const [view, setView] = useState({ status: "loading" });
  const [order, setOrder] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [pollVersion, setPollVersion] = useState(0);
  const [quoteRevision, setQuoteRevision] = useState(0);

  useEffect(() => {
    if (!instantCheckoutEnabled || !customerId || !allocation) return undefined;
    const controller = new AbortController();
    async function loadCheckout() {
      const token = await getAccessToken();
      if (!token) throw new Error("Sign in again to continue to checkout.");
      // Recovery takes precedence over a fresh quote, even when sales are paused.
      const existing = await recoverOrder(orderKey, allocation, accountCount, token, controller.signal);
      if (controller.signal.aborted) return;
      if (existing) {
        rememberOrder(orderKey, existing);
        setOrder(existing);
        setView({ status: "ready" });
        return;
      }
      const quote = await checkoutRequest("/quote", token, {
        body: { allocationUsd: allocation, accountCount, ...(quoteId && { quoteId }) }, signal: controller.signal,
      });
      if (quote.paymentMethod !== "USDT_TRX") throw new Error("Instant payment is currently unavailable.");
      if (!controller.signal.aborted) setView({ status: "ready", quote });
    }
    loadCheckout().catch(failure => {
      if (controller.signal.aborted) return;
      if ((quoteId || referralRef) && failure.code?.startsWith("PARTNER_")) onPromotionFailure?.(failure);
      setView({ status: "error", message: failure.message });
    });
    return () => controller.abort();
  }, [allocation, accountCount, customerId, getAccessToken, orderKey, quoteRevision, quoteId, referralRef, onPromotionFailure]);

  const paymentId = order?.paymentId;
  useEffect(() => {
    if (!paymentId || !customerId || sending) return undefined;
    const controller = new AbortController();
    let timer;
    let remaining = 30;
    async function poll() {
      try {
        const token = await getAccessToken();
        if (!token || controller.signal.aborted) return;
        const updated = await checkoutRequest("/orders/" + encodeURIComponent(paymentId), token, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setOrder(updated);
        if (["ACTIVE", "FAILED"].includes(updated.activationStatus)
          || ["REFUNDED", "FAILED", "EXPIRED", "UNDERPAID"].includes(updated.status)) return;
      } catch {
        if (controller.signal.aborted) return;
      }
      if (--remaining > 0) timer = window.setTimeout(poll, 2000);
    }
    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [paymentId, customerId, getAccessToken, pollVersion, sending]);

  async function submit(paymentMethod) {
    const { quote } = view;
    if (!quote || order || sending) return;
    setSending(true);
    setError("");
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Sign in again to start your payment.");
      const result = await checkoutRequest("/orders", token, {
        body: {
          allocationUsd: allocation, accountCount, acceptedTermsDigest: quote.termsDigest,
          pricingVersion: quote.pricingVersion, priceUsdCents: quote.priceUsdCents,
          requestId: requestIdentity(customerId, quote, quoteId),
          ...(quoteId && { quoteId }),
          ...(referralRef && { referralRef }),
          paymentMethod,
          ...(paymentMethod === "UPI" && { upiQuoteToken: quote.upiQuote?.quoteToken }),
          attribution: getAttribution(), analyticsSessionId: getAnalyticsSessionId(),
        },
      });
      window.sessionStorage.setItem("acg:instant-request:" + result.paymentId, requestKey(customerId, quote, quoteId));
      rememberOrder(orderKey, result);
      setOrder(result);
      return result;
    } catch (failure) {
      if ((quoteId || referralRef) && failure.code?.startsWith("PARTNER_")) onPromotionFailure?.(failure);
      if (["UPI_QUOTE_EXPIRED", "INSTANT_QUOTE_CHANGED"].includes(failure.code)) refreshQuote();
      setError(failure.message);
    } finally {
      setSending(false);
    }
  }

  function refreshOrder() {
    setPollVersion(value => value + 1);
  }

  async function checkProvider() {
    setSending(true);
    setError("");
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Sign in again to check your payment.");
      setOrder(await checkoutRequest("/orders/" + encodeURIComponent(paymentId) + "/reconcile", token, { body: {} }));
      refreshOrder();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSending(false);
    }
  }

  function completeCheckout() {
    const mappingKey = "acg:instant-request:" + paymentId;
    const stored = window.sessionStorage.getItem(mappingKey);
    if (stored) window.sessionStorage.removeItem(stored);
    window.sessionStorage.removeItem(mappingKey);
    window.sessionStorage.removeItem(orderKey);
  }

  function refreshQuote() {
    setView({ status: "loading" });
    setQuoteRevision(revision => revision + 1);
  }

  return { view, order, sending, error, submit, refreshQuote, refreshOrder, checkProvider, completeCheckout };
}
