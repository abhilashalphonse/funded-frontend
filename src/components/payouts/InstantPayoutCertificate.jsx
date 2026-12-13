import { useEffect, useState } from "react";
import acg from "../../assets/ACG.png";
import certificateArtwork from "../../assets/instant-payout-artwork.png";
import { instantCertificateUrl } from "./instantWithdrawalPresentation.js";
import "./InstantPayoutCertificate.css";

const certificateDate = new Intl.DateTimeFormat("en-US", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export default function InstantPayoutCertificate({ payout, certificateRef, onQrReady }) {
  const verificationUrl = instantCertificateUrl(payout.certificateId, window.location.origin);
  const [qr, setQr] = useState(null);

  useEffect(() => {
    let active = true;
    import("qrcode").then(qrcode => qrcode.default.toDataURL(verificationUrl, {
      width: 400,
      margin: 4,
      errorCorrectionLevel: "M",
    })).then(image => {
      if (active) setQr({ url: verificationUrl, image });
    }).catch(() => {
      // The verification link still works if QR rendering is unavailable.
    });
    return () => { active = false; };
  }, [verificationUrl]);

  useEffect(() => {
    if (qr?.url === verificationUrl) onQrReady?.(true);
  }, [onQrReady, qr, verificationUrl]);

  const date = new Date(payout.paidAt);
  const name = payout.awardedTo || "ACG Trader";
  return (
    <article ref={certificateRef} id="acg-payout-certificate" className="instant-payout-certificate" aria-labelledby="instant-payout-certificate-title">
      <img src={certificateArtwork} alt="" className="instant-certificate-artwork" />
      <div className="instant-certificate-border" aria-hidden="true" />
      <div className="instant-certificate-brand" aria-label="ACG Funded">
        <img src={acg} alt="" />
        <span>Funded</span>
      </div>
      <h1 id="instant-payout-certificate-title" className="instant-certificate-title">Payout certificate</h1>
      <span className="instant-certificate-awarded">Awarded to</span>
      <div className="instant-certificate-name">{name}</div>
      <p className="instant-certificate-tagline">Performance deserves reward.</p>
      <strong className="instant-certificate-amount" style={{ fontSize: Math.min(8.1, 118 / payout.usdAmountLabel.length) + "cqw" }}>
        {payout.usdAmountLabel}
      </strong>
      <div className="instant-certificate-meta">
        <time dateTime={date.toISOString()}>{certificateDate.format(date)}</time>
        <span>acgfunded.com</span>
      </div>
      <a className="instant-certificate-verification" href={verificationUrl} target="_blank" rel="noopener noreferrer"
        aria-label="Verify payout in your ACG Funded dashboard" title="Sign in to verify the payout">
        {qr?.url === verificationUrl ? (
          <><img src={qr.image} alt="" /><span>Scan to verify</span></>
        ) : <span>Verify payout</span>}
      </a>
    </article>
  );
}

