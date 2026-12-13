import { useEffect, useState } from "react";
import acg from "../../assets/ACG.png";
import { downloadProof, formatPayout, formatPayoutDate, saveSharing } from "./api.js";

const action = "inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-medium hover:bg-white/10 disabled:opacity-40";

export default function PrivateCertificate({ certificate, onChange, getAccessToken }) {
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  useEffect(() => {
    let active = true;
    import("qrcode").then(({ default: QRCode }) => (
      QRCode.toDataURL(certificate.verificationUrl, { errorCorrectionLevel: "M", margin: 4, width: 256 })
    ))
      .then(url => { if (active) setQr(url); })
      .catch(() => { if (active) setQr(""); });
    return () => { active = false; };
  }, [certificate.verificationUrl]);

  async function download() {
    setError("");
    setDownloading(true);
    try {
      await downloadProof(certificate.certificateId, "certificate", { getAccessToken });
    } catch (error) {
      setError(error.message);
    } finally {
      setDownloading(false);
    }
  }

  return <div className="space-y-4">
    <article aria-label="Co-branded payout certificate" className="overflow-hidden rounded-2xl border border-[#4e4840] bg-gradient-to-br from-[#1c1e21] via-[#111215] to-[#090a0b] text-[#f4f1eb]">
      <div className="h-px bg-gradient-to-r from-[#776959] via-[#d9c9ad] to-[#403a34]" />
      <div className="p-6 sm:p-10">
        <header className="flex items-center gap-4">
          <img src={acg} alt="ACG Funded" className="h-10 w-auto max-w-36 object-contain" />
          <span aria-hidden="true" className="h-8 w-px bg-[#776959]" />
          {certificate.institutionLogo && <img src={certificate.institutionLogo} alt="" className="h-10 max-w-20 object-contain" />}
          <span className="max-w-44 break-words text-sm text-[#d9c9ad]">{certificate.institutionName}</span>
        </header>
        <div className="mt-10 sm:mt-14">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Payout certificate</h1>
          <p className="mt-3 text-xs tracking-widest text-[#d9c9ad] uppercase">Confirmed performance reward</p>
          <p className="my-6 break-words text-4xl font-semibold tracking-tight tabular-nums sm:text-6xl">{formatPayout(certificate)}</p>
          {certificate.displayName && <p className="break-words text-xl">{certificate.displayName}</p>}
        </div>
        <footer className="mt-8 flex flex-wrap items-end justify-between gap-5 border-t border-[#4e4840] pt-5">
          <dl className="min-w-0 space-y-3">
            <div><dt className="text-xs text-[#b9b3a8]">Payout date</dt><dd className="mt-1">{formatPayoutDate(certificate.settledAt)} UTC</dd></div>
            <div><dt className="text-xs text-[#b9b3a8]">Certificate reference</dt><dd className="mt-1 break-all font-mono text-xs">{certificate.certificateId}</dd></div>
          </dl>
          {qr && <a className="grid gap-1 text-center text-xs text-[#ddd0b6] hover:underline" href={certificate.verificationUrl} target="_blank" rel="noreferrer">
            <img className="h-24 w-24" width="96" height="96" alt="Scan to check certificate status" src={qr} />
            Check verification
          </a>}
        </footer>
      </div>
    </article>
    {certificate.status === "VALID" ? <>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={action} onClick={download} disabled={downloading}>{downloading ? "Downloading…" : "Download official PDF"}</button>
        {!certificate.privateReady && <span className="text-sm text-zinc-300">The PDF may take a moment to prepare.</span>}
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <SharingConsent key={certificate.consentVersion} certificate={certificate} onChange={onChange} getAccessToken={getAccessToken} />
    </> : <>
      <p role="status" className="text-sm text-[#d9c9ad]">{certificate.status === "REVOKED" ? "ACG Funded revoked this certificate." : "This certificate is currently unavailable."}</p>
      {certificate.consent && <SharingConsent key={certificate.consentVersion} certificate={certificate} onChange={onChange} getAccessToken={getAccessToken} />}
    </>}
  </div>;
}

function SharingConsent({ certificate, onChange, getAccessToken }) {
  const [publicSharing, setPublicSharing] = useState(certificate.consent?.scope.includes("PUBLIC_VERIFICATION") || false);
  const [marketing, setMarketing] = useState(certificate.consent?.scope.includes("INSTITUTION_MARKETING") || false);
  const [name, setName] = useState(certificate.consent?.displayName || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const canGrant = certificate.sharingEnabled && certificate.status === "VALID";

  async function change(actionName) {
    setError("");
    setSaving(true);
    try {
      const expectedVersion = certificate.consentVersion;
      const body = actionName === "REVOKE" ? { action: actionName, expectedVersion } : {
        action: actionName, expectedVersion, displayName: name,
        scope: ["PUBLIC_VERIFICATION", ...(marketing ? ["INSTITUTION_MARKETING"] : [])],
      };
      onChange(await saveSharing(certificate.certificateId, body, { getAccessToken }));
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return <form className="space-y-3 rounded-xl border border-white/10 bg-[#151515] p-5 text-sm text-zinc-200" onSubmit={event => {
    event.preventDefault();
    if (canGrant && publicSharing && !saving) void change("GRANT");
  }}>
    <h2 className="text-base font-semibold text-white">Certificate sharing</h2>
    <p>Your private certificate is available independently of your sharing choices.</p>
    {!canGrant && <p>Public sharing is currently unavailable.</p>}
    {canGrant && <fieldset className="grid gap-3" disabled={saving}>
      <label className="flex items-start gap-2"><input className="mt-0.5 size-4" type="checkbox" checked={publicSharing} onChange={event => {
        setPublicSharing(event.target.checked);
        if (!event.target.checked) setMarketing(false);
      }} /> Allow anyone with the verification link to see the payout amount, date and institution.</label>
      <label className="flex items-start gap-2"><input className="mt-0.5 size-4" type="checkbox" checked={marketing} disabled={!publicSharing} onChange={event => setMarketing(event.target.checked)} /> Allow authorised institution members to download and manually share marketing assets.</label>
      <label className="grid gap-1">
        Public display name (optional)
        <input className="max-w-md rounded-lg border border-white/15 bg-black px-3 py-2" value={name} onChange={event => setName(event.target.value)} maxLength={60} disabled={!publicSharing} placeholder="Leave blank to share without a name" />
      </label>
    </fieldset>}
    {certificate.consent && <p>Revoking sharing stops future publication through ACG systems. Copies already shared outside ACG can stay available.</p>}
    <div className="flex flex-wrap gap-2">
      {canGrant && <button className={action} type="submit" disabled={!publicSharing || saving}>{certificate.consent ? "Save sharing choices" : "Authorise sharing"}</button>}
      {certificate.consent && <button className={action} type="button" disabled={saving} onClick={() => change("REVOKE")}>Revoke sharing</button>}
    </div>
    {error && <p role="alert" className="text-red-300">{error}</p>}
  </form>;
}
