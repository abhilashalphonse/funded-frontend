const apiRoot = (import.meta.env?.VITE_API_URL || "").replace(/\/$/, "") + "/api";
const encode = encodeURIComponent;

async function request(path, { getAccessToken, signal, method = "GET", body, download } = {}) {
  const token = await getAccessToken?.();
  if (getAccessToken && !token) throw Object.assign(new Error("Sign in to ACG Funded to continue."), { status: 401 });
  const result = await fetch(apiRoot + path, {
    method, signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
    headers: {
      ...(token && { Authorization: "Bearer " + token }),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });
  if (result.ok && download) {
    const blob = await result.blob();
    const expected = download === "caption" ? "text/plain" : download === "certificate" ? "application/pdf" : "image/png";
    if (blob.type.split(";")[0] !== expected) throw new Error("The requested asset is unavailable.");
    return blob;
  }
  const payload = await result.json().catch(() => null);
  if (!result.ok || !payload?.success) {
    throw Object.assign(new Error(payload?.message || "Payout proof is temporarily unavailable."), {
      status: result.status, code: payload?.code,
    });
  }
  return payload.data;
}

const ownerPath = id => "/customer/partner-certificates/" + encode(id);
const portalPath = id => "/partners/portal/institutions/" + encode(id) + "/proof";
const adminPath = id => "/admin/partners/" + encode(id) + "/proof";

export function proofForPayout(payout) {
  if (String(payout?.status).toUpperCase() !== "PAID") return null;
  if (payout?.certificateId) return { source: "INSTANT", settlementId: payout.certificateId };
  if (payout?.payoutId) return { source: "MASTER", settlementId: payout.payoutId };
  return null;
}

export const fetchPrivateProof = (source, id, options) => (
  request("/customer/partner-certificates/by-settlement/" + encode(source) + "/" + encode(id), options)
);

export const saveSharing = (id, body, options) => request(ownerPath(id) + "/consent", { ...options, method: "POST", body });
export const fetchVerification = (id, options) => request("/partners/certificates/" + encode(id), options);
export const verificationLogo = path => path && /^\/partners\/branding\/[A-Za-z0-9-]+\/logo$/.test(path) ? apiRoot + path : null;
export const fetchAchievements = (id, options) => request(portalPath(id) + "/analytics", options);
export const fetchMarketingAssets = (id, page, options) => request(portalPath(id) + "/certificates?page=" + encode(page), options);
export const fetchAdminCertificates = (id, page, options) => request(adminPath(id) + "/certificates?page=" + encode(page), options);
export const revokeOfficialProof = (id, certificateId, body, options) => request(
  adminPath(id) + "/certificates/" + encode(certificateId) + "/revoke", { ...options, method: "POST", body },
);

export async function fetchCaption(partnerId, id, options) {
  const blob = await request(portalPath(partnerId) + "/certificates/" + encode(id) + "/assets/caption",
    { ...options, download: "caption" });
  return blob.text();
}

export async function downloadProof(id, kind, options, partnerId) {
  const base = partnerId ? portalPath(partnerId) + "/certificates/" + encode(id) : ownerPath(id);
  const bytes = await request(base + "/assets/" + encode(kind), { ...options, download: kind });
  const url = URL.createObjectURL(bytes);
  const link = document.createElement("a");
  link.href = url;
  link.download = "acg-payout-" + id + "-" + kind + (kind === "certificate" ? ".pdf" : ".png");
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function formatPayout({ amountMinor, currency, scale }) {
  const amount = BigInt(amountMinor);
  const units = 10n ** BigInt(scale);
  const whole = (amount / units).toLocaleString("en-US");
  if (!scale) return whole + " " + currency;
  const fraction = (amount % units).toString().padStart(scale, "0");
  const display = scale > 2 ? fraction.replace(/0+$/, "").padEnd(2, "0") : fraction;
  return whole + "." + display + " " + currency;
}

export function formatPayoutDate(date) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(date));
}
