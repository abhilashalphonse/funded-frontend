import { withdrawalNetwork, withdrawalUsd, withdrawalUsdt } from "./instantWithdrawalPresentation.js";

export default function InstantWithdrawalDetails({ details, finance = false }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
      <div>
        <dt className="text-xs text-zinc-400">Wallet debit</dt>
        <dd className="mt-1 font-medium tabular-nums text-white">{withdrawalUsd(details.amountCents)}</dd>
      </div>
      <div>
        <dt className="text-xs text-zinc-400">Fee</dt>
        <dd className="mt-1 font-medium tabular-nums text-white">{withdrawalUsd(details.feeCents)}</dd>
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
            <dd className="mt-1 break-all font-mono text-xs leading-5 text-white">{details.source}</dd>
          </div>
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
