import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../AuthContext.jsx";
import Auth from "../../components/ui/Auth.jsx";
import { fetchPartnerIdentity } from "../api.js";
import { ActionFeedback, Brand, DataState, Facts, Feedback, Journey, PartnerHeader } from "./components.jsx";
import { useAction, useResource } from "./hooks.js";
import { AgreementDocument } from "./Journeys.jsx";
import PartnerMfa from "./Mfa.jsx";
import { canReadAgreement, financialAmount, label, pathPart, portalPath, workspaceHref } from "./model.js";
import { ClaimSection, EarnSection, PromoteSection } from "./PortalSections.jsx";
import { partnerRequest } from "./transport.js";

const tabs = [
  ["claim", "Claim", "CLAIM_READ"],
  ["promote", "Promote", "CAMPAIGN_READ"],
  ["earn", "Earn", "FINANCE_READ"],
];

function AgreementGate({ member, api, children }) {
  const path = "/agreements/" + pathPart(member.agreementId);
  const loadAgreement = useCallback(signal => api(path, { signal }), [api, path]);
  const agreement = useResource(member.agreementId, loadAgreement);
  const action = useAction();
  if (agreement.data?.acceptance?.acceptedAt || action.result?.acceptance?.acceptedAt) return children;
  return <section className="px-panel" aria-labelledby="agreement-heading">
    <h2 id="agreement-heading">Review your partnership agreement</h2>
    <DataState resource={agreement}>{document => <form className="px-form" onSubmit={event => {
      event.preventDefault();
      void action.run(async () => {
        const accepted = await api(path + "/accept", { method: "POST", body: { documentSha256: document.documentSha256 } });
        if (!accepted?.acceptance?.acceptedAt) throw new Error("Acceptance could not be confirmed. Please try again.");
        return accepted;
      });
    }}>
      <AgreementDocument agreement={document} />
      <label className="px-check"><input type="checkbox" required />I accept the terms of this partnership agreement.</label>
      <div><button className="px-button" disabled={action.busy || !document?.documentSha256 || !canReadAgreement(document)}>{action.busy ? "Recording acceptance…" : "Accept and open workspace"}</button></div>
      <ActionFeedback action={action} />
    </form>}</DataState>
  </section>;
}

function PortalOverview({ read, permissions }) {
  const resource = useResource(read ? "overview" : null, read);
  if (!read) return null;
  return <section className="px-panel" aria-label="Workspace overview">
    <DataState resource={resource} loading="Loading workspace overview…">{metrics => <Facts facts={[
      ["Available student benefits", permissions.has("CLAIM_READ") ? metrics?.availableStudentBenefits : null],
      ["Active promotions", permissions.has("CAMPAIGN_READ") ? metrics?.activePromotions : null],
      ["Referred revenue", permissions.has("FINANCE_READ") && metrics?.referredRevenue ? financialAmount(metrics.referredRevenue) : null],
      ["Earned commission", permissions.has("FINANCE_READ") && metrics?.earnedCommission ? financialAmount(metrics.earnedCommission) : null],
    ]} />}</DataState>
  </section>;
}

function Institution({ member, getAccessToken, tab, operations, proof, replaceTab, release }) {
  const permissions = new Set(member.permissions ?? []);
  const permitted = tabs.filter(([, , permission]) => permissions.has(permission) || (permission === "CLAIM_READ" && permissions.has("STUDENT_INVITATION_MANAGE")));
  const active = permitted.some(([id]) => id === tab) ? tab : permitted[0]?.[0];
  const api = useCallback((path, options) => partnerRequest(portalPath(member.partnerId) + path, { ...options, getAccessToken }), [getAccessToken, member.partnerId]);
  const hasProof = permissions.has("PROOF_READ");
  const scopedOperations = useMemo(() => operations?.(member.partnerId), [operations, member.partnerId]);
  const content = <>
    <PortalOverview read={scopedOperations?.readOverview} permissions={permissions} />
    <nav className="px-tabs" aria-label="Partner workspace">
      {permitted.map(([id, name]) => <a key={id} href={workspaceHref(member.partnerId, id)} aria-current={id === active ? "page" : undefined} onClick={replaceTab ? event => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        replaceTab(id);
      } : undefined}>{name}</a>)}
    </nav>
    {active === "claim" && <ClaimSection api={api} canManage={permissions.has("CLAIM_MANAGE") || permissions.has("STUDENT_INVITATION_MANAGE")} />}
    {active === "promote" && <PromoteSection api={api} canManage={permissions.has("CAMPAIGN_MANAGE")} operations={scopedOperations} Proof={hasProof && !permissions.has("FINANCE_READ") ? proof?.ApprovedMarketingAssets : undefined} partnerId={member.partnerId} slug={member.slug} referralEnabled={release?.commerce === true} promotionsEnabled={release?.promotions === true} />}
    {active === "earn" && <EarnSection api={api} canWithdraw={permissions.has("WITHDRAWAL_REQUEST")} canReadMetrics={permissions.has("ANALYTICS_READ")} readWithdrawal={scopedOperations?.readWithdrawal} saveSettlementDestination={scopedOperations?.saveSettlementDestination} Analytics={permissions.has("ANALYTICS_READ") ? proof?.InstitutionalAchievements : undefined} Assets={hasProof ? proof?.ApprovedMarketingAssets : undefined} partnerId={member.partnerId} commissionEnabled={release?.commerce === true} settlementsEnabled={release?.settlements === true} />}
    {!active && <Feedback>No workspace sections are assigned to your membership.</Feedback>}
  </>;
  return <>
    <Brand identity={member} />
    <h1>Partner Portal</h1>
    <p>{label(member.role)}</p>
    {member.agreementId && permissions.has("AGREEMENT_ACCEPT") ? <AgreementGate key={member.agreementId} member={member} api={api}>{content}</AgreementGate> : content}
  </>;
}

function SignedInPortal({ partnerId, tab, user, getAccessToken, signOut, customerHref, operations, proof, replaceTab, release }) {
  const load = useCallback(async signal => fetchPartnerIdentity(await getAccessToken(), signal), [getAccessToken]);
  const identity = useResource(user.id, load);
  const member = identity.data?.memberships?.find(item => item.partnerId === partnerId);
  const memberships = identity.data?.memberships;
  useEffect(() => {
    if (!partnerId && memberships?.length === 1) window.location.replace(workspaceHref(memberships[0].partnerId, tab));
  }, [memberships, partnerId, tab]);
  if (identity.error?.code === "MFA_REQUIRED") return <Journey title="Secure your workspace">
    <PartnerMfa onVerified={identity.reload} />
    <div className="px-actions">
      {customerHref && <a className="px-button px-secondary" href={customerHref}>Personal dashboard</a>}
      <button className="px-button px-secondary" type="button" onClick={() => void signOut()}>Use another account</button>
    </div>
  </Journey>;
  return <div className="px-app">
    <PartnerHeader>
      {customerHref && <a href={customerHref}>Personal dashboard</a>}
      {partnerId && <a href={workspaceHref()}>Switch workspace</a>}
      <button type="button" onClick={() => void signOut()}>Sign out</button>
    </PartnerHeader>
    <main className="px-wrap px-portal">
      <DataState resource={identity} loading="Checking your authorised workspaces…">{() => {
        if (member) return <Institution key={member.partnerId} {...{ member, getAccessToken, tab, operations, proof, replaceTab, release }} />;
        return <><h1>Your workspaces</h1>
          {partnerId && <Feedback error={new Error("This workspace is unavailable to your account.")} />}
          {memberships?.length ? <div className="px-stack">
            {memberships.map(item => <div className="px-record" key={item.partnerId}><a className="px-button px-secondary" href={workspaceHref(item.partnerId)}><Brand identity={item} /> · {label(item.role)}</a></div>)}
          </div> : <Feedback>No authorised institutional workspaces are assigned to your account.</Feedback>}
        </>;
      }}</DataState>
    </main>
  </div>;
}

export default function PartnerPortal({ onAuthRedirect, ...props }) {
  const { user, getAccessToken, signOut } = useAuth();
  const [starting, setStarting] = useState(true);
  if (!user && starting) return <Auth onBack={() => { setStarting(false); window.location.assign("/partners"); }} onAuthRedirect={onAuthRedirect} />;
  if (!user) return <Journey title="Partner Sign In"><button className="px-button" type="button" onClick={() => setStarting(true)}>Sign in to ACG Funded</button></Journey>;
  return <SignedInPortal key={user.id} {...{ user, getAccessToken, signOut, ...props }} />;
}
