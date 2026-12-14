import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import acg from "../../assets/ACG.png";
import InstantPayoutCertificate from "./InstantPayoutCertificate.jsx";
import InstantCertificateActions from "./InstantCertificateActions.jsx";
import { instantCertificateUrl } from "./instantWithdrawalPresentation.js";
import { useAuth } from "../../AuthContext.jsx";
import { fundedAccountReference } from "../../utils/fundedAccountReference.js";
import { fetchPrivateProof, proofForPayout } from "../../partners/proof/api.js";
import PrivateCertificate from "../../partners/proof/PrivateCertificate.jsx";

const usd = value => new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(Number(value) || 0);

const paidDate = value => {
  const date = new Date(value || 0);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
};

export default function PayoutCertificateModal({ payout, onClose, institutionalAccount }) {
  const certificateRef = useRef(null);
  const [qrReady, setQrReady] = useState(false);
  const { getAccessToken } = useAuth();
  const [partnerProof, setPartnerProof] = useState(null);
  const { source, settlementId } = proofForPayout(payout) || {};
  const proofKey = source + ":" + settlementId;
  const checking = Boolean(getAccessToken && settlementId && proofKey !== partnerProof?.key);
  const coBranded = partnerProof?.key === proofKey ? partnerProof.certificate : null;
  useEffect(() => {
    if (!getAccessToken || !settlementId) return;
    const controller = new AbortController();
    fetchPrivateProof(source, settlementId, { getAccessToken, signal: controller.signal }).then(certificate => {
      if (!controller.signal.aborted) setPartnerProof({ key: proofKey, certificate });
    }).catch(() => {
      if (!controller.signal.aborted) setPartnerProof({ key: proofKey, certificate: null });
    });
    return () => controller.abort();
  }, [getAccessToken, proofKey, settlementId, source]);
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = event => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  if (!payout || String(payout.status || "").toUpperCase() !== "PAID") return null;

  const instant = Boolean(payout.certificateId);
  const reference = payout.reference?.txHash
    || payout.reference?.utr
    || payout.reference?.providerReference
    || payout.payoutId;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Payout certificate" className="fixed inset-0 z-[150] grid place-items-center overflow-y-auto bg-black/85 p-3 backdrop-blur-sm sm:p-6">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #acg-payout-certificate, #acg-payout-certificate * { visibility: visible !important; }
          #acg-payout-certificate {
            position: fixed !important;
            inset: 0 !important;
            width: 100vw !important;
            min-height: 100vh !important;
            margin: 0 !important;
            border-radius: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .acg-certificate-controls { display: none !important; }
          ${instant ? `
            html, body { height: 100%; overflow: hidden !important; }
            #acg-payout-certificate.instant-payout-certificate {
              inset: auto !important;
              top: 50% !important;
              left: 50% !important;
              transform: translate(-50%, -50%);
              width: min(100vw, 150vh) !important;
              min-height: 0 !important;
            }
          ` : ""}
        }
        ${instant ? "@page { size: landscape; margin: 0; }" : ""}
      `}</style>

      <button type="button" aria-label="Close certificate" onClick={onClose} className="absolute inset-0" />

      <div className={instant ? "relative w-full max-w-[1040px]" : "relative w-full max-w-[880px]"}>
        <div className="acg-certificate-controls mb-3 flex flex-wrap justify-end gap-2">
          {!checking && !coBranded && instant && <InstantCertificateActions article={certificateRef} qrReady={qrReady}
            verificationUrl={instantCertificateUrl(payout.certificateId, window.location.origin)} />}
          {!checking && !coBranded && <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/[0.1] bg-[#111] px-3 text-[10px] font-semibold text-zinc-200 hover:bg-white/[0.06]"
          >
            <Printer size={13} />
            Print / Save PDF
          </button>}
          <button
            type="button"
            onClick={onClose}
            className="grid size-10 place-items-center rounded-lg border border-white/[0.1] bg-[#111] text-zinc-400 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>

        {checking ? <p role="status" className="rounded-2xl bg-[#141414] p-6 text-zinc-100">Loading payout certificate…</p>
        : coBranded ? <PrivateCertificate certificate={coBranded} getAccessToken={getAccessToken}
          onChange={certificate => setPartnerProof({ key: proofKey, certificate })} />
        : instant ? <InstantPayoutCertificate key={payout.certificateId} payout={payout} certificateRef={certificateRef} onQrReady={setQrReady} /> : <article
          id="acg-payout-certificate"
          className="relative overflow-hidden rounded-[26px] border border-white/[0.12] bg-[#050505] px-6 py-8 text-white sm:px-12 sm:py-12"
        >
          <div className="absolute inset-x-0 top-0 h-[3px] bg-white/80" />
          <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full border border-white/[0.08]" />
          <div className="pointer-events-none absolute -right-10 -top-10 size-48 rounded-full border border-white/[0.05]" />

          <header className="relative flex items-start justify-between gap-6">
            <div className="flex items-center gap-3">
              <img src={acg} alt="ACG" className="h-8 w-auto object-contain sm:h-10" />
              <div className="h-7 w-px bg-white/[0.12]" />
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#777]">ACG Funded</div>
                <div className="mt-0.5 text-[9px] text-[#737373]">Verified payout record</div>
              </div>
            </div>
            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/[0.05] px-3 py-1 text-[8px] font-semibold uppercase tracking-[0.15em] text-emerald-300">
              Paid
            </span>
          </header>

          <div className="relative mt-16 sm:mt-20">
            <span className="text-[9px] font-semibold uppercase tracking-[0.24em] text-[#9a9a9a]">Payout certificate</span>
            <h1 className="mt-4 max-w-2xl text-[clamp(2rem,7vw,4.5rem)] font-semibold leading-[0.95] tracking-[-0.06em] text-white">
              Trading performance.<br />
              <span className="text-[#777]">Reward delivered.</span>
            </h1>

            <div className="mt-12 sm:mt-16">
              <span className="block text-[9px] font-semibold uppercase tracking-[0.16em] text-[#555]">Payout amount</span>
              <strong className="mt-2 block font-mono text-[clamp(2.5rem,9vw,5.6rem)] font-semibold leading-none tracking-[-0.065em] text-white">
                {usd(payout.requestedAmountUsd)}
              </strong>
            </div>
          </div>

          <div className="relative mt-12 grid gap-3 border-t border-white/[0.08] pt-6 sm:grid-cols-2 lg:grid-cols-4">
            {payout.awardedTo && <CertificateField label="Awarded to" value={payout.awardedTo} />}
            <CertificateField label="Account" value={institutionalAccount ? fundedAccountReference(institutionalAccount) : payout.accountId || "—"} />
            <CertificateField label="Paid on" value={paidDate(payout.paidAt)} />
            <CertificateField label="Method" value={payout.method || "—"} />
            <CertificateField label="Payout ID" value={payout.payoutId || "—"} mono />
          </div>

          <div className="relative mt-8 flex flex-col gap-3 border-t border-white/[0.06] pt-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <span className="block text-[8px] font-semibold uppercase tracking-[0.14em] text-[#444]">Settlement reference</span>
              <span className="mt-1.5 block max-w-xl truncate font-mono text-[9px] text-[#777]">{reference || "—"}</span>
            </div>
            <div className="shrink-0 text-left sm:text-right">
              <span className="block text-[8px] uppercase tracking-[0.14em] text-[#444]">Recorded by</span>
              <span className="mt-1 block text-[10px] font-semibold text-[#888]">ACG Funded</span>
            </div>
          </div>
        </article>}
      </div>
    </div>,
    document.body,
  );
}

function CertificateField({ label, value, mono = false }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/[0.06] bg-[#090909] px-4 py-3.5">
      <span className="block text-[8px] font-semibold uppercase tracking-[0.13em] text-[#4f4f4f]">{label}</span>
      <strong className={`mt-1.5 block truncate text-[10px] font-semibold text-[#aaa] ${mono ? "font-mono" : ""}`}>{value}</strong>
    </div>
  );
}
