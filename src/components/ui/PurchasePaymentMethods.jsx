import { Fragment, useEffect, useState } from 'react';

const api = import.meta.env.VITE_API_URL || '';
const upiApps = ['G Pay', 'PhonePe', 'Paytm'];

export function usePurchaseUpi(product, selection, enabled, getAccessToken, customerId) {
  const body = JSON.stringify(selection);
  const quoteKey = enabled && body ? JSON.stringify([product, customerId, body]) : null;
  const [eligibleQuote, setEligibleQuote] = useState(null);

  useEffect(() => {
    if (!quoteKey) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const token = product === 'instant' ? await getAccessToken() : null;
        if (controller.signal.aborted || (product === 'instant' && !token)) return;
        const path = product === 'instant' ? '/api/instant/checkout/quote' : '/api/payments/upi/quote';
        const response = await fetch(api + path, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token && { Authorization: 'Bearer ' + token }),
          },
          body,
          signal: controller.signal,
        });
        if (!response.ok) {
          if (!controller.signal.aborted) setEligibleQuote(null);
          return;
        }
        const { data } = await response.json();
        const eligible = product === 'instant' ? data?.upiQuote?.available : data?.available;
        if (!controller.signal.aborted) setEligibleQuote(eligible ? quoteKey : null);
      } catch {
        if (!controller.signal.aborted) setEligibleQuote(null);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [body, getAccessToken, product, quoteKey]);

  return quoteKey !== null && eligibleQuote === quoteKey;
}

export default function PurchasePaymentMethods({ upiAvailable, checkUpiAtCheckout = false }) {
  const methods = upiAvailable ? [...upiApps, 'USDT'] : ['USDT'];
  return (
    <p aria-label="Payment methods" className="mt-3 flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-0.5 text-xs leading-5 text-zinc-400">
      <span className="text-storefront-muted">Pay with</span>
      {methods.map(method => (
        <Fragment key={method}>
          <span aria-hidden="true" className="text-storefront-muted">·</span>
          <span>{method}</span>
        </Fragment>
      ))}
      {checkUpiAtCheckout && <span className="basis-full text-center text-storefront-muted">UPI availability confirmed at checkout</span>}
    </p>
  );
}
