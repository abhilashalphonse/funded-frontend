import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import InstantWithdrawalDetails from "../payouts/InstantWithdrawalDetails.jsx";
import { instantLiveEnabled, withdrawalGuaranteeMessage, withdrawalNetwork, withdrawalStatus, withdrawalUsdt } from "../payouts/instantWithdrawalPresentation.js";

const endpoint = "/payouts/instant";
const quiet = "min-h-10 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 hover:bg-white/5 disabled:opacity-40";
const primary = "min-h-10 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-black hover:bg-zinc-200 disabled:opacity-40";
const input = "mt-1 block min-h-10 w-full rounded-lg border border-white/10 bg-[#151515] px-3 py-2 text-sm text-white";

export default function InstantWithdrawalReview({ adminFetch }) {
  const [rows, setRows] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [reason, setReason] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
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

  if (unavailable) return null;

  return (
    <section className="space-y-4 rounded-xl border border-white/10 bg-[#111] p-4 text-white sm:p-5" aria-labelledby="finance-instant-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-zinc-400">ACG Rewards{instantLiveEnabled ? '' : ' · Staging'}</p>
          <h2 id="finance-instant-title" className="mt-1 text-lg font-semibold">Instant withdrawal review</h2>
        </div>
        <button type="button" className={quiet} disabled={loading || busy} onClick={refresh} aria-label="Refresh Instant withdrawal review">
          <RefreshCw size={15} aria-hidden="true" />
        </button>
      </div>
      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
      {loading ? (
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
                  <span className="block text-sm font-medium">{withdrawalUsdt(item.netUsdtUnits)}</span>
                  <span className="block break-all font-mono text-[11px] text-zinc-400">{item.withdrawalId}</span>
                </span>
                <span className="text-xs text-zinc-400">{withdrawalStatus[item.status]}</span>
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
              <h3 className="text-sm font-semibold">{withdrawalStatus[detail.status]}</h3>
              <p className="mt-1 break-all font-mono text-xs text-zinc-400">{detail.walletId}</p>
            </div>
            <button type="button" className={quiet} disabled={busy} onClick={() => { setDetail(null); setNotice(""); setError(""); }}>Close details</button>
          </div>
          <InstantWithdrawalDetails details={detail} finance />
          {detail.guarantee && <p className="text-sm text-zinc-300">{withdrawalGuaranteeMessage(detail.guarantee)}</p>}
          {detail.status === "RESERVED" && (
            <div className="space-y-3 border-t border-white/10 pt-4">
              <button type="button" disabled={busy} className={primary} onClick={() => perform("approve", { approvalReference: detail.approvalReference }, "Finance approved the withdrawal.")}>Approve withdrawal</button>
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
              void perform("submission", { transactionId: transactionId.trim() }, "Transaction recorded. Check TRON confirmation after Finance submits it.");
            }}>
              <p className="text-sm text-zinc-400">Use Finance’s signing tool for the approved transfer and record its transaction ID.</p>
              <label className="block text-xs text-zinc-400">
                TRON transaction ID
                <input value={transactionId} onChange={event => setTransactionId(event.target.value)} className={input + " font-mono"} spellCheck={false} autoComplete="off" disabled={busy} />
              </label>
              <button type="submit" className={primary} disabled={busy || !/^[0-9a-f]{64}$/i.test(transactionId.trim())}>Record transaction</button>
            </form>
          )}
          {detail.status === "SUBMITTED" && (
            <button type="button" className={primary} disabled={busy} onClick={() => perform("verify", {}, "TRON confirmed the transfer. The wallet hold is settled.")}>Verify on TRON</button>
          )}
          {detail.status === "SETTLED" && <p className="text-sm text-emerald-300">Verified on {withdrawalNetwork(detail.chainId)} at block {detail.blockNumber}.</p>}
          {detail.status === "REJECTED" && <p className="break-words text-sm text-zinc-400">{detail.rejectionReason}</p>}
        </div>
      )}
    </section>
  );
}
