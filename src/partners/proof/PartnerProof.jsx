import { useEffect, useState } from "react";
import { useAuth } from "../../AuthContext.jsx";
import {
  downloadProof, fetchAchievements, fetchAdminCertificates, fetchCaption, fetchMarketingAssets, formatPayout,
  formatPayoutDate, revokeOfficialProof,
} from "./api.js";

const action = "min-h-10 rounded-lg border border-white/15 px-3 py-2 text-sm text-white hover:bg-white/10 disabled:opacity-40";
const panel = "space-y-4 rounded-xl border border-white/10 bg-[#151515] p-5 text-zinc-100";
const metrics = [
  ["accountsActivated", "Accounts activated"],
  ["phase1Completed", "Phase 1 completed"],
  ["phase2Completed", "Phase 2 completed"],
  ["fundedStageAccounts", "Funded-stage accounts"],
  ["studentsReceivingFirstPayout", "Students with a first payout"],
  ["approvedCertificatesAvailable", "Approved certificates available"],
];
const assetLabels = { certificate: "Download PDF", "social-post": "Download post", "social-story": "Download story" };

function useProofData(partnerId, fetcher, page = null) {
  const { getAccessToken } = useAuth();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState({ key: "", data: null, error: "" });
  const key = JSON.stringify([partnerId, page, revision]);
  useEffect(() => {
    if (!partnerId) return;
    const controller = new AbortController();
    const options = { getAccessToken, signal: controller.signal };
    const pending = page === null ? fetcher(partnerId, options) : fetcher(partnerId, page, options);
    pending.then(data => {
      if (!controller.signal.aborted) setResult({ key, data, error: "" });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ key, data: null, error: error.message });
    });
    return () => controller.abort();
  }, [partnerId, fetcher, page, key, getAccessToken]);
  return { ...(result.key === key ? result : { data: null, error: "" }), getAccessToken, reload: () => setRevision(previous => previous + 1) };
}

function Pending({ error, hasData, reload }) {
  if (error) return <p role="alert" className="text-sm text-red-300">{error} <button type="button" className="underline" onClick={reload}>Retry</button></p>;
  return hasData ? null : <p role="status" className="text-sm text-zinc-300">Loading…</p>;
}

export function InstitutionalAchievements({ partnerId }) {
  const { data, error, reload } = useProofData(partnerId, fetchAchievements);
  return <section className={panel} aria-label="Institutional achievements">
    <h2 className="text-lg font-semibold">Institutional achievements</h2>
    <Pending error={error} hasData={data} reload={reload} />
    {data && <>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map(([key, label]) => <div key={key} className="rounded-lg border border-white/10 p-4">
          <dt className="text-sm text-zinc-300">{label}</dt><dd className="mt-1 text-2xl tabular-nums">{data[key].toLocaleString()}</dd>
        </div>)}
      </dl>
      {data.settledRewardTotals && <div>
        <h3 className="font-medium">Settled rewards by currency</h3>
        <p className="mt-1 text-sm text-zinc-300">{data.settledRewardTotals.map(formatPayout).join(" · ") || "No settled rewards yet."}</p>
      </div>}
    </>}
  </section>;
}

export function ApprovedMarketingAssets({ partnerId }) {
  return <MarketingList key={partnerId} partnerId={partnerId} />;
}

function MarketingList({ partnerId }) {
  const [page, setPage] = useState(1);
  const { data, error, reload, getAccessToken } = useProofData(partnerId, fetchMarketingAssets, page);
  return <section className={panel} aria-label="Approved marketing assets">
    <h2 className="text-lg font-semibold">Approved marketing assets</h2>
    <Pending error={error} hasData={data} reload={reload} />
    {data && <>
      {data.items.length ? <ul className="space-y-3">{data.items.map(item => (
        <MarketingAsset key={item.certificateId} item={item} partnerId={partnerId} getAccessToken={getAccessToken} />
      ))}</ul> : <p className="text-sm text-zinc-300">No approved assets on this page.</p>}
      {data.pagination?.totalPages > 1 && <Pagination pagination={data.pagination} setPage={setPage} />}
    </>}
  </section>;
}

function MarketingAsset({ item, partnerId, getAccessToken }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState("");
  async function handle(kind) {
    setStatus("");
    setBusy(kind);
    try {
      if (kind === "caption") {
        const caption = await fetchCaption(partnerId, item.certificateId, { getAccessToken });
        await navigator.clipboard.writeText(caption);
        setStatus("Caption copied.");
      } else {
        await downloadProof(item.certificateId, kind, { getAccessToken }, partnerId);
      }
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy("");
    }
  }

  return <li className="space-y-3 rounded-lg border border-white/10 p-4">
    <p className="font-semibold">{formatPayout(item)} <span className="text-sm font-normal text-zinc-300">· {formatPayoutDate(item.settledAt)}</span></p>
    <p className="text-sm text-zinc-200">{item.caption}</p>
    <div className="flex flex-wrap gap-2">
      {item.assets.map(kind => <button key={kind} className={action} type="button" onClick={() => handle(kind)} disabled={Boolean(busy)}>{assetLabels[kind]}</button>)}
      <a className={action} href={item.verificationUrl} target="_blank" rel="noreferrer">Open verification</a>
      <button className={action} type="button" onClick={() => handle("caption")} disabled={Boolean(busy)}>Copy caption</button>
    </div>
    {status && <p role="status" className="text-sm text-zinc-300">{status}</p>}
  </li>;
}

export function AdminCertificateOversight({ partnerId }) {
  return <AdminList key={partnerId} partnerId={partnerId} />;
}

function AdminList({ partnerId }) {
  const [page, setPage] = useState(1);
  const [certificate, setCertificate] = useState(null);
  const { data, error, reload, getAccessToken } = useProofData(partnerId, fetchAdminCertificates, page);
  return <section className={panel} aria-label="Payout certificate oversight">
    <h2 className="text-lg font-semibold">Certificate oversight</h2>
    <Pending error={error} hasData={data} reload={reload} />
    {data && <>
      {data.items.length ? <ul className="space-y-3">{data.items.map(item => <li key={item.certificateId} className="space-y-2 rounded-lg border border-white/10 p-4">
        <p className="font-medium">{formatPayout(item)} · {formatPayoutDate(item.settledAt)} · {item.status === "REVOKED" ? "Revoked" : "Verified"}</p>
        <p className="break-all font-mono text-xs text-zinc-300">{item.certificateId}</p>
        <p className="break-all text-sm text-zinc-300">{item.source} settlement {item.settlementId}</p>
        {item.revocation && <p className="text-sm text-zinc-300">{item.revocation.reason} · {item.revocation.evidenceReference}</p>}
        {item.deliveryNeedsReview && <p className="text-sm text-amber-200">Email delivery needs review.</p>}
        {item.status === "VALID" && <button className={action} type="button" onClick={() => setCertificate(item)}>Revoke certificate</button>}
      </li>)}</ul> : <p className="text-sm text-zinc-300">No payout certificates for this institution.</p>}
      <Pagination pagination={data.pagination} setPage={setPage} />
    </>}
    {certificate && <RevokeForm key={certificate.certificateId} certificate={certificate} partnerId={partnerId} getAccessToken={getAccessToken} close={() => setCertificate(null)} onRevoked={reload} />}
  </section>;
}

function RevokeForm({ certificate, partnerId, getAccessToken, close, onRevoked }) {
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      await revokeOfficialProof(partnerId, certificate.certificateId, {
        evidenceReference: reference.trim(), reason: reason.trim(),
      }, { getAccessToken });
      onRevoked();
      close();
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return <form className="grid gap-3 rounded-lg border border-white/15 p-4" onSubmit={submit}>
    <h3 className="font-semibold">Revoke certificate for {formatPayout(certificate)}</h3>
    <label className="grid gap-1 text-sm">Correction or reversal reference
      <input className="rounded border border-white/15 bg-black px-2 py-2" required minLength={4} maxLength={160} value={reference} onChange={event => setReference(event.target.value)} />
    </label>
    <label className="grid gap-1 text-sm">Reason
      <textarea className="rounded border border-white/15 bg-black px-2 py-2" required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
    </label>
    <div className="flex gap-2">
      <button className={action} type="submit" disabled={saving}>Confirm revocation</button>
      <button className={action} type="button" disabled={saving} onClick={close}>Cancel</button>
    </div>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
  </form>;
}

function Pagination({ pagination, setPage }) {
  return <div className="flex items-center gap-3 text-sm text-zinc-300">
    <button className={action} type="button" disabled={pagination.page <= 1} onClick={() => setPage(pagination.page - 1)}>Previous</button>
    <span>Page {pagination.page} of {Math.max(1, pagination.totalPages)}</span>
    <button className={action} type="button" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage(pagination.page + 1)}>Next</button>
  </div>;
}
