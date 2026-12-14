const apiOrigin = (import.meta.env?.VITE_API_URL || "").replace(/\/$/, "");
const prefixes = { partner: "/api/partners", admin: "/api/admin/partners", customer: "/api/customer", payments: "/api/payments" };

export async function partnerRequest(path, {
  getAccessToken, accessToken, method = "GET", body, signal, idempotencyKey, scope = "partner", format = "json",
} = {}) {
  const token = getAccessToken ? await getAccessToken() : accessToken;
  if ((getAccessToken || scope !== "partner") && !token) throw authenticationRequired();
  const invite = scope === "partner" && /^\/(invitations|claims)\/([A-Za-z0-9_-]{43})(\/(?:accept|redeem|session))?$/.exec(path);
  const target = invite ? "/" + invite[1] + "/credential" + (invite[3] || "") : path;
  const response = await fetch(apiOrigin + prefixes[scope] + target, {
    method,
    headers: {
      ...(token && { Authorization: "Bearer " + token }),
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
      ...(invite && { "X-Partners-Credential": invite[2] }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (response.ok && format === "csv" && response.headers.get("Content-Type")?.includes("text/csv")) return response.blob();
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw Object.assign(new Error(result?.message || "ACG Partners is unavailable."), {
      status: response.status, code: result?.code, retryable: result?.retryable,
      retryAfter: response.headers.get("Retry-After"),
    });
  }
  return result.data;
}

const authenticationRequired = () => Object.assign(new Error("Sign in to ACG Funded to continue."), {
  status: 401, code: "AUTH_REQUIRED",
});

export function brandingLogo(brandingId) {
  return apiOrigin + "/api/partners/branding/" + encodeURIComponent(brandingId) + "/logo";
}

export const fetchPartnerRelease = signal => partnerRequest("/release", { signal });
export const fetchPartnerProgrammes = signal => partnerRequest("/programmes", { signal });
export const submitPartnerApplication = (body, signal) => partnerRequest("/applications", { method: "POST", body, signal });

export function fetchPartnerIdentity(accessToken, signal) {
  if (!accessToken) return Promise.reject(authenticationRequired());
  return partnerRequest("/portal/me", { accessToken, signal });
}
