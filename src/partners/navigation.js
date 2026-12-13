import { fragmentToken } from "./experience/model.js";

const returnKey = "acg:partners-auth-return";
const credentialKey = "acg:partners-credential";
const referralKey = "acg:partners-referral";
const claimPaths = new Set(["/partners/invitations", "/partners/claims"]);
const isoId = /^[a-f0-9-]{36}$/i;

export function partnerPath(pathname) {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/partners") return { screen: "public" };
  if (clean === "/partners/portal") return { screen: "portal" };
  if (claimPaths.has(clean)) return { screen: clean.endsWith("/claims") ? "claim" : "invite" };
  const id = /^\/partners\/portal\/([^/]+)$/.exec(clean)?.[1];
  if (id && isoId.test(id)) return { screen: "portal", id };
  const slug = /^\/r\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(clean)?.[1];
  if (slug && slug.length <= 60) return { screen: "referral", slug };
  return null;
}

function readSlot(key) {
  try {
    const item = JSON.parse(sessionStorage.getItem(key));
    if (item && Date.parse(item.expiresAt) > Date.now()) return item;
    if (item) sessionStorage.removeItem(key);
  } catch {
    sessionStorage.removeItem(key);
  }
  return null;
}

export function inviteCredential(path = location.pathname, incoming = location.hash) {
  if (!claimPaths.has(path)) return null;
  const token = fragmentToken(incoming);
  if (token) return token;
  if (incoming) return null;
  const stored = readSlot(credentialKey);
  return stored?.path === path && /^[A-Za-z0-9_-]{43}$/.test(stored.token || "") ? stored.token : null;
}

export function cacheInviteCredential(token) {
  if (!claimPaths.has(location.pathname) || !/^[A-Za-z0-9_-]{43}$/.test(token || "")) return;
  sessionStorage.setItem(credentialKey, JSON.stringify({
    path: location.pathname, token, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
  }));
}

export function rememberPartnerReturn(token) {
  const path = location.pathname;
  if (!partnerPath(path) || !["invite", "claim", "portal"].includes(partnerPath(path).screen)) return;
  if (claimPaths.has(path) && !/^[A-Za-z0-9_-]{43}$/.test(token || "")) return;
  const tab = new URLSearchParams(location.search).get("tab");
  const search = ["claim", "promote", "earn"].includes(tab) && !claimPaths.has(path) ? "?tab=" + tab : "";
  if (claimPaths.has(path)) cacheInviteCredential(token);
  sessionStorage.setItem(returnKey, JSON.stringify({
    path, search, token: claimPaths.has(path) ? token : undefined, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
  }));
}

export function partnerReturn() {
  const stored = readSlot(returnKey);
  if (!stored || !partnerPath(stored.path)) return null;
  if (claimPaths.has(stored.path)) return /^[A-Za-z0-9_-]{43}$/.test(stored.token || "") ? stored.path : null;
  if (partnerPath(stored.path).screen !== "portal") return null;
  return stored.path + (["?tab=claim", "?tab=promote", "?tab=earn"].includes(stored.search) ? stored.search : "");
}

export const clearPartnerReturn = () => sessionStorage.removeItem(returnKey);
export const clearReferral = () => sessionStorage.removeItem(referralKey);
export const savedReferral = () => readSlot(referralKey);
export function saveReferral(referral) {
  if (typeof referral?.attributionRef !== "string" || !(Date.parse(referral.expiresAt) > Date.now())) return;
  sessionStorage.setItem(referralKey, JSON.stringify(referral));
}

export function publicVerificationId(pathname) {
  return /^\/verify\/([A-Za-z0-9_-]{20,128})\/?$/.exec(pathname)?.[1] || null;
}
