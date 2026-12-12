import { useEffect, useState } from 'react';
import { supabase } from '../../supabaseClient.js';
import { getAnalyticsSessionId, getAttribution } from '../../utils/analytics.js';

const checkoutPath = (import.meta.env.VITE_API_URL || '') + '/api/instant/checkout';
const live = import.meta.env.VITE_INSTANT_LIVE_ENABLED === 'true';
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

async function checkoutRequest(path, token, { body, signal } = {}) {
  const response = await fetch(checkoutPath + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || 'Instant staging checkout is unavailable.');
  }
  return result.data;
}

function requestKey(customerId, quote) {
  return (live ? 'acg:instant-live:' : 'acg:instant-sandbox:') + [customerId, quote.allocationUsd, quote.accountCount, quote.pricingVersion, quote.termsDigest, quote.priceUsdCents].join(':');
}

function requestIdentity(customerId, quote) {
  const key = requestKey(customerId, quote);
  const existing = window.sessionStorage.getItem(key);
  if (existing) return existing;
  const id = crypto.randomUUID();
  window.sessionStorage.setItem(key, id);
  return id;
}

function orderMessage(order) {
  if (order.status === 'REFUNDED') return 'Your payment was refunded.';
  if (order.activationStatus === 'ACTIVE' && order.accountId) return order.accountCount > 1 ? 'Your Instant accounts are active.' : 'Your Instant account is active.';
  if (order.status === 'PAID') {
    return order.activationStatus === 'FAILED'
      ? 'Payment confirmed. Account activation requires a review.'
      : 'Payment confirmed. Your account is being provisioned.';
  }
  if (order.status === 'UNDERPAID') return 'NOWPayments reported a partial payment. Check the existing payment or contact support with the order ID.';
  if (order.status === 'EXPIRED' || order.instructions?.expired) return 'This payment quote expired. Check the existing payment if you already sent it.';
  if (order.status === 'FAILED') return 'NOWPayments did not confirm this payment. Check the existing order before trying again.';
  if (order.status === 'CREATED') return 'Payment instructions are pending. Refresh this order or contact support with the order ID.';
  return 'Waiting for verified payment confirmation.';
}

export default function InstantSandboxCheckout({ allocation, accountCount, onSignIn, onOpenAccount }) {
  const [view, setView] = useState({ status: 'loading' });
  const [accepted, setAccepted] = useState(false);
  const [order, setOrder] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [pollVersion, setPollVersion] = useState(0);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function loadQuote() {
      const { data: { session } } = await supabase.auth.getSession();
      if (controller.signal.aborted) return;
      if (!session) {
        setView({ status: 'signed-out' });
        return;
      }
      const [quote, pending] = await Promise.allSettled([
        checkoutRequest('/quote', session.access_token, {
          body: { allocationUsd: allocation, accountCount }, signal: controller.signal,
        }),
        checkoutRequest('/orders?allocationUsd=' + allocation + '&accountCount=' + accountCount, session.access_token, { signal: controller.signal }),
      ]);
      if (pending.status === 'rejected') throw pending.reason;
      if (quote.status === 'rejected' && !pending.value) throw quote.reason;
      if (!controller.signal.aborted) {
        setOrder(pending.value);
        setView({ status: 'quoted', quote: quote.value, session });
      }
    }
    loadQuote().catch(failure => {
      if (!controller.signal.aborted) setView({ status: 'error', message: failure.message });
    });
    return () => controller.abort();
  }, [allocation, accountCount]);

  const paymentId = order?.paymentId;
  const token = view.session?.access_token;
  useEffect(() => {
    if (!paymentId || !token) return undefined;
    const controller = new AbortController();
    let timer;
    let remaining = 30;
    async function poll() {
      try {
        const updated = await checkoutRequest('/orders/' + encodeURIComponent(paymentId), token, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setOrder(updated);
        if (updated.activationStatus === 'ACTIVE'
          || updated.activationStatus === 'FAILED'
          || ['REFUNDED', 'FAILED', 'EXPIRED', 'UNDERPAID'].includes(updated.status)) return;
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
  }, [paymentId, token, pollVersion]);

  async function submit(event) {
    event.preventDefault();
    if (!accepted || sending) return;
    setSending(true);
    setError('');
    try {
      const { quote, session } = view;
      const result = await checkoutRequest('/orders', session.access_token, {
        body: {
          allocationUsd: allocation, accountCount, acceptedTermsDigest: quote.termsDigest,
          pricingVersion: quote.pricingVersion, priceUsdCents: quote.priceUsdCents,
          requestId: requestIdentity(session.user.id, quote),
          attribution: getAttribution(), analyticsSessionId: getAnalyticsSessionId(),
        },
      });
      window.sessionStorage.setItem('acg:instant-request:' + result.paymentId, requestKey(session.user.id, quote));
      setOrder(result);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSending(false);
    }
  }

  async function checkProvider() {
    setSending(true);
    setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Sign in again to check your payment.');
      setOrder(await checkoutRequest('/orders/' + encodeURIComponent(paymentId) + '/reconcile', session.access_token, { body: {} }));
      setPollVersion(value => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSending(false);
    }
  }

  async function copyPaymentValue(label, value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label + ' copied.');
    } catch {
      setCopied('Select the value to copy it.');
    }
  }

  if (view.status === 'loading') return <p className="mt-4 text-sm text-zinc-300" role="status">Loading your quote…</p>;
  if (view.status === 'error') return <p className="mt-4 text-sm text-zinc-300" role="alert">{view.message}</p>;
  if (view.status === 'signed-out') {
    return (
      <div className="mt-4 text-sm text-zinc-300">
        <p>{live ? 'Sign in to continue.' : 'Sign in with a staging test account to continue.'}</p>
        {onSignIn && <button type="button" className="mt-3 min-h-11 underline underline-offset-2" onClick={onSignIn}>Sign in</button>}
      </div>
    );
  }
  if (order) {
    const instructions = order.instructions;
    return (
      <div className="mt-4 space-y-2 text-sm text-zinc-300">
        <p role="status">{orderMessage(order)}</p>
        <p className="break-all text-xs text-zinc-400">Order {order.paymentId}</p>
        {instructions?.address && (
          <div className="space-y-3 rounded-lg border border-white/10 p-3" aria-label="USDT payment instructions">
            {!live && <p className="text-xs text-zinc-400">Sandbox payment instructions · no real funds</p>}
            <dl className="space-y-2">
              <div><dt className="text-xs text-zinc-400">Network</dt><dd className="font-medium text-white">USDT · TRON (TRC20)</dd></div>
              <div><dt className="text-xs text-zinc-400">Exact amount</dt><dd className="font-medium tabular-nums text-white">{instructions.payAmount} USDT</dd></div>
              <div><dt className="text-xs text-zinc-400">Deposit address</dt><dd className="break-all font-mono text-xs leading-5 text-white">{instructions.address}</dd></div>
              {instructions.estimateExpiresAt && <div><dt className="text-xs text-zinc-400">Quote expiry</dt><dd>{new Date(instructions.estimateExpiresAt).toLocaleString()}</dd></div>}
            </dl>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="rounded border border-white/15 px-3 py-2" onClick={() => copyPaymentValue('Amount', instructions.payAmount)}>Copy amount</button>
              <button type="button" className="rounded border border-white/15 px-3 py-2" onClick={() => copyPaymentValue('Address', instructions.address)}>Copy address</button>
            </div>
            {copied && <p role="status" className="text-xs">{copied}</p>}
          </div>
        )}
        {onOpenAccount && (order.accountIds?.length ? order.accountIds : [order.accountId].filter(Boolean)).map((accountId, index) => <button key={accountId} type="button" className="min-h-11 rounded-lg bg-white px-3 font-semibold text-black" onClick={() => {
          const orderKey = 'acg:instant-request:' + order.paymentId;
          const stored = window.sessionStorage.getItem(orderKey);
          if (stored) window.sessionStorage.removeItem(stored);
          else if (view.quote) window.sessionStorage.removeItem(requestKey(view.session.user.id, view.quote));
          window.sessionStorage.removeItem(orderKey);
          onOpenAccount(accountId);
        }}>{order.accountCount > 1 ? `Open Instant account ${index + 1}` : 'Open Instant account'}</button>)}
        {!order.accountId && (order.canCheckProvider ? (
          <button type="button" className="min-h-11 underline underline-offset-2 disabled:opacity-50" onClick={checkProvider} disabled={sending}>
            {sending ? 'Checking NOWPayments…' : 'Check payment'}
          </button>
        ) : (
          <button type="button" className="min-h-11 underline underline-offset-2" onClick={() => setPollVersion(value => value + 1)}>Refresh order status</button>
        ))}
        {error && <p role="alert" className="leading-6">{error}</p>}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 text-sm text-zinc-300">
      <p className="font-medium text-white">{usd.format(view.quote.priceUsdCents / 100)} · {live ? 'USDT' : 'USDT sandbox'}</p>
      <details className="rounded-lg border border-white/10 p-3">
        <summary className="cursor-pointer">{live ? 'Instant offer terms' : 'Staging offer terms'}</summary>
        <p className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words leading-6">{view.quote.termsDocument}</p>
      </details>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} className="mt-1" required />
        <span>{live ? 'I accept the Instant offer terms and confirm this price.' : 'I accept the staging offer terms and confirm this test price.'}</span>
      </label>
      <button type="submit" disabled={!accepted || sending} className="min-h-11 w-full rounded-lg bg-white px-3 font-semibold text-brand-canvas disabled:opacity-40">
        {live ? (sending ? 'Starting payment…' : 'Get payment instructions') : (sending ? 'Starting sandbox payment…' : 'Get sandbox payment instructions')}
      </button>
      {error && <p role="alert" className="leading-6">{error}</p>}
    </form>
  );
}
