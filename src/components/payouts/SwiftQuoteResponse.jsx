import { useState } from "react";

export default function SwiftQuoteResponse({ amount, onRespond }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function respond(accept) {
    setBusy(true);
    setError("");
    try { await onRespond(accept); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return (
    <section aria-label="SWIFT quote" className="space-y-2 rounded-lg border border-white/10 p-3">
      <p className="text-sm text-white">Finance confirmed {amount} USD to your beneficiary. Accept this amount to continue.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => respond(true)}
          className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-black disabled:opacity-40">Accept USD quote</button>
        <button type="button" disabled={busy} onClick={() => respond(false)}
          className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300 disabled:opacity-40">Decline and release funds</button>
      </div>
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
    </section>
  );
}
