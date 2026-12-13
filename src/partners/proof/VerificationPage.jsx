import { useEffect, useState } from "react";
import acg from "../../assets/ACG.png";
import { fetchVerification, formatPayout, formatPayoutDate, verificationLogo } from "./api.js";

const copy = {
  VALID: ["Verified payout certificate", "ACG Funded confirmed this individual performance payout."],
  REVOKED: ["Revoked certificate", "ACG Funded withdrew verification for this certificate."],
  UNAVAILABLE: ["Verification unavailable", "This certificate is currently unavailable for public verification."],
  INVALID: ["Invalid verification link", "Check the link against the original certificate."],
};

export default function VerificationPage({ verificationId }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetchVerification(verificationId || "", { signal: controller.signal }).then(setResult).catch(error => {
      if (error.name !== "AbortError") setResult({ status: "UNAVAILABLE" });
    });
    return () => controller.abort();
  }, [verificationId]);

  const status = result?.status;
  const logo = verificationLogo(result?.institutionLogoPath);
  const [title, detail] = copy[status] || ["Checking verification…", ""];
  return <main className="grid min-h-screen place-items-center bg-[#0a0a0c] px-4 py-10 text-[#f4f1eb]">
    <meta name="robots" content="noindex, nofollow" />
    <meta name="referrer" content="no-referrer" />
    <title>Payout verification · ACG Funded</title>
    <section className="w-full max-w-[42rem] rounded-2xl border border-[#4a463d] bg-[#17191c] p-6 sm:p-10" aria-live="polite">
      <header className="flex items-center gap-4">
        <img src={acg} alt="ACG Funded" className="h-11 max-w-36 object-contain" />
        {status === "VALID" && logo && <img src={logo} alt="" className="h-11 max-w-20 object-contain" />}
      </header>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      {detail && <p className="mt-3 text-[#ccc5b8]">{detail}</p>}
      {status === "VALID" && <dl className="mt-8 grid gap-5 border-t border-[#4a463d] pt-6 sm:grid-cols-2">
        <VerificationField label="Confirmed payout" value={formatPayout(result)} prominent />
        <VerificationField label="Payout date" value={formatPayoutDate(result.settledAt) + " UTC"} />
        {result.displayName && <VerificationField label="Trader" value={result.displayName} />}
        <VerificationField label="Institution" value={result.institutionName} />
        <VerificationField label="Certificate reference" value={result.certificateId} />
      </dl>}
    </section>
  </main>;
}

function VerificationField({ label, value, prominent = false }) {
  return <div className="min-w-0"><dt className="text-xs text-[#cfc3ae]">{label}</dt>
    <dd className={"mt-1 break-words " + (prominent ? "text-3xl font-semibold tabular-nums" : "text-sm")}>{value}</dd></div>;
}
