// Isolated development mount for browser acceptance before integration owns the routes.
import { createRoot } from "react-dom/client";
import { useCallback } from "react";
import { AuthProvider, useAuth } from "../../../src/AuthContext.jsx";
import AdminDashboard from "../../../src/components/admin/AdminDashboard.jsx";
import { partnerProof, usePartnerAdminExtras } from "../../../src/partners/PartnerRoutes.jsx";
import { partnerRequest } from "../../../src/partners/api.js";
import PaymentPage from "../../../src/components/PaymentPage.jsx";
import { PartnerInvitationPage, PartnerPortal, PartnersPage, StudentClaimPage } from "../../../src/partners/experience/index.jsx";
import { DEFAULT_RULES, DEFAULT_COMMERCIAL_CONFIG } from "../../../src/utils/challengeRules.js";
import "../../../src/index.css";

const url = new URL(location.href);
const parts = url.pathname.split("/");
let content = <PartnersPage />;

export function PortalFixture() {
  const { getAccessToken } = useAuth();
  const mode = sessionStorage.getItem("portal-fixture-mode");
  const paused = mode === "paused" || mode === "claims-paused";
  const operations = useCallback(partnerId => {
    const path = "/portal/institutions/" + encodeURIComponent(partnerId);
    return {
      readOverview: signal => partnerRequest(path + "/overview", { getAccessToken, signal }),
      readWithdrawal: signal => partnerRequest(path + "/settlement-destinations", { getAccessToken, signal }),
      saveSettlementDestination: body => partnerRequest(path + "/settlement-destinations", { getAccessToken, method: "PUT", body }),
    };
  }, [getAccessToken]);
  return <PartnerPortal partnerId={parts[3]} tab={url.searchParams.get("tab")} customerHref="/?postPurchase=dashboard"
    operations={operations} proof={partnerProof}
    release={{ students: mode !== "claims-paused", commerce: !paused, promotions: !paused, settlements: mode === "finance-open" }} />;
}

if (parts[2] === "portal") content = <PortalFixture />;
if (parts[2] === "claims") content = <StudentClaimPage />;
if (parts[2] === "invitations") content = <PartnerInvitationPage />;
function AdminFixture() {
  const { getAccessToken } = useAuth();
  const extras = usePartnerAdminExtras(getAccessToken);
  const campaignsOpen = sessionStorage.getItem("portal-fixture-mode") === "campaigns-open";
  return <AdminDashboard partnersEnabled partnerFlags={{ admin: true, activation: true, students: true, promotions: campaignsOpen, commerce: campaignsOpen, settlements: false }}
    partnerProof={partnerProof} partnerAdminExtras={extras} />;
}

if (url.pathname === "/admin") content = <AdminFixture />;
if (url.pathname === "/fixture-payment") {
  const plan = {
    challengeDefinition: { step: "2step", accountSize: 5000, rules: DEFAULT_RULES["2step"] },
    commercialConfig: { ...DEFAULT_COMMERCIAL_CONFIG },
    pricingPreview: { currency: "USD", pricingVersion: "fixture-v1", finalPrice: 50 },
  };
  content = <PaymentPage plan={plan} partnerReferral={{ campaignId: "fixture-campaign", attributionRef: "fixture-referral" }} />;
}
if (url.pathname === "/fixture-instant") {
  content = <PaymentPage instantSelection={{ allocation: 1000, accountCount: 1 }}
    partnerReferral={{ campaignId: "fixture-campaign", attributionRef: "fixture-referral" }} />;
}
createRoot(document.getElementById("root")).render(<AuthProvider>{content}</AuthProvider>);
