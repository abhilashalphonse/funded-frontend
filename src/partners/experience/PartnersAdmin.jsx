import { useCallback, useEffect, useRef, useState } from "react";
import AcquisitionFunnel from "./AcquisitionFunnel.jsx";
import { ArrowLeft, ArrowRight, Plus, RefreshCw } from "lucide-react";
import { Kpi } from "../../components/admin/AdminMetrics.jsx";
import { Applications, PartnerBadge, PartnerDrawer, ProvisionDrawer, Registry } from "./PartnersAdminOverview.jsx";
import { readRegistry, readReviewCount } from "./adminRegistry.js";
import "./partners-admin.css";
import PartnerMfa from "./Mfa.jsx";
import { PAYOUT_FREQUENCY_OPTIONS } from "../../utils/challengeRules.js";
import { ActionFeedback, Brand, CopyLink, DataState, Facts, Feedback, Field } from "./components.jsx";
import { useAction, useResource } from "./hooks.js";
import { dateTime, financialAmount, label, minorUnits, pathPart, records, roles } from "./model.js";
import { partnerRequest, readCollection } from "./transport.js";

const text = (form, key) => String(form.get(key) || "").trim();
const number = (form, key) => Number(form.get(key));
const iso = (form, key) => new Date(form.get(key)).toISOString();
const write = (api, path, body, method = "POST") => api(path, { method, body });

function Input({ name, label: title, type = "text", required = true, ...props }) {
  return <Field label={title}><input name={name} type={type} required={required} {...props} /></Field>;
}

function Select({ name, label: title, items, defaultValue = "" }) {
  return <Field label={title}><select name={name} defaultValue={defaultValue} required>
    <option value="">Choose an option</option>{items.map(item => <option key={item} value={item}>{label(item)}</option>)}
  </select></Field>;
}

function Submit({ title, children, submit, onChange, result, disclosure, confirmation }) {
  const action = useAction();
  const form = <form className="px-form" onSubmit={event => {
    event.preventDefault();
    if (confirmation && !window.confirm(confirmation)) return;
    const values = new FormData(event.currentTarget);
    void action.run(async () => {
      const response = await submit(values);
      onChange?.();
      return response;
    }, "Saved.");
  }}>
    <div className="px-grid2">{children}</div>
    <div><button className="px-button" disabled={action.busy}>{action.busy ? "Saving…" : title}</button></div>
    <ActionFeedback action={action} />
    {action.result && result?.(action.result)}
  </form>;
  return disclosure ? <details><summary>{disclosure}</summary>{form}</details> : form;
}

function Confirm({ children, submit, onChange, message }) {
  const action = useAction();
  return <div><button type="button" className="px-button px-secondary" disabled={action.busy} onClick={() => {
    if (!window.confirm(message)) return;
    void action.run(async () => { await submit(); onChange?.(); }, "Saved.");
  }}>{action.busy ? "Saving…" : children}</button><ActionFeedback action={action} /></div>;
}

function AdminList({ api, path, readPage, empty, render, children }) {
  const [page, setPage] = useState(1);
  const read = useCallback(signal => readPage
    ? readPage(page, signal)
    : api(path + (path.includes("?") ? "&" : "?") + "page=" + page, { signal }), [api, page, path, readPage]);
  const resource = useResource(path + ":" + page, read);
  return <DataState resource={resource}>{data => {
    const items = records(data);
    if (!items) return <Feedback>Records are currently unavailable.</Feedback>;
    return <div className="px-stack">
      {children?.(resource.reload)}
      {items.length ? items.map(item => render(item, resource.reload)) : <p className="partner-section-empty">{empty}</p>}
      {data.pagination?.totalPages > 1 && <div className="px-actions">
        <button type="button" className="px-button px-secondary" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button>
        <span>Page {page} of {data.pagination.totalPages}</span>
        <button type="button" className="px-button px-secondary" disabled={page >= data.pagination.totalPages} onClick={() => setPage(value => value + 1)}>Next</button>
      </div>}
    </div>;
  }}</DataState>;
}

const policies = {
  processingFeesCoveredByAcg: "ACG covers processing fees", attributionLifetime: "Lifetime attribution",
  repeatPurchaseEligible: "Repeat purchases qualify", onDemandWithdrawals: "On-demand withdrawals",
  adjustsRefundsAndChargebacks: "Adjust refunds and chargebacks", excludesSelfReferrals: "Exclude self-referrals",
  permitsDiscountStacking: "Permit discount stacking",
};

function Agreements({ api }) {
  const [withPolicy, setWithPolicy] = useState(false);
  return <AdminList api={api} path="/agreements" empty="No agreement versions have been prepared." render={(item, reload) => {
    const path = "/agreements/" + pathPart(item.agreementId);
    const policy = item.commercialTerms;
    const complete = policy?.commissionBasis && policy.settlementCurrencies?.length
      && Number.isInteger(policy.clearanceDays) && Number.isInteger(policy.minimumWithdrawalUsdMinor)
      && Object.keys(policies).every(key => typeof policy[key] === "boolean");
    return <article className="px-record" key={item.agreementId}><h3>{item.standardVersion
      ? "Standard Institutional Partnership Agreement · v" + item.standardVersion : "Agreement version " + item.version}</h3>
      <Facts facts={[["Published", item.publishedAt && dateTime(item.publishedAt)],
        ["Accepted", item.acceptance?.acceptedAt ? dateTime(item.acceptance.acceptedAt) : "Awaiting acceptance"]]} />
      <details><summary>Technical references</summary><Facts facts={[["Document", item.documentReference], ["SHA-256", item.documentSha256],
        ["Policy", label(item.policyStatus)], ["Approval evidence", item.approvalReference]]} /></details>
      {policy && <details><summary>Commercial terms</summary><Facts facts={[
        ["Basis", label(policy.commissionBasis)], ["Clearance days", policy.clearanceDays], ["Settlement currencies", policy.settlementCurrencies?.join(", ")],
        ["Minimum withdrawal", financialAmount({ amountMinor: policy.minimumWithdrawalUsdMinor, currency: "USD" })],
        ...Object.entries(policies).map(([field, title]) => [title, typeof policy[field] === "boolean" ? (policy[field] ? "Yes" : "No") : null]),
      ]} /></details>}
      {!item.publishedAt && <div className="px-stack">
        <Confirm submit={() => write(api, path + "/publish", {})} onChange={reload} message="Publish this agreement without recording commercial policy approval? Published versions cannot be edited.">Publish agreement</Confirm>
        {complete && <Submit title="Record approval and publish" confirmation="Publish the agreement and record its commercial approval?" submit={form => write(api, path + "/approve-policy", {
          approvalReference: text(form, "approvalReference"), effectiveAt: iso(form, "effectiveAt"), rounding: text(form, "rounding"),
        })} onChange={reload}>
          <Input name="approvalReference" label="Product-owner approval reference" maxLength={300} />
          <Input name="effectiveAt" label="Approved effective date and time" type="datetime-local" />
          <Select name="rounding" label="Approved rounding rule" items={["HALF_UP"]} />
        </Submit>}
      </div>}
    </article>;
  }}>
    {reload => <details><summary>Advanced agreement options</summary><p>Use the standard agreement for ordinary institutional onboarding.</p>
      <label className="px-check"><input type="checkbox" checked={withPolicy} onChange={event => setWithPolicy(event.target.checked)} />Prepare explicit commercial terms</label>
      <Submit title="Create agreement draft" onChange={reload} submit={form => write(api, "/agreements", {
        documentReference: text(form, "documentReference"), documentSha256: text(form, "documentSha256"),
        ...(withPolicy && { commercialTerms: {
          commissionBasis: form.get("commissionBasis"), clearanceDays: number(form, "clearanceDays"),
          minimumWithdrawalUsdMinor: number(form, "minimumWithdrawalUsdMinor"), settlementCurrencies: form.getAll("currencies"),
          ...Object.fromEntries(Object.keys(policies).map(key => [key, form.get(key) === "YES"])),
        } }),
      })}>
        <Input label="Agreement document URL" name="documentReference" type="url" pattern="https://.+" maxLength={300} />
        <Input label="Document SHA-256" name="documentSha256" pattern="[0-9a-f]{64}" maxLength={64} />
        {withPolicy && <>
          <Select name="commissionBasis" label="Approved commission basis" items={["NET_REVENUE_EXCLUDING_TAX"]} />
          <Input name="clearanceDays" label="Clearance days" type="number" min="0" max="365" />
          <Input name="minimumWithdrawalUsdMinor" label="Minimum withdrawal (USD cents)" type="number" min="0" max="9007199254740991" />
          <fieldset><legend>Approved settlement currencies</legend><div className="px-checkboxes">{["INR", "USDT"].map(currency => <label className="px-check" key={currency}><input name="currencies" type="checkbox" value={currency} />{currency}</label>)}</div></fieldset>
          {Object.entries(policies).map(([key, title]) => <Select key={key} name={key} label={title} items={["YES", "NO"]} />)}
        </>}
      </Submit>
    </details>}
  </AdminList>;
}

async function pngPayload(file) {
  if (!file?.size) return undefined;
  if (file.type !== "image/png" || file.size > 80 * 1024) throw new Error("Choose a PNG no larger than 80 KiB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw);
}

function Branding({ api }) {
  return <AdminList api={api} path="/branding" empty="No branding versions have been prepared." render={(item, reload) => <article className="px-record" key={item.brandingId}>
    <h3>{item.status === "APPROVED" ? <Brand identity={item} /> : item.displayName}</h3>
    <Facts facts={[["Version", item.version], ["Status", label(item.status)], ["PNG SHA-256", item.logoSha256]]} />
    {item.status === "DRAFT" && <Confirm submit={() => write(api, "/branding/" + pathPart(item.brandingId) + "/approve", {})} onChange={reload} message="Approve this immutable branding version?">Approve branding</Confirm>}
  </article>}>
    {reload => <details><summary>Prepare branding</summary><Submit title="Create branding draft" onChange={reload} submit={async form => write(api, "/branding", {
      displayName: text(form, "displayName"), logoPngBase64: await pngPayload(form.get("logo")),
    })}>
      <Input name="displayName" label="Brand display name" maxLength={120} />
      <Input name="logo" label="PNG logo (optional, 512 × 512 max)" type="file" accept="image/png" required={false} />
    </Submit></details>}
  </AdminList>;
}

function Memberships({ api }) {
  return <AdminList api={api} path="/memberships" empty="No memberships have been prepared." render={(item, reload) => <article className="px-record" key={item.membershipId}>
    <h3>{item.authUserId}</h3>
    <Facts facts={[["Role", label(item.role)], ["Status", label(item.status)], ["Activated", item.activatedAt && dateTime(item.activatedAt)]]} />
    {item.status !== "REVOKED" && <>
      <details><summary>Change membership role</summary><Submit title="Update role" onChange={reload} submit={form => write(api, "/memberships/" + pathPart(item.membershipId), { role: form.get("role") }, "PATCH")}>
        <Select name="role" label="Membership role" items={roles} defaultValue={item.role} />
      </Submit></details>
      <Confirm submit={() => write(api, "/memberships/" + pathPart(item.membershipId), { status: "REVOKED" }, "PATCH")} onChange={reload} message="Revoke this member’s institutional access?">Revoke membership</Confirm>
    </>}
  </article>}>
    {reload => <>
      <details><summary>Prepare a membership</summary><Submit title="Prepare membership" onChange={reload} submit={form => write(api, "/memberships", { authUserId: text(form, "authUserId"), role: form.get("role") })}>
        <Input name="authUserId" label="Verified ACG user ID" pattern="[0-9a-fA-F-]{36}" />
        <Select name="role" label="Institutional role" items={roles} />
      </Submit></details>
    </>}
  </AdminList>;
}

function CompleteSetupAction({ api, path = "", onChange, contact }) {
  const key = useRef(null);
  const action = useAction();
  return <div>
    <button className="partner-button partner-primary" type="button" disabled={action.busy} onClick={() => {
      if (!window.confirm("Complete setup and send the Owner invitation to " + contact + "? This uses the standard agreement and commercial policy. Earlier unused Owner links will be revoked.")) return;
      key.current ??= crypto.randomUUID();
      void action.run(async () => {
        const result = await api(path + "/owner-invitation", { method: "POST", body: {}, idempotencyKey: key.current });
        if (!result?.invitationId) throw new Error("The Owner invitation could not be confirmed.");
        key.current = null;
        onChange?.();
        return result;
      }, result => ({
        SENT: "Owner invitation sent.",
        CLOSED: "This Owner invitation is already closed.",
      }[result.delivery] ?? "Owner invitation queued."));
    }}>{action.busy ? "Preparing invitation…" : "Complete Setup & Send Invitation"}</button>
    <ActionFeedback action={action} />
  </div>;
}

function Invitations({ api, flags }) {
  const [openedAt] = useState(Date.now);
  return <AdminList api={api} path="/invitations" empty="No partner invitations have been issued." render={(item, reload) => {
    const status = item.revokedAt ? "REVOKED" : item.redeemedAt ? "ACTIVE"
      : Date.parse(item.expiresAt) <= openedAt ? "EXPIRED" : "PENDING";
    return <article className="px-record" key={item.invitationId}>
      <div className="partner-record-heading"><h3>Partner invitation</h3><PartnerBadge status={status} /></div>
      <Facts facts={[
        ["Invitation reference", item.invitationId], ["Role", label(item.role)], ["Delivery", item.mail?.status && label(item.mail.status)],
        ["Issued", item.createdAt && dateTime(item.createdAt)], ["Expires", dateTime(item.expiresAt)],
      ]} />
      {status === "PENDING" && <Confirm onChange={reload} message="Revoke this invitation? The recipient will no longer be able to activate it."
        submit={() => write(api, "/invitations/" + pathPart(item.invitationId), undefined, "DELETE")}>Revoke invitation</Confirm>}
    </article>;
  }}>
    {reload => (
      flags?.activation ? <details><summary>Advanced invitation options</summary><Submit title="Send partner invitation" onChange={reload} submit={form => write(api, "/invitations", {
        email: text(form, "email"), authUserId: text(form, "authUserId") || undefined, role: form.get("role"),
        expiresAt: iso(form, "expiresAt"), verificationReference: text(form, "verificationReference"),
      })} result={data => <Facts facts={[["Invitation ID", data.invitationId], ["Delivery", label(data.delivery)], ["Expires", dateTime(data.expiresAt)]]} />}>
        <Input name="email" label="Verified contact email" type="email" maxLength={254} />
        <Input name="authUserId" label="Verified ACG user ID (optional)" pattern="[0-9a-fA-F-]{36}" required={false} />
        <Select name="role" label="Role" items={roles} />
        <Input name="expiresAt" label="Invitation expiry (local time)" type="datetime-local" />
        <Input name="verificationReference" label="Preapproval evidence reference" maxLength={240} />
        </Submit></details> : <p className="partner-inline-note">New invitations are paused.</p>
    )}
  </AdminList>;
}
const rules = {
  phase1ProfitTarget: "Phase 1 target (%)", phase2ProfitTarget: "Phase 2 target (%)", dailyLoss: "Daily loss (%)",
  maxLoss: "Maximum loss (%)", minTradingDays: "Minimum trading days",
};

function DistributionTracking({ partnerId, read }) {
  const readPage = useCallback((page, signal) => read(partnerId, { page, signal }), [partnerId, read]);
  return <section className="px-panel"><h3>Student distribution and activation</h3>
    <AdminList readPage={readPage} path="/distribution" empty="No distribution records." render={item => <article key={item.invitationId} className="px-record">
      <Facts facts={[["Invitation", item.invitationId], ["Distribution", label(item.mode)], ["Status", label(item.status)],
        ["Delivery", item.delivery && label(item.delivery)], ["Activation", item.activatedAt && dateTime(item.activatedAt)],
        ["Progression", item.progression?.phase && label(item.progression.phase)]]} />
    </article>} />
  </section>;
}

function CommissionLedger({ partnerId, read }) {
  const readPage = useCallback((page, signal) => read(partnerId, { page, signal }), [partnerId, read]);
  return <section className="px-panel"><h3>Commission ledger</h3>
    <AdminList readPage={readPage} path="/commission-ledger" empty="No commission transactions." render={item => <article key={item.entryId} className="px-record">
      <Facts facts={[["Entry", item.entryId], ["Order", item.orderId], ["Amount", financialAmount(item)],
        ["Clearance", label(item.clearanceState ?? item.status)], ["Policy version", item.policyVersion],
        ["Posted", dateTime(item.createdAt)]]} />
    </article>} />
  </section>;
}

function Analytics({ partnerId, extras }) {
  const read = useCallback(signal => extras.readAnalytics(partnerId, { signal }), [extras, partnerId]);
  const readFunnel = useCallback(options => extras.readFunnel(partnerId, options), [extras, partnerId]);
  const resource = useResource(extras.readAnalytics ? partnerId : null, read);
  return <div className="px-stack">
    {extras.readFunnel && <AcquisitionFunnel read={readFunnel} />}
    {extras.readAnalytics && <DataState resource={resource}>{metrics => <Facts facts={[
    ["Student accounts activated", metrics.accountsActivated], ["Phase 1 completed", metrics.phase1Completed],
    ["Phase 2 completed", metrics.phase2Completed], ["Funded-stage accounts", metrics.fundedStageAccounts],
    ["Students receiving first payout", metrics.studentsReceivingFirstPayout], ["Approved certificates", metrics.approvedCertificatesAvailable],
    ]} />}</DataState>}
  </div>;
}

function challengeConfiguration(form) {
  return {
    step: "2step", accountSize: 5000,
    rules: Object.fromEntries(Object.keys(rules).map(key => [key, number(form, key)])),
    commercial: {
      profitSplit: number(form, "profitSplit"), payoutFrequency: form.get("payoutFrequency"),
      newsTrading: form.get("newsTrading") === "YES", weekendHolding: form.get("weekendHolding") === "YES",
    },
  };
}

function ChallengeConfigurationFields() {
  return <>
    {Object.entries(rules).map(([name, title]) => <Input name={name} label={title} key={name}
      type="number" min="0" step={name === "minTradingDays" ? 1 : "any"} />)}
    <Input name="profitSplit" label="Profit split (%)" type="number" min="0" max="100" />
    <Select name="payoutFrequency" label="Payout frequency" items={PAYOUT_FREQUENCY_OPTIONS} />
    <Select name="newsTrading" label="Allow news trading" items={["YES", "NO"]} />
    <Select name="weekendHolding" label="Allow weekend holding" items={["YES", "NO"]} />
  </>;
}

function offerName(offer) {
  const { phase1ProfitTarget, phase2ProfitTarget } = offer.offerSnapshot.rules;
  return "$5,000 2-Step · " + phase1ProfitTarget + "% / " + phase2ProfitTarget + "%";
}

function StudentOfferSettings({ api }) {
  return <section className="px-panel" aria-label="Approved student account configurations">
    <h3>Approved student account configurations</h3>
    <AdminList api={api} path="/student-offers" empty="No standard configuration has been approved." render={offer => <article className="px-record" key={offer.studentOfferId}>
      <h3>{offerName(offer)}</h3>
      <Facts facts={[["Product-owner approval", offer.approvalEvidence], ["Approved", dateTime(offer.approvedAt)], ["Delivery", "Verified-recipient email"]]} />
    </article>}>
      {reload => <details><summary>Record an approved $5,000 2-Step configuration</summary>
        <Submit title="Approve student configuration" onChange={reload}
          confirmation="Record these exact Challenge rules and verified-recipient email delivery as approved?"
          submit={form => write(api, "/student-offers", {
            challengeConfiguration: challengeConfiguration(form),
            approvalEvidence: text(form, "approvalEvidence"), authoriseRecipientBoundEmail: form.get("authoriseEmail") === "on",
          })}>
          <Input name="approvalEvidence" label="Product-owner approval record" maxLength={240} />
          <ChallengeConfigurationFields />
          <label className="px-check"><input type="checkbox" name="authoriseEmail" required />The approval permits invitations bound to each student’s verified email.</label>
        </Submit>
      </details>}
    </AdminList>
  </section>;
}

function ApprovedStudentAllocation({ api, buildApi, onChange }) {
  const read = useCallback(signal => readCollection(buildApi, "/student-offers", "studentOfferId", signal), [buildApi]);
  const resource = useResource("student-offers", read);
  const attempt = useRef(null);
  return <DataState resource={resource}>{data => {
    const offers = records(data) ?? [];
    if (!offers.length) return <p className="partner-inline-note">Record the approved student configuration in Advanced settings to use standard allocations.</p>;
    return <section className="px-panel">
      <h3>Allocate student accounts</h3>
      <Submit title="Create allocation" onChange={onChange} submit={async form => {
        const body = { studentOfferId: form.get("studentOfferId"), quantity: number(form, "quantity"), expiresAt: iso(form, "expiresAt") };
        const signature = JSON.stringify(body);
        if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
        const allocation = await api("/student-allocations", { method: "POST", body, idempotencyKey: attempt.current.key });
        if (!allocation?.allocationId) throw new Error("The allocation could not be confirmed.");
        attempt.current = null;
        return allocation;
      }}>
        <Field label="Approved account configuration"><select name="studentOfferId" defaultValue={offers.length === 1 ? offers[0].studentOfferId : ""} required>
          <option value="">Choose the approved configuration</option>
          {offers.map(offer => <option value={offer.studentOfferId} key={offer.studentOfferId}>{offerName(offer)}</option>)}
        </select></Field>
        <Input name="quantity" label="Number of accounts" type="number" min="1" max="100000" />
        <Input name="expiresAt" label="Claim expiry (local time)" type="datetime-local" />
      </Submit>
    </section>;
  }}</DataState>;
}

function Students({ api, buildApi, extras, partnerId }) {
  const [roster, setRoster] = useState(false);
  return <>
    <p className="partner-inline-note">Each verified student can claim one complimentary Challenge across all participating institutions.</p>
    <AdminList api={api} path="/student-allocations" empty="No student allocations have been created." render={(item, reload) => <article className="px-record" key={item.allocationId}>
      <h3>{item.offerSnapshot?.accountSize === 5000 ? "$5,000 2-Step Challenge" : "Student allocation"}</h3>
      <Facts facts={[
        ["Status", label(item.status)], ["Quantity", item.quantity], ["Available", item.available], ["Invitations", item.invitations],
        ["Activations", item.activations], ["Claim expiry", dateTime(item.expiresAt)],
      ]} />
      <details><summary>Update allocation</summary><Submit title="Save allocation change" onChange={reload} submit={form => {
        const expiresAt = form.get("expiresAt");
        const quantity = form.get("quantity");
        const status = form.get("status");
        const body = { ...(expiresAt && { expiresAt: iso(form, "expiresAt") }), ...(quantity && { quantity: Number(quantity) }), ...(status && { status }) };
        if (!Object.keys(body).length) throw new Error("Enter an allocation change.");
        return write(api, "/student-allocations/" + pathPart(item.allocationId), body, "PATCH");
      }}>
        <Input name="expiresAt" label="New expiry (local time)" type="datetime-local" required={false} />
        <Input name="quantity" label="New quantity" type="number" min="1" max="100000" required={false} />
        <Field label="New status"><select name="status"><option value="">Keep current status</option>{["ACTIVE", "SUSPENDED", "CLOSED"].map(value => <option key={value} value={value}>{label(value)}</option>)}</select></Field>
      </Submit></details>
      <details><summary>Allocation record</summary><Facts facts={[
        ["Allocation ID", item.allocationId], ["Offer revision", item.offerRevision], ["Approval reference", item.approvalReference],
      ]} /></details>
    </article>}>
      {reload => <>
        <ApprovedStudentAllocation {...{ api, buildApi }} onChange={reload} />
        <details><summary>Advanced custom allocation</summary>
        <p>Use this for separately approved institution-specific rules or an approved student roster.</p>
        <label className="px-check"><input type="checkbox" checked={roster} onChange={event => setRoster(event.target.checked)} />Use an approved email roster</label>
        <Submit title="Create student allocation" onChange={reload} submit={form => write(api, "/student-allocations", {
          challengeConfiguration: challengeConfiguration(form),
          approvalEvidence: text(form, "approvalEvidence"),
          quantity: number(form, "quantity"), startsAt: iso(form, "startsAt"), expiresAt: iso(form, "expiresAt"),
          eligibility: { mode: roster ? "APPROVED_EMAILS" : "RECIPIENT_BOUND", ...(roster && { approvedEmails: text(form, "approvedEmails").split(/\s+/) }) },
          distribution: form.getAll("distribution"),
        })}>
          <Input name="approvalEvidence" label="Product-owner approval record" maxLength={240} />
          <Input name="quantity" label="Quantity" type="number" min="1" max="100000" />
          <Input name="startsAt" label="Start (local time)" type="datetime-local" />
          <Input name="expiresAt" label="Expiry (local time)" type="datetime-local" />
          {roster && <Field label="Approved email roster"><textarea name="approvedEmails" rows={3} required /></Field>}
          <fieldset><legend>Approved distribution</legend><label className="px-check"><input type="checkbox" name="distribution" value="EMAIL" />Email</label>
            {roster && <label className="px-check"><input type="checkbox" name="distribution" value="LINK" />Single-use links</label>}</fieldset>
          <ChallengeConfigurationFields />
        </Submit>
      </details></>}
    </AdminList>
    {extras?.readDistribution && <DistributionTracking partnerId={partnerId} read={extras.readDistribution} />}
  </>;
}

function Campaigns({ api, flags, partner }) {
  const canManage = flags?.promotions === true;
  const canCreate = canManage && partner?.status === "ACTIVE";
  return <>
    {!canManage && <p className="partner-inline-note">Promotions are paused. Previously recorded campaigns remain available for review.</p>}
    {canManage && !canCreate && <p className="partner-inline-note">Activate this institution before creating a campaign.</p>}
    <AdminList api={api} path="/campaigns" empty="No campaigns have been created." render={(item, reload) => {
    const path = "/campaigns/" + pathPart(item.campaignId);
    const products = item.eligibleProducts?.map(product => product.productCode === "1step" ? "1-Step" : "2-Step");
    const title = products?.length ? [...new Set(products)].join(" and ") + " Challenge offer" : "Challenge campaign";
    return <article className="px-record" key={item.campaignId}>
      <div className="partner-record-heading"><h3>{title}</h3><PartnerBadge status={item.state} /></div>
      <Facts facts={[["Discount", item.discountBps / 100 + "%"], ["Available", item.remaining], ["Capacity", item.quantity], ["Expires", dateTime(item.endsAt)],
        ["Distribution", label(item.distributionMode)], ["Exclusive order attribution", item.exclusiveAttribution ? "Yes" : "No"], ["Reference", item.campaignId]]} />
      {canManage && flags?.commerce && <CopyLink value={item.distributionPath} label="Approved campaign link" />}
      {canManage && item.state !== "CANCELLED" && <details><summary>Manage campaign capacity and availability</summary><Submit title="Save campaign change" onChange={reload} submit={form => {
        const action = form.get("action");
        if (action === "EXTEND" && !form.get("endsAt")) throw new Error("Enter the new expiry.");
        if (action === "INCREASE_CAPACITY" && !form.get("quantity")) throw new Error("Enter the new capacity.");
        return write(api, path, { action, ...(action === "EXTEND" && { endsAt: iso(form, "endsAt") }), ...(action === "INCREASE_CAPACITY" && { quantity: number(form, "quantity") }) }, "PATCH");
      }}>
        <Select name="action" label="Change" items={["SUSPEND", "RESUME", "EXTEND", "INCREASE_CAPACITY"]} />
        <Input name="endsAt" label="New expiry when extending (local time)" type="datetime-local" required={false} />
        <Input name="quantity" label="New total when increasing capacity" type="number" min={item.quantity + 1} max="1000000" required={false} />
      </Submit><Confirm submit={() => write(api, path, { action: "CANCEL" }, "PATCH")} onChange={reload} message="Cancel this campaign permanently?">Cancel campaign</Confirm></details>}
      {canManage && item.distributionMode === "VOUCHER" && ["ACTIVE", "SCHEDULED"].includes(item.state) && <details><summary>Issue vouchers</summary><Submit title="Issue vouchers" submit={form => write(api, path + "/vouchers", {
        count: number(form, "count"), usageLimit: number(form, "usageLimit"),
      })} result={data => records(data)?.map(voucher => <CopyLink key={voucher.voucherId} value={voucher.distributionPath} label={"Voucher " + voucher.voucherId} />)}>
        <Input name="count" label="Number of vouchers" type="number" min="1" max="100" />
        <Input name="usageLimit" label="Usage limit per voucher" type="number" min="1" max={Math.min(item.quantity, 1000)} />
      </Submit></details>}
    </article>;
  }}>
    {reload => canCreate && <details><summary>New Challenge campaign</summary><Submit title="Create campaign" onChange={reload} submit={form => {
      const eligibleProducts = [];
      for (const productCode of ["1step", "2step"]) {
        const sizes = text(form, productCode);
        if (!sizes) continue;
        const accountSizes = sizes.split(/[\s,]+/).map(Number);
        if (accountSizes.some(size => !Number.isSafeInteger(size) || size <= 0)) throw new Error("Enter eligible account sizes in USD as whole numbers, separated by commas.");
        eligibleProducts.push({ productType: "CHALLENGE", productCode, accountSizes });
      }
      if (!eligibleProducts.length) throw new Error("Enter sizes for at least one Challenge product.");
      const discountBps = Number(minorUnits(text(form, "discountPercent")));
      if (discountBps < 1 || discountBps > 9999) throw new Error("Enter a discount from 0.01% to 99.99%.");
      return write(api, "/campaigns", { discountBps, eligibleProducts, audience: form.get("audience"),
        exclusiveAttribution: form.get("exclusiveAttribution") === "on",
        quantity: number(form, "quantity"), perCustomerLimit: number(form, "perCustomerLimit"),
        startsAt: iso(form, "startsAt"), endsAt: iso(form, "endsAt"), distributionMode: form.get("distributionMode"),
      });
    }}>
      <Input name="1step" label="1-Step account sizes in USD" placeholder="5000, 10000" required={false} />
      <Input name="2step" label="2-Step account sizes in USD" placeholder="5000, 10000" required={false} />
      <Input name="discountPercent" label="Approved discount (%)" type="number" min="0.01" max="99.99" step="0.01" />
      <Select name="audience" label="Audience" items={["VERIFIED_CUSTOMERS", "NEW_CUSTOMERS", "INSTITUTION_STUDENTS"]} />
      <Input name="quantity" label="Redemption capacity" type="number" min="1" max="1000000" />
      <Input name="perCustomerLimit" label="Per-customer limit" type="number" min="1" />
      <Input name="startsAt" label="Starts (local time)" type="datetime-local" />
      <Input name="endsAt" label="Ends (local time)" type="datetime-local" />
      <Select name="distributionMode" label="Distribution" items={["SHARED_LINK", "VOUCHER"]} />
      <label className="px-check"><input name="exclusiveAttribution" type="checkbox" />Give this eligible offer commission priority for its order</label>
    </Submit></details>}
  </AdminList></>;
}

function SettlementQueue({ api, flags }) {
  return <section aria-label="Settlement queue">
    <h3>Partner settlements</h3>
    <AdminList api={api} path="/settlements" empty="No settlements have been requested." render={(item, reload) => {
      const path = "/settlements/" + pathPart(item.settlementId);
      const servicing = ["APPROVED", "RECONCILIATION"].includes(item.state);
      const status = item.state === "RECONCILIATION" ? "PROCESSING" : item.state;
      return <article key={item.settlementId} className="px-record">
        <div className="partner-record-heading"><h4>{financialAmount(item)}</h4><PartnerBadge status={status} /></div>
        <Facts facts={[["Settlement", item.settlementId], ["Requested", dateTime(item.createdAt)],
          ["Paid", item.paidAt && dateTime(item.paidAt)], ["Reconciliation reference", item.reconciliationReference]]} />
        {flags?.settlements && item.state === "REQUESTED" && <Submit title="Approve settlement" disclosure="Approve settlement"
          confirmation="Record approval for this settlement?" onChange={reload}
          submit={form => write(api, path + "/approve", { decisionReference: text(form, "reference") })}>
          <Input name="reference" label="Independent approval evidence" maxLength={200} />
        </Submit>}
        {flags?.settlements && item.state === "APPROVED" && <Confirm onChange={reload}
          message="Mark this approved settlement as processing? This records the status for monitoring."
          submit={() => write(api, path + "/service", { action: "PROCESS" })}>Start processing</Confirm>}
        {servicing && <>
          {item.conversion?.currency === "INR" && <Confirm onChange={reload}
            message="Check the provider’s final receipt against this settlement?"
            submit={() => write(api, path + "/service", { action: "VERIFY_PAID", evidenceReference: item.settlementId })}>
            Verify with payment provider
          </Confirm>}
          <Submit title="Verify & mark paid" disclosure={item.conversion?.currency === "USDT" ? "Verify TRC20 transfer" : "Use independent Finance evidence"}
            confirmation="Verify the transfer against this settlement?" onChange={reload}
            submit={form => write(api, path + "/service", { action: "VERIFY_PAID", evidenceReference: text(form, "reference") })}>
            <Input name="reference" label={item.conversion?.currency === "USDT" ? "Confirmed TRC20 transaction ID" : "Verified Finance evidence reference"} maxLength={200} />
          </Submit>
        </>}
        {(item.state === "REQUESTED" || servicing) && <Submit title="Record exception" disclosure="Reconciliation and exceptions"
          confirmation="Record this settlement exception?" onChange={reload} submit={form => write(api, path + "/service", {
            action: text(form, "action"), evidenceReference: text(form, "reference"),
          })}>
          <Select name="action" label="Action" items={item.state === "REQUESTED" ? ["RELEASE"] : ["RECONCILE", "VERIFY_FAILED"]} />
          <Input name="reference" label="Verified evidence or decision reference" maxLength={200} />
        </Submit>}
      </article>;
    }} />
  </section>;
}

function Earnings({ partnerId, extras }) {
  return <CommissionLedger partnerId={partnerId} read={extras.readCommissionLedger} />;
}

function Commerce({ api, flags }) {
  const [destinationMethod, setDestinationMethod] = useState("USDT");
  return <>
    <SettlementQueue api={api} flags={flags} />
    <details className="px-record"><summary>Advanced settlement settings</summary>
    <h3>Verified settlement destinations</h3>
    <AdminList api={api} path="/finance/destinations" empty="No verified destinations." render={(item, reload) => <article key={item.railReference} className="px-record">
      <Facts facts={[["Destination", item.label], ["Currency", item.currency], ["Verification", item.verificationRef],
        ["Reference", item.railReference], ["Revoked", item.revokedAt && dateTime(item.revokedAt)]]} />
      {!item.revokedAt && <Submit title="Revoke destination" disclosure="Revoke destination" confirmation="Revoke this settlement destination?" onChange={reload} submit={form =>
        write(api, "/finance/destinations/" + pathPart(item.railReference) + "/revoke", { evidenceReference: text(form, "reference") })}>
        <Input name="reference" label="Revocation evidence" maxLength={200} />
      </Submit>}
    </article>}>{reload => <details><summary>Register verified destination</summary>
      <Submit title="Record verified destination" onChange={reload} submit={form => write(api, "/finance/destinations", {
        method: destinationMethod, destination: destinationMethod === "USDT"
          ? { walletAddress: text(form, "address"), network: "TRC20" }
          : { beneficiaryName: text(form, "beneficiaryName"), ...(destinationMethod === "UPI"
            ? { upiId: text(form, "upiId") }
            : { accountNumber: text(form, "accountNumber"), ifsc: text(form, "ifsc"), bankName: text(form, "bankName") }) },
        verificationReference: text(form, "reference"),
      })}>
        <Field label="Settlement method"><select value={destinationMethod} onChange={event => setDestinationMethod(event.target.value)}>
          <option value="USDT">USDT (TRC20)</option><option value="BANK">Bank transfer (INR)</option><option value="UPI">UPI (INR)</option>
        </select></Field>
        {destinationMethod === "USDT" ? <Input name="address" label="Verified wallet address" maxLength={34} /> : <>
          <Input name="beneficiaryName" label="Verified beneficiary name" maxLength={100} />
          {destinationMethod === "UPI" ? <Input name="upiId" label="Verified UPI ID" maxLength={193} /> : <>
            <Input name="accountNumber" label="Verified bank account number" inputMode="numeric" maxLength={20} />
            <Input name="ifsc" label="Verified IFSC" maxLength={11} />
            <Input name="bankName" label="Bank name" maxLength={100} required={false} />
          </>}
        </>}
        <Input name="reference" label="Finance verification reference" maxLength={200} />
      </Submit></details>}</AdminList>
    <h3>Treasury conversion evidence</h3>
    <AdminList api={api} path="/finance/treasury-quotes" empty="No treasury quotes." render={(item, reload) => <article key={item.quoteId} className="px-record">
      <Facts facts={[["Reference", item.reference], ["State", label(item.status)], ["Expires", dateTime(item.expiresAt)]]} />
      {item.status === "REVIEW" && <Submit title="Approve treasury quote" disclosure="Approve quote" confirmation="Record independent approval for this treasury quote?" onChange={reload} submit={form =>
        write(api, "/finance/treasury-quotes/" + pathPart(item.quoteId) + "/approve", { approvalReference: text(form, "reference") })}>
        <Input name="reference" label="Independent quote approval reference" maxLength={200} />
      </Submit>}
    </article>}>{reload => <details><summary>Record a treasury rate</summary><Submit title="Record quote for review" onChange={reload}
      submit={form => write(api, "/finance/treasury-quotes", {
        railReference: text(form, "rail"), reference: text(form, "reference"), unitsNumerator: text(form, "numerator"),
        unitsDenominator: text(form, "denominator"), expiresAt: iso(form, "expiresAt"),
      })}>
      <Input name="rail" label="Verified destination reference" />
      <Input name="reference" label="Treasury rate evidence reference" maxLength={200} />
      <Input name="numerator" label="USDT atomic-unit numerator" inputMode="numeric" pattern="[1-9][0-9]{0,14}" />
      <Input name="denominator" label="USD minor-unit denominator" inputMode="numeric" pattern="[1-9][0-9]{0,14}" />
      <Input name="expiresAt" label="Quote expiry" type="datetime-local" />
    </Submit></details>}</AdminList>
    <h3>Attribution reconciliation</h3>
    <AdminList api={api} path="/commerce-reconciliation" empty="No orders require attribution reconciliation." render={(item, reload) => <article key={item._id} className="px-record">
      <Facts facts={[["Payment", item.paymentId], ["Product", label(item.productType)], ["Commission state", label(item.commissionStatus)],
        ["Reconciliation", item.reconciliation], ["Eligibility", item.eligibility], ["Paid", item.paidAt && dateTime(item.paidAt)]]} />
      {item.reconciliation && <Submit title="Retry capacity reconciliation" onChange={reload} submit={form =>
        write(api, "/payments/" + pathPart(item.paymentId) + "/reconcile", { decisionReference: text(form, "reference") })}>
        <Input name="reference" label="Reconciliation decision reference" maxLength={200} />
      </Submit>}
      {item.paymentId && <Submit title="Apply verified reversal" disclosure="Apply verified reversal" confirmation="Apply this verified reversal to the existing order?" onChange={reload} submit={form =>
        write(api, "/payments/" + pathPart(item.paymentId) + "/reversals", { evidenceReference: text(form, "reference") })}>
        <Input name="reference" label="Verified refund or chargeback reference" maxLength={200} />
      </Submit>}
    </article>} />
    </details>
  </>;
}


function InstitutionOverview({ partner, onSection, flags }) {
  const onboarding = [
    ["Agreements", partner.agreementVersion ? "Published version " + partner.agreementVersion : "Attached during setup", "agreement"],
    ["Branding", partner.brandingVersion ? "Approved version " + partner.brandingVersion : "Optional during activation", "brand"],
    ["Memberships", "Manage access for verified ACG identities", "members"],
    ["Invitations", flags?.activation ? "Invite a verified institutional contact" : "New invitations paused", "invitations"],
  ];
  return <div className="partner-onboarding">
    <section className="partner-detail-card">
      <h3>Institution profile</h3>
      <Facts facts={[
        ["Legal name", partner.legalName], ["Public slug", partner.slug], ["Primary contact", partner.primaryContact?.name],
        ["Work email", partner.primaryContact?.email], ["Created", partner.createdAt && dateTime(partner.createdAt)],
        ["Activated", partner.activatedAt && dateTime(partner.activatedAt)],
      ]} />
    </section>
    <section className="partner-detail-card">
      <h3>Onboarding</h3>
      <div className="partner-onboarding-links">
        {onboarding.map(([name, description, id]) => <button type="button" key={id} onClick={() => onSection(id)}>
          <span><strong>{name}</strong><small>{description}</small></span><ArrowRight size={14} aria-hidden="true" />
        </button>)}
      </div>
    </section>
  </div>;
}

const institutionTabs = [
  ["overview", "Overview"], ["students", "Students"], ["marketing", "Marketing"],
  ["finance", "Finance"], ["analytics", "Analytics"],
];
const overviewSections = [
  ["agreement", "Agreements", Agreements], ["brand", "Branding", Branding],
  ["members", "Memberships", Memberships], ["invitations", "Invitations", Invitations],
];

function Institution({ partnerId, initialSection, invitationNotice, buildApi, flags, proof, extras, onBack, onChanged }) {
  const [section, setSection] = useState(initialSection ?? "overview");
  const [invitationRevision, setInvitationRevision] = useState(0);
  const heading = useRef(null);
  const api = useCallback((path, options) => buildApi("/" + pathPart(partnerId) + (path === "/" ? "" : path), options), [buildApi, partnerId]);
  const read = useCallback(signal => api("/", { signal }), [api]);
  const resource = useResource(partnerId, read);
  const loadedPartnerId = resource.data?.partnerId;
  useEffect(() => { if (loadedPartnerId) heading.current?.focus(); }, [loadedPartnerId]);
  const financeSections = [
    ["finance", "Settlements", Commerce],
    ...(extras?.readCommissionLedger ? [["earnings", "Commission ledger", Earnings]] : []),
    ...(proof?.AdminCertificateOversight ? [["certificates", "Payout proof", proof.AdminCertificateOversight]] : []),
  ];
  const modules = [
    ["overview", "Overview", InstitutionOverview], ...overviewSections,
    ["students", "Students", flags?.students && Students], ["marketing", "Marketing", Campaigns],
    ...financeSections, ["analytics", "Analytics", (extras?.readAnalytics || extras?.readFunnel) && Analytics],
  ];
  const [panel, panelTitle, Panel] = modules.find(([id]) => id === section) ?? modules[0];
  const activeTab = overviewSections.some(([id]) => id === panel) ? "overview"
    : financeSections.some(([id]) => id === panel) ? "finance" : panel;
  const unavailable = [!flags?.commerce && "Commission processing is paused.", !flags?.settlements && "New settlements are paused."].filter(Boolean);
  const changed = () => { resource.reload(); onChanged(); };

  return <div className="partner-institution">
    <button className="partner-back" type="button" onClick={onBack}><ArrowLeft size={15} /> Partner registry</button>
    <DataState resource={resource} loading="Loading the institution…">{partner => <>
      <header className="partner-institution-header">
        <div>
          <div className="partner-heading-line"><h2 tabIndex={-1} ref={heading}>{partner.displayName}</h2><PartnerBadge status={partner.status} /></div>
          <p>Institutional partner <span aria-hidden="true">·</span> {partner.slug}</p>
        </div>
        {partner.status === "PENDING" && flags?.activation && <CompleteSetupAction api={api} contact={partner.primaryContact.email}
          onChange={() => { changed(); setInvitationRevision(value => value + 1); }} />}
        {partner.activatedAt && ["ACTIVE", "SUSPENDED"].includes(partner.status) && <Confirm
          submit={() => write(api, "/", { status: partner.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" }, "PATCH")}
          onChange={changed}
          message={partner.status === "ACTIVE" ? "Suspend new operations for this institution?" : "Restore institutional access?"}>
          {partner.status === "ACTIVE" ? "Suspend institution" : "Restore institution"}
        </Confirm>}
      </header>
      {invitationNotice && <Feedback>{invitationNotice}</Feedback>}
      <nav className="partner-tabbar partner-section-tabs" aria-label="Institutional administration">{institutionTabs.map(([id, name]) =>
        <button key={id} type="button" aria-current={activeTab === id ? "page" : undefined} onClick={() => setSection(id)}>{name}</button>)}</nav>
      <section className="partner-detail-content" aria-label={panelTitle}>
        {activeTab === "overview" && panel !== "overview" && <h3 className="partner-section-heading">{panelTitle}</h3>}
        {activeTab === "finance" && <>
          {unavailable.length > 0 && <p className="partner-inline-note">
            {unavailable.join(" ")} Authorised servicing stays available for existing records.
          </p>}
          {financeSections.length > 1 && <nav className="partner-subnav" aria-label="Finance sections">{financeSections.map(([id, name]) =>
            <button type="button" className="partner-button" key={id} aria-current={panel === id ? "page" : undefined}
              onClick={() => setSection(id)}>{name}</button>)}</nav>}
        </>}
        {Panel ? <Panel key={panel === "invitations" ? invitationRevision : panel}
          {...{ api, buildApi, flags, partnerId, extras, partner, onSection: setSection }} />
          : <p className="partner-inline-note">{
            { students: "Student allocation operations are paused.",
              analytics: "Institutional analytics are unavailable." }[panel]
          }</p>}
      </section>
    </>}</DataState>
  </div>;
}

const displayCount = value => Number.isSafeInteger(value) ? value.toLocaleString() : "—";

function StandardAgreementSettings({ api }) {
  const load = useCallback(signal => api("/standard-agreement", { signal }), [api]);
  const resource = useResource("standard-agreement", load);
  return <section className="px-panel" aria-label="Standard Institutional Partnership Agreement">
    <h3>Standard Institutional Partnership Agreement</h3>
    <DataState resource={resource}>{agreement => <>
      {agreement ? <><Facts facts={[["Current version", agreement.version], ["Published", dateTime(agreement.publishedAt)],
        ["Product-owner approval", agreement.approvalEvidence]]} />
        <details><summary>Read published agreement</summary><pre className="px-document" tabIndex={0}>{agreement.documentText}</pre></details></>
        : <p>A product-owner-approved agreement must be published before new institutions can be invited.</p>}
      <Submit key={agreement?.templateId ?? "first"} title="Publish standard agreement" disclosure={agreement ? "Publish a new version" : undefined}
        confirmation="Publish this exact text as the standard agreement for new institutional activations?" onChange={resource.reload}
        submit={form => write(api, "/standard-agreement", {
          documentText: text(form, "documentText"), approvalEvidence: text(form, "approvalEvidence"),
        })}>
        <Field label="Approved agreement text"><textarea name="documentText" required minLength={50} maxLength={24000} rows={12} defaultValue={agreement?.documentText} /></Field>
        <Input name="approvalEvidence" label="Product-owner approval record" minLength={6} maxLength={240} />
      </Submit>
    </>}</DataState>
  </section>;
}

function RegistryActions({ partner, flags, api, open, close, reload, hasEarnings }) {
  const path = "/" + pathPart(partner.partnerId);
  const actions = [
    ["invitations", "Manage invitations"], ["brand", "Manage branding"],
    ...(flags?.students ? [["students", "Allocate student benefits"]] : []),
    ["marketing", "Manage promotions"],
    ...(hasEarnings ? [["earnings", "View earnings"]] : []),
    ["finance", "Process settlements"],
  ];
  return <PartnerDrawer title={partner.displayName} subtitle="Institutional workspace" close={close}>
    <div className="px-stack">
      {flags?.activation && partner.status === "PENDING" && <CompleteSetupAction api={api} path={path}
        onChange={reload} contact={partner.primaryContact.email} />}
      <div className="partner-onboarding-links">
        {actions.map(([section, title]) => <button key={section} type="button" onClick={() => open(section)}>{title}<ArrowRight size={14} /></button>)}
      </div>
      {partner.status === "ACTIVE" && partner.activatedAt && <Confirm
        message="Suspend new operations for this institution?" submit={() => write(api, path, { status: "SUSPENDED" }, "PATCH")}
        onChange={() => { reload(); close(); }}>Suspend partner</Confirm>}
    </div>
  </PartnerDrawer>;
}

function Workspace({ api, flags, proof, extras }) {
  const [view, setView] = useState("registry");
  const [selection, setSelection] = useState(null);
  const [provision, setProvision] = useState(null);
  const [actions, setActions] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const registryRead = useCallback(signal => readRegistry(api, signal), [api]);
  const reviewRead = useCallback(signal => readReviewCount(api, signal), [api]);
  const registry = useResource("partner-registry", registryRead);
  const reviews = useResource("partner-review-count", reviewRead);
  const refreshOverview = () => { registry.reload(); reviews.reload(); setRefresh(value => value + 1); };
  const registryHeading = useRef(null);
  const pending = registry.data?.filter(item => item.status === "PENDING").length;
  const active = registry.data?.filter(item => item.status === "ACTIVE").length;
  return <>
    <div hidden={Boolean(selection)}>
      <header className="partner-workspace-header">
        <div><h2 ref={registryHeading} tabIndex={-1}>Partnership management</h2><p>Manage partner records, applications and institutional onboarding.</p></div>
        <div className="partner-header-actions">
          <button type="button" className="partner-button partner-icon" aria-label="Refresh partnership data" onClick={refreshOverview}><RefreshCw size={16} /></button>
          <button type="button" className="partner-button partner-primary" disabled={!flags?.activation} onClick={() => setProvision({})}><Plus size={16} /> New Partner</button>
        </div>
      </header>
      <div className="partner-kpis" aria-label="Partnership overview">
        <Kpi label="Total partners" value={displayCount(registry.data?.length)} />
        <Kpi label="Active partners" value={displayCount(active)} />
        <Kpi label="Onboarding" value={displayCount(pending)} />
        <Kpi label="Awaiting review" value={displayCount(reviews.data)} />
      </div>
      {reviews.error && <Feedback error={reviews.error} onRetry={reviews.reload}>Application totals couldn’t load.</Feedback>}
      <nav className="partner-tabbar" aria-label="Partnership management sections">
        <button type="button" aria-current={view === "registry" ? "page" : undefined} onClick={() => setView("registry")}>Partner registry</button>
        <button type="button" aria-current={view === "applications" ? "page" : undefined} onClick={() => setView("applications")}>Applications
          {Number.isSafeInteger(reviews.data) && reviews.data > 0 && <span className="partner-tab-count">{reviews.data.toLocaleString()}</span>}
        </button>
        <button type="button" aria-current={view === "advanced" ? "page" : undefined} onClick={() => setView("advanced")}>Advanced settings</button>
      </nav>
      <div hidden={view !== "registry"}><Registry resource={registry} onOpen={row => setSelection({ partnerId: row.partnerId })} onActions={setActions} /></div>
      {view === "applications" && <Applications key={refresh} api={api} refreshMetrics={reviews.reload}
        onProvision={flags?.activation ? application => setProvision({ application }) : undefined} />}
      {view === "advanced" && <><StandardAgreementSettings api={api} /><StudentOfferSettings api={api} /></>}
    </div>
    {selection && <Institution key={selection.partnerId} {...selection} buildApi={api} flags={flags} proof={proof} extras={extras}
      onChanged={registry.reload} onBack={() => {
        setSelection(null);
        setView("registry");
        requestAnimationFrame(() => registryHeading.current?.focus());
      }} />}
    {actions && <RegistryActions partner={actions} flags={flags} api={api} close={() => setActions(null)} reload={registry.reload} hasEarnings={Boolean(extras?.readCommissionLedger)}
      open={initialSection => { setSelection({ partnerId: actions.partnerId, initialSection }); setActions(null); }} />}
    {provision && <ProvisionDrawer api={api} application={provision.application} close={() => setProvision(null)} onCreated={(partner, email) => {
      setProvision(null);
      refreshOverview();
      setView("registry");
      setSelection({ partnerId: partner.partnerId, invitationNotice: "Owner invitation queued for " + email + "." });
    }} />}
  </>;
}

export default function PartnersAdmin({ getAccessToken, flags, proof, extras }) {
  const api = useCallback((path, options) => partnerRequest(path, { ...options, getAccessToken, scope: "admin" }), [getAccessToken]);
  const check = useCallback(signal => api("/?pageSize=1", { signal }), [api]);
  const permission = useResource("partner-super-admin", check);
  return <section className="px-admin partner-admin">
    {permission.error?.code === "MFA_REQUIRED" ? <PartnerMfa onVerified={permission.reload} />
      : <DataState resource={permission}>{() => <Workspace {...{ api, flags, proof, extras }} />}</DataState>}
  </section>;
}
