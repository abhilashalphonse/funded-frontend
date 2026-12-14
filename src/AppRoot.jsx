import { useState } from "react";
import { AuthProvider } from "./AuthContext.jsx";
import App from "./App.jsx";
import SupportAssistant from "./components/ui/SupportAssistant.jsx";
import { partnerPath } from "./partners/navigation.js";

export default function AppRoot() {
  const { pathname } = window.location;
  const isAdminPath = pathname.replace(/\/+$/, "").startsWith("/admin");
  const [landingSupportTarget, setLandingSupportTarget] = useState(null);
  return <AuthProvider>
    <App onLandingSupportTarget={setLandingSupportTarget} />
    {!isAdminPath && !partnerPath(pathname) && <SupportAssistant launchTarget={landingSupportTarget} />}
  </AuthProvider>;
}
