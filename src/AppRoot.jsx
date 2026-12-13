import { AuthProvider } from "./AuthContext.jsx";
import App from "./App.jsx";
import SupportAssistant from "./components/ui/SupportAssistant.jsx";
import { partnerPath } from "./partners/navigation.js";

export default function AppRoot() {
  const { pathname } = window.location;
  const isAdminPath = pathname.replace(/\/+$/, "").startsWith("/admin");
  return <AuthProvider>
    <App />
    {!isAdminPath && !partnerPath(pathname) && <SupportAssistant />}
  </AuthProvider>;
}
