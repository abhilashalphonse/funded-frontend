import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../AuthContext.jsx";
import Auth from "../../components/ui/Auth.jsx";
import { launchTrader } from "./trader.js";
import { ActionFeedback, DataState, Facts, Feedback, Journey } from "./components.jsx";
import { useAction, useResource } from "./hooks.js";
import { canReadAgreement, dateTime, fragmentToken, isProvisioned, pathPart, safeLink, workspaceHref } from "./model.js";
import PartnerMfa from "./Mfa.jsx";
import { supabase } from "../../supabaseClient.js";
import { partnerRequest } from "./transport.js";

function isEnded(error) {
  return [404, 410].includes(error?.status) && error?.code !== "PARTNERS_UNAVAILABLE";
}

function InvitationError({ error, onRetry }) {
  return <Feedback error={error} onRetry={!isEnded(error) && error?.status !== 409 ? onRetry : undefined}>
    {error?.code === "PARTNERS_UNAVAILABLE" ? "This offer is currently unavailable." : error?.message}
  </Feedback>;
}

function useInvitationSession(path, token, user, getAccessToken) {
  const read = useCallback(signal => partnerRequest(path + "/session", { getAccessToken, signal }), [path, getAccessToken]);
  return useResource(token && user ? user.id + ":" + (user.email_confirmed_at ?? "") : null, read);
}

function SwitchAccount({ signOut, onSwitched }) {
  const action = useAction();
  return <div>
    <button className="px-button px-secondary" type="button" disabled={action.busy} onClick={() => action.run(async () => {
      const { error } = await signOut();
      if (error) throw error;
      onSwitched();
    })}>Use another account</button>
    <ActionFeedback action={action} />
  </div>;
}

export function AgreementDocument({ agreement }) {
  const url = safeLink(agreement?.documentUrl || agreement?.documentReference);
  return <>
    <Facts facts={[["Agreement version", agreement?.version], ["Published", agreement?.publishedAt && dateTime(agreement.publishedAt)]]} />
    {agreement?.documentText && <pre className="px-document" tabIndex={0}>{agreement.documentText}</pre>}
    {url && <a className="px-button px-secondary" href={url} target="_blank" rel="noopener noreferrer">Read partnership terms</a>}
    {!url && !agreement?.documentText && <Feedback>The agreement document is currently unavailable.</Feedback>}
  </>;
}

async function readAssurance() {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw error;
  return data?.currentLevel ?? null;
}

function getToken() {
  return typeof window === "undefined" ? null : fragmentToken(window.location.hash);
}

export function PartnerInvitationPage({ token = getToken(), onAuthRedirect, navigate = href => window.location.assign(href) }) {
  const { user, getAccessToken, signOut } = useAuth();
  const [started, setStarted] = useState(false);
  const assurance = useResource(user && token ? user.id : null, readAssurance);
  const path = "/invitations/" + pathPart(token);
  const read = useCallback(signal => partnerRequest(path, { signal }), [path]);
  const invite = useResource(token, read);
  const session = useInvitationSession(path, token, user, getAccessToken);
  const action = useAction();
  const data = invite.data;
  if (started && !user && token) {
    return <Auth onBack={() => setStarted(false)} initialView="login" onAuthRedirect={onAuthRedirect} invitationFlow />;
  }
  if (!token) return <Journey title="Invitation unavailable"><Feedback>Open the complete invitation link from ACG Funded.</Feedback></Journey>;
  if (user && session.data?.partnerId) return <Journey title="Your partnership is active">
    <a className="px-button" href={workspaceHref(session.data.partnerId)}>Open Partner Portal</a>
  </Journey>;
  if (user && session.data?.eligible && data && assurance.data && assurance.data !== "aal2") {
    return <Journey title="Secure your partnership" brand={data}>
      <PartnerMfa onVerified={assurance.reload} />
      <SwitchAccount signOut={signOut} onSwitched={() => setStarted(true)} />
    </Journey>;
  }
  return <Journey title="Activate your partnership" brand={data}>
    {user && session.loading ? <Feedback>Checking your invitation and account…</Feedback>
      : user && session.error && !isEnded(session.error) ? <><InvitationError error={session.error} onRetry={session.reload} />
        <SwitchAccount signOut={signOut} onSwitched={() => setStarted(true)} /></>
      : invite.error || (user && session.error) ? <>
        <InvitationError error={invite.error ?? session.error} onRetry={() => { invite.reload(); session.reload(); }} />
        {isEnded(invite.error ?? session.error) && <>
          <p>Ask your ACG Funded contact for a new invitation. If you already accepted it, open the Partner Portal.</p>
          <div className="px-actions">
            <a className="px-button px-secondary" href={workspaceHref()}>Partner Sign In</a>
            {user && <SwitchAccount signOut={signOut} onSwitched={() => setStarted(true)} />}
          </div>
        </>}
      </>
      : <DataState resource={invite} loading="Checking your invitation…">{invitation => {
        const agreement = invitation?.agreement;
        return <>
          <p>Use the email address that received this invitation to activate your partnership.</p>
          {invitation?.expiresAt && <Facts facts={[["Invitation expires", dateTime(invitation.expiresAt)]]} />}
          {!user ? <button className="px-button" type="button" onClick={() => setStarted(true)}>Sign in or create an account</button>
            : <DataState resource={assurance} loading="Checking your session…">{aal => aal === "aal2" ? <form className="px-form" onSubmit={event => {
              event.preventDefault();
              void action.run(async () => {
                try {
                  const result = await partnerRequest(path + "/accept", {
                    getAccessToken, method: "POST", body: { documentSha256: agreement.documentSha256 },
                  });
                  const membership = result?.membership ?? result;
                  if (membership?.status !== "ACTIVE" || !membership.partnerId) throw new Error("Activation could not be confirmed.");
                  navigate(workspaceHref(membership.partnerId));
                } finally { session.reload(); }
              });
            }}>
              {agreement && <><AgreementDocument agreement={agreement} /><label className="px-check"><input type="checkbox" required />I accept these partnership terms.</label></>}
              <div className="px-actions">
                <button className="px-button" disabled={action.busy || !agreement?.documentSha256 || !canReadAgreement(agreement)}>{action.busy ? "Activating…" : agreement ? "Accept terms and activate" : "Continue activation"}</button>
                <SwitchAccount signOut={signOut} onSwitched={() => setStarted(true)} />
              </div>
            </form> : <Feedback>Confirming your verified session…</Feedback>}</DataState>}
          <ActionFeedback action={action} />
        </>;
      }}</DataState>}
  </Journey>;
}

function Progress({ redemption, getAccessToken }) {
  const [current, setCurrent] = useState(redemption);
  const [error, setError] = useState(null);
  const [round, setRound] = useState(0);
  const launch = useAction();
  const id = redemption.redemptionId;
  const settled = isProvisioned(current);
  const failed = ["FAILED", "REVOKED", "CANCELLED"].includes(current.state);
  useEffect(() => {
    if (settled || failed || !id) return;
    const controller = new AbortController();
    let timer;
    let attempts = 0;
    const check = async () => {
      try {
        const updated = await partnerRequest("/claims/redemptions/" + pathPart(id), { getAccessToken, signal: controller.signal });
        if (controller.signal.aborted) return;
        if (updated?.redemptionId !== id) throw new Error("Provisioning status could not be verified.");
        setCurrent(updated);
        setError(null);
      } catch (issue) {
        if (!controller.signal.aborted) setError(issue);
      } finally {
        if (!controller.signal.aborted && ++attempts < 15) timer = setTimeout(check, 2000);
      }
    };
    timer = setTimeout(check, round ? 0 : 1250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [failed, getAccessToken, id, round, settled]);
  if (settled) return <div className="px-stack">
    <Feedback>Your challenge is ready.</Feedback>
    <div><button type="button" className="px-button" disabled={launch.busy} onClick={() => launch.run(() => launchTrader(current.accountId, getAccessToken))}>{launch.busy ? "Opening ACG Trader…" : "Start trading"}</button></div>
    <ActionFeedback action={launch} />
  </div>;
  if (failed) return <Feedback error={new Error("Your challenge could not be provisioned. Contact ACG Funded support with redemption reference " + id + ".")} />;
  return <><Feedback error={error}>{error?.message || "Your claim has been accepted. We’re preparing your ACG Trader account."}</Feedback>
    <button className="px-button px-secondary" type="button" onClick={() => setRound(value => value + 1)}>Check activation status</button></>;
}

function formatRule(value, type) {
  if (typeof value !== "number") return null;
  return type === "%" ? value + "%" : type === ":1" ? value + ":1" : value;
}

function ChallengeOffer({ claim }) {
  const { offer, expiresAt } = claim;
  const { rules, commercial } = offer;
  return <Facts facts={[
    ["Account size", new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(offer.accountSize)],
    ["Activation cost", "$0"], ["Claim deadline", dateTime(expiresAt)],
    ["Phase 1 profit target", formatRule(rules.phase1ProfitTarget, "%")],
    ["Phase 2 profit target", formatRule(rules.phase2ProfitTarget, "%")],
    ["Daily loss limit", formatRule(rules.dailyLoss, "%")],
    ["Maximum loss limit", formatRule(rules.maxLoss, "%")],
    ["Minimum trading days per phase", formatRule(rules.minTradingDays)],
    ["Leverage", formatRule(offer.leverage, ":1")],
    ["Profit split", formatRule(commercial.profitSplit, "%")],
    ["Payout frequency", commercial.payoutFrequency],
    ["News trading", commercial.newsTrading === true ? "Allowed" : commercial.newsTrading === false ? "Restricted" : null],
    ["Weekend holding", commercial.weekendHolding === true ? "Allowed" : commercial.weekendHolding === false ? "Restricted" : null],
  ]} />;
}

export function StudentClaimPage({ token = getToken(), onAuthRedirect }) {
  const { user, getAccessToken, signOut } = useAuth();
  const [authView, setAuthView] = useState(null);
  const [redemption, setRedemption] = useState(null);
  const path = "/claims/" + pathPart(token);
  const read = useCallback(signal => partnerRequest(path, { signal }), [path]);
  const claim = useResource(token, read);
  const session = useInvitationSession(path, token, user, getAccessToken);
  const action = useAction();
  const operationKey = useRef(null);
  const scopedRedemption = redemption?.subject === user?.id && redemption?.token === token ? redemption.data : null;
  if (authView && !user && token) {
    return <Auth onBack={() => setAuthView(null)} initialView={authView} onAuthRedirect={onAuthRedirect} invitationFlow />;
  }
  if (!token) return <Journey title="Claim link unavailable"><Feedback>Open the complete invitation link from your institution.</Feedback></Journey>;
  const offer = claim.data;
  const canReview = offer?.offer?.accountSize === 5000 && offer.offer.step === "2step"
    && offer.offer.rules && offer.offer.commercial && /^[a-f0-9]{64}$/.test(offer.offerRevision || "");
  const progress = scopedRedemption || session.data?.redemption;
  const redeem = offerRevision => {
    const subject = user.id;
    void action.run(async () => {
      const signature = JSON.stringify([token, subject, offerRevision]);
      if (operationKey.current?.signature !== signature) operationKey.current = { signature, key: crypto.randomUUID() };
      try {
        const data = await partnerRequest(path + "/redeem", {
          method: "POST", getAccessToken, idempotencyKey: operationKey.current.key, body: { offerRevision },
        });
        if (!data?.redemptionId) throw new Error("Activation could not be confirmed. We’ll check for your existing claim.");
        setRedemption({ token, subject, data });
      } finally { session.reload(); }
    });
  };
  return <Journey title="2-Step Flagship Challenge" brand={offer}>
    {progress ? <Progress key={progress.redemptionId} redemption={progress} getAccessToken={getAccessToken} />
      : user && session.loading ? <Feedback>Checking your invitation and activation status…</Feedback>
      : user && session.error && !isEnded(session.error) ? <>
        <InvitationError error={session.error} onRetry={session.reload} />
        {session.error.code === "STUDENT_ALREADY_CLAIMED" ? <>
          <p>Use your original ACG Funded account to view that Challenge.</p>
          <a className="px-button" href="/?postPurchase=dashboard">Open my dashboard</a>
        </> : <SwitchAccount signOut={signOut} onSwitched={() => setAuthView("login")} />}
      </>
      : claim.error || (user && session.error) ? <>
        <InvitationError error={claim.error ?? session.error} onRetry={() => { claim.reload(); session.reload(); }} />
        {isEnded(claim.error ?? session.error) && <>
          <p>Ask your institution for a new link. If you already activated, sign in with the invited account to recover your Challenge.</p>
          {user ? <SwitchAccount signOut={signOut} onSwitched={() => setAuthView("login")} />
            : <button type="button" className="px-button px-secondary" onClick={() => setAuthView("login")}>Sign in to recover activation</button>}
        </>}
      </>
        : <DataState resource={claim} loading="Checking your claim link…">{() => <>
          {!canReview ? <Feedback>The approved challenge rules are currently unavailable.</Feedback> : <>
            <ChallengeOffer claim={offer} />
            {!user ? <>
              <p>Use the email address your institution invited.</p>
              <div className="px-actions">
                <button type="button" className="px-button" onClick={() => setAuthView("login")}>Sign in</button>
                <button type="button" className="px-button px-secondary" onClick={() => setAuthView("signup")}>Create account</button>
              </div>
            </>
              : <form className="px-form" onSubmit={event => { event.preventDefault(); redeem(offer.offerRevision); }}>
                <label className="px-check"><input type="checkbox" required />I have read and accept the challenge rules.</label>
                <div><button className="px-button" disabled={action.busy || !session.data?.eligible}>{action.busy ? "Activating…" : "Activate challenge"}</button></div>
                <ActionFeedback action={action} />
              </form>}
          </>}
        </>}</DataState>}
  </Journey>;
}
