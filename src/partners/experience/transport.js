import { records } from "./model.js";

export { brandingLogo, partnerRequest } from "../api.js";

export async function readCollection(api, path, idField, signal) {
  const read = page => api(path + "?page=" + page + "&pageSize=100", { signal });
  const first = await read(1);
  const items = records(first);
  const pages = first?.pagination?.totalPages;
  if (!items || !Number.isInteger(pages) || pages < 0 || pages > 1000) throw new Error("The complete list is currently unavailable.");
  const byId = new Map(items.map(item => [item[idField], item]));
  for (let cursor = 2; cursor <= pages; cursor += 4) {
    const next = await Promise.all(Array.from({ length: Math.min(4, pages - cursor + 1) }, (_, index) => read(cursor + index)));
    for (const result of next) {
      const rows = records(result);
      if (!rows) throw new Error("Part of the list could not be loaded.");
      for (const row of rows) byId.set(row[idField], row);
    }
  }
  return [...byId.values()];
}
