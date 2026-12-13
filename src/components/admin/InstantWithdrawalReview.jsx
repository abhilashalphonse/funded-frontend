import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import InstantWithdrawalDetails from "../payouts/InstantWithdrawalDetails.jsx";
import { withdrawalGuaranteeMessage, withdrawalNetwork, withdrawalState, withdrawalSettlement, withdrawalUsd } from "../payouts/instantWithdrawalPresentation.js";

const endpoint = "/payouts/instant";
const quiet = "min-h-10 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 hover:bg-white/5 disabled:opacity-40";
const primary = "min-h-10 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-black hover:bg-zinc-200 disabled:opacity-40";
const input = "mt-1 block min-h-10 w-full rounded-lg border border-white/10 bg-[#151515] px-3 py-2 text-sm text-white";

export default function InstantWithdrawalReview({ adminFetch }) {
  const [rows, setRows] = useState([]);
  const [detail, setDetail] = useState(null);
  const [configuration, setConfiguration] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [netUsd, setNetUsd] = useState("");
  const [receivedAmount, setReceivedAmount] = useState("");
  const [providerFeePaid, setProviderFeePaid] = useState("");
  const [reason, setReason] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void adminFetch(endpoint + "/configuration", { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setConfiguration(result);
    }).catch(failure => {
      if (!controller.signal.aborted && failure.status !== 404) setError(failure.message);
    });
    void adminFetch(endpoint, { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      setRows(result);
      setUnavailable(false);
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure.code === "INSTANT_WITHDRAWALS_UNAVAILABLE") setUnavailable(true);
      else setError(failure.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [adminFetch, refreshKey]);

  async function open(withdrawalId) {
    setBusy(true);
    setError("");
    setNotice("");
    setReason("");
    setTransactionId("");
    setNetUsd("");
    setReceivedAmount("");
    setProviderFeePaid("");
    try {
      const current = await adminFetch(`${endpoint}/${encodeURIComponent(withdrawalId)}`, { cache: "no-store" });
      setDetail(current);
      setRows(items => items.map(item => item.withdrawalId === current.withdrawalId ? current : item));
    } catch (failure) {
      setDetail(null);
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function perform(action, body, successMessage) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await adminFetch(`${endpoint}/${encodeURIComponent(detail.withdrawalId)}/${action}`, {
        method: "POST", body: JSON.stringify(body),
      });
      setDetail(response);
      setRows(items => items.map(item => item.withdrawalId === response.withdrawalId ? response : item));
      setNotice(action === "verify" && response.status === "SUBMITTED"
        ? "TRON confirmation is still pending. The wallet hold remains in place."
        : successMessage);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function refresh() {
    setError("");
    setLoading(true);
    setRefreshKey(key => key + 1);
    if (detail) void open(detail.withdrawalId);
  }

  const offer = configuration?.usdt;
  if (unavailable && !offer && !error) return null;
  const usdtRate = offer && Intl.NumberFormat("en-US", { maximumFractionDigits: 6 }).format(Number(offer.usdMicrosPerUsdt) / 1_000_000);
  const bankTransfer = detail?.method === "UPI" || detail?.method === "BANK";

  return (
    <section className="space-y-4 rounded-xl border border-white/10 bg-[#111] p-4 text-white sm:p-5" aria-labelledby="finance-instant-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-zinc-400">ACG Rewards{configuration?.environment === "staging" ? " · Staging" : ""}</p>
          <h2 id="finance-instant-title" className="mt-1 text-lg font-semibold">Instant withdrawal review</h2>
        </div>
        <button type="button" className={quiet} disabled={loading || busy} onClick={refresh} aria-label="Refresh Instant withdrawal review">
          <RefreshCw size={15} aria-hidden="true" />
        </button>
      </div>
      {offer && (
        <div className="space-y-3 rounded-lg border border-white/10 bg-black/20 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">USDT payout configuration</h3>
            <span className="text-xs text-zinc-400">{configuration.executionOpen ? "Manual execution" : "Manual execution · New withdrawals paused"}</span>
          </div>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
            {[
              ["Source wallet", offer.sourceLabel ? offer.sourceLabel + " · " + offer.source : offer.source],
              ["Network", withdrawalNetwork(offer.chainId) + " · TRC20"],
              ["Quote version", offer.version],
              ["Withdrawal limits", withdrawalUsd(offer.minCents) + " minimum · " + (offer.maxCents == null ? "Maximum pending approval" : withdrawalUsd(offer.maxCents) + " maximum")],
              ["Customer fee", withdrawalUsd(offer.feeCents)],
              ["Settlement rate", usdtRate + " USD per USDT"],
            ].map(([label, value]) => (
              <div className="min-w-0" key={label}>
                <dt className="text-xs text-zinc-400">{label}</dt>
                <dd className="mt-1 break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
      {unavailable ? null : loading ? (
        <p role="status" className="text-sm text-zinc-400">Loading the withdrawal queue…</p>
      ) : rows.length ? (
        <ul className="max-h-60 divide-y divide-white/10 overflow-y-auto rounded-lg border border-white/10">
          {rows.map(item => (
            <li key={item.withdrawalId}>
              <button
                type="button"
                disabled={busy}
                aria-current={detail?.withdrawalId === item.withdrawalId ? "true" : undefined}
                onClick={() => open(item.withdrawalId)}
                className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5 text-left hover:bg-white/5 aria-[current=true]:bg-white/10 disabled:opacity-50"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{withdrawalSettlement(item)}</span>
                  <span className="block break-all font-mono text-[11px] text-zinc-400">{item.withdrawalId}</span>
                </span>
                <span className="text-xs text-zinc-400">{withdrawalState(item)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-zinc-400">No Instant withdrawals to review.</p>
      )}

      {detail && (
        <div className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">{withdrawalState(detail)}</h3>
              <p className="mt-1 break-all font-mono text-xs text-zinc-400">{detail.walletId}</p>
            </div>
            <button type="button" className={quiet} disabled={busy} onClick={() => { setDetail(null); setNotice(""); setError(""); }}>Close details</button>
          </div>
          <InstantWithdrawalDetails details={detail} finance />
          {detail.guarantee && <p className="text-sm text-zinc-300">{withdrawalGuaranteeMessage(detail.guarantee)}</p>}
          {detail.status === "RESERVED" && (
            <div className="space-y-3 border-t border-white/10 pt-4">
              {detail.method === "SWIFT" && !detail.settlementCents && (
                <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
                  event.preventDefault();
                  void perform("price-swift", { amountUsd: netUsd }, "USD amount confirmed. Waiting for the customer to accept.");
                }}>
                  <label className="min-w-0 flex-1 text-xs text-zinc-400">Net USD to beneficiary
                    <input value={netUsd} onChange={event => setNetUsd(event.target.value)} className={input} inputMode="decimal" required disabled={busy} />
                  </label>
                  <button type="submit" className={primary} disabled={busy || !netUsd}>Confirm net USD</button>
                </form>
              )}
              {(detail.method !== "SWIFT" || detail.swiftQuoteAcceptedAt) &&
                <button type="button" disabled={busy} className={primary} onClick={() => perform("approve", { approvalReference: detail.approvalReference }, "Finance approved the withdrawal.")}>Approve withdrawal</button>}
              {!detail.guarantee && <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
                event.preventDefault();
                void perform("reject", { reason: reason.trim() }, "Withdrawal rejected and the wallet hold released.");
              }}>
                <label className="min-w-0 flex-1 text-xs text-zinc-400">
                  Rejection reason
                  <input value={reason} onChange={event => setReason(event.target.value)} className={input} minLength={3} maxLength={240} disabled={busy} />
                </label>
                <button type="submit" className={quiet} disabled={busy || reason.trim().length < 3}>Reject withdrawal</button>
              </form>}
            </div>
          )}
          {detail.status === "APPROVED" && (
            <form className="space-y-3 border-t border-white/10 pt-4" onSubmit={event => {
              event.preventDefault();
              void perform("submission", detail.method ? { transferReference: transactionId.trim() } : { transactionId: transactionId.trim() },
                detail.method ? "Transfer reference recorded. Verify the beneficiary receipt." : "Transaction recorded. Check TRON confirmation after Finance submits it.");
            }}>
              <p className="text-sm text-zinc-400">{detail.method ? "Send the approved transfer manually, then record its reference." : "Use Finance’s signing tool for the approved transfer and record its transaction ID."}</p>
              <label className="block text-xs text-zinc-400">
                {bankTransfer ? "UTR" : detail.method ? "Bank transfer reference" : "TRON transaction ID"}
                <input value={transactionId} onChange={event => setTransactionId(event.target.value)} className={input + " font-mono"} spellCheck={false} autoComplete="off" disabled={busy} />
              </label>
              <button type="submit" className={primary} disabled={busy || (detail.method ? !transactionId.trim() : !/^[0-9a-f]{64}$/i.test(transactionId.trim()))}>
                {detail.method ? "Record transfer" : "Record transaction"}
              </button>
            </form>
          )}
          {detail.status === "SUBMITTED" && !detail.method && (
            <button type="button" className={primary} disabled={busy} onClick={() => perform("verify", {}, "TRON confirmed the transfer. The wallet hold is settled.")}>Verify on TRON</button>
          )}
          {detail.status === "SUBMITTED" && detail.method && (
            <form className="space-y-3 border-t border-white/10 pt-4" onSubmit={event => {
              event.preventDefault();
              void perform("verify", { receivedAmount, providerFeePaid, transferReference: detail.transferReference }, "Finance verified the receipt and settled the wallet hold.");
            }}>
              <p className="text-sm text-zinc-400">Verify the beneficiary received the locked amount before settling this withdrawal.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs text-zinc-400">Received amount ({detail.settlementCurrency})
                  <input value={receivedAmount} onChange={event => setReceivedAmount(event.target.value)} className={input} inputMode="decimal" required disabled={busy} />
                </label>
                <label className="block text-xs text-zinc-400">Fee paid by ACG ({detail.settlementCurrency})
                  <input value={providerFeePaid} onChange={event => setProviderFeePaid(event.target.value)} className={input} inputMode="decimal" required disabled={busy} />
                </label>
              </div>
              <button type="submit" className={primary} disabled={busy || !receivedAmount || !providerFeePaid}>Confirm exact receipt</button>
            </form>
          )}
          {detail.status === "SETTLED" && <p className="text-sm text-emerald-300">{detail.method
            ? "Finance verified the beneficiary receipt."
            : `Verified on ${withdrawalNetwork(detail.chainId)} at block ${detail.blockNumber}.`}</p>}
          {detail.status === "REJECTED" && <p className="break-words text-sm text-zinc-400">{detail.rejectionReason}</p>}
        </div>
      )}
    </section>
  );
}
