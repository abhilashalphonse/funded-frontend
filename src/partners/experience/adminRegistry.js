import { readCollection } from "./transport.js";

export const partnerStatuses = ["PENDING", "ACTIVE", "SUSPENDED"];

export function suggestSlug(name) {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/, "");
}

export const readRegistry = (api, signal) => readCollection(api, "/", "partnerId", signal);

export async function readReviewCount(api, signal) {
  const results = await Promise.all(["SUBMITTED", "IN_REVIEW"].map(status => api("/applications?status=" + status + "&pageSize=1", { signal })));
  const totals = results.map(result => result.pagination?.total);
  if (!totals.every(Number.isSafeInteger)) throw new Error("The application count is currently unavailable.");
  return totals[0] + totals[1];
}
