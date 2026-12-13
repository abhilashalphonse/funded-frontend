import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownToLine, RefreshCw, Wallet, X } from "lucide-react";
import { useAuth } from "../../AuthContext.jsx";
import InstantWithdrawalDetails from "./InstantWithdrawalDetails.jsx";
import PayoutCertificateModal from "./PayoutCertificateModal.jsx";
import InstantRewardClaim from "./InstantRewardClaim.jsx";
import InstantAccountJourney from "./InstantAccountJourney.jsx";
import { ManualPayoutFields, payoutDestinations } from "./SavedPayoutDetails.jsx";
import SwiftQuoteResponse from "./SwiftQuoteResponse.jsx";
import { instantCertificateAmountUsd, instantCertificateSessionKey, isInstantCertificateId, instantLiveEnabled, instantRewardJourneyEnabled, withdrawalCents, withdrawalGuaranteeMessage, withdrawalNetwork, withdrawalState, withdrawalSettlement, withdrawalUsd, withdrawalUsdt } from "./instantWithdrawalPresentation.js";

const endpoint = `${import.meta.env.VITE_API_URL || ""}/api/instant`;
const actionStyle = "min-h-10 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40";
const quietStyle = "min-h-10 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 hover:bg-white/5 disabled:opacity-40";
const fieldStyle = "mt-1 block min-h-10 w-full rounded-lg border border-white/10 bg-[#111] px-3 text-sm text-white";
function verifiedReceipt(withdrawal) {
  return withdrawal?.status === "SETTLED" && Number.isFinite(Date.parse(withdrawal.settledAt))
    && Boolean(withdrawal.transactionId || withdrawal.transferReference);
}

function certificateFromReceipt(withdrawal, awardedTo) {
  return {
    status: "PAID",
    awardedTo,
    usdAmountLabel: instantCertificateAmountUsd(withdrawal),
    paidAt: withdrawal.settledAt,
    method: withdrawal.method ? payoutDestinations[withdrawal.method].label : "USDT · TRC20",
    certificateId: withdrawal.withdrawalId,
  };
}

const activityLabels = {
  REWARD_CREDIT: "Reward credited",
  GUARANTEE_CREDIT: "Guarantee credited",
  WITHDRAWAL_RESERVED: "Withdrawal reserved",
  WITHDRAWAL_SETTLED: "Withdrawal settled",
  WITHDRAWAL_RELEASED: "Withdrawal returned to available balance",
};

export default function InstantWithdrawals({ showWhenEmpty = false, fallback = null, account, savedDetails = [] }) {
  const { getAccessToken, user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [requestedPlanId, setRequestedPlanId] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [method, setMethod] = useState("USDT");
  const [payoutFields, setPayoutFields] = useState({});
  const [useSaved, setUseSaved] = useState(false);
  const [amount, setAmount] = useState("");
  const [quote, setQuote] = useState(null);
  const [withdrawalOpen, setWithdrawalOpen] = useState(false);
  const [certificate, setCertificate] = useState(null);
  const [linkedCertificate] = useState(() => {
    const id = window.sessionStorage.getItem(instantCertificateSessionKey);
    return isInstantCertificateId(id) ? id : null;
  });
  const awardedTo = String(user?.user_metadata?.full_name || user?.user_metadata?.name || "").trim();
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const quoteHeading = useRef(null);
  const withdrawalPanel = useRef(null);
  const withdrawalButton = useRef(null);

  const request = useCallback(async (path, body, signal) => {
    const token = await getAccessToken();
    if (!token) throw new Error("Sign in again to view your ACG Rewards wallet.");
    const response = await fetch(endpoint + path, {
      method: body ? "POST" : "GET",
      cache: "no-store",
      signal,
      headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(payload.message || "Unable to load Instant withdrawals."), { code: payload.code });
    return payload.data;
  }, [getAccessToken]);

  useEffect(() => {
    const controller = new AbortController();
    void request("/withdrawals", undefined, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setOverview(result);
      setAvailable(true);
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure.code === "INSTANT_WITHDRAWALS_UNAVAILABLE") setAvailable(false);
      else setError(failure.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [request, refreshKey]);

  useEffect(() => {
    if (!linkedCertificate) return;
    const controller = new AbortController();
    const unavailable = () => setError("This payout certificate is unavailable for this account.");
    void request("/withdrawals/" + encodeURIComponent(linkedCertificate), undefined, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result?.withdrawalId === linkedCertificate && verifiedReceipt(result)) {
        setCertificate(certificateFromReceipt(result, awardedTo));
      } else {
        unavailable();
      }
    }).catch(() => {
      if (!controller.signal.aborted) unavailable();
    }).finally(() => {
      if (!controller.signal.aborted && window.sessionStorage.getItem(instantCertificateSessionKey) === linkedCertificate) {
        window.sessionStorage.removeItem(instantCertificateSessionKey);
      }
    });
    return () => controller.abort();
  }, [linkedCertificate, request, awardedTo]);

  useEffect(() => {
    if (quote) quoteHeading.current?.focus();
  }, [quote]);

  useEffect(() => {
    if (withdrawalOpen) withdrawalPanel.current?.focus();
  }, [withdrawalOpen]);

  const plans = overview?.plans ?? [];
  const intake = overview?.intake;
  const manualMethods = intake?.manualMethods ?? [];
  const selectedMethod = manualMethods.includes(method) ? method : "USDT";
  const savedWallet = account && savedDetails.find(record => record.method === "USDT");
  const saved = account && savedDetails.find(record => record.method === selectedMethod);
  const manual = selectedMethod !== "USDT";
  const destination = useSaved && saved
    ? { accountId: account.accountId, savedDestinationVersion: saved.version }
    : manual ? { destination: payoutFields } : { walletAddress: walletAddress.trim(), network: "TRC20" };
  const selected = plans.find(plan => plan.planId === requestedPlanId) || plans[0];
  const amountCents = withdrawalCents(amount);
  const requestedCents = intake ? amountCents : selected?.amountCents;
  const canWithdraw = requestedCents && requestedCents !== "0" && BigInt(overview.availableCents) >= BigInt(requestedCents)
    && (!intake || ((manual || destination.walletAddress || destination.savedDestinationVersion)
      && BigInt(amountCents) >= BigInt(intake.minCents) && BigInt(amountCents) <= BigInt(intake.maxCents)));

  const hasWithdrawalOption = Boolean(intake || plans.length);
  const canOpenWithdrawal = hasWithdrawalOption && BigInt(overview.availableCents) >= BigInt(intake?.minCents ?? selected.amountCents);
  const swiftNextAction = overview?.history.find(item => item.status === "RESERVED" && item.method === "SWIFT"
    && item.settlementCents && !item.swiftQuoteAcceptedAt);

  function closeWithdrawal() {
    setWithdrawalOpen(false);
    setQuote(null);
    withdrawalButton.current?.focus();
  }

  function refresh() {
    setError("");
    setLoading(true);
    setRefreshKey(key => key + 1);
  }

  async function review() {
    if (!canWithdraw || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setQuote(await request("/withdrawals/quote", intake
        ? { ...destination, amountCents, method: selectedMethod }
        : { planId: selected.planId }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!quote || busy) return;
    setBusy(true);
    setError("");
    try {
      await request("/withdrawals", { planId: quote.planId, quoteId: quote.quoteId });
      closeWithdrawal();
      setWalletAddress("");
      setPayoutFields({});
      setAmount("");
      setNotice("Withdrawal requested. Your funds are reserved for Finance review.");
      refresh();
    } catch (failure) {
      setError(failure.message);
      if (["PAYOUT_QUOTE_EXPIRED", "INSTANT_WITHDRAWAL_QUOTE_CHANGED"].includes(failure.code)) setQuote(null);
    } finally {
      setBusy(false);
    }
  }

  if (!linkedCertificate && (!available || (overview && !showWhenEmpty && !overview.hasWallet && !plans.length && !overview.history.length))) return fallback;

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#080808] p-5 text-white sm:p-6" aria-labelledby="instant-withdrawal-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="instant-withdrawal-title" className="flex items-center gap-2 text-xl font-semibold">
            <Wallet size={19} aria-hidden="true" /> ACG Rewards
          </h2>
          {!instantLiveEnabled && <p className="mt-1 text-xs text-zinc-400">Staging</p>}
        </div>
        <button type="button" className={quietStyle} disabled={loading || busy} onClick={refresh} aria-label="Refresh Instant withdrawals">
          <RefreshCw size={15} aria-hidden="true" />
        </button>
      </div>

      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
      {loading && !overview && <p role="status" className="text-sm text-zinc-400">Loading your wallet…</p>}
      {overview && (
        <>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <dl className="flex flex-wrap items-end gap-x-8 gap-y-3">
                <div>
                  <dt className="text-xs text-zinc-400">Available balance</dt>
                  <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl" data-wallet-available>{withdrawalUsd(overview.availableCents)}</dd>
                </div>
                <div className="pb-0.5">
                  <dt className="text-xs text-zinc-400">Reserved for withdrawals</dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums" data-wallet-reserved>{withdrawalUsd(overview.reservedCents)}</dd>
                </div>
              </dl>
              {hasWithdrawalOption && (
                <button ref={withdrawalButton} type="button" className={actionStyle + " inline-flex items-center gap-2"}
                  disabled={loading || busy || (!canOpenWithdrawal && !withdrawalOpen)}
                  aria-expanded={withdrawalOpen} aria-controls="instant-withdrawal-request"
                  onClick={() => withdrawalOpen ? closeWithdrawal() : setWithdrawalOpen(true)}>
                  <ArrowDownToLine size={15} aria-hidden="true" /> Withdraw rewards
                </button>
              )}
            </div>
            {intake && !canOpenWithdrawal && <p className="mt-3 text-xs text-zinc-400">{withdrawalUsd(intake.minCents)} available balance required to withdraw.</p>}
            {swiftNextAction && <a className="mt-3 inline-block min-h-8 content-center text-sm text-white underline underline-offset-4" href="#instant-swift-acceptance">Review your Finance-confirmed SWIFT quote</a>}
          </div>

          {withdrawalOpen && (
            <section id="instant-withdrawal-request" ref={withdrawalPanel} tabIndex={-1} aria-labelledby="instant-withdrawal-request-title"
              className="space-y-4 rounded-xl border border-white/15 bg-[#111] p-4 outline-none focus-visible:border-white/40 sm:p-5">
              <header className="flex items-center justify-between gap-2">
                <h3 id="instant-withdrawal-request-title" className="text-base font-semibold">Request a withdrawal</h3>
                <button type="button" aria-label="Close withdrawal request" className={quietStyle} disabled={busy} onClick={closeWithdrawal}><X size={15} aria-hidden="true" /></button>
              </header>
              {quote ? (
                <div className="space-y-4">
                  <h3 ref={quoteHeading} tabIndex={-1} className="text-sm font-semibold">Review withdrawal</h3>
                  <InstantWithdrawalDetails details={quote} />
                  {quote.method === "SWIFT" && <p className="text-xs text-zinc-400">Finance will confirm the net amount in USD. Review and accept it in your withdrawal history.</p>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={actionStyle} disabled={busy} onClick={confirm}>{busy ? "Confirming…" : "Confirm withdrawal"}</button>
                    <button type="button" className={quietStyle} disabled={busy} onClick={() => { setQuote(null); setError(""); }}>Back</button>
                  </div>
                </div>
              ) : intake ? (
                <form className="space-y-3" onSubmit={event => { event.preventDefault(); void review(); }}>
                  <p className="text-xs text-zinc-400">{!manual && `${withdrawalNetwork(intake.chainId)} · TRC20 · `}{withdrawalUsd(intake.minCents)} minimum</p>
                  {manualMethods.length > 0 && (
                    <label className="block text-xs text-zinc-400">Withdrawal method
                      <select value={selectedMethod} onChange={event => {
                        setMethod(event.target.value); setUseSaved(false); setPayoutFields({}); setError("");
                      }} className={fieldStyle} disabled={busy}>
                        {["USDT", ...manualMethods].map(id => <option key={id} value={id}>{payoutDestinations[id].label}</option>)}
                      </select>
                    </label>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs text-zinc-400">
                      Withdrawal amount (USD)
                      <input value={amount} onChange={event => setAmount(event.target.value)} inputMode="decimal" className={fieldStyle} disabled={busy} />
                    </label>
                    {!manual && !(useSaved && saved) && <label className="min-w-0 text-xs text-zinc-400">
                      Recipient TRON wallet
                      <input value={walletAddress} onChange={event => setWalletAddress(event.target.value)} spellCheck={false} autoComplete="off" maxLength={70} className={fieldStyle + " font-mono"} disabled={busy} />
                    </label>}
                  </div>
                  {manual && !(useSaved && saved) && <ManualPayoutFields method={selectedMethod} fields={payoutFields} disabled={busy}
                    fieldClass={fieldStyle} onChange={(key, value) => setPayoutFields(current => ({ ...current, [key]: value }))} />}
                  {saved && <label className="flex gap-2 text-xs text-zinc-300"><input type="checkbox" checked={useSaved}
                    onChange={event => setUseSaved(event.target.checked)} disabled={busy} /> Use saved {manual ? saved.label : "wallet"} · {saved.destination}</label>}
                  <button type="submit" className={actionStyle} disabled={busy || loading || !canWithdraw}>Review withdrawal</button>
                  {amountCents !== "0" && BigInt(amountCents) > BigInt(overview.availableCents) && <p className="text-xs text-zinc-400">Your available balance is below this withdrawal amount.</p>}
                </form>
              ) : selected ? (
                <div className="flex flex-wrap items-end gap-3">
                  <label className="min-w-0 flex-1 text-xs text-zinc-400">
                    Approved withdrawal
                    <select value={selected.planId} disabled={busy} onChange={event => setRequestedPlanId(event.target.value)} className="mt-1 block min-h-10 w-full rounded-lg border border-white/10 bg-[#111] px-3 text-sm text-white">
                      {plans.map(plan => <option key={plan.planId} value={plan.planId}>{withdrawalUsdt(plan.netUsdtUnits)} · {plan.maskedDestination}</option>)}
                    </select>
                  </label>
                  <button type="button" className={actionStyle} disabled={busy || loading || !canWithdraw} onClick={review}>{busy ? "Opening quote…" : "Review withdrawal"}</button>
                  {!canWithdraw && <p className="w-full text-xs text-zinc-400">Your available balance is below this withdrawal amount.</p>}
                </div>
              ) : (
                <p className="text-sm text-zinc-400">No unused withdrawal approvals.</p>
              )}

            </section>
          )}

          {instantRewardJourneyEnabled && account && (
            <InstantAccountJourney account={account} showClaims refreshKey={refreshKey} request={request}
              renderClaim={progress => account.enabled && account.status === "ACTIVE" && !account.customerAccessBlocked && !progress.blocked
                ? <InstantRewardClaim key={account.accountId} accountId={account.accountId} plans={plans} intake={intake}
                    request={request} onConfirmed={refresh} savedWallet={savedWallet} maximumGrossCents={progress.claimable?.grossCents} />
                : null} />
          )}

          {overview.history.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Withdrawal history</h3>
              <ul className="divide-y divide-white/10 rounded-xl border border-white/10 px-3">
                {overview.history.map(item => (
                  <li key={item.withdrawalId} id={swiftNextAction?.withdrawalId === item.withdrawalId ? "instant-swift-acceptance" : undefined} className="space-y-1 py-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-1">
                      <span className="text-sm font-medium">{withdrawalSettlement(item)}</span>
                      <span className={item.status === "SETTLED" ? "text-xs text-emerald-300" : "text-xs text-zinc-400"}>{withdrawalState(item)}</span>
                    </div>
                    <p className="text-xs text-zinc-400">{item.method ? payoutDestinations[item.method].label : `${withdrawalNetwork(item.chainId)} · TRC20`}</p>
                    {item.guarantee && <p className="text-xs text-zinc-400">{withdrawalGuaranteeMessage(item.guarantee)}</p>}
                    {item.status === "RESERVED" && item.method === "SWIFT" && item.settlementCents && !item.swiftQuoteAcceptedAt &&
                      <SwiftQuoteResponse amount={withdrawalUsd(item.settlementCents)} onRespond={async accept => {
                        await request(`/withdrawals/${encodeURIComponent(item.withdrawalId)}/swift-quote`, {
                          accept, amountUsd: (Number(item.settlementCents) / 100).toFixed(2),
                        });
                        refresh();
                      }} />}
                    {verifiedReceipt(item) && (
                      <details className="pt-1">
                        <summary className="cursor-pointer text-xs font-medium text-white">View verified payout receipt</summary>
                        <div className="space-y-2 py-2">
                          <p className="text-sm font-semibold">Your reward. Delivered.</p>
                          <p className="text-xs text-zinc-400">Confirmed <time dateTime={item.settledAt}>{new Date(item.settledAt).toLocaleString()}</time></p>
                          <p className="text-xs text-zinc-400">Wallet debit {withdrawalUsd(item.amountCents)} · {BigInt(item.feeCents) > 0n ? "Fee " + withdrawalUsd(item.feeCents) : "Provider fees covered by ACG"}</p>
                          <p className="break-all text-xs text-zinc-400">{item.method ? "Bank transfer reference" : "TRON transaction reference"} <span className="font-mono">{item.transferReference || item.transactionId}</span></p>
                        </div>
                      </details>
                    )}
                    {item.status === "SUBMITTED" && (item.transactionId || item.transferReference) && (
                      <details className="pt-1">
                        <summary className="cursor-pointer text-xs font-medium text-white">View payment details</summary>
                        <p className="break-all py-2 text-xs text-zinc-400">{item.method ? "Bank transfer reference" : "TRON transaction reference"} <span className="font-mono">{item.transferReference || item.transactionId}</span></p>
                      </details>
                    )}
                    {verifiedReceipt(item) && (
                      <button type="button" className={quietStyle} onClick={() => setCertificate(certificateFromReceipt(item, awardedTo))}>
                        View payout certificate
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {overview.activity?.length > 0 && (
            <details className="rounded-xl border border-white/10 p-3">
              <summary className="cursor-pointer text-sm font-medium">Wallet activity</summary>
              <ul className="mt-2 divide-y divide-white/10">
                {overview.activity.map(item => (
                  <li key={item.entryId} className="flex flex-wrap justify-between gap-1 py-2 text-sm">
                    <span>{activityLabels[item.type]}{item.accountId && <small className="block text-zinc-400">
                      {item.accountId === account?.accountId && account.platformAccountCode ? "Instant Account · " + account.platformAccountCode : "Instant Account"}
                    </small>}</span>
                    <span className="text-right">{withdrawalUsd(item.amountCents)}<small className="block text-zinc-400">{new Date(item.createdAt).toLocaleString()}</small></span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {certificate && <PayoutCertificateModal payout={certificate} onClose={() => setCertificate(null)} />}
    </section>
  );
}
