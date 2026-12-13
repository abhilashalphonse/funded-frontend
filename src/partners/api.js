const apiRoot = (import.meta.env?.VITE_API_URL || "").replace(/\/$/, "") + "/api/partners";

async function request(path, { method = "GET", body, signal, accessToken } = {}) {
  const response = await fetch(apiRoot + path, {
    method,
    headers: {
      ...(accessToken && { Authorization: "Bearer " + accessToken }),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw Object.assign(new Error(result?.message || "ACG Partners is unavailable."), {
      status: response.status,
      code: result?.code,
      retryAfter: response.headers.get("Retry-After"),
    });
  }
  return result.data;
}

export function fetchPartnerProgrammes(signal) {
  return request("/programmes", { signal });
}

export function submitPartnerApplication(application, signal) {
  return request("/applications", { method: "POST", body: application, signal });
}

export function fetchPartnerIdentity(accessToken, signal) {
  if (!accessToken) {
    return Promise.reject(Object.assign(new Error("Sign in to ACG Funded to continue."), {
      status: 401, code: "AUTH_REQUIRED",
    }));
  }
  return request("/portal/me", { accessToken, signal });
}
