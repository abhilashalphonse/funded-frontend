import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../AuthContext.jsx";

const API_URL = import.meta.env.VITE_API_URL || "";
export const manualPayoutDetailsEnabled = import.meta.env.VITE_MANUAL_PAYOUT_DETAILS_ENABLED === "true";
const holder = ["beneficiaryName", "Account holder name"];
const account = ["accountNumber", "Bank account number"];
export const payoutDestinations = {
  USDT: { label: "USDT", fields: [["walletAddress", "Wallet address"], ["network", "Network"]] },
  UPI: { label: "UPI", fields: [holder, ["upiId", "UPI ID"], ["phoneNumber", "Phone number"]] },
  BANK: { label: "Indian bank", fields: [holder, account, ["ifsc", "IFSC"], ["bankName", "Bank name"], ["branch", "Branch"]] },
  SWIFT: { label: "International SWIFT", fields: [holder, ["country", "Bank country code"], ["accountNumber", "Account number or IBAN"], ["bic", "SWIFT/BIC"]] },
};

export function ManualPayoutFields({ method, fields, onChange, disabled, fieldClass }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {payoutDestinations[method].fields.map(([key, label]) => (
        <label key={key} className="block text-xs text-zinc-300">{label}
          <input value={key === "network" ? "TRC20" : fields[key] || ""} readOnly={key === "network"}
            onChange={event => onChange(key, event.target.value)}
            autoComplete="off" spellCheck={false} required disabled={disabled} maxLength={194} className={fieldClass} />
        </label>
      ))}
    </div>
  );
}

export function useSavedPayoutDetails(accountId, enabled) {
  const { getAccessToken } = useAuth();
  const [records, setRecords] = useState([]);
  const [error, setError] = useState("");
  const path = `${API_URL}/api/customer/accounts/${encodeURIComponent(accountId || "")}/payout-details`;
  const request = useCallback(async (method = "GET", suffix = "", body, signal) => {
    const token = await getAccessToken();
    if (!token) throw new Error("Sign in again to manage payout details.");
    const response = await fetch(path + suffix, {
      method, signal, cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (response.status === 204) return null;
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || "Unable to update payout details.");
    return result.data;
  }, [getAccessToken, path]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void request("GET", "", undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setRecords(result ?? []);
    }).catch(error => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [enabled, request]);
  return {
    records: enabled ? records : [], error,
    async save(method, values) {
      const saved = await request("PUT", "/" + method, values);
      setRecords(current => [...current.filter(record => record.method !== method), saved]);
    },
    async remove(method) {
      await request("DELETE", "/" + method);
      setRecords(current => current.filter(record => record.method !== method));
    },
  };
}

export default function SavedPayoutDetails({ details }) {
  const [method, setMethod] = useState("USDT");
  const [fields, setFields] = useState({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const current = details.records.find(record => record.method === method);
  const fieldClass = "mt-1 block min-h-10 w-full rounded-lg border border-white/10 bg-[#111] px-3 text-sm text-white";

  async function change(action) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (action === "save") await details.save(method, method === "USDT" ? { ...fields, network: "TRC20" } : fields);
      else await details.remove(method);
      setFields({});
      setStatus(action === "save" ? "Payout details saved." : "Payout details removed.");
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Saved payout details" className="space-y-4 rounded-2xl border border-white/10 bg-[#080808] p-5 text-white">
      <h2 className="text-sm font-semibold">Saved payout details</h2>
      <p className="text-xs text-zinc-400">Save details now and choose them when you request a payout.</p>
      <label className="block text-xs text-zinc-300">Payout method
        <select value={method} onChange={event => {
          setMethod(event.target.value); setFields({}); setError(""); setStatus("");
        }} disabled={busy} className={fieldClass}>
          {Object.entries(payoutDestinations).map(([id, option]) => <option key={id} value={id}>{option.label}</option>)}
        </select>
      </label>
      {current && <p className="text-xs text-zinc-400">Saved {current.label} · {current.destination}</p>}
      <form className="space-y-3" onSubmit={event => { event.preventDefault(); void change("save"); }}>
        <ManualPayoutFields method={method} fields={fields} disabled={busy} fieldClass={fieldClass}
          onChange={(key, value) => setFields(current => ({ ...current, [key]: value }))} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-black disabled:opacity-40" disabled={busy}>
            {current ? "Replace saved details" : "Save payout details"}
          </button>
          {current && <button type="button" className="rounded-lg border border-white/10 px-4 py-2 text-sm disabled:opacity-40"
            disabled={busy} onClick={() => void change("remove")}>Remove saved details</button>}
        </div>
      </form>
      {(error || details.error) && <p role="alert" className="text-xs text-rose-300">{error || details.error}</p>}
      {status && <p role="status" className="text-xs text-emerald-300">{status}</p>}
    </section>
  );
}
