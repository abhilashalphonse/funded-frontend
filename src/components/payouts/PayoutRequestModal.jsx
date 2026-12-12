import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CircleDollarSign,
  RefreshCw,
  ShieldCheck,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "../../AuthContext.jsx";
import { ManualPayoutFields, manualPayoutDetailsEnabled } from "./SavedPayoutDetails.jsx";

const API_URL = import.meta.env.VITE_API_URL || "";

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function usd(value) {
  return usdFormatter.format(number(value));
}

function inr(value) {
  return inrFormatter.format(number(value));
}

function requestIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return `payout-${globalThis.crypto.randomUUID()}`;
  const bytes = new Uint8Array(16);
  globalThis.crypto?.getRandomValues?.(bytes);
  const fallback = Array.from(bytes).map(value => value.toString(16).padStart(2, "0")).join("");
  return `payout-${fallback || Date.now().toString(36)}`;
}

function MethodOption({ method, selected, onSelect, disabled = false }) {
  const Icon = method.id === "UPI" ? Zap : method.id === "BANK" ? Building2 : CircleDollarSign;
  const helper = method.id === "UPI"
    ? method.limits
      ? `₹${method.limits.min.toLocaleString()} – ₹${method.limits.max.toLocaleString()}`
      : "Provider limits verified at processing"
    : method.id === "BANK"
      ? "Direct INR transfer"
      : method.id === "SWIFT" ? "Net USD confirmed by Finance"
      : method.networks?.length
        ? "TRC20 only"
        : "Provider network pending";

  return (
    <button
      type="button"
      onClick={() => onSelect(method.id)}
      disabled={disabled}
      className={`min-w-0 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-35 ${
        selected
          ? "border-white/35 bg-white/[0.05]"
          : "border-white/[0.08] bg-black/20 hover:border-white/[0.16]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className={`grid size-8 place-items-center rounded-lg border ${
          selected ? "border-white/25 text-white" : "border-white/[0.08] text-[#777]"
        }`}>
          <Icon size={13} />
        </span>
        {selected && <Check size={13} className="text-white/80" />}
      </div>
      <strong className="mt-3 block text-[11px] font-semibold text-white">{method.label}</strong>
      <span className="mt-1 block text-[8px] text-[#666]">{helper}</span>
    </button>
  );
}

function TextField({ label, value, onChange, placeholder, inputMode, autoComplete = "off" }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[9px] font-medium text-[#777]">{label}</span>
      <input
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete={autoComplete}
        className="h-11 w-full rounded-lg border border-white/[0.09] bg-black px-3 text-[11px] text-white outline-none transition placeholder:text-[#444] focus:border-white/35"
      />
    </label>
  );
}

function destinationSummary(method, destination) {
  if (method === "UPI") return destination.upiId || "—";
  if (method === "BANK") {
    const account = String(destination.accountNumber || "").replace(/\s+/g, "");
    return account ? `${destination.bankName || "Bank"} · •••• ${account.slice(-4)}` : "—";
  }
  if (method === "USDT") {
    const wallet = String(destination.walletAddress || "");
    return wallet.length > 12 ? `${wallet.slice(0, 6)}…${wallet.slice(-4)} · ${destination.network || "Network pending"}` : wallet || "—";
  }
  if (method === "SWIFT") {
    const account = String(destination.accountNumber || "").replace(/\s+/g, "");
    return account ? `${destination.country?.toUpperCase()} · •••• ${account.slice(-4)}` : "—";
  }
  return "—";
}

function destinationReady(method, destination) {
  if (method === "UPI") return Boolean(destination.beneficiaryName?.trim() && destination.upiId?.trim());
  if (method === "BANK") return Boolean(
    destination.beneficiaryName?.trim()
    && destination.accountNumber?.trim()
    && destination.ifsc?.trim()
  );
  if (method === "USDT") return Boolean(destination.walletAddress?.trim() && destination.network);
  if (method === "SWIFT") return ["beneficiaryName", "country", "accountNumber", "bic"].every(field => destination[field]?.trim());
  return false;
}

function quoteExplanation(quote) {
  if (!quote) return "";
  if (quote.method === "UPI" && quote.available === false) {
    return "UPI is unavailable for this amount. Reduce the payout amount or choose Bank Transfer.";
  }
  if (quote.method === "USDT" && quote.available === false) {
    return "USDT payout requests stay disabled until ACG can show the exact provider settlement amount and network terms before confirmation.";
  }
  if (quote.quoteStatus === "PROVIDER_PENDING") {
    return "The exact provider settlement is still pending.";
  }
  if (quote.quoteStatus === "FINANCE_PENDING") {
    return "Finance will confirm the net amount in USD. Review and accept that amount in the Payout Center before the transfer.";
  }
  return "This is the trader payout amount. ACG covers payout-provider fees, so provider fees are not deducted from the amount shown here.";
}

export default function PayoutRequestModal({ accountId, overview, methods = [], savedDetails = [], onClose, onCreated }) {
  const { getAccessToken } = useAuth();
  const availableUsd = number(overview?.ledger?.availableUsd);
  const [step, setStep] = useState("details");
  const [method, setMethod] = useState("");
  const [useSaved, setUseSaved] = useState(false);
  const [amount, setAmount] = useState(() => availableUsd ? availableUsd.toFixed(2) : "");
  const [destination, setDestination] = useState({
    beneficiaryName: "",
    upiId: "",
    bankName: "",
    accountNumber: "",
    ifsc: "",
    network: "TRC20",
    walletAddress: "",
    phoneNumber: "",
    branch: "",
  });
  const [quote, setQuote] = useState(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [destinationConfirmed, setDestinationConfirmed] = useState(false);
  const [created, setCreated] = useState(null);
  const [idempotencyKey] = useState(() => requestIdempotencyKey());

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = event => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, submitting]);

  const amountNumber = number(amount);
  const amountValid = amountNumber > 0 && amountNumber <= availableUsd;
  const saved = manualPayoutDetailsEnabled ? savedDetails.find(record => record.method === method) : null;
  const selectedPreset = useSaved ? saved : null;
  const required = !manualPayoutDetailsEnabled || (method === "UPI" ? destination.phoneNumber.trim()
    : method === "BANK" ? destination.bankName.trim() && destination.branch.trim() : true);
  const detailsReady = Boolean(method && amountValid && (selectedPreset || (required && destinationReady(method, destination))));

  const selectedMethod = useMemo(
    () => methods.find(item => item.id === method) || null,
    [method, methods],
  );

  const updateDestination = (key, value) => {
    setDestination(current => ({ ...current, [key]: value }));
    setQuote(null);
    setDestinationConfirmed(false);
    setError("");
  };

  const chooseMethod = value => {
    setMethod(value);
    setUseSaved(false);
    setQuote(null);
    setDestinationConfirmed(false);
    setError("");
  };

  const loadQuote = async () => {
    if (!detailsReady) return;
    setLoadingQuote(true);
    setError("");
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Your ACG Funded session has expired.");

      const response = await fetch(
        `${API_URL}/api/customer/accounts/${encodeURIComponent(accountId)}/payout-quote`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          cache: "no-store",
          body: JSON.stringify({
            method,
            amountUsd: amountNumber,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message || "Unable to prepare this payout.");

      setQuote(payload?.data?.quote || null);
      setStep("confirm");
    } catch (quoteError) {
      setError(quoteError?.message || "Unable to prepare this payout.");
    } finally {
      setLoadingQuote(false);
    }
  };

  const submit = async () => {
    if (!quote?.available || !destinationConfirmed) return;
    setSubmitting(true);
    setError("");
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Your ACG Funded session has expired.");

      const response = await fetch(
        `${API_URL}/api/customer/accounts/${encodeURIComponent(accountId)}/payouts`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          cache: "no-store",
          body: JSON.stringify({
            method,
            amountUsd: amountNumber,
            quoteId: quote.quoteId,
            ...(selectedPreset ? { savedDestinationVersion: selectedPreset.version } : { destination }),
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message || "Unable to submit this payout request.");

      setCreated(payload?.data?.payout || null);
      setStep("success");
      onCreated?.(payload?.data?.payout || null);
    } catch (submitError) {
      setError(submitError?.message || "Unable to submit this payout request.");
    } finally {
      setSubmitting(false);
    }
  };

  const body = (
    <div className="fixed inset-0 z-[140]" role="dialog" aria-modal="true" aria-label="Request payout">
      <button
        type="button"
        className="absolute inset-0 bg-black/80"
        onClick={submitting ? undefined : onClose}
        aria-label="Close payout request"
      />

      <section className="absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-2xl border-t border-white/[0.1] bg-[#080808] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[min(94vw,620px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border">
        <header className="shrink-0 border-b border-white/[0.07] px-4 py-4 sm:px-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="text-[8px] font-semibold uppercase tracking-[0.14em] text-[#555]">ACG Payout</span>
              <h2 className="mt-1.5 text-[16px] font-semibold text-white">
                {step === "success" ? "Payout request received" : step === "confirm" ? "Confirm your payout" : "Choose how to receive it"}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="grid size-9 place-items-center rounded-lg border border-white/[0.08] text-[#777] hover:text-white disabled:opacity-40"
              aria-label="Close"
            >
              <X size={14} />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5">
          {error && (
            <div className="mb-4 rounded-lg border border-rose-400/15 bg-rose-400/[0.04] px-3 py-2.5 text-[9px] leading-4 text-rose-200">
              {error}
            </div>
          )}

          {step === "details" && (
            <div>
              <div className="rounded-xl border border-white/[0.08] bg-black/25 p-4">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <span className="text-[8px] font-semibold uppercase tracking-[0.12em] text-[#555]">Available</span>
                    <strong className="mt-1.5 block font-mono text-[22px] font-semibold text-white">{usd(availableUsd)}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAmount(availableUsd.toFixed(2))}
                    className="rounded-md border border-white/[0.09] px-2.5 py-1.5 text-[9px] text-[#aaa] hover:text-white"
                  >
                    Use max
                  </button>
                </div>

                <label className="mt-4 block">
                  <span className="mb-1.5 block text-[9px] font-medium text-[#777]">Payout amount · USD</span>
                  <div className="flex h-11 items-center rounded-lg border border-white/[0.09] bg-black px-3 focus-within:border-white/35">
                    <span className="mr-1 font-mono text-[11px] text-[#666]">$</span>
                    <input
                      value={amount}
                      onChange={event => {
                        setAmount(event.target.value);
                        setQuote(null);
                        setError("");
                      }}
                      inputMode="decimal"
                      className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-white outline-none"
                    />
                  </div>
                  {!amountValid && amount && (
                    <span className="mt-1.5 block text-[8px] text-rose-300">Enter an amount up to {usd(availableUsd)}.</span>
                  )}
                </label>
              </div>

              <div className="mt-5">
                <span className="text-[9px] font-semibold text-white">Payout method</span>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {methods.map(item => (
                    <MethodOption
                      key={item.id}
                      method={item}
                      selected={method === item.id}
                      onSelect={chooseMethod}
                      disabled={item.id === "USDT" && !(item.networks?.length)}
                    />
                  ))}
                </div>
              </div>

              {method && (
                <div className="mt-5 rounded-xl border border-white/[0.08] bg-[#0A0A0A] p-4">
                  <div className="mb-4">
                    <h3 className="text-[10px] font-semibold text-white">Payout destination</h3>
                    <p className="mt-1 text-[8px] leading-4 text-[#555]">These details are encrypted before they are stored.</p>
                  </div>

                  {saved && <label className="mb-4 flex gap-2 text-xs text-zinc-300">
                    <input type="checkbox" checked={useSaved} onChange={event => {
                      setUseSaved(event.target.checked); setQuote(null); setDestinationConfirmed(false);
                    }} />
                    Use saved {saved.label} · {saved.destination}
                  </label>}
                  {!selectedPreset && method === "UPI" && (
                    <div className="grid gap-3">
                      <TextField label="Account holder name" value={destination.beneficiaryName} onChange={value => updateDestination("beneficiaryName", value)} placeholder="Name on payout account" />
                      <TextField label="UPI ID" value={destination.upiId} onChange={value => updateDestination("upiId", value)} placeholder="name@upi" autoComplete="off" />
                      {manualPayoutDetailsEnabled && <TextField label="Phone number" value={destination.phoneNumber} onChange={value => updateDestination("phoneNumber", value)} inputMode="tel" />}
                    </div>
                  )}

                  {!selectedPreset && method === "BANK" && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <TextField label="Beneficiary name" value={destination.beneficiaryName} onChange={value => updateDestination("beneficiaryName", value)} placeholder="Name on bank account" />
                      </div>
                      <TextField label={manualPayoutDetailsEnabled ? "Bank name" : "Bank name · optional"} value={destination.bankName} onChange={value => updateDestination("bankName", value)} placeholder="Bank name" />
                      {manualPayoutDetailsEnabled && <TextField label="Branch" value={destination.branch} onChange={value => updateDestination("branch", value)} />}
                      <TextField label="IFSC" value={destination.ifsc} onChange={value => updateDestination("ifsc", value.toUpperCase())} placeholder="HDFC0001234" autoComplete="off" />
                      <div className="sm:col-span-2">
                        <TextField label="Account number" value={destination.accountNumber} onChange={value => updateDestination("accountNumber", value)} placeholder="Bank account number" inputMode="numeric" autoComplete="off" />
                      </div>
                    </div>
                  )}

                  {!selectedPreset && method === "USDT" && (
                    <div className="grid gap-3">
                      <label className="block">
                        <span className="mb-1.5 block text-[9px] font-medium text-[#777]">Network</span>
                        <select
                          value={destination.network}
                          onChange={event => updateDestination("network", event.target.value)}
                          className="h-11 w-full rounded-lg border border-white/[0.09] bg-black px-3 text-[11px] text-white outline-none focus:border-white/35"
                        >
                          <option value="" disabled>Select network</option>
                          {(selectedMethod?.networks || []).map(network => <option key={network} value={network}>{network}</option>)}
                        </select>
                      </label>
                      <TextField label="USDT wallet address" value={destination.walletAddress} onChange={value => updateDestination("walletAddress", value)} placeholder="Wallet address" autoComplete="off" />
                      <p className="text-[8px] leading-4 text-amber-200/70">Crypto transfers are irreversible. The wallet and network must match exactly.</p>
                    </div>
                  )}
                  {!selectedPreset && method === "SWIFT" && (
                    <ManualPayoutFields method={method} fields={destination} onChange={updateDestination}
                      disabled={loadingQuote} fieldClass="mt-1 h-10 w-full rounded-lg border border-white/10 bg-black px-3 text-xs text-white" />
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={loadQuote}
                disabled={!detailsReady || loadingQuote}
                className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-white px-4 text-[11px] font-semibold text-black transition hover:bg-[#e9e9e9] disabled:cursor-not-allowed disabled:opacity-35"
              >
                {loadingQuote ? <RefreshCw size={13} className="animate-spin" /> : <ArrowRight size={13} />}
                {loadingQuote ? "Preparing payout…" : "Review payout"}
              </button>
            </div>
          )}

          {step === "confirm" && quote && (
            <div>
              <button
                type="button"
                onClick={() => {
                  setStep("details");
                  setDestinationConfirmed(false);
                }}
                className="mb-4 inline-flex items-center gap-1.5 text-[9px] text-[#777] hover:text-white"
              >
                <ArrowLeft size={11} />
                Edit payout
              </button>

              <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black/25">
                <ConfirmRow label="Requested payout" value={usd(quote.requestedAmountUsd)} emphasized />
                <ConfirmRow label="Method" value={selectedMethod?.label || method} />
                <ConfirmRow label="Destination" value={selectedPreset ? `${selectedPreset.label} · ${selectedPreset.destination}` : destinationSummary(method, destination)} />
                {quote.settlementAmount != null && (
                  <ConfirmRow
                    label="Trader receives"
                    value={quote.settlementCurrency === "INR" ? inr(quote.settlementAmount) : `${Number(quote.settlementAmount).toFixed(2)} ${quote.settlementCurrency}`}
                  />
                )}
                {quote.fxRate && quote.settlementCurrency === "INR" && <ConfirmRow label="USD → INR" value={`₹${number(quote.fxRate).toFixed(4)}`} />}
                {quote.quoteExpiresAt && <ConfirmRow label="Quote valid until" value={new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(quote.quoteExpiresAt)) + " UTC"} />}
              </div>

              <div className={`mt-4 rounded-xl border px-4 py-3 text-[9px] leading-4 ${
                quote.available ? "border-white/[0.07] bg-white/[0.02] text-[#777]" : "border-amber-400/15 bg-amber-400/[0.035] text-amber-100/80"
              }`}>
                {quoteExplanation(quote)}
              </div>

              {quote.available && (
                <>
                  <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.08] bg-[#0A0A0A] p-4">
                    <input
                      type="checkbox"
                      checked={destinationConfirmed}
                      onChange={event => setDestinationConfirmed(event.target.checked)}
                      className="mt-0.5 size-4 accent-white"
                    />
                    <span className="text-[9px] leading-4 text-[#888]">
                      I confirm the payout amount, method and destination above are correct. ACG covers payout-provider fees; they are not deducted from my quoted payout.
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={submit}
                    disabled={!destinationConfirmed || submitting}
                    className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-white px-4 text-[11px] font-semibold text-black transition hover:bg-[#e9e9e9] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {submitting ? <RefreshCw size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                    {submitting ? "Submitting securely…" : `Request ${usd(quote.requestedAmountUsd)} payout`}
                  </button>
                </>
              )}
            </div>
          )}

          {step === "success" && (
            <div className="py-5 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-full border border-emerald-400/20 bg-emerald-400/[0.05] text-emerald-300">
                <Check size={20} />
              </div>
              <span className="mt-5 block text-[8px] font-semibold uppercase tracking-[0.14em] text-[#666]">Request received</span>
              <strong className="mt-2 block font-mono text-[30px] font-semibold tracking-[-0.04em] text-white">
                {usd(created?.requestedAmountUsd || amountNumber)}
              </strong>
              <p className="mx-auto mt-3 max-w-sm text-[10px] leading-5 text-[#777]">
                Your payout has been reserved and entered the ACG review queue. The Payout Center will track every status change.
              </p>

              <div className="mx-auto mt-5 max-w-sm rounded-xl border border-white/[0.08] bg-black/25 p-4 text-left">
                <ConfirmRow label="Status" value={created?.status || "REQUESTED"} />
                <ConfirmRow label="Method" value={created?.method || method} />
                <ConfirmRow label="Reference" value={created?.payoutId || "—"} />
              </div>

              <button
                type="button"
                onClick={onClose}
                className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-5 text-[11px] font-semibold text-black hover:bg-[#e9e9e9]"
              >
                <Wallet size={13} />
                Back to Payout Center
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );

  return createPortal(body, document.body);
}

function ConfirmRow({ label, value, emphasized = false }) {
  return (
    <div className={`flex items-center justify-between gap-4 border-b border-white/[0.06] px-4 py-3 last:border-b-0 ${emphasized ? "bg-white/[0.02]" : ""}`}>
      <span className="text-[9px] text-[#666]">{label}</span>
      <span className={`max-w-[65%] truncate text-right font-mono text-[10px] ${emphasized ? "font-semibold text-white" : "text-[#aaa]"}`}>{value}</span>
    </div>
  );
}
