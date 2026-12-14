const statusTone = status => {
  const s = String(status || "").toUpperCase();
  if (["PAID", "ACTIVE", "FUNDED", "PASSED", "HEALTHY", "CONFIGURED", "READY", "OPEN"].includes(s)) return "text-emerald-300 bg-emerald-400/10 border-emerald-400/20";
  if (["FAILED", "REJECTED", "CANCELLED", "BREACHED", "BLOCKED", "CLOSED", "NOT_CONFIGURED"].includes(s)) return "text-red-300 bg-red-400/10 border-red-400/20";
  if (["PENDING", "WAITING", "CONFIRMING", "REQUESTED", "REVIEWING", "APPROVED", "PROCESSING", "SENT", "PHASE_2", "FUNDED_REVIEW", "ESCALATED", "LOCKED", "DEVELOPMENT", "NOT_INTEGRATED", "NOT_READY", "FEE_GROSS_UP_REQUIRED"].includes(s)) return "text-amber-300 bg-amber-400/10 border-amber-400/20";
  return "text-zinc-300 bg-white/5 border-white/10";
};

export function Badge({ children, status = children }) {
  return <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${statusTone(status)}`}>{children || "—"}</span>;
}

export function Kpi({ label, value, detail }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/[0.07] bg-[#111] p-3 sm:p-4">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-500">{label}</p>
      <p className="mt-2 break-words text-[19px] font-semibold tracking-[-0.04em] text-white [overflow-wrap:anywhere] sm:text-[24px]">{value}</p>
      {detail && <p className="mt-1 text-[11px] text-zinc-500">{detail}</p>}
    </div>
  );
}
