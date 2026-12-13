import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { withdrawalGuaranteeMessage, withdrawalState, withdrawalUsd } from "./instantWithdrawalPresentation.js";

const utcDeadline = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
const two = value => String(value).padStart(2, "0");

function DeliveryCountdown({ deadlineAt, serverNow }) {
  const [offset] = useState(() => Date.parse(serverNow) - performance.now());
  const [clock, setClock] = useState(() => performance.now());

  useEffect(() => {
    const interval = window.setInterval(() => setClock(performance.now()), 1_000);
    return () => window.clearInterval(interval);
  }, []);

  const seconds = Math.max(0, Math.ceil((Date.parse(deadlineAt) - offset - clock) / 1000));
  return seconds > 0
    ? <span role="timer" className="font-semibold tabular-nums">{two(Math.floor(seconds / 3600))}:{two(Math.floor(seconds / 60) % 60)}:{two(seconds % 60)} remaining</span>
    : <span className="font-semibold">Deadline reached · delivery status pending</span>;
}

export default function InstantGuaranteeStatus({ payout, serverNow }) {
  const guarantee = payout?.guarantee;
  if (!guarantee) return null;
  const decided = guarantee.creditedAt || guarantee.confirmedAt || guarantee.ineligible;
  return (
    <section aria-label="Payout guarantee" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 shrink-0 text-zinc-300" size={17} aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold">24-hour payout guarantee</h3>
            <span className="text-xs text-zinc-400">{withdrawalState(payout)}</span>
          </div>
          <div className={guarantee.creditedAt || guarantee.confirmedAt ? "text-sm text-emerald-300" : "text-sm text-white"}>
            {decided ? withdrawalGuaranteeMessage(guarantee)
              : <DeliveryCountdown key={serverNow} serverNow={serverNow} deadlineAt={guarantee.deadlineAt} />}
          </div>
          <p className="text-xs text-zinc-400">
            Delivery deadline {utcDeadline.format(new Date(guarantee.deadlineAt))} UTC
            {!decided && " · " + withdrawalUsd(guarantee.compensationCents) + " guarantee"}
          </p>
        </div>
      </div>
    </section>
  );
}
