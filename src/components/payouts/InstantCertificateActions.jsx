import { useEffect, useState } from "react";
import { Download, Share2 } from "lucide-react";

const style = "inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/[0.1] bg-[#111] px-3 text-xs font-semibold text-zinc-200 hover:bg-white/[0.06] disabled:opacity-40";

function download(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function InstantCertificateActions({ article, qrReady, verificationUrl }) {
  const [file, setFile] = useState(null);
  const [notice, setNotice] = useState("");
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    if (!qrReady || !article.current) return;
    let active = true;
    const certificate = article.current;
    import("html-to-image").then(async ({ toBlob }) => {
      await document.fonts?.ready;
      await Promise.all([...certificate.querySelectorAll("img")].map(image => image.decode()));
      const blob = await toBlob(certificate, {
        canvasWidth: 1800, canvasHeight: 1200, pixelRatio: 1, skipFonts: true,
      });
      if (!blob) throw new Error("Certificate image is unavailable.");
      if (active) setFile(new File([blob], "ACG-Funded-Payout-Certificate.png", { type: "image/png" }));
    }).catch(() => {
      if (active) setExportError("PNG export is unavailable. You can still print or save the PDF.");
    });
    return () => { active = false; };
  }, [article, qrReady]);

  async function share() {
    if (!file) return;
    setNotice("");
    try {
      if (typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: "ACG Funded payout certificate", files: [file] });
        return;
      }
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
    download(file);
    setNotice("Certificate downloaded. Attach the PNG to share it.");
  }

  async function copyVerification() {
    try {
      await navigator.clipboard.writeText(verificationUrl);
      setNotice("Verification link copied. Sign-in is required to verify the payout.");
    } catch {
      setNotice("Use the QR link on the certificate to open verification.");
    }
  }

  return (
    <>
      <button type="button" className={style} disabled={!file} onClick={() => download(file)}><Download size={14} /> Download PNG</button>
      <button type="button" className={style} disabled={!file} onClick={share}><Share2 size={14} /> Share certificate</button>
      <button type="button" className={style} onClick={copyVerification}>Copy verification link</button>
      {(notice || exportError) && <p role="status" className="basis-full text-right text-xs text-zinc-300">{notice || exportError}</p>}
    </>
  );
}
