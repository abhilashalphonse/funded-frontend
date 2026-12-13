import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";
import "flag-icons/css/flag-icons.min.css";

import VerificationPage from "./partners/proof/VerificationPage.jsx";
import { publicVerificationId } from "./partners/navigation.js";

const AppRoot = lazy(() => import("./AppRoot.jsx"));
const verificationId = publicVerificationId(window.location.pathname);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {verificationId ? <VerificationPage verificationId={verificationId} /> : <Suspense fallback={null}><AppRoot /></Suspense>}
  </StrictMode>
);
