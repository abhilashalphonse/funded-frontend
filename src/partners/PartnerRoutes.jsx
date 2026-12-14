import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../AuthContext.jsx";
import { fetchPartnerIdentity, fetchPartnerRelease, partnerRequest } from "./api.js";
import {
  PartnerInvitationPage, PartnerPortal, PartnerReferralPage, PartnersPage, StudentClaimPage,
} from "./experience/index.jsx";
import { ApprovedMarketingAssets, InstitutionalAchievements, AdminCertificateOversight } from "./proof/PartnerProof.jsx";
import { cacheInviteCredential, inviteCredential, rememberPartnerReturn, saveReferral } from "./navigation.js";

export const partnerProof = { ApprovedMarketingAssets, InstitutionalAchievements, AdminCertificateOversight };

export function usePartnerRelease() {
  const [release, setRelease] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetchPartnerRelease(controller.signal).then(setRelease).catch(() => {
      if (!controller.signal.aborted) setRelease({});
    });
    return () => controller.abort();
  }, []);
  return release;
}

export function usePersonalPartnerLink(enabled, user, getAccessToken) {
  const [href, setHref] = useState(null);
  useEffect(() => {
    setHref(null);
    if (!enabled || !user?.id) return;
    const controller = new AbortController();
    void getAccessToken().then(token => fetchPartnerIdentity(token, controller.signal)).then(result => {
      if (!controller.signal.aborted && result.memberships?.length) setHref("/partners/portal");
    }).catch(() => {});
    return () => controller.abort();
  }, [enabled, user?.id, getAccessToken]);
  return href;
}

export function usePartnerAdminExtras(getAccessToken) {
  return useMemo(() => ({
    readDistribution: (partnerId, { page, signal }) => partnerRequest(`/${encodeURIComponent(partnerId)}/distribution?page=${page}`, { getAccessToken, scope: "admin", signal }),
    readCommissionLedger: (partnerId, { page, signal }) => partnerRequest(`/${encodeURIComponent(partnerId)}/commission-ledger?page=${page}`, { getAccessToken, scope: "admin", signal }),
    readAnalytics: (partnerId, { signal }) => partnerRequest(`/${encodeURIComponent(partnerId)}/institutional-analytics`, { getAccessToken, scope: "admin", signal }),
    readFunnel: (partnerId, { from, to, signal }) => partnerRequest(`/${encodeURIComponent(partnerId)}/acquisition-funnel?` + new URLSearchParams({ from, to }), { getAccessToken, scope: "admin", signal }),
  }), [getAccessToken]);
}

export default function PartnerRoutes({ route, release }) {
  const { getAccessToken } = useAuth();
  const [token, setToken] = useState(() => inviteCredential());
  const [query] = useState(() => {
    const fragment = route.screen === "referral" && new URLSearchParams(location.hash.slice(1));
    return fragment && fragment.has("campaignId") ? fragment : new URLSearchParams(location.search);
  });
  const [tab, setTab] = useState(() => query.get("tab"));
  useEffect(() => {
    if (route.screen !== "invite" && route.screen !== "claim") return;
    const readCredential = () => { if (location.hash) setToken(inviteCredential()); };
    window.addEventListener("hashchange", readCredential);
    return () => window.removeEventListener("hashchange", readCredential);
  }, [route.screen]);
  useEffect(() => {
    if ((route.screen === "invite" || route.screen === "claim") && token && location.hash && cacheInviteCredential(token)) {
      history.replaceState(null, "", location.pathname);
    }
    if (route.screen === "referral" && (location.search || location.hash)) history.replaceState(null, "", location.pathname);
  }, [route.screen, token]);
  const operations = useMemo(() => partnerId => {
    const path = "/portal/institutions/" + encodeURIComponent(partnerId);
    return {
      readOverview: signal => partnerRequest(path + "/overview", { getAccessToken, signal }),
      readWithdrawal: signal => partnerRequest(path + "/settlement-destinations", { getAccessToken, signal }),
      saveSettlementDestination: body => partnerRequest(path + "/settlement-destinations", { getAccessToken, method: "PUT", body }),
    };
  }, [getAccessToken]);
  if (!release) return <main className="p-8" role="status">Loading ACG Partners…</main>;
  const onAuthRedirect = () => rememberPartnerReturn(token);
  if (route.screen === "public" && release.publicPage) return <PartnersPage portalEnabled={release.portal} commissionEnabled={release.commerce === true} />;
  if (route.screen === "portal" && release.portal) return <PartnerPortal partnerId={route.id} tab={tab}
    customerHref="/?postPurchase=dashboard" onAuthRedirect={onAuthRedirect} operations={operations} proof={partnerProof} release={release}
    replaceTab={value => {
      history.replaceState(history.state, "", location.pathname + "?tab=" + value);
      setTab(value);
    }}
  />;
  if (route.screen === "invite" && (release.activation || token)) return <PartnerInvitationPage key={token} token={token} onAuthRedirect={onAuthRedirect} />;
  // Accepted student claims may still be read and retried after intake is paused.
  if (route.screen === "claim" && (release.students || token)) return <StudentClaimPage key={token} token={token} onAuthRedirect={onAuthRedirect} />;
  if (route.screen === "referral" && release.publicPage) {
    if (release.commerce !== true) return <main className="px-wrap px-journey">
      <h1>Partner referrals are paused</h1>
      <p>Purchases during the pause do not earn partner commission.</p>
      <a className="px-button" href="/">Explore ACG Funded</a>
    </main>;
    return <PartnerReferralPage slug={route.slug} campaignId={query.get("campaignId")} voucherCode={query.get("voucherCode")} onContinue={referral => {
      saveReferral(referral);
      location.assign("/");
    }} />;
  }
  return <main className="p-8"><h1>ACG Partners is unavailable</h1><a href="/">Return to ACG Funded</a></main>;
}
