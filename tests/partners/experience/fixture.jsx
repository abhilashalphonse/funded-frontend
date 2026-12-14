// Isolated development mount for browser acceptance before integration owns the routes.
import { createRoot } from "react-dom/client";
import { AuthProvider } from "../../../src/AuthContext.jsx";
import AdminDashboard from "../../../src/components/admin/AdminDashboard.jsx";
import { partnerProof } from "../../../src/partners/PartnerRoutes.jsx";
import PaymentPage from "../../../src/components/PaymentPage.jsx";
import { PartnerInvitationPage, PartnerPortal, PartnersPage, StudentClaimPage } from "../../../src/partners/experience/index.jsx";
import { DEFAULT_RULES, DEFAULT_COMMERCIAL_CONFIG } from "../../../src/utils/challengeRules.js";
import "../../../src/index.css";

const url = new URL(location.href);
const parts = url.pathname.split("/");
let content = <PartnersPage />;

if (parts[2] === "portal") {
  content = <PartnerPortal partnerId={parts[3]} tab={url.searchParams.get("tab")} customerHref="/?postPurchase=dashboard" release={{ commerce: true, promotions: true, settlements: false }} />;
}
if (parts[2] === "claims") content = <StudentClaimPage />;
if (parts[2] === "invitations") content = <PartnerInvitationPage />;
if (url.pathname === "/admin") content = <AdminDashboard partnersEnabled partnerFlags={{ admin: true, activation: true, students: true, promotions: false, commerce: false, settlements: false }} partnerProof={partnerProof} />;
if (url.pathname === "/fixture-payment") {
  const plan = {
    challengeDefinition: { step: "2step", accountSize: 5000, rules: DEFAULT_RULES["2step"] },
    commercialConfig: { ...DEFAULT_COMMERCIAL_CONFIG },
    pricingPreview: { currency: "USD", pricingVersion: "fixture-v1", finalPrice: 50 },
  };
  content = <PaymentPage plan={plan} partnerReferral={{ campaignId: "fixture-campaign", attributionRef: "fixture-referral" }} />;
}
createRoot(document.getElementById("root")).render(<AuthProvider>{content}</AuthProvider>);
