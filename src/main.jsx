import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";
import "flag-icons/css/flag-icons.min.css";

import { AuthProvider } from "./AuthContext.jsx";
import App from "./App.jsx";
import SupportAssistant from "./components/ui/SupportAssistant.jsx";
import VerificationPage from "./partners/proof/VerificationPage.jsx";
import { partnerPath, publicVerificationId } from "./partners/navigation.js";

const isAdminPath = typeof window !== "undefined" && window.location.pathname.replace(/\/+$/, "").startsWith("/admin");
const verificationId = publicVerificationId(window.location.pathname);
const isPartnerPath = Boolean(partnerPath(window.location.pathname));

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {verificationId ? <VerificationPage verificationId={verificationId} /> : <AuthProvider>
      <App />
      {!isAdminPath && !isPartnerPath && <SupportAssistant />}
    </AuthProvider>}
  </StrictMode>
);
