import { fragmentToken } from "./experience/model.js";

const returnKey = "acg:partners-auth-return";
const credentialKey = "acg:partners-credential";
const referralKey = "acg:partners-referral-v2";
const offerKey = "acg:partners-selected-offer";
const claimPaths = new Set(["/partners/invitations", "/partners/claims"]);
const isoId = /^[a-f0-9-]{36}$/i;
const referralSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const signedVoucherPattern = /^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/;
const referralProducts = new Set(["instant", "1-step", "2-step"]);

function validReferralSlug(slug) {
  return typeof slug === "string" && slug.length <= 60 && referralSlugPattern.test(slug);
}

export function partnerPath(pathname) {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/partners") return { screen: "public" };
  if (clean === "/partners/portal") return { screen: "portal" };
  if (claimPaths.has(clean)) return { screen: clean.endsWith("/claims") ? "claim" : "invite" };
  const id = /^\/partners\/portal\/([^/]+)$/.exec(clean)?.[1];
  if (id && isoId.test(id)) return { screen: "portal", id };
  const referral = /^\/r\/([^/]+)(?:\/([^/]+))?$/.exec(clean);
  if (referral && validReferralSlug(referral[1]) && (!referral[2] || referralProducts.has(referral[2]))) {
    return { screen: "referral", slug: referral[1], product: referral[2] };
  }
  return null;
}

export function referralDestination(route, release, { search, hash }) {
  const fragment = new URLSearchParams(hash.slice(1));
  const query = fragment.has("campaignId") ? fragment : new URLSearchParams(search);
  const campaignId = query.get("campaignId");
  const voucherCode = query.get("voucherCode");
  const canTrack = release.publicPage === true && release.commerce === true;
  const offer = canTrack && release.promotions === true && route.product !== "instant"
    && isoId.test(campaignId || "") && (!voucherCode || signedVoucherPattern.test(voucherCode))
    ? { campaignId, ...(voucherCode && { voucherCode }) }
    : null;
  const product = route.product || (offer ? "2-step" : null);
  const params = new URLSearchParams();
  if (product === "1-step" || product === "2-step") params.set("account", product);
  if (canTrack) params.set("partnerRef", route.slug);
  const queryString = params.toString();
  return { href: "/" + (queryString ? "?" + queryString : "") + (product === "instant" ? "#instant-accounts" : "#challenges"), offer };
}

export function storefrontReferral(search) {
  const params = new URLSearchParams(search);
  const slug = params.get("partnerRef");
  const account = params.get("account");
  return {
    slug: validReferralSlug(slug) ? slug : null,
    challenge: account === "1-step" ? "1step" : account === "2-step" ? "2step" : null,
  };
}

export function clearStorefrontReferral() {
  const url = new URL(location.href);
  url.searchParams.delete("partnerRef");
  history.replaceState(history.state, "", url.pathname + url.search + url.hash);
}

function readSlot(key) {
  try {
    const item = JSON.parse(sessionStorage.getItem(key));
    if (item && Date.parse(item.expiresAt) > Date.now()) return item;
    if (item) sessionStorage.removeItem(key);
  } catch {
    // An unreadable slot cannot be used for navigation.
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
  if (!claimPaths.has(location.pathname) || !/^[A-Za-z0-9_-]{43}$/.test(token || "")) return false;
  try {
    sessionStorage.setItem(credentialKey, JSON.stringify({
      path: location.pathname, token, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    }));
    return true;
  } catch { return false; }
}

export function rememberPartnerReturn(token) {
  const path = location.pathname;
  if (!partnerPath(path) || !["invite", "claim", "portal"].includes(partnerPath(path).screen)) return;
  if (claimPaths.has(path) && !/^[A-Za-z0-9_-]{43}$/.test(token || "")) return;
  const tab = new URLSearchParams(location.search).get("tab");
  const search = ["claim", "promote", "earn"].includes(tab) && !claimPaths.has(path) ? "?tab=" + tab : "";
  if (claimPaths.has(path)) cacheInviteCredential(token);
  try {
    sessionStorage.setItem(returnKey, JSON.stringify({
      path, search, token: claimPaths.has(path) ? token : undefined, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    }));
  } catch { /* The original invitation still works when storage is disabled. */ }
}

export function partnerReturn() {
  const stored = readSlot(returnKey);
  if (!stored || !partnerPath(stored.path)) return null;
  if (claimPaths.has(stored.path)) return /^[A-Za-z0-9_-]{43}$/.test(stored.token || "") ? stored.path : null;
  if (partnerPath(stored.path).screen !== "portal") return null;
  return stored.path + (["?tab=claim", "?tab=promote", "?tab=earn"].includes(stored.search) ? stored.search : "");
}

export const clearPartnerReturn = () => sessionStorage.removeItem(returnKey);
export function clearReferral() {
  try { sessionStorage.removeItem(offerKey); } catch { /* Storage is unavailable. */ }
}

export function persistedReferral() {
  try {
    const referral = JSON.parse(localStorage.getItem(referralKey));
    if (referral && Date.parse(referral.expiresAt) > Date.now()) return referral;
    if (referral) localStorage.removeItem(referralKey);
  } catch {
    // Storage can be blocked by browser privacy settings.
  }
  return null;
}

export function forgetReferral() {
  try { localStorage.removeItem(referralKey); } catch { /* Storage is unavailable. */ }
}

export function saveReferralAttribution({ attributionRef, expiresAt }) {
  if (typeof attributionRef !== "string" || !(Date.parse(expiresAt) > Date.now())) return false;
  try {
    if (!persistedReferral()) localStorage.setItem(referralKey, JSON.stringify({ attributionRef, expiresAt }));
    return true;
  } catch { return false; }
}

export function savedReferral() {
  const referral = persistedReferral();
  const offer = readSlot(offerKey);
  if (!referral && !offer) return null;
  return { ...offer, attributionRef: referral?.attributionRef };
}

export function saveReferral(offer) {
  clearReferral();
  if (!offer?.campaignId) return;
  try {
    sessionStorage.setItem(offerKey, JSON.stringify({
      ...offer, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    }));
  } catch { /* Storage is unavailable. */ }
}

export function publicVerificationId(pathname) {
  return /^\/verify\/([A-Za-z0-9_-]{20,128})\/?$/.exec(pathname)?.[1] || null;
}
