import { useEffect, useState } from "react";
import { rewardReviewReasons, withdrawalUsd } from "../payouts/instantWithdrawalPresentation.js";
import { fundedAccountReference } from "../../utils/fundedAccountReference.js";

const endpoint = "/risk/instant-reviews";
const statusLabels = {
  PENDING: "Awaiting Risk review",
  APPROVED: "Approved for settlement",
  REJECTED: "Rejected by Risk",
  REQUOTE_REQUIRED: "Customer review required",
  OVERTURNED: "Risk rejection overturned",
};
const field = "mt-1 block min-h-10 w-full rounded-lg border border-white/10 bg-[#151515] px-3 py-2 text-sm text-white";
const button = "min-h-10 rounded-lg border border-white/10 px-3 py-2 text-sm font-medium disabled:opacity-40";
const time = value => value ? new Date(value).toLocaleString() : "Open";
const approvalChecks = [
  ["CROSS_ACCOUNT", "Cross-account hedging checked"],
  ["COORDINATION", "Coordination and trading abuse checked"],
  ["EXTERNAL_BROKER", "Available external-broker evidence checked"],
];

function stateLabel(item) {
  return item.status === "SETTLED" ? "Settled" : statusLabels[item.reviewStatus];
}

export function InstantScalingReview({ adminFetch }) {
  const scaleEndpoint = "/risk/instant-scaling";
  const [rows, setRows] = useState(null);
  const [reasons, setReasons] = useState({});
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void adminFetch(scaleEndpoint, { signal: controller.signal }).then(current => {
      if (!controller.signal.aborted) setRows(current);
    }).catch(failure => {
      if (!controller.signal.aborted && failure.status !== 404) setError(failure.message);
    });
    return () => controller.abort();
  }, [adminFetch, refresh]);

  async function decide(row, outcome) {
    setBusy(true);
    setError("");
    try {
      await adminFetch(scaleEndpoint + "/" + encodeURIComponent(row.accountId) + "/decision", {
        method: "POST",
        body: JSON.stringify({ stepId: row.stepId, outcome, reason: row.reason || reasons[row.stepId] }),
      });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setRefresh(value => value + 1);
      setBusy(false);
    }
  }

  if (!rows && !error) return null;
  return (
    <section className="space-y-3 rounded-xl border border-white/10 bg-[#111] p-4 text-white sm:p-5" aria-labelledby="instant-scaling-review">
      <header className="flex items-center justify-between gap-2">
        <h2 id="instant-scaling-review" className="text-lg font-semibold">Instant scaling review</h2>
        <button type="button" className={button} disabled={busy} onClick={() => setRefresh(value => value + 1)}>Refresh scaling queue</button>
      </header>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      {rows?.length === 0 && <p className="text-sm text-zinc-400">No scaling requests awaiting review or application.</p>}
      {rows?.map(row => {
        const approved = row.status === "APPROVED";
        const reason = reasons[row.stepId] ?? "";
        return (
          <div className="space-y-2 border-t border-white/10 pt-3" key={row.stepId}>
            <p className="text-sm font-medium">{fundedAccountReference(row)}</p>
            <p className="text-sm">{withdrawalUsd(row.fromAllocationUsd * 100)} → {withdrawalUsd(row.toAllocationUsd * 100)}</p>
            <p className="text-xs text-zinc-400">{withdrawalUsd(row.qualifyingCents)} gross settled · {row.qualifyingCycles.length} new cycles · Requested {time(row.requestedAt)}</p>
            {approved ? <p className="text-sm text-amber-200">Approved and awaiting Trader confirmation.</p> : (
              <label className="block text-xs text-zinc-400">Review reason
                <input className={field} disabled={busy} maxLength={500} value={reason}
                  onChange={event => setReasons(current => ({ ...current, [row.stepId]: event.target.value }))} />
              </label>
            )}
            <div className="flex gap-2">
              <button type="button" className={button} disabled={busy || (!approved && !reason.trim())}
                onClick={() => decide(row, "APPROVE")}>{approved ? "Retry application" : "Approve"}</button>
              {!approved && <button type="button" className={button} disabled={busy || !reason.trim()}
                onClick={() => decide(row, "REJECT")}>Decline</button>}
            </div>
          </div>
        );
      })}
    </section>
  );
}

export default function InstantRewardRiskReview({ adminFetch }) {
  const [claims, setClaims] = useState([]);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [reasonCode, setReasonCode] = useState("");
  const [rationale, setRationale] = useState("");
  const [references, setReferences] = useState("");
  const [checks, setChecks] = useState([]);
  const evidence = detail?.evidence;
  const approving = ["NO_VIOLATION", "ACTIVITY_EXPLAINED"].includes(reasonCode);

  useEffect(() => {
    const controller = new AbortController();
    void adminFetch(endpoint, { signal: controller.signal }).then(rows => {
      if (!controller.signal.aborted) setClaims(rows);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [adminFetch, refresh]);

  async function open(claimId) {
    setBusy(true);
    setError("");
    setReasonCode("");
    setRationale("");
    setReferences("");
    setChecks([]);
    try {
      const current = await adminFetch(endpoint + "/" + encodeURIComponent(claimId));
      setDetail(current);
      setClaims(rows => rows.map(row => row.claimId === claimId ? { ...row, ...current } : row));
    } catch (failure) {
      setDetail(null);
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function decide(event) {
    event.preventDefault();
    const outcome = approving ? "APPROVED" : "REJECTED";
    setBusy(true);
    setError("");
    try {
      const current = await adminFetch(endpoint + "/" + encodeURIComponent(detail.claimId) + "/decision", {
        method: "POST",
        body: JSON.stringify({
          outcome, reasonCode, rationale, checks, evidenceDigest: detail.evidenceDigest,
          evidenceReferences: references.split(/[\s,]+/).filter(Boolean),
        }),
      });
      setDetail({ ...current, platformAccountCode: detail.platformAccountCode,
        evidence: detail.evidence, evidenceAccountCodes: detail.evidenceAccountCodes });
      setRefresh(value => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-white/10 bg-[#111] p-4 text-white sm:p-5" aria-labelledby="instant-risk-review">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="instant-risk-review" className="text-lg font-semibold">Instant reward risk review</h2>
        <button type="button" className={button} disabled={loading || busy} onClick={() => {
          setLoading(true);
          setError("");
          setRefresh(value => value + 1);
        }}>Refresh risk queue</button>
      </header>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      {loading ? <p role="status" className="text-sm text-zinc-400">Loading reward reviews…</p> : claims.length > 0 ? (
        <ul className="max-h-64 divide-y divide-white/10 overflow-auto rounded-lg border border-white/10">
          {claims.map(item => (
            <li key={item.claimId}>
              <button type="button" className="flex w-full flex-wrap justify-between gap-2 p-3 text-left hover:bg-white/5"
                disabled={busy} onClick={() => open(item.claimId)}>
                <span>{fundedAccountReference(item)} · {withdrawalUsd(item.walletCreditCents)}</span>
                <span className="text-xs text-zinc-400">{stateLabel(item)}{item.guaranteeDeadlineAt && " · Deadline " + time(item.guaranteeDeadlineAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-zinc-400">No Instant reward reviews.</p>}
      {detail && (
        <div className="space-y-4 rounded-lg border border-white/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Risk case · {fundedAccountReference(detail)}</h3>
            <span className="text-xs text-zinc-400">{stateLabel(detail)}</span>
            <button type="button" className={button} disabled={busy} onClick={() => open(detail.claimId)}>Reload case</button>
          </div>
          {evidence && (
            <div className="space-y-3">
              <p className="text-sm text-zinc-300">{evidence.accounts.length} linked trading {evidence.accounts.length === 1 ? "account" : "accounts"} checked · {evidence.candidates.length} overlapping opposite-side {evidence.candidates.length === 1 ? "candidate" : "candidates"}</p>
              {evidence.coverageIncomplete && <p className="text-sm text-amber-200">The available history is incomplete. Attach the Support case that records the remaining checks.</p>}
              {!!evidence.candidates.length && (
                <ul className="max-h-48 divide-y divide-white/10 overflow-auto rounded-lg border border-white/10">
                  {evidence.candidates.map(item => (
                    <li key={item.subjectPosition.id + ":" + item.otherPosition.id} className="p-3 text-xs">
                      <p className="font-medium">{item.symbol} · {fundedAccountReference({
                        accountId: item.otherAccountId, platformAccountCode: detail.evidenceAccountCodes?.[item.otherAccountId],
                      })}</p>
                      {[item.subjectPosition, item.otherPosition].map(position => (
                        <p key={position.id} className="break-all text-zinc-400">
                          {position.side} {position.initialVolume} · {time(position.openedAt)} to {time(position.closedAt)} · {position.id}
                        </p>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {detail.reviewStatus === "PENDING" && detail.evidenceDigest && (
            <form className="grid gap-3" onSubmit={decide}>
              <label className="text-xs text-zinc-400">
                Review outcome
                <select required value={reasonCode} onChange={event => setReasonCode(event.target.value)} className={field} disabled={busy}>
                  <option value="">Choose an outcome</option>
                  {Object.entries(rewardReviewReasons).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              </label>
              <label className="text-xs text-zinc-400">Findings<textarea required minLength={12} maxLength={2000}
                value={rationale} onChange={event => setRationale(event.target.value)} className={field} disabled={busy} /></label>
              <label className="text-xs text-zinc-400">Support case references<input value={references} onChange={event => setReferences(event.target.value)}
                className={field} disabled={busy} placeholder="Case IDs, separated by commas" /></label>
              {approving && (
                <fieldset className="space-y-2 text-sm" disabled={busy}>
                  <legend className="mb-1 text-xs text-zinc-400">Approval checks</legend>
                  {approvalChecks.map(([code, label]) => (
                    <label className="flex items-center gap-2" key={code}>
                      <input type="checkbox" checked={checks.includes(code)} onChange={event => {
                        const checked = event.target.checked;
                        setChecks(current => checked ? [...current, code] : current.filter(check => check !== code));
                      }} />
                      {label}
                    </label>
                  ))}
                </fieldset>
              )}
              <button disabled={busy || !reasonCode || rationale.trim().length < 12 || (approving && checks.length !== approvalChecks.length)} type="submit"
                className={button + " justify-self-start bg-white text-black"}>Record risk decision</button>
            </form>
          )}
          {detail.decisions.length > 0 && (
            <ul className="space-y-2 border-t border-white/10 pt-3">
              {detail.decisions.map((decision, index) => (
                <li key={decision.evidenceDigest + ":" + index} className="text-xs text-zinc-300">
                  <p>{rewardReviewReasons[decision.reasonCode]} · {time(decision.decidedAt)}</p>
                  <p className="mt-1 break-words text-zinc-400">{decision.rationale}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
