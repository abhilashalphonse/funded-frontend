import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, ChevronLeft, Lock, Mail, Check, AlertCircle, Bitcoin, QrCode, LogIn, Wallet } from "lucide-react";
import logo from "../assets/ACG.png";
import { useAuth } from "../AuthContext.jsx";
import useInstantCheckout, { instantLiveCheckout, recoverInstantCheckout } from "./useInstantCheckout.js";
import { getInstantPreview, instantCheckoutEnabled } from "../utils/instantPreview.js";
import { getAnalyticsSessionId, getAttribution, trackEvent } from "../utils/analytics.js";
import { PromotionBoundary, PromotionSummary } from "../partners/experience/Promotion.jsx";
import { promotionMayFallBack } from "../partners/experience/promotionQuote.js";
import { checkoutPriceMatches, isRefreshableCheckoutError, validCheckoutQuote } from "../utils/checkoutQuote.js";

const API_URL = import.meta.env.VITE_API_URL || "";
const STATUS = { IDLE: "IDLE", PROCESSING: "PROCESSING", ACTIVATING: "ACTIVATING", ACTIVE: "ACTIVE", ACTIVATION_FAILED: "ACTIVATION_FAILED" };

const formatAccountSize = (size) => Number.isFinite(size) ? `$${Math.round(size / 1000)}K` : "";
const formatMoney = (amount, currency = { symbol: "$" }) => {
  const symbol = currency?.symbol ?? "$";
  return `${symbol}${Number(amount ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const formatINR = (amount) => `₹${Number(amount ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function CheckoutHeader({ onSignIn, userEmail = "" }) {
  return (
    <header className="flex items-center justify-between gap-3 py-4 sm:py-5">
      <img src={logo} alt="ACG Funded" className="h-6 w-auto object-contain" />
      <div className="flex items-center gap-2 sm:gap-4">
        {userEmail
          ? <div className="max-w-[220px] truncate text-[12px] font-medium text-zinc-500">Signed in as <span className="text-zinc-300">{userEmail}</span></div>
          : <button type="button" onClick={onSignIn} className="flex min-h-10 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-zinc-500 hover:bg-white/[0.03] hover:text-white">
              <LogIn className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Already have an account?</span> Sign in
            </button>}
        <div className="hidden items-center gap-1.5 text-[12px] text-gray-400 sm:flex"><Lock className="h-3.5 w-3.5" /> Secure Checkout</div>
      </div>
    </header>
  );
}

function CheckoutCard({ children }) {
  return <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-white/[0.08] bg-[#0A0C12] p-6 sm:p-7">{children}</motion.div>;
}

function TraderPlatform() {
  return <div className="mt-6 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
    <span className="h-2 w-2 rounded-full bg-emerald-500" />
    <div><div className="text-sm font-semibold text-white">ACG Trader</div><div className="text-xs text-zinc-500">ACG trading platform</div></div>
  </div>;
}

function OrderTotal({ children }) {
  return <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3">
    <span className="font-semibold text-white">Total</span><span className="text-2xl font-semibold text-white">{children}</span>
  </div>;
}

function ChallengeSummary({ plan, promotion }) {
  const definition = plan.challengeDefinition;
  const rules = definition?.rules || {};
  const isTwoStep = definition?.step === "2step";
  const total = plan.pricingPreview?.finalPrice ?? 0;

  return (
    <CheckoutCard>
      <div className="mb-3 text-[11px] uppercase tracking-widest text-zinc-500">Your Challenge</div>
      <div className="text-4xl font-semibold tracking-tight text-white">{formatAccountSize(definition.accountSize)}</div>
      <div className="mt-1 text-sm text-zinc-400">{isTwoStep ? "2-Step Challenge" : "1-Step Challenge"}</div>

      <TraderPlatform />

      <div className="mt-6 border-t border-white/[0.06] pt-5">
        <div className="mb-1 text-[11px] uppercase tracking-widest text-zinc-500">Challenge Objectives</div>
        {isTwoStep ? <>
          <Row label="Phase 1 Target" value={`${rules.phase1ProfitTarget}%`} />
          <Row label="Phase 2 Target" value={`${rules.phase2ProfitTarget}%`} />
        </> : <Row label="Profit Target" value={`${rules.profitTarget}%`} />}
        <Row label="Daily Loss" value={`${rules.dailyLoss}%`} />
        <Row label="Max Loss" value={`${rules.maxLoss}%`} />
        <Row label="Minimum Trading Days" value={rules.minTradingDays} />
        <Row label="Profit Split" value={`${plan.commercialConfig?.profitSplit ?? 80}%`} />
      </div>

      {!promotion && <div className="mt-6 border-t border-white/[0.06] pt-5">
        <div className="flex items-center justify-between text-sm text-zinc-400"><span>Challenge</span><span className="text-white">{formatMoney(total, plan.pricingPreview?.currency === "USD" ? { symbol: "$" } : plan.currency)}</span></div>
        <OrderTotal>{formatMoney(total)}</OrderTotal>
      </div>}
    </CheckoutCard>
  );
}

function Row({ label, value }) {
  return <div className="flex items-center justify-between border-b border-white/[0.05] py-2.5 last:border-0"><span className="text-xs text-zinc-500">{label}</span><span className="text-sm font-medium text-white">{value}</span></div>;
}

function EmailField({ email, onChange, locked = false, product = "This challenge" }) {
  return <div className="space-y-1.5">
    <label className="text-[11px] uppercase tracking-widest text-zinc-500" htmlFor="checkout-email">Email</label>
    <div className="relative"><Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" />
      <input id="checkout-email" type="email" autoComplete="email" value={email} onChange={(e) => onChange(e.target.value)} readOnly={locked} placeholder="you@example.com" className="w-full rounded-lg border border-white/[0.09] bg-white/[0.02] py-2.5 pl-10 pr-3.5 text-[13.5px] text-white outline-none placeholder:text-zinc-600 focus:border-white/30 read-only:cursor-default read-only:text-zinc-400" />
    </div>
    <p className="text-[11px] text-zinc-600">{locked ? `${product} will be linked to your signed-in account.` : "Use the email you want to use for your ACG account."}</p>
  </div>;
}

function PaymentMethodSelector({ method, onChange, upiDisabled = false, methods = [
    { id: "UPI", label: "UPI", icon: QrCode, disabled: upiDisabled },
    { id: "CRYPTO", label: "Crypto", icon: Bitcoin, disabled: false },
  ] }) {
  return (
    <div className={`grid gap-2 ${methods.length > 1 ? "grid-cols-2" : "grid-cols-1"}`} role="group" aria-label="Payment methods">
      {methods.map((item) => {
        const active = method === item.id;
        const Icon = item.icon;
        const Option = onChange ? "button" : "div";
        return (
          <Option
            key={item.id}
            {...(onChange && { type: "button", disabled: item.disabled, onClick: () => onChange(item.id), "aria-pressed": active })}
            className={`flex min-h-12 items-center justify-between rounded-lg border px-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${active ? "border-white bg-white text-black" : "border-white/[0.09] bg-white/[0.01] text-zinc-400 hover:text-white"}`}
          >
            <span className="flex items-center gap-2 text-xs font-semibold">
              <Icon className="h-4 w-4" />
              {item.label}
            </span>
            {active && <Check aria-hidden="true" className="h-3.5 w-3.5" />}
          </Option>
        );
      })}
    </div>
  );
}

function UpiPaymentPanel({ quote, loading, error, product = "challenge" }) {
  return (
    <div className="rounded-lg border border-white/[0.09] bg-white/[0.015] p-5">
      <div className="mb-3 flex items-center gap-2 text-[11px] uppercase tracking-widest text-zinc-500"><QrCode className="h-4 w-4" /> UPI Payment</div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-white">Pay in Indian Rupees</p>
          <p className="mt-1 text-xs text-zinc-500">Secure UPI payment</p>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-widest text-zinc-600">Amount payable</div>
          {loading
            ? <div className="mt-1 flex items-center justify-end gap-1.5 text-sm text-zinc-400"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Calculating…</div>
            : error
              ? <div className="mt-1 text-xs text-amber-400">Unavailable</div>
              : <div className="mt-1 text-xl font-semibold tracking-tight text-white">{formatINR(quote?.providerAmount)} <span className="text-xs font-medium text-zinc-500">INR</span></div>}
        </div>
      </div>
      {error
        ? <p className="mt-4 text-xs leading-relaxed text-amber-400">{error}</p>
        : <p className="mt-4 text-xs leading-relaxed text-zinc-500">Your {product} is priced in USD. The INR amount shown above is calculated securely by the server.</p>}
    </div>
  );
}

function CryptoPaymentPanel({ method, onMethodChange }) {
  return <div className="rounded-lg border border-white/[0.09] bg-white/[0.015] p-5">
    <div className="mb-3 flex items-center gap-2 text-[11px] uppercase tracking-widest text-zinc-500"><Bitcoin className="h-4 w-4" /> Crypto Payment</div>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {[{ id: "BTC", label: "Bitcoin (BTC)" }, { id: "USDT_TRX", label: "USDT · TRC20" }].map((coin) => (
        <button key={coin.id} type="button" onClick={() => onMethodChange(coin.id)} className={`rounded-lg border px-3 py-3 text-left text-xs font-semibold transition-colors ${method === coin.id ? "border-white bg-white text-black" : "border-white/[0.09] text-zinc-400 hover:text-white"}`}>
          {coin.label}
        </button>
      ))}
    </div>
    <p className="mt-4 text-xs leading-relaxed text-zinc-500">You'll be redirected to the secure crypto payment page. The backend calculates the final price before payment.</p>
  </div>;
}

function Terms({ checked, onChange, children }) {
  return <label className="flex cursor-pointer items-start gap-2.5 text-xs text-zinc-500">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-white" />
    {children || <span>I agree to the <span className="text-zinc-300">Terms & Conditions</span> and <span className="text-zinc-300">Refund Policy</span>.</span>}
  </label>;
}

function PaymentButton({ children, ...props }) {
  return <button type="button" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-2 text-[13.5px] font-semibold uppercase tracking-wide text-black hover:bg-neutral-200 disabled:opacity-40" {...props}>{children}</button>;
}

function PaymentStatusCard({ title, message, tone, children }) {
  const Icon = tone === "success" ? Check : tone === "warning" ? AlertCircle : Loader2;
  const border = tone === "success" ? "border-emerald-500/20" : tone === "warning" ? "border-amber-500/20" : "border-white/[0.08]";
  const iconColor = tone === "success" ? "text-emerald-400" : tone === "warning" ? "text-amber-400" : "animate-spin text-white";
  return <div className={"rounded-2xl border bg-[#0A0C12] p-6 sm:p-7 " + border}>
    <Icon aria-hidden="true" className={"mb-3 h-6 w-6 " + iconColor} />
    <h2 className="text-xl font-semibold text-white">{title}</h2>
    <p role="status" className="mt-2 text-sm text-zinc-400">{message}</p>
    {children}
  </div>;
}

function openUpiPaymentWindow() {
  const paymentWindow = window.open("about:blank", "_blank");
  if (paymentWindow) paymentWindow.opener = null;
  return paymentWindow;
}

function PaymentSection({ plan, email, onEmailChange, emailLocked = false, onSignIn, getAccessToken, isAuthenticated = false, onDashboard, onSetupAccount, onPriceChanged, promotion, referralRef, onPromotionFailure }) {
  const [method, setMethod] = useState("UPI");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [status, setStatus] = useState(STATUS.IDLE);
  const [notice, setNotice] = useState("");
  const [paymentId, setPaymentId] = useState(null);
  const [statusToken, setStatusToken] = useState(null);
  const [upiQuote, setUpiQuote] = useState(null);
  const [upiQuoteRevision, setUpiQuoteRevision] = useState(0);
  const [upiQuoteLoading, setUpiQuoteLoading] = useState(false);
  const [upiQuoteError, setUpiQuoteError] = useState("");
  const [upiUnavailable, setUpiUnavailable] = useState(null);
  const [activatedAccountId, setActivatedAccountId] = useState("");

  const definition = plan.challengeDefinition;
  const commercial = plan.commercialConfig;
  const emailValid = /^\S+@\S+\.\S+$/.test(email.trim());
  const amount = plan.pricingPreview?.finalPrice ?? 0;
  const upiReady = method !== "UPI" || (Boolean(upiQuote?.providerAmount) && !upiQuoteLoading && !upiQuoteError);
  const canSubmit = emailValid && termsAccepted && status !== STATUS.PROCESSING && upiReady;

  useEffect(() => {
    let active = true;
    setUpiQuoteLoading(true);
    setUpiQuoteError("");
    setUpiUnavailable(null);

    const loadQuote = async () => {
      try {
        const token = promotion ? await getAccessToken() : null;
        if (promotion && !token) throw new Error("Sign in again to verify the institutional offer.");
        const response = await fetch(`${API_URL}/api/payments/upi/quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
          body: JSON.stringify({
            challengeDefinition: definition,
            commercialConfig: commercial,
            ...(promotion && { quoteId: promotion.quoteId }),
          }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok || !payload?.data) {
          const error = Object.assign(new Error(payload?.message || "Unable to calculate the INR amount."), { code: payload?.code });
          if (promotion && promotionMayFallBack(error)) {
            onPromotionFailure(error);
            return;
          }
          throw error;
        }

        if (payload.data.available === false) {
          setUpiQuote(null);
          setUpiUnavailable(payload.data);
          setMethod(current => current === "UPI" ? "BTC" : current);
          const max = Number(payload.data.maxProviderAmount);
          setNotice(
            Number.isFinite(max)
              ? `UPI is available for payments up to ${formatINR(max)} INR. Please use Crypto for this purchase.`
              : "UPI is unavailable for this purchase. Please use Crypto.",
          );
          return;
        }

        if (promotion && (payload.data.commerceQuote?.quoteId !== promotion.quoteId
          || payload.data.commerceQuote?.price?.amountMinor !== promotion.price.amountMinor)) {
          throw new Error("The UPI quote could not be matched to the institutional offer.");
        }
        if (!payload.data.providerAmount || !payload.data.quoteToken) {
          throw new Error("Unable to calculate the INR amount.");
        }

        setUpiUnavailable(null);
        setUpiQuote(payload.data);
      } catch (error) {
        if (active) {
          setUpiQuote(null);
          setUpiQuoteError(error?.message || "Unable to calculate the INR amount.");
        }
      } finally {
        if (active) setUpiQuoteLoading(false);
      }
    };

    void loadQuote();
    return () => { active = false; };
  }, [definition, commercial, upiQuoteRevision, promotion, getAccessToken, onPromotionFailure]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const returnedPaymentId = params.get("payment") || paymentId;
    const returnedStatusToken = params.get("token")
      || statusToken
      || (returnedPaymentId ? window.sessionStorage.getItem(`acg:payment-status:${returnedPaymentId}`) : null);
    if (!returnedPaymentId || !returnedStatusToken) return undefined;

    if (returnedPaymentId !== paymentId) setPaymentId(returnedPaymentId);
    if (returnedStatusToken !== statusToken) setStatusToken(returnedStatusToken);
    setStatus(STATUS.PROCESSING);

    let active = true;
    let interval = null;
    const stopPolling = () => {
      if (interval) window.clearInterval(interval);
      interval = null;
    };
    const check = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/payments/${encodeURIComponent(returnedPaymentId)}/status?token=${encodeURIComponent(returnedStatusToken)}`,
          { cache: "no-store" },
        );
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok) throw new Error(data?.message || "Unable to check payment status.");

        if (data?.data?.status === "PAID") {
          const activationStatus = data?.data?.activation?.status;
          if (activationStatus === "ACTIVE" && data?.data?.accountId) {
            setActivatedAccountId(data.data.accountId);
            setStatus(STATUS.ACTIVE);
            setNotice("Payment confirmed and your ACG Trader challenge is active.");
            stopPolling();
          } else if (activationStatus === "FAILED") {
            setStatus(STATUS.ACTIVATION_FAILED);
            setNotice("Payment confirmed, but trading-account activation needs to be retried.");
            stopPolling();
          } else {
            setStatus(STATUS.ACTIVATING);
            setNotice("Payment confirmed. Activating your ACG Trader challenge...");
          }
        } else if (["FAILED", "EXPIRED", "UNDERPAID", "REFUNDED"].includes(data?.data?.status)) {
          setStatus(STATUS.IDLE);
          setNotice(`Payment status: ${data.data.status}.`);
          stopPolling();
        } else {
          setNotice("Waiting for secure payment confirmation...");
        }
      } catch (error) {
        if (active) setNotice(error?.message || "Unable to check payment status. Please refresh in a moment.");
      }
    };

    void check();
    interval = window.setInterval(check, 5000);
    return () => { active = false; stopPolling(); };
  }, [paymentId, statusToken]);

  useEffect(() => {
    if (status !== STATUS.ACTIVE || !activatedAccountId || !isAuthenticated) return undefined;
    const timer = window.setTimeout(() => {
      onDashboard?.(activatedAccountId);
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [status, activatedAccountId, isAuthenticated, onDashboard]);

  const createPayment = async () => {
    if (!canSubmit) return;
    if (promotion && Date.parse(promotion.expiresAt) <= Date.now()) {
      onPromotionFailure(Object.assign(new Error("Your institutional offer expired. Review the current price to continue."), { code: "PARTNER_QUOTE_EXPIRED" }));
      return;
    }
    const isUpi = method === "UPI";
    if (isUpi && (!upiQuote?.expiresAt || Date.now() >= Number(upiQuote.expiresAt))) {
      setUpiQuote(null);
      setNotice("UPI quote expired. Refreshing the amount.");
      setUpiQuoteRevision(value => value + 1);
      return;
    }
    const paymentWindow = isUpi ? openUpiPaymentWindow() : null;
    if (isUpi && !paymentWindow) {
      setNotice("Your browser blocked the secure payment window. Allow pop-ups for ACG Funded and try again.");
      return;
    }

    setStatus(STATUS.PROCESSING);
    setNotice("");
    void trackEvent("checkout_submitted", {
      step: definition?.step,
      accountSize: definition?.accountSize,
      paymentMethod: method,
      amount,
    }, { entryIntent: "paid" });
    try {
      const token = await getAccessToken?.().catch(() => null);
      if (promotion && !token) throw new Error("Sign in again to pay with this institutional offer.");
      const response = await fetch(`${API_URL}${isUpi ? "/api/payments/upi/create" : "/api/payments/crypto/create"}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-acg-session-id": getAnalyticsSessionId(),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          email,
          challengeDefinition: definition,
          commercialConfig: commercial,
          confirmedPrice: amount,
          confirmedPricingVersion: plan.pricingPreview?.pricingVersion,
          ...(promotion && { quoteId: promotion.quoteId }),
          ...(token && referralRef && { referralRef }),
          ...(isUpi ? { quoteToken: upiQuote?.quoteToken } : { paymentMethod: method }),
          analyticsSessionId: getAnalyticsSessionId(),
          attribution: getAttribution(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.data?.checkoutUrl || !data?.data?.statusToken) {
        const error = new Error(data?.message || "Unable to create payment.");
        error.code = data?.code;
        throw error;
      }
      setPaymentId(data.data.paymentId);
      setStatusToken(data.data.statusToken);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("acg:lastCheckoutEmail", email.trim().toLowerCase());
        window.sessionStorage.setItem(`acg:payment-status:${data.data.paymentId}`, data.data.statusToken);
      }

      if (isUpi) {
        if (!paymentWindow) throw new Error("Your browser blocked the secure payment window. Allow pop-ups for ACG Funded and try again.");
        paymentWindow.location.replace(data.data.checkoutUrl);
        setNotice("Complete the UPI payment in the secure payment window. This page will update automatically.");
        return;
      }

      window.location.href = data.data.checkoutUrl;
    } catch (error) {
      if (typeof paymentWindow !== "undefined" && paymentWindow && !paymentWindow.closed) paymentWindow.close();
      setStatus(STATUS.IDLE);
      if (promotion && promotionMayFallBack(error)) {
        onPromotionFailure(error);
        return;
      }
      if (["CHECKOUT_PRICE_CHANGED", "CHECKOUT_PRICE_CONFIRMATION_REQUIRED", "INVALID_CHALLENGE_CONFIGURATION"].includes(error.code)) {
        onPriceChanged?.();
      } else if (isUpi && isRefreshableCheckoutError(error.code)) {
        setUpiQuote(null);
        setUpiQuoteRevision(value => value + 1);
      }
      setNotice(isRefreshableCheckoutError(error.code) ? "Checkout quote updated. Review and retry." : error.message || "Payment could not be started.");
      void trackEvent("payment_failed", {
        stage: "payment_create",
        paymentMethod: method,
        accountSize: definition?.accountSize,
        message: error?.message || "Payment could not be started.",
      }, { entryIntent: "paid" });
    }
  };

  if (status === STATUS.ACTIVE) {
    const program = definition?.step === "2step" ? "2-Step Challenge" : "1-Step Challenge";
    return <PaymentStatusCard tone="success" title="Challenge active" message={`${formatAccountSize(definition?.accountSize)} · ${program}`}>
      <div className="mt-5 rounded-lg border border-white/[0.07] bg-black/20 px-4 py-3 text-sm">
        <div className="flex justify-between gap-4"><span className="text-zinc-600">Account</span><span className="font-mono font-semibold text-white">{activatedAccountId || "Ready"}</span></div>
        <div className="mt-2 flex justify-between gap-4"><span className="text-zinc-600">Platform</span><span className="font-semibold text-white">ACG Trader</span></div>
        <div className="mt-2 flex justify-between gap-4"><span className="text-zinc-600">Status</span><span className="font-semibold text-emerald-400">Active</span></div>
      </div>
      {isAuthenticated
        ? <>
            <p className="mt-4 text-sm text-zinc-500">Taking you to your dashboard…</p>
            <button type="button" onClick={() => onDashboard?.(activatedAccountId)} className="mt-5 w-full rounded-lg bg-white px-4 py-3 text-sm font-semibold text-black">Go to Dashboard</button>
          </>
        : <>
            <p className="mt-4 text-sm leading-6 text-zinc-500">Your purchase is secured to <span className="text-zinc-300">{email}</span>. Set up your ACG Funded account with this email to access your Challenge.</p>
            <button type="button" onClick={() => onSetupAccount?.(email, activatedAccountId)} className="mt-5 w-full rounded-lg bg-white px-4 py-3 text-sm font-semibold text-black">Set Up My Account</button>
          </>}
    </PaymentStatusCard>;
  }

  if (status === STATUS.ACTIVATING) {
    return <PaymentStatusCard title="Activating challenge" message="Payment is confirmed. We're provisioning your ACG Trader account now." />;
  }

  if (status === STATUS.ACTIVATION_FAILED) {
    return <PaymentStatusCard tone="warning" title="Payment confirmed" message={"Your payment is safe, but account activation did not complete. The backend will retry provisioning; if it persists, contact support with payment ID " + paymentId + "."} />;
  }

  return <CheckoutCard>
    <div className="mb-1 text-[11px] uppercase tracking-widest text-zinc-500">Payment</div>
    <p className="mb-6 text-xs text-zinc-500">Complete your payment to activate your challenge.</p>
    <div className="space-y-5">
      <EmailField email={email} onChange={onEmailChange} locked={emailLocked} />
      <PaymentMethodSelector
        method={method === "UPI" ? "UPI" : "CRYPTO"}
        upiDisabled={Boolean(upiUnavailable)}
        onChange={(next) => setMethod(next === "UPI" ? "UPI" : "BTC")}
      />
      {method === "UPI" ? <UpiPaymentPanel quote={upiQuote} loading={upiQuoteLoading} error={upiQuoteError} /> : <CryptoPaymentPanel method={method} onMethodChange={setMethod} />}
      {upiUnavailable && (
        <div className="rounded-md border border-amber-500/20 bg-amber-500/[0.05] px-3 py-2.5 text-xs text-amber-300">
          UPI is available for payments up to {formatINR(upiUnavailable.maxProviderAmount)} INR. Please use Crypto for this purchase.
        </div>
      )}
      <Terms checked={termsAccepted} onChange={setTermsAccepted} />
      {notice && <div className="flex items-start gap-2 rounded-md border border-white/[0.1] bg-white/[0.03] px-3 py-2.5 text-xs text-zinc-300"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{notice}</span></div>}
      <PaymentButton onClick={createPayment} disabled={!canSubmit}>
        {status === STATUS.PROCESSING ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating secure payment...</> : method === "UPI" ? `Pay ${formatINR(upiQuote?.providerAmount)} INR with UPI →` : `Pay ${formatMoney(amount, { symbol: "$" })} with ${method === "BTC" ? "BTC" : "USDT TRC20"} →`}
      </PaymentButton>
      {paymentId && <p className="text-center text-[10px] text-zinc-700">Payment ID: {paymentId}</p>}
      <div className="space-y-1.5 text-xs text-zinc-500"><div className="flex items-center gap-1.5"><Lock className="h-3 w-3" /> Secure {method === "UPI" ? "UPI" : "crypto"} payment</div><div className="flex items-center gap-1.5"><Check className="h-3 w-3" /> Challenge activated after confirmation</div><div className="flex items-center gap-1.5"><Check className="h-3 w-3" /> ACG Trader access after activation</div></div>
    </div>
  </CheckoutCard>;
}

function PaymentReturn({ onHome, onDashboard, onSetupAccount, isAuthenticated = false, email = "" }) {
  const [state, setState] = useState({ status: "PROCESSING", message: "Checking your payment…", paymentId: null, accountId: "" });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentId = params.get("payment");
    const statusToken = params.get("token")
      || (paymentId ? window.sessionStorage.getItem(`acg:payment-status:${paymentId}`) : null);
    if (params.get("status") === "cancelled") {
      void trackEvent("payment_cancelled", { paymentId }, { entryIntent: "paid" });
    }
    if (!paymentId || !statusToken) {
      setState({ status: "ERROR", message: "Payment reference is missing or invalid.", paymentId: null });
      return undefined;
    }

    let active = true;
    let interval = null;
    const stopPolling = () => {
      if (interval) window.clearInterval(interval);
      interval = null;
    };
    const check = async () => {
      try {
        const response = await fetch(`${API_URL}/api/payments/${encodeURIComponent(paymentId)}/status?token=${encodeURIComponent(statusToken)}`, { cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok) throw new Error(payload?.message || "Unable to check payment status.");

        const payment = payload?.data || {};
        if (payment.status === "PAID" && payment.activation?.status === "ACTIVE" && payment.accountId) {
          setState({ status: "ACTIVE", message: "Your ACG Trader challenge is active.", paymentId, accountId: payment.accountId });
          stopPolling();
          return;
        }
        if (payment.status === "PAID" && payment.activation?.status === "FAILED") {
          setState({ status: "ACTIVATION_FAILED", message: "Payment is confirmed, but account activation needs attention.", paymentId, accountId: "" });
          stopPolling();
          return;
        }
        if (payment.status === "PAID") {
          setState({ status: "ACTIVATING", message: "Payment confirmed. Activating your ACG Trader challenge…", paymentId, accountId: "" });
          return;
        }
        if (["FAILED", "EXPIRED", "UNDERPAID", "REFUNDED"].includes(payment.status)) {
          setState({ status: "ERROR", message: `Payment status: ${payment.status}.`, paymentId, accountId: "" });
          stopPolling();
          return;
        }
        setState({ status: "PROCESSING", message: "Waiting for payment confirmation…", paymentId, accountId: "" });
      } catch (error) {
        if (active) setState({ status: "ERROR", message: error?.message || "Unable to check payment status.", paymentId, accountId: "" });
      }
    };

    void check();
    interval = window.setInterval(check, 5000);
    return () => {
      active = false;
      stopPolling();
    };
  }, []);

  const complete = state.status === "ACTIVE";

  useEffect(() => {
    if (!complete || !state.accountId || !isAuthenticated) return undefined;
    const timer = window.setTimeout(() => onDashboard?.(state.accountId), 1600);
    return () => window.clearTimeout(timer);
  }, [complete, state.accountId, isAuthenticated, onDashboard]);
  return (
    <section className="grid min-h-screen place-items-center bg-[#05060A] px-5 font-sans text-zinc-300">
      <div className="w-full max-w-lg rounded-2xl border border-white/[0.08] bg-[#0A0C12] p-7">
        {complete
          ? <Check className="mb-4 h-7 w-7 text-emerald-400" />
          : state.status === "ERROR" || state.status === "ACTIVATION_FAILED"
            ? <AlertCircle className="mb-4 h-7 w-7 text-amber-400" />
            : <Loader2 className="mb-4 h-7 w-7 animate-spin text-white" />}
        <h1 className="text-2xl font-semibold text-white">{complete ? "Challenge active" : "Payment status"}</h1>
        <p className="mt-2 text-sm text-zinc-400">{state.message}</p>
        {state.paymentId && <p className="mt-3 text-[10px] text-zinc-600">Payment ID: {state.paymentId}</p>}
        {complete && state.accountId && <div className="mt-4 rounded-lg border border-white/[0.07] bg-black/20 px-4 py-3"><div className="flex justify-between gap-4 text-sm"><span className="text-zinc-600">Account</span><span className="font-mono font-semibold text-white">{state.accountId}</span></div></div>}
        {complete && <p className="mt-4 text-sm text-zinc-500">{isAuthenticated ? "Taking you to your dashboard…" : `Set up your ACG Funded account with ${email || "your purchase email"} to access this Challenge.`}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          {complete && isAuthenticated && <button type="button" onClick={() => onDashboard?.(state.accountId)} className="rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black">Go to Dashboard</button>}
          {complete && !isAuthenticated && <button type="button" onClick={() => onSetupAccount?.(email, state.accountId)} className="rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black">Set Up My Account</button>}
          <button type="button" onClick={onHome} className="rounded-lg border border-white/[0.1] px-4 py-2.5 text-sm text-zinc-300">Homepage</button>
        </div>
      </div>
    </section>
  );
}

function CheckoutLayout({ onBack, onSignIn, userEmail, instant = false, summary, payment }) {
  return <main aria-label="Checkout" className="relative min-h-screen bg-[#05060A] font-sans text-zinc-300">
    <div className="relative z-10 mx-auto w-full max-w-[1240px] px-5 sm:px-8">
      <CheckoutHeader onSignIn={onSignIn} userEmail={userEmail} />
      <div className="mb-8 sm:mb-10">
        <button type="button" onClick={onBack} className="mb-5 flex min-h-8 items-center gap-1.5 text-[12.5px] text-neutral-500 hover:text-white">
          <ChevronLeft className="h-3.5 w-3.5" /> {instant ? "Change Instant selection" : "Change challenge"}
        </button>
        <div className="text-[11px] uppercase tracking-[0.2em] text-zinc-500">{instant ? "ACG Instant" : "Challenge Activation"}</div>
        <h1 className="mt-3 text-[28px] font-semibold tracking-tight text-white sm:text-4xl">{instant ? "Complete your Instant order" : "Complete your challenge"}</h1>
        <p className="mt-1.5 text-sm text-zinc-500">You're one step away from trading.</p>
      </div>
      <div className="grid grid-cols-1 gap-6 pb-20 lg:grid-cols-2">
        <div className="order-2 min-w-0 lg:order-1">{summary}</div>
        <div className="order-1 min-w-0 lg:order-2">{payment}</div>
      </div>
      <div className="pb-10 text-center text-[11px] text-zinc-600">ACG Funded · <a href="mailto:support@acgfunded.com" className="hover:text-zinc-400">Support</a></div>
    </div>
  </main>;
}

function InstantOrderSummary({ selection, quote, order, user }) {
  if (!selection) return null;
  const { allocation, accountCount } = selection;
  const size = allocation.toLocaleString("en-US");
  const approvedPricing = getInstantPreview(allocation, accountCount);
  // Line-item amounts are safe to show only when they reconcile with the server quote.
  // Recovery uses the amount captured on the existing order.
  const showBreakdown = !order && quote?.priceUsdCents === approvedPricing.promoTotalCents;
  const total = order?.amount ?? (quote ? quote.priceUsdCents / 100 : null);
  const title = accountCount === 1 ? "$" + size + " Instant Account" : accountCount + " × $" + size + " Instant Accounts";
  return <CheckoutCard>
    <div className="mb-3 text-[11px] uppercase tracking-widest text-zinc-500">Order summary</div>
    <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{title}</h2>
    <p className="mt-1 text-sm text-zinc-400">One-time fee{accountCount > 1 ? " · Independent trading accounts" : ""}</p>
    <TraderPlatform />
    <div className="mt-6 border-t border-white/[0.06] pt-5">
      {showBreakdown && <>
        <div className="text-[11px] uppercase tracking-widest text-zinc-500">Accounts</div>
        {approvedPricing.quantityPrices.slice(0, accountCount).map(({ priceCents, discountPercent }, index) => (
          <Row key={index} label={["1st account", "2nd account", "3rd account"][index] + (discountPercent ? " · " + discountPercent + "% off" : " · Launch price")} value={formatMoney(priceCents / 100)} />
        ))}
      </>}
      {total !== null ? <OrderTotal>{formatMoney(total)}</OrderTotal> : <p className="text-sm text-zinc-400">{user ? "Your total appears when your quote is available." : "Sign in to confirm your total."}</p>}
    </div>
  </CheckoutCard>;
}

const instantUsdtMethod = { id: "USDT_TRX", label: "USDT · TRC20", icon: Wallet };
const instantUpiMethod = { id: "UPI", label: "UPI · INR", icon: QrCode };

function InstantPaymentInstructions({ instructions }) {
  const [copied, setCopied] = useState("");
  async function copy(label, value) {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(label + " copied.");
    } catch {
      setCopied("Select the value to copy it.");
    }
  }

  return <div className="mt-4 space-y-3 rounded-lg border border-white/[0.09] bg-white/[0.015] p-4" aria-label="USDT payment instructions" role="group">
    {!instantLiveCheckout && <p className="text-xs text-zinc-400">Sandbox payment instructions · no real funds</p>}
    <dl className="space-y-2.5">
      <div><dt className="text-xs text-zinc-400">Network</dt><dd className="text-sm font-medium text-white">USDT · TRON (TRC20)</dd></div>
      <div><dt className="text-xs text-zinc-400">Exact amount</dt><dd className="text-sm font-medium tabular-nums text-white">{instructions.payAmount} USDT</dd></div>
      <div><dt className="text-xs text-zinc-400">Deposit address</dt><dd className="break-all font-mono text-xs leading-5 text-white">{instructions.address}</dd></div>
      {instructions.estimateExpiresAt && <div><dt className="text-xs text-zinc-400">Quote expiry</dt><dd className="text-sm">{new Date(instructions.estimateExpiresAt).toLocaleString()}</dd></div>}
    </dl>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="min-h-10 rounded-md border border-white/15 px-3 text-xs" onClick={() => copy("Amount", instructions.payAmount)}>Copy amount</button>
      <button type="button" className="min-h-10 rounded-md border border-white/15 px-3 text-xs" onClick={() => copy("Address", instructions.address)}>Copy address</button>
    </div>
    {copied && <p role="status" className="text-xs">{copied}</p>}
  </div>;
}

function InstantPaymentStatus({ checkout, onDashboard }) {
  const { order, sending, error, checkProvider, refreshOrder, completeCheckout } = checkout;
  const active = order.status === "PAID" && order.activationStatus === "ACTIVE";
  const paid = order.status === "PAID";
  const isUpi = order.paymentMethod === "UPI";
  const title = active ? (order.accountCount > 1 ? "Instant accounts active" : "Instant account active") : paid ? "Payment confirmed" : "Payment status";
  const accountIds = order.accountIds?.length ? order.accountIds : [order.accountId].filter(Boolean);
  let message = "Waiting for verified payment confirmation.";
  let tone;
  if (active) {
    message = order.accountCount > 1 ? "Your Instant accounts are active." : "Your Instant account is active.";
    tone = "success";
  } else if (paid && order.activationStatus !== "FAILED") {
    message = "Your ACG Trader account is being provisioned.";
  } else if (paid) {
    message = "Account activation requires a review. Contact support with the payment ID.";
    tone = "warning";
  } else if (order.status === "REFUNDED") {
    message = "Your payment was refunded.";
    tone = "warning";
  } else if (order.status === "UNDERPAID") {
    message = "NOWPayments reported a partial payment. Check the existing payment or contact support with the payment ID.";
    tone = "warning";
  } else if (order.status === "EXPIRED" || order.instructions?.expired) {
    message = "This payment quote expired. Check the existing payment if you already sent it.";
    tone = "warning";
  } else if (order.status === "FAILED") {
    message = (isUpi ? "Sunpay" : "NOWPayments") + " did not confirm this payment. Check the existing order before trying again.";
    tone = "warning";
  } else if (order.status === "CREATED") {
    message = "Payment instructions are pending. Refresh this order or contact support with the payment ID.";
  }

  return <PaymentStatusCard title={title} message={message} tone={tone}>
    <p className="mt-3 break-all text-xs text-zinc-500">Payment ID: {order.paymentId}</p>
    {order.instructions?.address && <InstantPaymentInstructions instructions={order.instructions} />}
    {isUpi && <div className="mt-4 space-y-3 rounded-lg border border-white/[0.09] bg-white/[0.015] p-4 text-sm">
      <p className="font-medium text-white">Sunpay UPI · {formatINR(order.providerAmount)} INR</p>
      {order.checkoutUrl && <>
        <p className="text-xs text-zinc-400">Complete your payment in the secure Sunpay window. This page updates after Sunpay confirms it.</p>
        <a href={order.checkoutUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-md border border-white/15 px-3 font-medium text-white">Open Sunpay checkout</a>
      </>}
    </div>}
    {active && <div className="mt-5 space-y-2">
      {accountIds.map((accountId, index) => (
        <PaymentButton key={accountId} onClick={() => { completeCheckout(); onDashboard(accountId); }}>
          {order.accountCount > 1 ? "Open Instant account " + (index + 1) : "Go to Dashboard"}
        </PaymentButton>
      ))}
    </div>}
    {!active && order.status !== "REFUNDED" && <button type="button" className="mt-4 min-h-10 rounded-md border border-white/15 px-3 text-sm disabled:opacity-40" onClick={order.canCheckProvider ? checkProvider : refreshOrder} disabled={sending}>
      {sending ? "Checking NOWPayments…" : order.canCheckProvider ? "Check payment" : "Refresh order status"}
    </button>}
    {error && <p role="alert" className="mt-3 text-sm text-amber-300">{error}</p>}
  </PaymentStatusCard>;
}

function InstantPaymentForm({ quote, email, sending, error, onSubmit, onRefreshQuote }) {
  const [accepted, setAccepted] = useState(false);
  const [method, setMethod] = useState(quote.paymentMethod);
  const [notice, setNotice] = useState("");
  const isUpi = method === "UPI";
  const methods = quote.upiQuote ? [instantUpiMethod, instantUsdtMethod] : [instantUsdtMethod];
  const confirmedPrice = isUpi ? formatINR(quote.upiQuote.providerAmount) + " INR" : formatMoney(quote.priceUsdCents / 100);

  async function submit(event) {
    event.preventDefault();
    if (!accepted || sending) return;
    if (isUpi && Date.now() >= Number(quote.upiQuote.expiresAt)) {
      onRefreshQuote();
      return;
    }
    const paymentWindow = isUpi ? openUpiPaymentWindow() : null;
    if (isUpi && !paymentWindow) {
      setNotice("Your browser blocked the secure payment window. Allow pop-ups for ACG Funded and try again.");
      return;
    }
    setNotice("");
    const order = await onSubmit(method);
    if (!paymentWindow || paymentWindow.closed) return;
    if (order?.checkoutUrl) paymentWindow.location.replace(order.checkoutUrl);
    else paymentWindow.close();
  }

  return <CheckoutCard>
    <div className="mb-1 text-[11px] uppercase tracking-widest text-zinc-500">Payment</div>
    <p className="mb-6 text-xs text-zinc-500">Complete your payment to activate your Instant order.</p>
    <form className="space-y-5" onSubmit={submit}>
      <EmailField email={email} locked product="This Instant order" />
      <PaymentMethodSelector method={method} methods={methods} onChange={quote.upiQuote ? next => {
        if (sending || next === method) return;
        setMethod(next);
        setAccepted(false);
        setNotice("");
      } : undefined} />
      {isUpi ? <UpiPaymentPanel quote={quote.upiQuote} product="Instant order" />
        : <p className="text-xs text-zinc-400">Send USDT over TRON (TRC20). The secure payment instructions include the exact amount and deposit address.</p>}
      {!instantLiveCheckout && <p className="text-xs text-zinc-400">Sandbox checkout · no real funds</p>}
      <details className="rounded-lg border border-white/[0.09] bg-white/[0.015] p-4 text-sm">
        <summary className="cursor-pointer font-medium text-zinc-200">Instant V5 customer terms</summary>
        <div tabIndex={0} aria-label="Instant V5 customer terms document" className="mt-3 max-h-60 overflow-auto whitespace-pre-wrap break-words text-xs leading-6 text-zinc-300">{quote.termsDocument}</div>
      </details>
      <Terms checked={accepted} onChange={setAccepted}>
        <span>I accept the <span className="text-zinc-300">Instant V5 customer terms</span> and confirm the {confirmedPrice} price.</span>
      </Terms>
      {(notice || error) && <p role="alert" className="text-sm text-amber-300">{notice || error}</p>}
      <PaymentButton type="submit" disabled={!accepted || sending}>{sending
        ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating secure payment...</>
        : "Pay " + confirmedPrice + (isUpi ? " with UPI →" : " with USDT TRC20 →")}</PaymentButton>
      <div className="space-y-1.5 text-xs text-zinc-500">
        <div className="flex items-center gap-1.5"><Lock className="h-3 w-3" /> Secure {isUpi ? "UPI payment with Sunpay" : "crypto payment"}</div>
        <div className="flex items-center gap-1.5"><Check className="h-3 w-3" /> ACG Trader access after activation</div>
      </div>
    </form>
  </CheckoutCard>;
}

function InstantCheckout({ selection, user, onSignIn, onBack, onDashboard, promotion, referralRef, onPromotionFailure }) {
  const checkout = useInstantCheckout({ ...selection, ...(promotion && { quoteId: promotion.quoteId }), ...(referralRef && { referralRef }), onPromotionFailure });
  const { view, order } = checkout;
  let payment;
  if (!selection) {
    payment = <CheckoutCard><p className="text-sm">Choose an Instant account size and quantity to continue.</p><div className="mt-4"><PaymentButton onClick={onBack}>Choose Instant accounts</PaymentButton></div></CheckoutCard>;
  } else if (!instantCheckoutEnabled) {
    payment = <CheckoutCard><p className="text-sm">Instant purchases are currently closed.</p></CheckoutCard>;
  } else if (!user) {
    payment = <CheckoutCard><h2 className="text-xl font-semibold text-white">Sign in to continue</h2><p className="mt-2 text-sm text-zinc-400">Sign in or create an ACG Funded account to complete your Instant order.</p><div className="mt-4"><PaymentButton onClick={onSignIn}>Sign in or create an account</PaymentButton></div></CheckoutCard>;
  } else if (order) {
    payment = <InstantPaymentStatus checkout={checkout} onDashboard={onDashboard} />;
  } else if (promotion && view.quote && (view.quote.commerceQuote?.quoteId !== promotion.quoteId || view.quote.priceUsdCents !== promotion.price.amountMinor)) {
    payment = <CheckoutCard><p role="alert">The payment quote could not be matched to the institutional offer.</p></CheckoutCard>;
  } else if (view.quote) {
    payment = <InstantPaymentForm key={[view.quote.termsDigest, view.quote.pricingVersion, view.quote.priceUsdCents, view.quote.upiQuote?.quoteToken].join(":")} quote={view.quote} email={user.email || ""} sending={checkout.sending} error={checkout.error} onSubmit={checkout.submit} onRefreshQuote={checkout.refreshQuote} />;
  } else if (view.status === "error") {
    payment = <CheckoutCard><p role="alert" className="text-sm">{view.message}</p><div className="mt-4"><PaymentButton onClick={checkout.refreshQuote}>Retry</PaymentButton></div></CheckoutCard>;
  } else {
    payment = <CheckoutCard><p role="status" className="text-sm">Checking your Instant quote…</p></CheckoutCard>;
  }
  return <CheckoutLayout
    instant onBack={onBack} onSignIn={onSignIn} userEmail={user?.email || ""}
    summary={<>{promotion && !order && <PromotionSummary quote={promotion} />}<InstantOrderSummary selection={selection} quote={view.quote} order={order} user={user} /></>}
    payment={payment}
  />;
}


export default function PaymentPage({ instantSelection, partnerReferral, instantPartnerCheckoutEnabled, ...props }) {
  const { user, getAccessToken } = useAuth();
  const isInstant = instantSelection !== undefined;
  const referral = partnerReferral === undefined ? props.plan?.partnerReferral : partnerReferral;
  const product = useMemo(() => isInstant
    ? instantSelection && { productType: "INSTANT", allocationUsd: instantSelection.allocation, accountCount: instantSelection.accountCount }
    : props.plan && { productType: "CHALLENGE", challengeDefinition: props.plan.challengeDefinition, commercialConfig: props.plan.commercialConfig },
    [isInstant, instantSelection, props.plan]);
  const returningPayment = new URLSearchParams(window.location.search).has("payment");
  useEffect(() => {
    if (!isInstant || !instantSelection || !user?.id || returningPayment) return;
    void trackEvent("checkout_viewed", { productType: "INSTANT", allocation: instantSelection.allocation,
      accountCount: instantSelection.accountCount }, { getAccessToken, entryIntent: "paid" });
  }, [getAccessToken, instantSelection, isInstant, returningPayment, user?.id]);
  const recoveryKey = isInstant && instantSelection && referral?.campaignId && user?.id && instantCheckoutEnabled
    ? JSON.stringify([user.id, instantSelection.allocation, instantSelection.accountCount]) : null;
  const [recovery, setRecovery] = useState(null);
  const [retryRecovery, setRetryRecovery] = useState(0);
  useEffect(() => {
    if (!recoveryKey) return undefined;
    const [customerId, allocation, accountCount] = JSON.parse(recoveryKey);
    const controller = new AbortController();
    recoverInstantCheckout({ allocation, accountCount, customerId, getAccessToken, signal: controller.signal })
      .then(order => { if (!controller.signal.aborted) setRecovery({ key: recoveryKey, order }); })
      .catch(error => { if (!controller.signal.aborted) setRecovery({ key: recoveryKey, error }); });
    return () => controller.abort();
  }, [recoveryKey, retryRecovery, getAccessToken]);
  const render = context => isInstant
    ? <InstantCheckout key={JSON.stringify([user?.id, instantSelection, context.promotion?.quoteId, context.confirmStandard])}
        selection={instantSelection} user={user} {...props} {...context} />
    : <ChallengeCheckout key={context.promotion?.quoteId || (context.confirmStandard ? "confirmed-standard" : undefined)} {...props} {...context} />;
  if (!referral || !product || returningPayment || (isInstant && !instantCheckoutEnabled)) return render({});
  if (recoveryKey && recovery?.key !== recoveryKey) return <CheckoutCard><p role="status">Checking for an existing Instant order…</p></CheckoutCard>;
  if (recoveryKey && recovery.order) return render({});
  if (recoveryKey && recovery.error) return <CheckoutCard>
    <p role="alert">{recovery.error.message}</p>
    <PaymentButton onClick={() => { setRecovery(null); setRetryRecovery(value => value + 1); }}>Retry order lookup</PaymentButton>
  </CheckoutCard>;
  if (isInstant && referral.campaignId && instantPartnerCheckoutEnabled == null) {
    return <CheckoutCard><p role="status">Checking offer availability…</p></CheckoutCard>;
  }
  const availableReferral = isInstant && referral.campaignId && !instantPartnerCheckoutEnabled
    ? { ...referral, unavailable: {
      code: "PARTNER_PRODUCT_CLOSED", message: "Institutional promotions for Instant Accounts are currently unavailable.",
    } }
    : referral;
  return <PromotionBoundary key={JSON.stringify([user?.id, availableReferral.campaignId, availableReferral.voucherCode, product])}
    referral={availableReferral} product={product} user={user} getAccessToken={getAccessToken} onSignIn={props.onSignIn}>
    {render}
  </PromotionBoundary>;
}

function ChallengeCheckout({ plan, onBack = () => {}, onHome = () => {}, onDashboard = () => {}, onSetupAccount = () => {}, onSignIn = () => {}, promotion, referralRef, confirmStandard, onPromotionFailure }) {
  const { user, getAccessToken } = useAuth();
  const [email, setEmail] = useState(user?.email || "");

  useEffect(() => {
    if (user?.email) setEmail(current => current || user.email);
  }, [user?.email]);
  const hasPlan = useMemo(() => Boolean(plan?.challengeDefinition && plan?.commercialConfig), [plan]);
  const [authoritativeQuote, setAuthoritativeQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [priceAccepted, setPriceAccepted] = useState(false);
  const [quoteRevision, setQuoteRevision] = useState(0);
  const returningPayment = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("payment");

  useEffect(() => {
    if (!hasPlan || returningPayment) return undefined;
    let active = true;
    setQuoteLoading(true);
    setQuoteError("");
    setAuthoritativeQuote(null);
    setPriceAccepted(false);
    const load = async () => {
      try {
        const token = promotion ? await getAccessToken() : null;
        if (promotion && !token) throw new Error("Sign in again to verify the institutional offer.");
        const response = await fetch(`${API_URL}/api/payments/quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
          cache: "no-store",
          body: JSON.stringify({
            challengeDefinition: plan.challengeDefinition,
            commercialConfig: plan.commercialConfig,
            ...(promotion && { quoteId: promotion.quoteId }),
          }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !validCheckoutQuote(payload.data)) {
          const error = Object.assign(new Error(payload?.message || "Unable to verify the challenge price."), { code: payload?.code });
          if (active && promotion && promotionMayFallBack(error)) {
            onPromotionFailure(error);
            return;
          }
          throw error;
        }
        if (!active) return;
        if (promotion && (payload.data.commerceQuote?.quoteId !== promotion.quoteId
          || payload.data.commerceQuote?.price?.amountMinor !== promotion.price.amountMinor
          || Math.round(payload.data.amount * 100) !== promotion.price.amountMinor)) {
          throw new Error("The payment quote could not be matched to the institutional offer.");
        }
        setAuthoritativeQuote(payload.data);
        setPriceAccepted(Boolean(promotion || (!confirmStandard && checkoutPriceMatches(plan.pricingPreview, payload.data))));
      } catch (error) {
        if (active) setQuoteError(error.message || "Unable to verify the challenge price.");
      } finally {
        if (active) setQuoteLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [hasPlan, plan, quoteRevision, returningPayment, promotion, confirmStandard, getAccessToken, onPromotionFailure]);

  const verifiedPlan = authoritativeQuote ? {
    ...plan,
    pricingPreview: {
      ...plan.pricingPreview,
      finalPrice: authoritativeQuote.amount,
      currency: "USD",
      pricingVersion: authoritativeQuote.pricingVersion,
    },
  } : plan;
  const refreshPrice = () => {
    setPriceAccepted(false);
    setQuoteRevision(value => value + 1);
  };


  useEffect(() => {
    if (!hasPlan) return;
    void trackEvent("checkout_viewed", {
      step: plan?.challengeDefinition?.step,
      accountSize: plan?.challengeDefinition?.accountSize,
      amount: plan?.pricingPreview?.finalPrice ?? 0,
    }, { ...(user?.id && { getAccessToken }), entryIntent: "paid" });
  }, [getAccessToken, hasPlan, plan, user?.id]);

  if (!hasPlan && returningPayment) return <PaymentReturn onHome={onHome} onDashboard={onDashboard} onSetupAccount={onSetupAccount} isAuthenticated={Boolean(user)} email={email || window.sessionStorage.getItem("acg:lastCheckoutEmail") || ""} />;
  if (!hasPlan) return null;
  if (returningPayment) return <PaymentReturn onHome={onHome} onDashboard={onDashboard} onSetupAccount={onSetupAccount} isAuthenticated={Boolean(user)} email={email || window.sessionStorage.getItem("acg:lastCheckoutEmail") || ""} />;

  return <CheckoutLayout
    onBack={onBack}
    onSignIn={onSignIn}
    userEmail={user?.email || ""}
    summary={authoritativeQuote ? <>{promotion && <PromotionSummary quote={promotion} />}<ChallengeSummary plan={verifiedPlan} promotion={promotion} /></> : <div className="rounded-xl border border-white/10 p-6 text-sm text-zinc-400">Verifying challenge price...</div>}
    payment={quoteLoading ? <p className="p-6 text-sm text-zinc-400">Checking current challenge price...</p>
            : quoteError ? <div className="rounded-xl border border-white/10 p-6 text-sm text-zinc-300">
                <p>{quoteError}</p>
                <div className="mt-4 flex gap-3">
                  <button type="button" onClick={refreshPrice} className="rounded-md bg-white px-4 py-2 font-medium text-black">Retry</button>
                  <button type="button" onClick={onBack} className="rounded-md border border-white/20 px-4 py-2">Change challenge</button>
                </div>
              </div>
            : authoritativeQuote && !priceAccepted ? <div className="rounded-xl border border-white/10 p-6 text-sm text-zinc-300">
                <p className="font-semibold text-white">{confirmStandard ? "Confirm standard pricing" : "Review updated challenge price"}</p>
                <p className="mt-2">{confirmStandard ? "You’re continuing without the institutional discount. " : ""}The current price is {formatMoney(authoritativeQuote.amount)}.{!confirmStandard && ` Your saved checkout showed ${formatMoney(plan.pricingPreview?.finalPrice)}.`}</p>
                <p className="mt-2 text-zinc-500">Confirm the new price before opening a payment invoice.</p>
                <div className="mt-4 flex gap-3">
                  <button type="button" onClick={() => setPriceAccepted(true)} className="rounded-md bg-white px-4 py-2 font-medium text-black">Accept current price</button>
                  <button type="button" onClick={onBack} className="rounded-md border border-white/20 px-4 py-2">Change challenge</button>
                </div>
              </div>
            : authoritativeQuote ? <PaymentSection plan={verifiedPlan} email={email} onEmailChange={setEmail} emailLocked={Boolean(user?.email)} onSignIn={onSignIn} getAccessToken={getAccessToken} isAuthenticated={Boolean(user)} onDashboard={onDashboard} onSetupAccount={onSetupAccount} onPriceChanged={refreshPrice} promotion={promotion} referralRef={referralRef} onPromotionFailure={onPromotionFailure} />
            : null}
  />;
}
