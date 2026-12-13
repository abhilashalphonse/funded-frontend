// Scoped contract transport until the integration owner extends the shared API client.
const apiOrigin = (import.meta.env?.VITE_API_URL || "").replace(/\/$/, "");

export async function partnerRequest(path, { getAccessToken, method = "GET", body, signal, idempotencyKey, scope = "partner", format = "json" } = {}) {
  const token = getAccessToken ? await getAccessToken() : null;
  if ((getAccessToken || scope !== "partner") && !token) {
    throw Object.assign(new Error("Sign in to ACG Funded to continue."), { status: 401, code: "AUTH_REQUIRED" });
  }
  const prefix = scope === "admin" ? "/api/admin/partners" : scope === "customer" ? "/api/customer" : scope === "payments" ? "/api/payments" : "/api/partners";
  const response = await fetch(apiOrigin + prefix + path, {
    method,
    headers: {
      ...(token && { Authorization: "Bearer " + token }),
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (response.ok && format === "csv" && response.headers.get("Content-Type")?.includes("text/csv")) return response.blob();
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success !== true) {
    throw Object.assign(new Error(result?.message || "ACG Partners is temporarily unavailable."), {
      status: response.status,
      code: result?.code,
      retryable: result?.retryable,
      retryAfter: response.headers.get("Retry-After"),
    });
  }
  return result.data;
}

export function brandingLogo(brandingId) {
  return apiOrigin + "/api/partners/branding/" + encodeURIComponent(brandingId) + "/logo";
}
