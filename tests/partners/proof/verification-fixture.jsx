import { createRoot } from "react-dom/client";
import VerificationPage from "../../../src/partners/proof/VerificationPage.jsx";
import "../../../src/index.css";

const verificationId = window.location.pathname.split("/").at(-1);
createRoot(document.getElementById("root")).render(
  <>
    <p className="fixed inset-x-0 top-0 z-10 bg-[#211f1a] px-4 py-2 text-center text-xs tracking-wide text-[#f4d294]">
      Test fixture · No financial value
    </p>
    <VerificationPage verificationId={verificationId} />
  </>,
);
