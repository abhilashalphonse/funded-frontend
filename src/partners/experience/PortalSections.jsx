import { useCallback, useId, useRef, useState } from "react";
import { ArrowDownToLine, Copy, Link2, Mail } from "lucide-react";
import { PortalPanel, PortalNotice, PortalSelect, PortalStatus, PortalTable } from "./PortalUI.jsx";
import AcquisitionFunnel from "./AcquisitionFunnel.jsx";
import { ActionFeedback, CopyLink, DataState, Facts, Feedback, Field } from "./components.jsx";
import { saveDownload, useAction, useResource } from "./hooks.js";
import { dateTime, financialAmount, label, minorUnits, moneyMinor, parseRoster, pathPart, records, safeLink } from "./model.js";
import { readCollection } from "./transport.js";

function PageControls({ data, page, setPage }) {
  if (!(data?.pagination?.totalPages > 1)) return null;
  return <nav className="ip-page-controls" aria-label="Pagination">
    <button className="px-button px-secondary" disabled={page <= 1} type="button" onClick={() => setPage(page - 1)}>Previous</button>
    <span>Page {page} of {data.pagination.totalPages}</span>
    <button className="px-button px-secondary" disabled={page >= data.pagination.totalPages} type="button" onClick={() => setPage(page + 1)}>Next</button>
  </nav>;
}

function useOperationKey() {
  const attempt = useRef(null);
  return {
    keyFor(data) {
      const signature = JSON.stringify(data);
      if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
      return attempt.current.key;
    },
    complete() { attempt.current = null; },
  };
}

function allocationName(item) {
  if (item.accountConfiguration?.step === "2step" && item.accountConfiguration.accountSize === 5000) return "$5,000 2-Step Challenge";
  return item.productName || "Allocation " + item.allocationId.slice(-8).toUpperCase();
}

function AllocationCapacity({ item }) {
  const counts = [item.available, item.reserved, item.consumed];
  const known = counts.every(value => Number.isSafeInteger(value) && value >= 0);
  return <>
    {known && counts.some(Boolean) && <div className="ip-capacity" aria-hidden="true">
      {counts.map((count, index) => count > 0 && <span key={index} data-part={index} style={{ flexGrow: count }} />)}
    </div>}
    <Facts facts={[["Total accounts", item.quantity], ["Available", item.available], ["Invited", item.reserved], ["Claimed", item.consumed]]} />
  </>;
}

function StudentDistribution({ allocations, api, onChange }) {
  const allocationHelp = useId();
  const [pickedMode, setMode] = useState("email");
  const [selectedId, setSelectedId] = useState("");
  const [roster, setRoster] = useState("");
  const [uploadError, setUploadError] = useState(null);
  const action = useAction();
  const exporting = useAction();
  const attempt = useOperationKey();
  const eligible = allocations.filter(item => item.canDistribute === true ||
    (item.canDistribute == null && (item.status == null || item.status === "ACTIVE") && item.available > 0));
  const allocation = eligible.find(item => item.allocationId === selectedId) ?? eligible[0];
  const distribution = allocation?.distribution ?? [];
  const modes = [
    ...(distribution.includes("EMAIL") ? [["email", "Email invitations"]] : []),
    ...(distribution.includes("LINK") ? [["link", "Single-use claim links"]] : []),
  ];
  const mode = modes.some(([id]) => id === pickedMode) ? pickedMode : modes[0]?.[0];
  const maxLinks = Number.isSafeInteger(allocation?.available) ? Math.min(100, allocation.available) : 100;
  const rows = action.result?.results ?? action.result?.items ?? [];
  const hasLinks = rows.some(item => item.mode === "LINK" && item.status === "ISSUED");
  return <PortalPanel title="Invite students" className="ip-distribution">
    {allocation && mode ? <form className="px-form ip-invite-form" onSubmit={event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      void action.run(async () => {
        const payload = {
          allocationId: allocation.allocationId,
          ...(mode === "link" ? { mode: "LINK", quantity: Number(values.get("count")) } : {
            mode: "EMAIL",
            recipients: parseRoster(roster.replace(/[,;]/g, "\n"), { allowDuplicates: true }),
          }),
        };
        const result = await api("/student-invitations", { method: "POST", body: payload, idempotencyKey: attempt.keyFor(payload) });
        attempt.complete();
        onChange();
        return result;
      });
    }}>
      <fieldset disabled={action.busy}>
      {eligible.length > 1 ? <PortalSelect title="Account configuration and claim expiry" aria-describedby={allocationHelp}
        value={allocation.allocationId} onChange={event => setSelectedId(event.target.value)}>
        {eligible.map(item => <option key={item.allocationId} value={item.allocationId}>{allocationName(item)} · {dateTime(item.expiresAt)} · {item.available} available</option>)}
      </PortalSelect> : <strong>{allocationName(allocation)}</strong>}
      <p className="ip-allocation-help" id={allocationHelp}>{allocation.available} available · Claim by {dateTime(allocation.expiresAt)}</p>
      {modes.length > 1 && <PortalSelect title="Distribution method" value={mode} onChange={event => setMode(event.target.value)}>
        {modes.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
      </PortalSelect>}
      {mode === "email" && <>
        <Field label="Student email addresses"><textarea value={roster} onChange={event => setRoster(event.target.value)}
          placeholder="Enter one or more email addresses" rows={3} required maxLength={30000} /></Field>
        <p className="ip-allocation-help">Separate addresses by a new line or comma.</p>
        <Field label="Upload a single-column CSV"><input type="file" accept=".csv,text/csv,text/plain" onChange={async event => {
          const file = event.target.files[0];
          if (!file) return;
          setUploadError(null);
          try {
            if (file.size > 32000) throw new Error("Choose a CSV smaller than 32 KB.");
            const value = await file.text();
            setRoster(parseRoster(value, { allowDuplicates: true }).map(row => row.email).join("\n"));
          } catch (error) {
            setUploadError(error);
          }
        }} /></Field>
        {uploadError && <Feedback error={uploadError} />}
      </>}
      {mode === "link" && <Field label="Number of single-use links"><input name="count" type="number" min="1" max={maxLinks} defaultValue="1" required /></Field>}
      <button className="px-button" disabled={action.busy}>
        {mode === "link" ? <Link2 size={16} aria-hidden="true" /> : <Mail size={16} aria-hidden="true" />}
        {action.busy ? "Preparing…" : mode === "link" ? "Generate claim links" : "Send invitations"}
      </button>
      </fieldset>
      <ActionFeedback action={action} />
    </form> : <p className="ip-empty">An allocation with available accounts is required to send invitations or generate links.</p>}
    {action.result && <div className="ip-invite-results">
      <strong>Batch results</strong>
      <Facts facts={[["Created", action.result.issued], ["Skipped", action.result.rejected]]} />
      {Array.isArray(rows) && rows.map((row, i) => <div className="ip-invite-result" key={row.invitationId || row.email || i}>
        {row.email && <span>{row.email}</span>} <PortalStatus value={row.status} />
        {(row.message || row.failureCode) && <p>{row.message || label(row.failureCode)}</p>}
        {safeLink(row.claimUrl) && <CopyLink value={row.claimUrl} label="Single-use claim link" />}
      </div>)}
      {hasLinks && action.result.batchId && <button className="px-button px-secondary" type="button" disabled={exporting.busy} onClick={() => exporting.run(async () => {
        const csv = await api("/student-invitations/export?batchId=" + pathPart(action.result.batchId), { format: "csv" });
        saveDownload(csv, "student-claim-links.csv");
      })}><ArrowDownToLine size={15} aria-hidden="true" /> Download single-use links as CSV</button>}
      <ActionFeedback action={exporting} />
    </div>}
  </PortalPanel>;
}

export function ClaimSection({ api, canManage, claimsEnabled, onChanged }) {
  const [page, setPage] = useState(1);
  const read = useCallback(signal => api("/student-invitations?page=" + page, { signal }), [api, page]);
  const invitations = useResource(page, read);
  const readAllocations = useCallback(signal => readCollection(api, "/student-allocations", "allocationId", signal), [api]);
  const allocations = useResource("allocations", readAllocations);
  const action = useAction();
  const sourceAllocations = records(allocations.data) ?? invitations.data?.allocations;
  const availableAllocations = Array.isArray(sourceAllocations) ? sourceAllocations.map(item => ({
    ...item, available: item.available ?? (Number.isSafeInteger(item.quantity) && Number.isSafeInteger(item.reserved) && Number.isSafeInteger(item.consumed)
      ? Math.max(0, item.quantity - item.reserved - item.consumed) : null),
  })) : null;
  const reload = () => { invitations.reload(); allocations.reload(); onChanged?.(); };
  const columns = [
    { name: "Student or invitation", value: item => item.email || item.invitationId },
    { name: "Status", value: item => <PortalStatus value={item.status} /> },
    { name: "Expires", value: item => dateTime(item.expiresAt) },
    { name: "Delivery", value: item => item.delivery ? label(item.delivery) : "—" },
    { name: "Activation", value: item => item.activatedAt ? "Activated" : item.activationState ? "Provisioning" : "—" },
    ...(canManage ? [{ name: "Actions", value: item => item.status === "ISSUED" && Date.parse(item.expiresAt) > Date.now() ? <div className="px-actions">
      {claimsEnabled && item.mode === "EMAIL" && <button className="px-button px-secondary ip-table-action" type="button"
        disabled={action.busy} onClick={() => {
          if (!window.confirm("Resend this invitation? The previous link will expire.")) return;
          void action.run(async () => {
            await api("/student-invitations/" + pathPart(item.invitationId) + "/resend", { method: "POST", body: {} });
            reload();
          }, "Invitation queued for delivery.");
        }}>Resend</button>}
      <button className="px-button px-secondary ip-table-action" type="button" disabled={action.busy} onClick={() => {
          if (!window.confirm("Revoke this invitation? The student will no longer be able to use it.")) return;
          void action.run(async () => {
            await api("/student-invitations/" + pathPart(item.invitationId), { method: "DELETE" });
            reload();
          }, "Invitation revoked.");
        }}>Revoke</button>
    </div> : "—" }] : []),
  ];
  const showComposer = canManage && claimsEnabled && Array.isArray(availableAllocations);
  return <>
    {!claimsEnabled && <PortalNotice title="New student claims are paused">Existing invitations and progression records are still available to your institution.</PortalNotice>}
    <div className={"ip-claim-grid" + (showComposer ? " ip-with-composer" : "")}>
      <PortalPanel title="Student allocations" className="ip-allocations">
        {allocations.loading || allocations.error ? <DataState resource={allocations}>{() => null}</DataState>
          : !Array.isArray(availableAllocations) ? <Feedback>Allocation balances are currently unavailable.</Feedback>
          : availableAllocations.length === 0 ? <p className="ip-empty">No student allocations are assigned.</p>
          : <ul className="ip-allocation-list">{availableAllocations.map(item => <li key={item.allocationId}>
            <div className="ip-allocation-title"><strong>{allocationName(item)}</strong><p>Expires {dateTime(item.expiresAt)}</p></div>
            <AllocationCapacity item={item} />
          </li>)}</ul>}
      </PortalPanel>
      {showComposer && <StudentDistribution allocations={availableAllocations} api={api} onChange={reload} />}
      <PortalPanel title="Invitations and student progression" className="ip-invitations">
        <DataState resource={invitations}>{data => {
          const items = records(data);
          if (!items) return <Feedback>Invitation records are currently unavailable.</Feedback>;
          if (!items.length) return <p className="ip-empty">No student invitations yet.</p>;
          return <>
            <PortalTable title="Student invitations" columns={columns} items={items} itemKey={item => item.invitationId} />
            <PageControls data={data} page={page} setPage={setPage} />
          </>;
        }}</DataState>
        <ActionFeedback action={action} />
      </PortalPanel>
    </div>
  </>;
}

export function PromoteSection({ api, canManage, operations, Proof, partnerId, slug, referralEnabled, promotionsEnabled }) {
  const [page, setPage] = useState(1);
  const read = useCallback(signal => api("/campaigns?page=" + page, { signal }), [api, page]);
  const campaigns = useResource(referralEnabled && promotionsEnabled ? page : null, read);
  return <div className="ip-section-stack">
    {!referralEnabled && <PortalNotice title="Referrals are paused">Purchases during the pause earn no commission. Referral links will be available to share when earnings open.</PortalNotice>}
    {referralEnabled && !promotionsEnabled && <PortalNotice title="Promotional campaigns are paused">Standard referral links are available to share.</PortalNotice>}
    {referralEnabled && slug && <PortalPanel title="Referral links" description="Share the storefront or open a specific product. Ordinary referrals use standard ACG Funded pricing.">
      <div className="ip-referral-links">
        {[
          ["All accounts", "", "Open the storefront with your permanent institution link."],
          ["Instant Account", "/instant", "Open Instant account sizes and launch pricing."],
          ["1-Step Challenge", "/1-step", "Open the Challenge builder with 1-Step selected."],
          ["2-Step Challenge", "/2-step", "Open the Challenge builder with 2-Step selected."],
        ].map(([title, product, description]) => <article className="ip-referral-link" key={title}>
          <div className="ip-record-heading"><h4>{title}</h4><Link2 size={16} aria-hidden="true" /></div>
          <p>{description}</p>
          <CopyLink value={"/r/" + pathPart(slug) + product} label={title + " referral link"} />
        </article>)}
      </div>
    </PortalPanel>}
    {referralEnabled && promotionsEnabled && <PortalPanel title="Approved campaigns" description="Check eligible products and remaining capacity before sharing an offer.">
      <DataState resource={campaigns}>{data => {
        const items = records(data);
        if (!items) return <Feedback>Approved campaigns are currently unavailable.</Feedback>;
        return <>
          {!items.length && <p className="ip-empty">No approved campaigns available.</p>}
          <div className="ip-campaigns">{items.map(campaign => <Campaign key={campaign.campaignId} campaign={campaign} api={api}
            createVoucher={canManage ? operations?.createVoucher : undefined} onChange={campaigns.reload} />)}</div>
          <PageControls data={data} page={page} setPage={setPage} />
        </>;
      }}</DataState>
    </PortalPanel>}
    {Proof && <div className="ip-proof"><Proof partnerId={partnerId} /></div>}
  </div>;
}

function CampaignVouchers({ campaign, api }) {
  const [page, setPage] = useState(1);
  const read = useCallback(signal => api("/campaigns/" + pathPart(campaign.campaignId) + "/vouchers?page=" + page, { signal }), [api, campaign.campaignId, page]);
  const resource = useResource(page, read);
  return <DataState resource={resource}>{data => <>
    {records(data)?.length ? records(data).map(item => <div key={item.voucherId}><CopyLink value={item.distributionPath} label="Approved voucher link" /><p>Usage limit {item.usageLimit}</p></div>) : <p>No approved vouchers available.</p>}
    <PageControls data={data} page={page} setPage={setPage} />
  </>}</DataState>;
}

function Campaign({ campaign, api, createVoucher, onChange }) {
  const [vouchersOpen, setVouchersOpen] = useState(false);
  const action = useAction();
  const copying = useAction();
  const attempt = useOperationKey();
  const productNames = campaign.eligibleProducts?.map(product => {
    if (typeof product === "string") return product;
    const productName = product.displayName || (product.productType === "INSTANT" ? "Instant Account" : product.productCode === "2step" ? "2-Step Challenge" : "1-Step Challenge");
    return product.accountSize ? productName + " (" + new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(product.accountSize) + ")" : productName;
  }).filter(Boolean);
  const campaignLink = safeLink(campaign.distributionPath);
  const promotionalCopy = campaign.promotionalCopy || (campaign.state === "ACTIVE" && campaignLink && Number.isInteger(campaign.discountBps) && productNames?.length
    ? "Get " + (campaign.discountBps / 100) + "% off eligible ACG Funded accounts: " + productNames.join(", ") + ". Offer ends " + dateTime(campaign.endsAt) + ". " + new URL(campaignLink, window.location.origin).href
    : "");
  return <article className="ip-campaign">
    <div className="ip-record-heading"><h4>{campaign.name || "Campaign"}</h4><PortalStatus value={campaign.status ?? campaign.state} /></div>
    <Facts facts={[
      ["Approved discount", campaign.discountLabel ?? (Number.isInteger(campaign.discountBps) ? (campaign.discountBps / 100) + "%" : undefined)],
      ["Eligible products", productNames?.join(", ")],
      ["Remaining redemptions", campaign.remaining],
      ["Starts", dateTime(campaign.startsAt)], ["Ends", dateTime(campaign.endsAt)],
    ]} />
    <CopyLink value={campaign.distributionPath} label="Campaign link" />
    {campaign.distributionMode === "VOUCHER" && <div>
      <button className="px-button px-secondary" type="button" aria-expanded={vouchersOpen} onClick={() => setVouchersOpen(value => !value)}>{vouchersOpen ? "Hide vouchers" : "View approved vouchers"}</button>
      {vouchersOpen && <CampaignVouchers campaign={campaign} api={api} />}
    </div>}
    {promotionalCopy && <details className="ip-campaign-copy"><summary>Promotional copy</summary>
      <Field label="Promotional copy"><textarea readOnly value={promotionalCopy} rows={3} onFocus={event => event.currentTarget.select()} /></Field>
      {navigator.clipboard?.writeText && <button className="px-button px-secondary" type="button" disabled={copying.busy}
        onClick={() => copying.run(() => navigator.clipboard.writeText(promotionalCopy), "Promotional copy copied.")}>
        <Copy size={14} aria-hidden="true" /> Copy text
      </button>}
      <ActionFeedback action={copying} />
    </details>}
    {createVoucher && campaign.canCreateVoucher === true && <button type="button" className="px-button px-secondary" disabled={action.busy} onClick={() => action.run(async () => {
      const result = await createVoucher(campaign.campaignId, { idempotencyKey: attempt.keyFor(campaign.campaignId) });
      attempt.complete();
      onChange();
      return result;
    })}>Generate individual voucher</button>}
    {action.result?.code && <Field label="Voucher code"><input readOnly value={action.result.code} onFocus={event => event.currentTarget.select()} /></Field>}
    <CopyLink value={action.result?.shareUrl} label="Voucher link" />
    <ActionFeedback action={action} />
  </article>;
}

function MoneyList({ items, empty, settlement }) {
  if (!items) return <Feedback>Records are currently unavailable.</Feedback>;
  if (!items.length) return <p className="ip-empty">{empty}</p>;
  const columns = [
    { name: "Reference", value: item => item.settlementId ?? item.entryId },
    { name: "Amount", value: financialAmount },
    { name: "Status", value: item => <PortalStatus value={settlement && item.state === "RECONCILIATION"
      ? "PROCESSING" : item.clearanceState ?? item.state ?? item.status} /> },
    { name: "Date", value: item => dateTime(item.createdAt) },
  ];
  return <PortalTable title={settlement ? "Settlement records" : "Commission records"} items={items} columns={columns} itemKey={item => item.settlementId ?? item.entryId} />;
}

function Withdrawal({ api, instructions, onChange }) {
  const action = useAction();
  const attempt = useOperationKey();
  if (instructions?.enabled !== true || !instructions.destinations?.length) return null;
  return <form className="px-form ip-settlement-form" onSubmit={event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amountMinor = minorUnits(form.get("amount"));
    const destination = instructions.destinations.find(item => item.railReference === form.get("railReference"));
    void action.run(async () => {
      if (!amountMinor || amountMinor === "0" || !destination) throw new Error("Enter a valid withdrawal amount and destination.");
      const body = { amountMinor, settlementRailRef: destination.railReference };
      const result = await api("/settlements", { method: "POST", body, idempotencyKey: attempt.keyFor(body) });
      if (!result?.settlementId) throw new Error("The withdrawal request could not be confirmed.");
      attempt.complete();
      onChange();
    }, "Withdrawal requested.");
  }}>
    <h4>Request a withdrawal</h4>
    <p className="ip-empty">Withdraw cleared earnings on demand. The minimum is $10 equivalent.</p>
    <PortalSelect title="Approved settlement destination" name="railReference" required
      defaultValue={instructions.destinations.find(item => item.railReference === instructions.currentRailReference)?.railReference}>
      {instructions.destinations.map(item =>
      <option key={item.railReference} value={item.railReference}>{item.label} · {item.currency}</option>)}</PortalSelect>
    <Field label="Amount in USD"><input type="number" name="amount" min="10" step="0.01" required /></Field>
    <div><button className="px-button" disabled={action.busy}>{action.busy ? "Requesting…" : "Request withdrawal"}</button></div>
    <ActionFeedback action={action} />
  </form>;
}

function DestinationConfig({ config, save, onChange }) {
  const action = useAction();
  const destinations = Array.isArray(config?.verifiedDestinations) ? config.verifiedDestinations : [];
  if (config?.canConfigure !== true || !save || !destinations.length) return null;
  return <form className="px-form ip-settlement-form" onSubmit={event => {
    event.preventDefault();
    const reference = new FormData(event.currentTarget).get("settlementRailRef");
    if (!destinations.some(item => item.railReference === reference)) return;
    void action.run(async () => {
      await save({ settlementRailRef: reference });
      onChange();
    }, "Settlement destination updated.");
  }}>
    <h4>Settlement destination</h4>
    <PortalSelect title="Verified destination" name="settlementRailRef" required defaultValue={config.currentRailReference || ""}>
      <option value="">Choose a verified destination</option>
      {destinations.map(item => <option key={item.railReference} value={item.railReference}>{item.label} · {item.currency}</option>)}
    </PortalSelect>
    <div><button className="px-button" disabled={action.busy}>{action.busy ? "Saving…" : "Save settlement destination"}</button></div>
    <ActionFeedback action={action} />
  </form>;
}

export function EarnSection({ api, canWithdraw, Analytics, partnerId, canReadMetrics, readWithdrawal, saveSettlementDestination, commissionEnabled, settlementsEnabled, onChanged }) {
  const statement = useAction();
  const readFunnel = useCallback(({ from, to, signal }) =>
    api("/acquisition-funnel?" + new URLSearchParams({ from, to }), { signal }), [api]);
  const withdrawal = useResource(canWithdraw && readWithdrawal ? "withdrawal-destinations" : null, readWithdrawal);
  const [entriesPage, setEntriesPage] = useState(1);
  const [settlementsPage, setSettlementsPage] = useState(1);
  const readEntries = useCallback(signal => api("/commissions?page=" + entriesPage, { signal }), [api, entriesPage]);
  const readSettlements = useCallback(signal => api("/settlements?page=" + settlementsPage, { signal }), [api, settlementsPage]);
  const entries = useResource(entriesPage, readEntries);
  const settlements = useResource(settlementsPage, readSettlements);
  const refresh = () => { entries.reload(); settlements.reload(); onChanged?.(); };
  return <div className="ip-section-stack">
    {(!commissionEnabled || !settlementsEnabled) && <PortalNotice title={
      !commissionEnabled && !settlementsEnabled ? "New earnings and withdrawals are paused" : !commissionEnabled ? "New commission earnings are paused" : "Withdrawals are currently unavailable"
    }>{!commissionEnabled ? "Purchases made during the pause do not accrue commission. " : ""}Your recorded activity remains available below.</PortalNotice>}
    {canReadMetrics && <AcquisitionFunnel read={readFunnel} />}
    <div className="ip-earn-grid">
      <PortalPanel title="Commission balance" description="Commission clears seven days after confirmed payment.">
        <DataState resource={entries}>{data => <>
          {data?.balances && <dl className="ip-metrics ip-balance-grid">
            {[["Available", "availableMinor"], ["Cleared", "clearedMinor"], ["Pending", "pendingMinor"], ["Paid", "paidMinor"]].map(([title, key]) =>
              <div key={key}><dt>{title}</dt><dd>{moneyMinor(data.balances[key], data.balances.currency, data.balances.scale)}</dd></div>)}
          </dl>}
          <MoneyList items={records(data)} empty="No commission transactions yet." />
          <PageControls data={data} page={entriesPage} setPage={setEntriesPage} />
        </>}</DataState>
      </PortalPanel>
      <PortalPanel title="Settlements and financial statements">
        <DataState resource={settlements}>{data => <>
          <MoneyList items={records(data)} empty="No settlements yet." settlement />
          <PageControls data={data} page={settlementsPage} setPage={setSettlementsPage} />
          {Array.isArray(data?.statements) && data.statements.map(statement => safeLink(statement.url) && <p key={statement.statementId}>
            <a className="ip-text-link" href={safeLink(statement.url)} rel="noopener noreferrer">{statement.label || "View financial statement"}</a>
          </p>)}
          {settlementsEnabled && canWithdraw && !readWithdrawal && <Withdrawal api={api} instructions={data?.withdrawal} onChange={refresh} />}
        </>}</DataState>
        {settlements.data && <div className="ip-statement"><button className="px-button px-secondary" type="button" disabled={statement.busy} onClick={() => statement.run(async () => {
          saveDownload(await api("/financial-statement", { format: "csv" }), "partner-financial-statement.csv");
        })}><ArrowDownToLine size={15} aria-hidden="true" /> Download financial statement</button><ActionFeedback action={statement} /></div>}
        {canWithdraw && readWithdrawal && <DataState resource={withdrawal}>{data => <>
          <DestinationConfig config={data} save={saveSettlementDestination} onChange={withdrawal.reload} />
          {settlementsEnabled && <Withdrawal api={api} instructions={data} onChange={refresh} />}
        </>}</DataState>}
      </PortalPanel>
    </div>
    {Analytics && <div className="ip-proof"><Analytics partnerId={partnerId} /></div>}
  </div>;
}
