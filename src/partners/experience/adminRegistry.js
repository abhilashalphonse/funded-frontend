import { records } from "./model.js";

export const partnerStatuses = ["PENDING", "ACTIVE", "SUSPENDED"];

export function suggestSlug(name) {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/, "");
}

export async function readRegistry(api, signal) {
  const size = 100;
  const read = page => api("/?page=" + page + "&pageSize=" + size, { signal });
  const first = await read(1);
  const items = records(first);
  const pages = first.pagination?.totalPages;
  if (!items || !Number.isInteger(pages) || pages < 0 || pages > 1000) throw new Error("The complete registry is currently unavailable.");
  const byId = new Map(items.map(item => [item.partnerId, item]));
  for (let cursor = 2; cursor <= pages; cursor += 4) {
    const next = await Promise.all(Array.from({ length: Math.min(4, pages - cursor + 1) }, (_, index) => read(cursor + index)));
    for (const result of next) {
      const rows = records(result);
      if (!rows) throw new Error("Part of the registry could not be loaded.");
      for (const row of rows) byId.set(row.partnerId, row);
    }
  }
  return [...byId.values()];
}

export async function readReviewCount(api, signal) {
  const results = await Promise.all(["SUBMITTED", "IN_REVIEW"].map(status => api("/applications?status=" + status + "&pageSize=1", { signal })));
  const totals = results.map(result => result.pagination?.total);
  if (!totals.every(Number.isSafeInteger)) throw new Error("The application count is currently unavailable.");
  return totals[0] + totals[1];
}
