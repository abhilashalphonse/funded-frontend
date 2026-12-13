import { useEffect, useState } from "react";
import { useAuth } from "../../AuthContext.jsx";
import { rewardReviewReasons, withdrawalUsd } from "./instantWithdrawalPresentation.js";
import { RewardBreakdown } from "./InstantRewardClaim.jsx";
import InstantGuaranteeStatus from "./InstantGuaranteeStatus.jsx";

const endpoint = (import.meta.env.VITE_API_URL || "") + "/api/instant/rewards/accounts/";
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const day = 86_400_000;

function dateLabel(value) {
  return dateTime.format(new Date(value)) + " UTC";
}

function timeRemaining(value) {
  const minutes = Math.max(0, Math.ceil((Date.parse(value) - Date.now()) / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m remaining` : `${minutes}m remaining`;
}

function Stat({ label, children }) {
  return <div><dt className="text-xs text-zinc-400">{label}</dt><dd className="mt-1 text-sm font-medium tabular-nums text-white">{children}</dd></div>;
}

function InstantScaling({ accountId, refreshKey }) {
  const { getAccessToken } = useAuth();
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const url = endpoint + encodeURIComponent(accountId) + "/scaling";
  const progress = result?.accountId === accountId ? result.progress : null;

  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      const token = await getAccessToken();
      if (!token || controller.signal.aborted) return;
      const response = await fetch(url, {
        cache: "no-store", signal: controller.signal, headers: { Authorization: "Bearer " + token },
      });
      if (response.status === 404) return;
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message);
      if (!controller.signal.aborted) {
        setError("");
        setResult({ accountId, progress: payload.data });
      }
    }
    void read().catch(() => {
      if (!controller.signal.aborted) setError("Scaling progress is temporarily unavailable.");
    });
    return () => controller.abort();
  }, [accountId, url, getAccessToken, refreshKey]);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const token = await getAccessToken();
      const response = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + token } });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Scaling request could not be submitted.");
      setResult({ accountId, progress: payload.data });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (!progress && !error) return null;
  const last = progress?.history.at(-1);
  const pending = progress?.request?.status;
  const atMax = progress && progress.fromAllocationUsd === progress.toAllocationUsd;
  return (
    <div className="space-y-2 border-t border-white/10 pt-3">
      <h3 className="text-sm font-medium">Account scaling</h3>
      {error && <p role="alert" className="text-xs text-rose-200">{error}</p>}
      {progress && <>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Trading allocation">{usd.format(progress.fromAllocationUsd)}</Stat>
          {!atMax && <Stat label="Next allocation">{usd.format(progress.toAllocationUsd)}</Stat>}
          {!atMax && <Stat label="New reward cycles settled">{Math.min(progress.qualifyingCycles.length, 2)} of 2</Stat>}
          {!atMax && <Stat label="Gross eligible profit settled">{withdrawalUsd(progress.qualifyingCents)} / {withdrawalUsd(progress.requiredCents)}</Stat>}
          {!atMax && <Stat label="Qualification opens">{dateLabel(progress.availableAt)}</Stat>}
        </dl>
        {atMax && <p className="text-xs text-zinc-400">This account has reached the $25,000 scaling limit.</p>}
        {last?.status === "APPLIED" && <p className="text-xs text-zinc-400">Latest increase applied {dateLabel(last.appliedAt)}. Its reward limits start in cycle {last.effectiveCycle}.</p>}
        {!pending && last?.status === "REJECTED" && <p className="text-xs text-zinc-400">The previous scaling request was declined.</p>}
        {pending && <p role="status" className="text-sm text-amber-200">{pending === "APPROVED" ? "Approved. Close any open positions and cancel pending orders so the increase can apply." : "Scaling request awaiting Risk review."}</p>}
        {progress.eligible && !pending && <button type="button" className="min-h-10 rounded-lg border border-white/10 px-3 text-sm disabled:opacity-40"
          disabled={busy} onClick={submit}>Request scaling</button>}
      </>}
    </div>
  );
}

function claimStatus(claim) {
  if (claim.status === "SETTLED") return "Credited";
  if (claim.reviewStatus === "OVERTURNED") return "Risk rejection overturned";
  if (claim.status === "REJECTED") return "Rejected";
  if (claim.reviewStatus === "PENDING") return "Under Risk review";
  if (claim.reviewStatus === "REQUOTE_REQUIRED") return "Updated quote required";
  return "Processing";
}

function rewardNextAction(progress, { waiting, available, goal, restricted }) {
  if (restricted || progress.blocked) return "You can still withdraw settled ACG Rewards and track your existing claims.";
  if (!progress.rewardIntakeOpen) return "New reward requests are paused. You can still view your history.";
  if (waiting) return "Your first reward window opens " + dateLabel(progress.opensAt) + ".";
  if (progress.rewardEvidenceStatus === "CALENDAR_REVIEW") return "Your reward needs a calendar evidence review before you can request it.";
  if (progress.hasOpenPositions) return "Close open positions before requesting a reward.";
  if (progress.pendingSettlement) return "Your reward is awaiting settlement confirmation.";
  if (available != null && goal != null && BigInt(available) < BigInt(goal)) {
    return withdrawalUsd((BigInt(goal) - BigInt(available)).toString()) + " more eligible profit is needed for this reward window.";
  }
  if (progress.remainingCycleCapCents === "0") return "Your cycle allowance is used. The next cycle opens " + dateLabel(progress.closesAt) + ".";
  if (progress.claimable?.grossCents === "0") return "There is no claimable reward at the current profit, cycle and drawdown limits.";
  if (!progress.claimable) return "Waiting for a verified claimable amount from ACG Trader.";
  return null;
}

export default function InstantAccountJourney({ account, onOpenPayouts, showClaims = false, refreshKey, request, onDailyPauseChange, renderClaim }) {
  const { getAccessToken } = useAuth();
  const accountId = account.accountId;
  const [result, setResult] = useState(null);
  const [reload, setReload] = useState(0);
  const [requote, setRequote] = useState(null);
  const [quoteError, setQuoteError] = useState("");
  const [busy, setBusy] = useState(false);
  const progress = result?.accountId === accountId ? result.progress : null;
  const error = result?.accountId === accountId && result.error;
  const restricted = account.customerAccessBlocked || ["BREACHED", "LOCKED", "CLOSED"].includes(account.status);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function read() {
      try {
        const token = await getAccessToken();
        if (!token || controller.signal.aborted) return;
        const response = await fetch(endpoint + encodeURIComponent(accountId) + (showClaims ? "?claimable=1" : ""), {
          cache: "no-store", signal: controller.signal, headers: { Authorization: "Bearer " + token },
        });
        const payload = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok || !payload.success) throw new Error(payload.message);
        setResult({ accountId, progress: payload.data });
      } catch {
        if (!controller.signal.aborted) setResult({ accountId, error: true });
      }
      if (!controller.signal.aborted) timer = window.setTimeout(read, 30_000);
    }
    void read();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [accountId, getAccessToken, reload, refreshKey, showClaims]);

  const waiting = progress?.access === "WAITING";
  const nextRegular = progress?.access === "REGULAR" ? progress.closesAt
    : progress && new Date(new Date(progress.activatedAt).getTime() + 7 * day);
  const goal = waiting ? progress.onDemandMinimumCents : progress?.minimumEligibleProfitCents;
  const available = progress?.eligibleAvailableCents;
  const achieved = goal && available != null ? Math.min(Number(available), Number(goal)) : null;
  const nextAction = showClaims && progress ? rewardNextAction(progress, { waiting, available, goal, restricted }) : null;
  const risk = progress?.risk;
  const paused = risk?.pausedRiskDayKey && risk.pausedRiskDayKey === risk.riskDayKey;
  const currentRisk = risk?.resolved && risk.riskDayKey === new Date().toISOString().slice(0, 10);
  const pausedDayKey = paused && !restricted && !progress?.blocked ? risk.riskDayKey : null;

  useEffect(() => {
    if (!onDailyPauseChange) return undefined;
    onDailyPauseChange(pausedDayKey ? { accountId, riskDayKey: pausedDayKey } : null);
    return () => onDailyPauseChange(null);
  }, [accountId, pausedDayKey, onDailyPauseChange]);

  async function reviewQuote(claimId, expectedProjectionDigest) {
    setBusy(true);
    setQuoteError("");
    try {
      const next = await request("/rewards/claims/" + encodeURIComponent(claimId) + "/requote",
        expectedProjectionDigest ? { expectedProjectionDigest } : {});
      setRequote(expectedProjectionDigest ? null : next);
      if (expectedProjectionDigest) setReload(count => count + 1);
    } catch (failure) {
      setQuoteError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4 rounded-xl border border-white/10 bg-[#080808] p-4 text-white sm:p-5" aria-label="Instant reward objectives">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={showClaims ? "text-lg font-semibold" : "text-sm font-semibold"}>{showClaims ? "Reward eligibility" : "Reward objectives"}</h2>
        <button type="button" className="min-h-9 rounded-lg border border-white/10 px-3 text-xs" onClick={() => setReload(value => value + 1)}>Refresh objectives</button>
      </header>
      {!showClaims && (restricted || progress?.blocked) && <p className="text-sm text-amber-200">This account is restricted. You can still view your history, track pending claims and withdraw settled ACG Rewards.</p>}
      {error && <p className="text-sm text-zinc-400">Reward objectives are temporarily unavailable. Your ACG Rewards wallet is still available in Payouts.</p>}
      {!showClaims && progress?.rewardEvidenceStatus === "CALENDAR_REVIEW" && <p role="status" className="text-sm text-amber-200">This reward needs calendar evidence review. Trading and withdrawals from your settled ACG Rewards wallet remain available under the usual account rules.</p>}
      {!progress && !error && <p className="text-sm text-zinc-400" role="status">Loading reward objectives…</p>}
      {progress && (
        <>
          {showClaims && (
            <>
              {nextAction &&
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <h3 className="text-xs font-medium text-zinc-400">Next action</h3>
                  <p className="mt-1 text-sm font-medium">{nextAction}</p>
                </div>}
              {renderClaim?.(progress)}
              <InstantGuaranteeStatus payout={progress.coveredPayout} serverNow={progress.serverNow} />
            </>
          )}
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {!progress.blocked && (
              <>
                <Stat label={waiting ? "On-demand opens" : "Current reward window"}>{waiting ? (
                  <><span className="block">{timeRemaining(progress.opensAt)}</span><small className="text-zinc-400">{dateLabel(progress.opensAt)}</small></>
                ) : progress.access === "ON_DEMAND" ? "On-demand" : "Regular"}</Stat>
                <Stat label="Next regular window">{dateLabel(nextRegular)}</Stat>
                <Stat label="Eligible realised profit">{available == null ? "Awaiting verified profit" : withdrawalUsd(available)} / {withdrawalUsd(goal)}</Stat>
                <Stat label="Remaining gross cycle allowance">{withdrawalUsd(progress.remainingCycleCapCents)} / {withdrawalUsd(progress.grossCycleCapCents)}</Stat>
              </>
            )}
            <Stat label="Current reward share">{progress.rewardShareBps / 100}%</Stat>
            <Stat label="90% progression">{Math.min(progress.qualifyingSettledCycles, 2)} of 2 reward cycles settled</Stat>
          </dl>
          {achieved !== null && <progress className="h-1 w-full accent-white" value={achieved} max={Number(goal)} aria-label="Eligible realised profit toward reward" />}
          {(!showClaims || waiting) && achieved !== null && achieved < Number(goal) && <p className="text-xs text-zinc-400">{withdrawalUsd((BigInt(goal) - BigInt(available)).toString())} remaining toward the profit requirement.</p>}
          {showClaims && progress.rewardShareBps === 8000 && progress.qualifyingSettledCycles >= 2 &&
            <p className="text-xs text-zinc-400">Your 90% share applies from the next reward cycle. This cycle keeps its current share.</p>}
          {!showClaims && progress.pendingSettlement && <p role="status" className="text-sm text-amber-200">Your reward is awaiting settlement confirmation.</p>}
          {!showClaims && progress.hasOpenPositions && !progress.blocked && <p className="text-xs text-zinc-400">Close open positions before requesting settlement.</p>}
          {showClaims && progress.claims.length > 0 && (
            <div className="border-t border-white/10 pt-3">
              <h3 className="text-sm font-medium">Reward claim history</h3>
              {quoteError && <p role="alert" className="mt-2 text-sm text-rose-200">{quoteError}</p>}
              <ul className="mt-2 divide-y divide-white/10">
                {progress.claims.map(claim => (
                  <li key={claim.claimId} className="space-y-2 py-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span>{withdrawalUsd(claim.walletCreditCents)} · Cycle {claim.cycleNumber}</span>
                      <span className="text-xs text-zinc-400">{claimStatus(claim)} · {dateLabel(claim.settledAt || claim.reservedAt)}</span>
                    </div>
                    {claim.rejectionReason && <p className="text-xs text-zinc-400">{rewardReviewReasons[claim.rejectionReason]}. Contact Support to ask for a review of this decision.</p>}
                    {claim.reviewStatus === "OVERTURNED" && <p className="text-xs text-zinc-400">Contact Support to resolve the underlying reward claim.</p>}
                    {request && !progress.blocked && claim.reviewStatus === "REQUOTE_REQUIRED" && (
                      requote?.claimId === claim.claimId ? (
                        <div className="space-y-2">
                          <RewardBreakdown projection={requote.projection} creditCents={requote.walletCreditCents} />
                          <button type="button" className="min-h-10 rounded-lg bg-white px-3 text-black" disabled={busy}
                            onClick={() => reviewQuote(claim.claimId, requote.projectionDigest)}>Confirm updated quote</button>
                        </div>
                      ) : <button type="button" className="min-h-10 rounded-lg border border-white/10 px-3" disabled={busy}
                        onClick={() => reviewQuote(claim.claimId)}>Review updated quote</button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!showClaims && !progress.blocked && (
            <div className="border-t border-white/10 pt-3">
              <h3 className="text-sm font-medium">Trading limits</h3>
              {currentRisk ? (
                <dl className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <Stat label="6% trailing loss floor">{usd.format(Number(risk.permanentFloor))}</Stat>
                  <Stat label="3% daily loss">{paused ? "Paused until " + dateLabel(Date.parse(risk.riskDayKey) + day)
                    : usd.format(Math.max(0, Number(risk.dailyStartEquity) - Number(risk.equity))) + " used"}</Stat>
                  <Stat label="3% floating loss">{usd.format(Math.max(0, -Number(risk.floatingPnl))) + " used"}</Stat>
                </dl>
              ) : <p className="mt-2 text-xs text-zinc-400">Waiting for the latest verified ACG Trader risk snapshot.</p>}
              {currentRisk && risk.valuedAt && <p className="mt-3 text-xs text-zinc-400">Valued {dateLabel(risk.valuedAt)}</p>}
            </div>
          )}
        </>
      )}
      {!restricted && !progress?.blocked && <InstantScaling key={accountId} accountId={accountId} refreshKey={`${reload}:${refreshKey ?? ""}`} />}
      {onOpenPayouts && <button type="button" className="min-h-10 rounded-lg border border-white/10 px-3 text-sm font-medium" onClick={onOpenPayouts}>Open Payouts</button>}
    </section>
  );
}
