import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./AuthContext.jsx";

import Homepage from "./components/ui/Homepage.jsx";
import Auth from "./components/ui/Auth.jsx";
import ResetPassword from "./components/ui/ResetPassword.jsx";
import Dashboard from "./components/ui/Dashboard.jsx";
import BuildChallenge from "./components/ui/BuildChallenge.jsx";
import PaymentPage from "./components/PaymentPage.jsx";
import AdminDashboard from "./components/admin/AdminDashboard.jsx";
import LegalPage, { getLegalPage } from "./components/ui/LegalPage.jsx";
import RulesPage from "./components/ui/RulesPage.jsx";
import PartnerRoutes, { partnerProof, usePartnerAdminExtras, usePartnerRelease, usePersonalPartnerLink } from "./partners/PartnerRoutes.jsx";
import { clearPartnerReturn, clearReferral, clearStorefrontReferral, partnerPath, partnerReturn, savedReferral, storefrontReferral } from "./partners/navigation.js";
import { ReferralPreference } from "./partners/experience/Promotion.jsx";
import { partnerRequest } from "./partners/api.js";
import { captureAttribution, getAnalyticsSessionId, getAttribution, trackEvent } from "./utils/analytics.js";

import { INSTANT_PREVIEW_TIERS, INSTANT_PREVIEW_QUANTITIES, instantAccountsVisible } from "./utils/instantPreview.js";
import { instantCertificateSessionKey, isInstantCertificateId } from "./components/payouts/instantWithdrawalPresentation.js";

const instantSelectionKey = "acg:instantSelection";
const instantCheckoutUrl = "/?checkout=instant";

function pendingInstantAllocation() {
  function read(value, expires) {
    if (!value) return null;
    const [allocation, second, third] = value.split(":").map(Number);
    const accountCount = expires && third === undefined ? 1 : (second ?? 1);
    const expiresAt = third ?? second;
    if (expires && !(expiresAt > Date.now())) return null;
    return INSTANT_PREVIEW_TIERS.some(tier => tier.allocation === allocation) && INSTANT_PREVIEW_QUANTITIES.includes(accountCount)
      ? { allocation, accountCount }
      : null;
  }
  return read(window.sessionStorage.getItem(instantSelectionKey), false)
    ?? (isAuthCallbackLocation() ? read(window.localStorage.getItem(instantSelectionKey), true) : null);
}

function clearInstantSelection() {
  window.sessionStorage.removeItem(instantSelectionKey);
  window.localStorage.removeItem(instantSelectionKey);
}

function isAuthCallbackLocation() {
  if (typeof window === "undefined") return false;
  const path = window.location.pathname.replace(/\/+$/, "");
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return path === "/auth/callback"
    || query.has("code")
    || query.has("token_hash")
    || hash.has("access_token")
    || hash.has("refresh_token")
    || ["signup", "recovery", "email_change", "magiclink"].includes(query.get("type"))
    || ["signup", "recovery", "email_change", "magiclink"].includes(hash.get("type"));
}

function cleanAuthCallbackUrl() {
  if (typeof window === "undefined") return;
  if (!isAuthCallbackLocation()) return;
  window.history.replaceState({}, document.title, "/");
}

function TraderLaunchingPage() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Opening ACG Trader…";
    return () => { document.title = previousTitle; };
  }, []);

  return (
    <main className="grid min-h-[100dvh] place-items-center bg-black px-6 text-white antialiased">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto flex h-12 w-20 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.035] text-[17px] font-black tracking-[-0.05em]">
          ACG
        </div>
        <div className="mx-auto mt-7 size-7 animate-spin rounded-full border-2 border-white/15 border-t-white" />
        <h1 className="mt-6 text-[18px] font-semibold tracking-[-0.025em]">Opening ACG Trader</h1>
        <p className="mx-auto mt-2 max-w-xs text-[12px] leading-5 text-neutral-500">
          Securing your trading session and connecting the selected account.
        </p>
        <div className="mx-auto mt-7 h-px w-36 overflow-hidden bg-white/[0.08]">
          <div className="h-full w-1/2 animate-pulse bg-white/60" />
        </div>
        <p className="mt-4 text-[10px] font-medium uppercase tracking-[0.14em] text-neutral-700">
          ACG Funded · Secure launch
        </p>
      </div>
    </main>
  );
}

function App({ onLandingSupportTarget }) {
  const [screen, setScreen] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.has("payment")) return "payment";
      if (isAuthCallbackLocation()) return "auth-callback";
      if (params.get("checkout") === "instant" && instantAccountsVisible) return "payment";
      if (params.get("postPurchase") === "claim") return "auth";
      if (params.get("postPurchase") === "dashboard") return "dashboard";
    }
    return "homepage";
  });
  const [selectedPlan, setSelectedPlan] = useState(() => {
    if (typeof window === "undefined") return null;
    const stored = window.sessionStorage.getItem("acg:selectedPlan");
    if (!stored) return null;
    try { return JSON.parse(stored); } catch { return null; }
  });
  const [builderMode, setBuilderMode] = useState("paid");
  const [trialError, setTrialError] = useState("");
  const [trialCreating, setTrialCreating] = useState(false);
  const [pendingTrialIntent, setPendingTrialIntent] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.sessionStorage.getItem("acg:pendingTrial") === "1";
  });
  const [postAuthScreen, setPostAuthScreen] = useState(() => {
    if (typeof window === "undefined") return null;
    const stored = window.sessionStorage.getItem("acg:postAuthScreen");
    if (stored) return stored;
    if (isAuthCallbackLocation() && pendingInstantAllocation()) return "instant";
    const intent = new URLSearchParams(window.location.search).get("postPurchase");
    return intent === "claim" ? "claim-purchase" : intent === "dashboard" ? "dashboard" : null;
  });
  const [pendingInstant, setPendingInstant] = useState(pendingInstantAllocation);
  const [postPurchaseAccountId, setPostPurchaseAccountId] = useState(() => {
    if (typeof window === "undefined") return "";
    const params = new URLSearchParams(window.location.search);
    return params.get("accountId") || window.sessionStorage.getItem("acg:postPurchaseAccountId") || "";
  });
  const [instantResume, setInstantResume] = useState(null);
  const [initialDashboardView] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("postPurchase") === "dashboard" && params.get("view") === "payouts") {
      window.sessionStorage.setItem("acg:postPurchaseView", "payouts");
      const certificateId = params.get("certificate");
      if (isInstantCertificateId(certificateId)) window.sessionStorage.setItem(instantCertificateSessionKey, certificateId);
    }
    return window.sessionStorage.getItem("acg:postPurchaseView") || "";
  });
  const { user, loading: authLoading, recoveryMode, getAccessToken } = useAuth();
  const release = usePartnerRelease();
  const [referralArrival, setReferralArrival] = useState(() => storefrontReferral(window.location.search));
  const activePartnerReferral = release?.commerce === true ? savedReferral() : null;
  const registrationReferral = activePartnerReferral?.attributionRef;
  const adminExtras = usePartnerAdminExtras(getAccessToken);
  const partnerWorkspaceHref = usePersonalPartnerLink(release?.portal && screen === "dashboard", user, getAccessToken);
  const destination = partnerPath(window.location.pathname);
  const checkoutEmailHint = typeof window !== "undefined"
    ? new URLSearchParams(window.location.search).get("email") || window.sessionStorage.getItem("acg:lastCheckoutEmail") || ""
    : "";
  const authEmailHint = ["dashboard", "payment", "claim-purchase"].includes(postAuthScreen) ? checkoutEmailHint : "";

  useEffect(() => {
    if (!user?.id || !user.email_confirmed_at || release?.publicPage !== true || release.commerce !== true) return;
    const controller = new AbortController();
    void partnerRequest("/referral-registration", {
      method: "POST", body: registrationReferral ? { referralRef: registrationReferral } : {}, getAccessToken, signal: controller.signal,
    }).catch(() => {
      // The next authenticated visit or checkout can retry against the same reference.
    });
    return () => controller.abort();
  }, [getAccessToken, registrationReferral, release?.commerce, release?.publicPage, user?.id, user?.email_confirmed_at]);

  useEffect(() => {
    if (!destination) captureAttribution();
  }, [destination?.screen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const intent = params.get("postPurchase");
    if (!["claim", "dashboard"].includes(intent)) return;

    const accountId = params.get("accountId") || "";
    const email = String(params.get("email") || "").trim().toLowerCase();
    const destination = intent === "claim" ? "claim-purchase" : "dashboard";

    window.sessionStorage.setItem("acg:postAuthScreen", destination);
    if (accountId) window.sessionStorage.setItem("acg:postPurchaseAccountId", accountId);
    if (email) window.sessionStorage.setItem("acg:lastCheckoutEmail", email);
  }, []);

  useEffect(() => {
    if (screen !== "auth-callback" || authLoading || recoveryMode) return;
    if (user) {
      const returnTo = partnerReturn();
      if (returnTo) {
        clearPartnerReturn();
        window.location.replace(returnTo);
        return;
      }
      cleanAuthCallbackUrl();
      if (postAuthScreen !== "instant") setScreen("dashboard");
      return;
    }
    cleanAuthCallbackUrl();
    if (postAuthScreen !== "instant") setPostAuthScreen("dashboard");
    setScreen("auth");
  }, [authLoading, screen, user, recoveryMode, postAuthScreen]);

  useEffect(() => {
    if (!user || typeof window === "undefined") return;
    if (window.sessionStorage.getItem("acg:authMode") === "signup") {
      window.sessionStorage.removeItem("acg:authMode");
      void trackEvent("signup_completed", { method: "oauth" }, { getAccessToken });
    }
  }, [user, getAccessToken]);

  // Challenge Builder / pricing grid hands a plan object over here; we stash
  // it and move straight to the checkout/activation step.
  const handleSelectPlan = (plan) => {
    setSelectedPlan(plan);
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("acg:selectedPlan", JSON.stringify(plan));
    }
    setScreen("payment");
  };

  const handleOpenTrialBuilder = useCallback(() => {
    if (!user) {
      setPendingTrialIntent(true);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("acg:pendingTrial", "1");
        window.sessionStorage.setItem("acg:postAuthScreen", "trial");
      }
      setPostAuthScreen("trial");
      setTrialError("");
      setScreen("auth");
      return;
    }

    // Opening the builder is a UI action, not a platform-health check. The
    // server remains authoritative when the user actually creates the trial.
    setTrialError("");
    setBuilderMode("trial");
    setScreen("builder");
  }, [user]);

  useEffect(() => {
    if (!user) return;

    if (postAuthScreen === "instant") {
      setPostAuthScreen(null);
      window.sessionStorage.removeItem("acg:postAuthScreen");
      window.localStorage.removeItem(instantSelectionKey);
      if (instantAccountsVisible && pendingInstant) {
        window.sessionStorage.setItem(instantSelectionKey, `${pendingInstant.allocation}:${pendingInstant.accountCount}`);
        window.history.replaceState({}, "", instantCheckoutUrl);
        setScreen("payment");
      } else {
        setScreen("homepage");
      }
      return;
    }

    if (pendingTrialIntent || postAuthScreen === "trial") {
      setPendingTrialIntent(false);
      setPostAuthScreen(null);
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("acg:pendingTrial");
        window.sessionStorage.removeItem("acg:postAuthScreen");
      }
      void handleOpenTrialBuilder();
      return;
    }

    if (postAuthScreen === "dashboard" || postAuthScreen === "claim-purchase") {
      const completedClaim = postAuthScreen === "claim-purchase";
      setPostAuthScreen(null);
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("acg:postAuthScreen");
        window.sessionStorage.removeItem("acg:lastCheckoutEmail");
        window.history.replaceState({}, document.title, window.location.pathname);
      }
      if (completedClaim) {
        void trackEvent("post_purchase_signup_completed", { accountId: postPurchaseAccountId || null }, { getAccessToken });
      }
      void trackEvent("dashboard_opened_after_purchase", { accountId: postPurchaseAccountId || null }, { getAccessToken });
      setScreen("dashboard");
      return;
    }

    if (postAuthScreen === "payment" && selectedPlan) {
      setPostAuthScreen(null);
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("acg:postAuthScreen");
      }
      setScreen("payment");
      return;
    }

    if (screen === "auth") {
      setScreen("dashboard");
    }
  }, [user, pendingTrialIntent, pendingInstant, postAuthScreen, postPurchaseAccountId, selectedPlan, screen, handleOpenTrialBuilder, getAccessToken]);

  const handleAuthBack = () => {
    if (postAuthScreen === "instant" && pendingInstant) {
      setPostAuthScreen(null);
      window.sessionStorage.removeItem("acg:postAuthScreen");
      window.localStorage.removeItem(instantSelectionKey);
      window.history.replaceState({}, "", instantCheckoutUrl);
      setScreen("payment");
      return;
    }
    setPendingTrialIntent(false);
    setPostAuthScreen(null);
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("acg:pendingTrial");
      window.sessionStorage.removeItem("acg:postAuthScreen");
      clearInstantSelection();
    }
    setScreen("homepage");
  };

  const handleStartTrial = async (plan) => {
    if (trialCreating) return;
    setTrialCreating(true);
    setTrialError("");
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Your session has expired. Please sign in again.");

      const response = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/customer/demo-account`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "x-acg-session-id": getAnalyticsSessionId(),
        },
        body: JSON.stringify({
          challengeDefinition: plan.challengeDefinition,
          commercialConfig: plan.commercialConfig,
          analyticsAttribution: getAttribution(),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message || "Unable to create your free trial.");
      setScreen("dashboard");
    } catch (error) {
      setTrialError(error?.message || "Unable to create your free trial.");
    } finally {
      setTrialCreating(false);
    }
  };

  const currentPath = typeof window !== "undefined" ? window.location.pathname : "/";
  const legalPage = getLegalPage(currentPath);
  const normalizedPath = currentPath.replace(/\/+$/, "") || "/";
  const isAdminPath = normalizedPath.startsWith("/admin");
  const isTraderLaunchingPath = normalizedPath === "/trader-launching";
  const isRulesPath = normalizedPath === "/rules";

  if (isTraderLaunchingPath) {
    return <TraderLaunchingPage />;
  }

  if (legalPage) {
    return <LegalPage page={legalPage} />;
  }

  if (isRulesPath) {
    return <RulesPage />;
  }

  if (recoveryMode) return <ResetPassword onDone={() => setScreen("dashboard")} />;

  if (destination) return <PartnerRoutes route={destination} release={release} />;

  if (isAdminPath) {
    if (!user) {
      return <Auth onBack={() => { window.location.href = "/"; }} initialView="login" />;
    }
    if (!release && new URLSearchParams(window.location.search).get("page") === "partners") {
      return <main className="p-8" role="status">Loading administration…</main>;
    }
    return <AdminDashboard partnersEnabled={release?.admin} partnerFlags={release} partnerProof={partnerProof} partnerAdminExtras={adminExtras} />;
  }

  if (screen === "auth-callback") {
    return (
      <div className="grid min-h-screen place-items-center bg-black px-6 text-center text-white">
        <div>
          <div className="mx-auto size-7 animate-spin rounded-full border-2 border-white/20 border-t-white" />
          <p className="mt-4 text-[13px] font-medium text-neutral-300">Confirming your email…</p>
        </div>
      </div>
    );
  }

  if (screen === "dashboard" && user) {
    return (
      <Dashboard
        partnerWorkspaceHref={partnerWorkspaceHref}
        initialAccountId={postPurchaseAccountId}
        initialTab={initialDashboardView === "payouts" ? "billing" : "overview"}
        onInitialAccountConsumed={() => setPostPurchaseAccountId("")}
        onBack={() => setScreen("homepage")}
        onNewChallenge={() => {
          setBuilderMode("paid");
          setTrialError("");
          setScreen("builder");
        }}
        onFreeTrial={handleOpenTrialBuilder}
        trialError={trialError}
      />
    );
  }

  if (screen === "dashboard" && !user) {
    return <Auth onBack={handleAuthBack} initialView={pendingTrialIntent || postAuthScreen === "claim-purchase" ? "signup" : "login"} initialEmail={authEmailHint} lockInitialEmail={postAuthScreen === "claim-purchase"} />;
  }

  if (screen === "auth") {
    return <Auth onBack={handleAuthBack} initialView={pendingTrialIntent || postAuthScreen === "claim-purchase" ? "signup" : "login"} initialEmail={authEmailHint} lockInitialEmail={postAuthScreen === "claim-purchase"} />;
  }

  const openDashboard = (accountId) => {
    if (typeof accountId === "string" && accountId) setPostPurchaseAccountId(accountId);
    setScreen("dashboard");
  };
  const checkoutParams = new URLSearchParams(window.location.search);
  const isInstantCheckout = instantAccountsVisible && checkoutParams.get("checkout") === "instant" && !checkoutParams.has("payment");
  const instant = instantAccountsVisible ? {
    resumeAllocation: instantResume,
    onResume: () => setInstantResume(null),
    onCheckout: (allocation, accountCount) => {
      setPendingInstant({ allocation, accountCount });
      window.sessionStorage.setItem(instantSelectionKey, `${allocation}:${accountCount}`);
      window.history.replaceState({}, "", instantCheckoutUrl);
      setScreen("payment");
      window.scrollTo(0, 0);
    },
  } : undefined;

  if (screen === "builder") {
    return (
      <BuildChallenge
        partnerReferral={builderMode === "paid" ? activePartnerReferral : undefined}
        initialStep={builderMode === "paid" ? referralArrival.challenge : undefined}
        onSelectPlan={builderMode === "trial" ? handleStartTrial : handleSelectPlan}
        onBack={() => setScreen(user ? "dashboard" : "homepage")}
        instant={builderMode === "paid" ? instant : undefined}
        actionLabel={builderMode === "trial" ? "Start Free Trial" : "Start Your Challenge"}
        actionLoading={builderMode === "trial" && trialCreating}
        notice={builderMode === "trial" ? trialError : ""}
      />
    );
  }

  if (screen === "payment") {
    return (
      <PaymentPage
        partnerReferral={activePartnerReferral}
        plan={selectedPlan}
        instantSelection={isInstantCheckout ? pendingInstant : undefined}
        onBack={() => {
          if (isInstantCheckout) {
            setInstantResume(pendingInstant ?? { allocation: 5000, accountCount: 1 });
            setPendingInstant(null);
            clearInstantSelection();
            window.history.replaceState({}, "", "/#instant-accounts");
            setScreen("homepage");
            return;
          }
          window.history.replaceState({}, document.title, window.location.pathname);
          setBuilderMode("paid");
          setScreen("builder");
        }}
        onHome={() => {
          window.history.replaceState({}, document.title, window.location.pathname);
          setScreen("homepage");
        }}
        onDashboard={(accountId = "") => {
          clearReferral();
          if (isInstantCheckout) {
            clearInstantSelection();
            setPendingInstant(null);
          }
          window.history.replaceState({}, document.title, window.location.pathname);
          if (accountId) {
            setPostPurchaseAccountId(accountId);
            window.sessionStorage.setItem("acg:postPurchaseAccountId", accountId);
          }
          if (user) {
            void trackEvent("dashboard_opened_after_purchase", { accountId: accountId || null }, { getAccessToken });
            setScreen("dashboard");
            return;
          }
          setPostAuthScreen("dashboard");
          window.sessionStorage.setItem("acg:postAuthScreen", "dashboard");
          setScreen("auth");
        }}
        onSetupAccount={(purchaseEmail = "", accountId = "") => {
          const normalizedEmail = String(purchaseEmail || "").trim().toLowerCase();
          if (normalizedEmail) window.sessionStorage.setItem("acg:lastCheckoutEmail", normalizedEmail);
          if (accountId) {
            setPostPurchaseAccountId(accountId);
            window.sessionStorage.setItem("acg:postPurchaseAccountId", accountId);
          }
          setPostAuthScreen("claim-purchase");
          window.sessionStorage.setItem("acg:postAuthScreen", "claim-purchase");
          void trackEvent("post_purchase_signup_started", { accountId: accountId || null }, { entryIntent: "paid" });
          window.history.replaceState({}, document.title, window.location.pathname);
          setScreen("auth");
        }}
        onSignIn={() => {
          if (isInstantCheckout && pendingInstant) {
            const { allocation, accountCount } = pendingInstant;
            window.localStorage.setItem(instantSelectionKey, `${allocation}:${accountCount}:${Date.now() + 86_400_000}`);
            window.sessionStorage.setItem("acg:postAuthScreen", "instant");
            setPostAuthScreen("instant");
            setScreen("auth");
            return;
          }
          window.history.replaceState({}, document.title, window.location.pathname);
          if (user) {
            setScreen("dashboard");
            return;
          }
          setPostAuthScreen("payment");
          if (typeof window !== "undefined") {
            window.sessionStorage.setItem("acg:postAuthScreen", "payment");
          }
          setScreen("auth");
        }}
      />
    );
  }

  return (
    <Homepage
      onSupportTarget={onLandingSupportTarget}
      partnersEnabled={Boolean(release?.publicPage)}
      partnerReferral={activePartnerReferral}
      initialChallenge={referralArrival.challenge}
      referralPreference={release?.publicPage && release.commerce && referralArrival.slug
        ? <ReferralPreference slug={referralArrival.slug} retained={Boolean(registrationReferral)} onComplete={() => {
          clearStorefrontReferral();
          setReferralArrival(current => ({ ...current, slug: null }));
        }} />
        : null}
      onSignIn={() => setScreen("auth")}
      instant={instant}
      onDashboard={openDashboard}
      onGetStarted={() => {
        setBuilderMode("paid");
        setScreen("builder");
      }}
      onSelectPlan={handleSelectPlan}
      onFreeTrial={handleOpenTrialBuilder}
    />
  );
}

export default App;
