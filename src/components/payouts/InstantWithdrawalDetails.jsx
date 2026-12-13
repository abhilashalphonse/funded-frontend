import { withdrawalNetwork, withdrawalSettlement, withdrawalUsd, withdrawalUsdt } from "./instantWithdrawalPresentation.js";
import { payoutDestinations } from "./SavedPayoutDetails.jsx";

export default function InstantWithdrawalDetails({ details, finance = false }) {
  if (details.method) {
    const method = payoutDestinations[details.method];
    const rows = [
      ["Payout method", method.label],
      ["Wallet debit", withdrawalUsd(details.amountCents)],
      ["Recipient receives", withdrawalSettlement(details)],
      ...(details.fxRate && details.settlementCurrency === "INR"
        ? [["Locked rate", `1 USD = ${details.fxRate} INR`],
          ...(finance && details.quoteDate ? [["FX quote date", details.quoteDate]] : []),
          ...(finance && details.quoteSource ? [["FX source", details.quoteSource === "frankfurter" ? "Frankfurter" : details.quoteSource]] : [])]
        : []),
      ...(finance && details.destinationDetails
        ? method.fields.map(([key, label]) => [label, details.destinationDetails[key]])
        : [["Destination", details.maskedDestination?.destination]]),
      ...(details.transferReference ? [[finance && ["UPI", "BANK"].includes(details.method) ? "UTR" : "Transfer reference", details.transferReference]] : []),
      ...(details.providerFeePaidCents != null ? [["Fee paid by ACG", withdrawalSettlement({ ...details, settlementCents: details.providerFeePaidCents })]] : []),
    ];
    return (
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
        {rows.map(([label, value]) => (
          <div className="min-w-0" key={label}>
            <dt className="text-xs text-zinc-400">{label}</dt>
            <dd className="mt-1 break-words text-white">{value}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
      <div>
        <dt className="text-xs text-zinc-400">Wallet debit</dt>
        <dd className="mt-1 font-medium tabular-nums text-white">{withdrawalUsd(details.amountCents)}</dd>
      </div>
      <div>
        <dt className="text-xs text-zinc-400">Provider fees</dt>
        <dd className="mt-1 font-medium tabular-nums text-white">{BigInt(details.feeCents) > 0n ? withdrawalUsd(details.feeCents) : "Covered by ACG"}</dd>
      </div>
      <div>
        <dt className="text-xs text-zinc-400">Recipient receives</dt>
        <dd className="mt-1 font-medium tabular-nums text-white">{withdrawalUsdt(details.netUsdtUnits)}</dd>
      </div>
      <div>
        <dt className="text-xs text-zinc-400">Network</dt>
        <dd className="mt-1 text-white">{withdrawalNetwork(details.chainId)} · TRC20</dd>
      </div>
      <div className="min-w-0 sm:col-span-2">
        <dt className="text-xs text-zinc-400">Beneficiary wallet</dt>
        <dd className="mt-1 break-all font-mono text-xs leading-5 text-white">{details.destination}</dd>
      </div>
      {finance && (
        <>
          <div className="min-w-0">
            <dt className="text-xs text-zinc-400">Finance reference</dt>
            <dd className="mt-1 break-all font-mono text-xs text-white">{details.approvalReference}</dd>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs text-zinc-400">Approved source wallet</dt>
            {details.sourceLabel && <dd className="mt-1 font-medium text-white">{details.sourceLabel}</dd>}
            <dd className="mt-1 break-all font-mono text-xs leading-5 text-white">{details.source}</dd>
          </div>
          {details.intakeVersion && (
            <div className="min-w-0">
              <dt className="text-xs text-zinc-400">Quote version</dt>
              <dd className="mt-1 break-words text-white">{details.intakeVersion}</dd>
            </div>
          )}
          {details.usdMicrosPerUsdt && (
            <div className="min-w-0">
              <dt className="text-xs text-zinc-400">Settlement rate</dt>
              <dd className="mt-1 text-white">{Number(details.usdMicrosPerUsdt) / 1_000_000} USD per USDT</dd>
            </div>
          )}
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs text-zinc-400">Token contract</dt>
            <dd className="mt-1 break-all font-mono text-xs leading-5 text-white">{details.tokenContract}</dd>
          </div>
        </>
      )}
      {details.transactionId && (
        <div className="min-w-0 sm:col-span-2 xl:col-span-3">
          <dt className="text-xs text-zinc-400">Transaction ID</dt>
          <dd className="mt-1 break-all font-mono text-xs leading-5 text-white">{details.transactionId}</dd>
        </div>
      )}
    </dl>
  );
}
