import { useState } from "react";
import InstantWithdrawalDetails from "./InstantWithdrawalDetails.jsx";
import { withdrawalCents, withdrawalNetwork, withdrawalUsd } from "./instantWithdrawalPresentation.js";

const button = "min-h-10 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-zinc-200 disabled:opacity-40";
const field = "mt-1 block min-h-10 w-full rounded-lg border border-white/10 bg-[#111] px-3 text-sm text-white";
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function RewardBreakdown({ projection, creditCents }) {
  const rows = [
    ["Realised profit", projection.realisedProfitUsd],
    ["News adjustment", projection.newsTradingDebitUsd],
    ["Eligible realised profit", projection.eligibleGrossBeforeClaimUsd],
    ["Gross reward claim", projection.grossClaimUsd],
    ["Trading balance after settlement", projection.balanceAfterUsd],
    ["Permanent loss floor", projection.permanentLossFloorUsd],
    ["Remaining loss buffer", projection.lossBufferAfterUsd],
    ["Carried-forward profit", projection.eligibleCarryForwardUsd],
    ["Remaining gross cycle allowance", projection.remainingCycleCapUsd],
  ];
  return (
    <>
      <div className="rounded-xl border border-white/10 bg-white/[0.05] p-4">
        <p className="text-xs font-medium text-zinc-300">Projected credit to ACG Rewards</p>
        <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl" data-reward-credit>{withdrawalUsd(creditCents)}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 rounded-lg border border-white/10 p-3 sm:grid-cols-3">
        {[...rows.map(([label, amount]) => [label, usd.format(Number(amount))]),
          ["Reward share", projection.rewardShareBps / 100 + "%"]].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-zinc-400">{label}</dt>
            <dd className="mt-1 text-sm font-medium tabular-nums text-white">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export default function InstantRewardClaim({ accountId, plans, intake, request, onConfirmed, savedWallet, maximumGrossCents }) {
  const [amount, setAmount] = useState("");
  const [draft, setDraft] = useState(null);
  const [planId, setPlanId] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [useSaved, setUseSaved] = useState(false);
  const [payoutQuote, setPayoutQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const grossCents = withdrawalCents(amount);
  const canRequest = BigInt(maximumGrossCents ?? "0") > 0n;
  const exceedsMaximum = canRequest && BigInt(grossCents) > BigInt(maximumGrossCents);
  const matchingPlans = plans.filter(plan => plan.amountCents === draft?.walletCreditCents);
  const selectedPlan = matchingPlans.find(plan => plan.planId === planId) || matchingPlans[0];
  const destination = useSaved && savedWallet
    ? { accountId, savedDestinationVersion: savedWallet.version, network: "TRC20" }
    : { walletAddress: walletAddress.trim(), network: "TRC20" };

  async function reviewReward() {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const input = { accountId, grossCents, requestId: crypto.randomUUID() };
      setDraft({ ...await request("/rewards/quote", input), input });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function reviewPayout() {
    setBusy(true);
    setError("");
    try {
      setPayoutQuote(await request("/withdrawals/quote", intake
        ? { ...destination, amountCents: draft.walletCreditCents }
        : { planId: selectedPlan.planId }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const result = await request("/rewards/settle", {
        ...draft.input, expectedWalletCreditCents: draft.walletCreditCents,
        expectedProjectionDigest: draft.projectionDigest,
        ...(payoutQuote && { payoutPlanId: payoutQuote.planId, payoutQuoteId: payoutQuote.quoteId }),
      });
      setDraft(null);
      setPayoutQuote(null);
      setAmount("");
      setWalletAddress("");
      setNotice(result.reviewStatus === "PENDING" ? "Claim submitted for Risk review."
        : result.status === "SETTLED" ? "Reward credited to ACG Rewards." : "Claim status is available in your reward history.");
      onConfirmed();
    } catch (failure) {
      setError(failure.message);
      if (failure.code === "PAYOUT_QUOTE_EXPIRED") setPayoutQuote(null);
      if (["INSTANT_REWARD_PROJECTION_CHANGED", "INSTANT_REWARD_CREDIT_REQUOTE_REQUIRED"].includes(failure.code)) {
        setDraft(null);
        setPayoutQuote(null);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!canRequest && !draft && !notice) return null;

  return (
    <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4" aria-labelledby="instant-reward-claim-title">
      <h3 id="instant-reward-claim-title" className="text-sm font-semibold">Request an Instant reward</h3>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
      {!draft ? canRequest && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-xs text-zinc-400">Maximum claimable <span className="text-zinc-500">(gross, before reward share)</span></p>
            <strong className="text-xl tabular-nums" data-max-claim>{withdrawalUsd(maximumGrossCents)}</strong>
          </div>
          <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
            event.preventDefault();
            if (!busy && grossCents !== "0" && !exceedsMaximum) void reviewReward();
          }}>
            <label className="basis-30 grow text-xs text-zinc-400">
              Gross reward amount (USD)
              <input inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} className={field} disabled={busy} />
            </label>
            <button type="button" className="min-h-10 rounded-lg border border-white/10 px-3 text-sm text-white disabled:opacity-40"
              disabled={busy} onClick={() => setAmount(withdrawalUsd(maximumGrossCents).replace(/[$,]/g, ""))}>Max</button>
            <button type="submit" className={button} disabled={busy || grossCents === "0" || exceedsMaximum}>Review reward</button>
          </form>
          {exceedsMaximum && <p className="text-xs text-amber-200">Enter an amount up to {withdrawalUsd(maximumGrossCents)}.</p>}
        </>
      ) : (
        <>
          <h4 className="text-sm font-medium">Review reward</h4>
          <RewardBreakdown projection={draft.projection} creditCents={draft.walletCreditCents} />
          {draft.requiresWithdrawalQuote && !payoutQuote && (intake ? (
            <div className="flex flex-wrap items-end gap-3">
              {!(useSaved && savedWallet) && <label className="min-w-0 flex-1 text-xs text-zinc-400">
                USDT beneficiary wallet · {withdrawalNetwork(intake.chainId)} TRC20
                <input value={walletAddress} onChange={event => setWalletAddress(event.target.value)} className={field + " font-mono"} spellCheck={false} autoComplete="off" maxLength={70} disabled={busy} />
              </label>}
              {savedWallet && <label className="flex gap-2 text-xs text-zinc-300"><input type="checkbox" checked={useSaved}
                onChange={event => setUseSaved(event.target.checked)} disabled={busy} /> Use saved wallet · {savedWallet.destination}</label>}
              <button type="button" className={button} disabled={busy || !(destination.walletAddress || destination.savedDestinationVersion)} onClick={reviewPayout}>Review USDT quote</button>
            </div>
          ) : selectedPlan ? (
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-0 flex-1 text-xs text-zinc-400">
                USDT beneficiary
                <select value={selectedPlan.planId} onChange={event => setPlanId(event.target.value)} className={field} disabled={busy}>
                  {matchingPlans.map(plan => <option key={plan.planId} value={plan.planId}>{plan.maskedDestination}</option>)}
                </select>
              </label>
              <button type="button" className={button} disabled={busy} onClick={reviewPayout}>Review USDT quote</button>
            </div>
          ) : <p className="text-sm text-zinc-400">Finance needs to provide a USDT withdrawal plan for this exact reward credit.</p>)}
          {payoutQuote && (
            <>
              <InstantWithdrawalDetails details={payoutQuote} />
              <p className="text-xs leading-5 text-zinc-400">The 24-hour guarantee starts when we accept your complete eligible claim and includes routine Risk review. A hedging or abuse violation confirmed by the deadline makes the claim ineligible. A $1,000 guarantee credit already posted stays in ACG Rewards.</p>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {(!draft.requiresWithdrawalQuote || payoutQuote) && <button type="button" className={button} disabled={busy} onClick={confirm}>Confirm reward claim</button>}
            <button type="button" className="min-h-10 rounded-lg border border-white/10 px-3 text-sm text-zinc-300" disabled={busy} onClick={() => { setDraft(null); setPayoutQuote(null); setError(""); }}>Back</button>
          </div>
        </>
      )}
    </section>
  );
}
