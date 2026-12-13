import { useCallback, useRef, useState } from "react";
import { ActionFeedback, CopyLink, DataState, Facts, Feedback, Field } from "./components.jsx";
import { saveDownload, useAction, useResource } from "./hooks.js";
import { dateTime, financialAmount, label, minorUnits, moneyMinor, parseRoster, pathPart, records, safeLink } from "./model.js";

function PageControls({ data, page, setPage }) {
  if (!(data?.pagination?.totalPages > 1)) return null;
  return <div className="px-actions" aria-label="Pagination">
    <button className="px-button px-secondary" disabled={page <= 1} type="button" onClick={() => setPage(page - 1)}>Previous</button>
    <span>Page {page} of {data.pagination.totalPages}</span>
    <button className="px-button px-secondary" disabled={page >= data.pagination.totalPages} type="button" onClick={() => setPage(page + 1)}>Next</button>
  </div>;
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

function StudentDistribution({ allocations, api, onChange }) {
  const [pickedMode, setMode] = useState("individual");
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
    ...(distribution.includes("EMAIL") ? [["individual", "Individual email"], ["roster", "Bulk roster"]] : []),
    ...(distribution.includes("LINK") ? [["link", "Single-use claim links"]] : []),
  ];
  const mode = modes.some(([id]) => id === pickedMode) ? pickedMode : modes[0]?.[0];
  if (!allocation || !mode) return null;
  const rows = action.result?.results ?? action.result?.items ?? [];
  const hasLinks = rows.some(item => item.mode === "LINK" && item.status === "ISSUED");
  return <section className="px-panel">
    <h3>Invite students</h3>
    <form className="px-form" onSubmit={event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      void action.run(async () => {
        const payload = {
          allocationId: values.get("allocationId"),
          ...(mode === "link" ? { mode: "LINK", quantity: Number(values.get("count")) } : {
            mode: "EMAIL",
            recipients: parseRoster(mode === "roster" ? roster : String(values.get("email"))),
          }),
        };
        const result = await api("/student-invitations", { method: "POST", body: payload, idempotencyKey: attempt.keyFor(payload) });
        attempt.complete();
        onChange();
        return result;
      });
    }}>
      <div className="px-grid2">
        <Field label="Student allocation"><select name="allocationId" value={allocation.allocationId} onChange={event => setSelectedId(event.target.value)} required>{eligible.map(item => <option key={item.allocationId} value={item.allocationId}>{item.productName || item.allocationId} · {item.available ?? "available"} until {dateTime(item.expiresAt)}</option>)}</select></Field>
        <Field label="Distribution method"><select value={mode} onChange={event => setMode(event.target.value)}>{modes.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></Field>
      </div>
      {mode === "individual" && <Field label="Student email"><input name="email" type="email" required maxLength={254} /></Field>}
      {mode === "roster" && <>
        <Field label="Student emails, one per line"><textarea value={roster} onChange={event => setRoster(event.target.value)} rows={5} required maxLength={30000} /></Field>
        <Field label="Upload a single-column CSV"><input type="file" accept=".csv,text/csv,text/plain" onChange={async event => {
          const file = event.target.files[0];
          if (!file) return;
          setUploadError(null);
          try {
            if (file.size > 32000) throw new Error("Choose a CSV smaller than 32 KB.");
            const value = await file.text();
            parseRoster(value);
            setRoster(value);
          } catch (error) {
            setUploadError(error);
          }
        }} /></Field>
        {uploadError && <Feedback error={uploadError} />}
      </>}
      {mode === "link" && <Field label="Number of single-use links"><input name="count" type="number" min="1" max={Math.min(100, allocation.available)} defaultValue="1" required /></Field>}
      <div><button className="px-button" disabled={action.busy}>{action.busy ? "Creating…" : mode === "link" ? "Generate claim links" : "Create invitations"}</button></div>
      <ActionFeedback action={action} />
    </form>
    {action.result && <div>
      <Facts facts={[["Batch", action.result.batchId], ["Created", action.result.issued], ["Failed", action.result.rejected]]} />
      {Array.isArray(rows) && rows.map((row, i) => <div key={row.invitationId || row.email || i}>
        {row.email && <span>{row.email} · </span>}{label(row.status)}{row.message && <span> · {row.message}</span>}
        {safeLink(row.claimUrl) && <CopyLink value={row.claimUrl} label="Single-use claim link" />}
      </div>)}
      {hasLinks && action.result.batchId && <button className="px-button px-secondary" type="button" disabled={exporting.busy} onClick={() => exporting.run(async () => {
        const csv = await api("/student-invitations/export?batchId=" + pathPart(action.result.batchId), { format: "csv" });
        saveDownload(csv, "student-claim-links.csv");
      })}>Download single-use links as CSV</button>}
      <ActionFeedback action={exporting} />
    </div>}
  </section>;
}

export function ClaimSection({ api, canManage }) {
  const [page, setPage] = useState(1);
  const read = useCallback(signal => api("/student-invitations?page=" + page, { signal }), [api, page]);
  const invitations = useResource(page, read);
  const readAllocations = useCallback(signal => api("/student-allocations", { signal }), [api]);
  const allocations = useResource("allocations", readAllocations);
  const action = useAction();
  const sourceAllocations = records(allocations.data) ?? invitations.data?.allocations;
  const availableAllocations = Array.isArray(sourceAllocations) ? sourceAllocations.map(item => ({
    ...item, available: item.available ?? (Number.isSafeInteger(item.quantity) && Number.isSafeInteger(item.reserved) && Number.isSafeInteger(item.consumed)
      ? Math.max(0, item.quantity - item.reserved - item.consumed) : null),
  })) : null;
  const reload = () => { invitations.reload(); allocations.reload(); };
  return <div className="px-stack">
    <section className="px-panel"><h3>Complimentary student allocations</h3>
      {allocations.loading || allocations.error ? <DataState resource={allocations}>{() => null}</DataState>
        : !Array.isArray(availableAllocations) ? <Feedback>Allocation balances are currently unavailable.</Feedback>
          : availableAllocations.length === 0 ? <p>No student allocations are assigned.</p>
            : <div className="px-grid2">{availableAllocations.map(item => <article className="px-record" key={item.allocationId}>
              <h3>{item.productName || "Student allocation"}</h3>
              <Facts facts={[["Available", item.available], ["Reserved", item.reserved], ["Consumed", item.consumed], ["Expires", dateTime(item.expiresAt)]]} />
            </article>)}</div>}
    </section>
    {canManage && Array.isArray(availableAllocations) && <StudentDistribution allocations={availableAllocations} api={api} onChange={reload} />}
    <section className="px-panel"><h3>Invitations and student progression</h3>
      <DataState resource={invitations}>{data => {
        const items = records(data);
        if (!items) return <Feedback>Invitation records are currently unavailable.</Feedback>;
        if (!items.length) return <p>No student invitations yet.</p>;
        return <>
          <div className="px-table-scroll" tabIndex={0} role="region" aria-label="Student invitations"><table className="px-table">
            <thead><tr><th scope="col">Student or invitation</th><th scope="col">Status</th><th scope="col">Expires</th><th scope="col">Progression</th>{canManage && <th scope="col">Action</th>}</tr></thead>
            <tbody>{items.map(item => <tr key={item.invitationId}>
              <th scope="row">{item.email || item.invitationId}</th><td>{label(item.status)}</td><td>{dateTime(item.expiresAt)}</td>
              <td>{item.progression?.phase ? label(item.progression.phase) : item.activatedAt ? "Activated" : "—"}</td>
              {canManage && <td>{item.status === "ISSUED" && <button className="px-button px-secondary" type="button" disabled={action.busy} onClick={() => action.run(async () => {
                await api("/student-invitations/" + pathPart(item.invitationId), { method: "DELETE" });
                reload();
              }, "Invitation revoked.")}>Revoke</button>}</td>}
            </tr>)}</tbody>
          </table></div>
          <PageControls data={data} page={page} setPage={setPage} />
        </>;
      }}</DataState>
      <ActionFeedback action={action} />
    </section>
  </div>;
}

export function PromoteSection({ api, canManage, operations, Proof, partnerId, slug, referralEnabled, promotionsEnabled }) {
  const [page, setPage] = useState(1);
  const read = useCallback(signal => api("/campaigns?page=" + page, { signal }), [api, page]);
  const campaigns = useResource(referralEnabled && promotionsEnabled ? page : null, read);
  return <div className="px-stack">
    <section className="px-panel"><h3>Approved campaigns</h3>
      {!referralEnabled && <Feedback>Referral links and commission earnings are currently paused.</Feedback>}
      {referralEnabled && slug && <CopyLink value={"/r/" + pathPart(slug)} label="Evergreen referral link" />}
      {referralEnabled && !promotionsEnabled && <Feedback>Promotional campaigns are currently paused.</Feedback>}
      {referralEnabled && promotionsEnabled && <DataState resource={campaigns}>{data => {
        const items = records(data);
        if (!items) return <Feedback>Approved campaigns are currently unavailable.</Feedback>;
        return <>
          {!items.length && <p>No approved campaigns available.</p>}
          <div className="px-grid2">{items.map(campaign => <Campaign key={campaign.campaignId} campaign={campaign} api={api} createVoucher={canManage ? operations?.createVoucher : undefined} onChange={campaigns.reload} />)}</div>
          <PageControls data={data} page={page} setPage={setPage} />
        </>;
      }}</DataState>}
    </section>
    {Proof && <Proof partnerId={partnerId} />}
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
  return <article className="px-record"><h3>{campaign.name || "Campaign"}</h3>
    <Facts facts={[
      ["Status", label(campaign.status ?? campaign.state)],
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
    {promotionalCopy && <Field label="Promotional copy"><textarea readOnly value={promotionalCopy} rows={3} onFocus={event => event.currentTarget.select()} /></Field>}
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
  if (!items.length) return <p>{empty}</p>;
  return <div className="px-table-scroll" tabIndex={0} role="region" aria-label={settlement ? "Settlement records" : "Commission records"}><table className="px-table">
    <thead><tr><th scope="col">Reference</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col">Date</th></tr></thead>
    <tbody>{items.map(item => <tr key={item.settlementId ?? item.entryId}>
      <th scope="row">{item.settlementId ?? item.entryId}</th><td>{financialAmount(item)}</td><td>{label(item.clearanceState ?? item.state ?? item.status)}</td><td>{dateTime(item.createdAt)}</td>
    </tr>)}</tbody>
  </table></div>;
}

function Withdrawal({ api, instructions, onChange }) {
  const action = useAction();
  const attempt = useOperationKey();
  if (instructions?.enabled !== true || !instructions.destinations?.length) return null;
  return <form className="px-form" onSubmit={event => {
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
    <h3>Request a withdrawal</h3>
    <Field label="Approved settlement destination"><select name="railReference" required>{instructions.destinations.map(item => <option key={item.railReference} value={item.railReference}>{item.label} · {item.currency}</option>)}</select></Field>
    <Field label="Amount in USD"><input type="number" name="amount" min="0.01" step="0.01" required /></Field>
    <div><button className="px-button" disabled={action.busy}>{action.busy ? "Requesting…" : "Request withdrawal"}</button></div>
    <ActionFeedback action={action} />
  </form>;
}

function DestinationConfig({ config, save, onChange }) {
  const action = useAction();
  const destinations = Array.isArray(config?.verifiedDestinations) ? config.verifiedDestinations : [];
  if (config?.canConfigure !== true || !save || !destinations.length) return null;
  return <form className="px-form" onSubmit={event => {
    event.preventDefault();
    const reference = new FormData(event.currentTarget).get("settlementRailRef");
    if (!destinations.some(item => item.railReference === reference)) return;
    void action.run(async () => {
      await save({ settlementRailRef: reference });
      onChange();
    }, "Settlement destination updated.");
  }}>
    <h3>Settlement destination</h3>
    <Field label="Verified destination"><select name="settlementRailRef" required defaultValue={config.currentRailReference || ""}>
      <option value="">Choose a verified destination</option>
      {destinations.map(item => <option key={item.railReference} value={item.railReference}>{item.label} · {item.currency}</option>)}
    </select></Field>
    <div><button className="px-button" disabled={action.busy}>{action.busy ? "Saving…" : "Save settlement destination"}</button></div>
    <ActionFeedback action={action} />
  </form>;
}

export function EarnSection({ api, canWithdraw, Analytics, Assets, partnerId, canReadMetrics, readWithdrawal, saveSettlementDestination, commissionEnabled, settlementsEnabled }) {
  const statement = useAction();
  const readMetrics = useCallback(signal => api("/commerce-metrics", { signal }), [api]);
  const metrics = useResource(canReadMetrics ? "commerce-metrics" : null, readMetrics);
  const withdrawal = useResource(canWithdraw && readWithdrawal ? "withdrawal-destinations" : null, readWithdrawal);
  const [entriesPage, setEntriesPage] = useState(1);
  const [settlementsPage, setSettlementsPage] = useState(1);
  const readEntries = useCallback(signal => api("/commissions?page=" + entriesPage, { signal }), [api, entriesPage]);
  const readSettlements = useCallback(signal => api("/settlements?page=" + settlementsPage, { signal }), [api, settlementsPage]);
  const entries = useResource(entriesPage, readEntries);
  const settlements = useResource(settlementsPage, readSettlements);
  return <div className="px-stack">
    {!commissionEnabled && <Feedback>New commission earnings are paused. Purchases made during the pause do not accrue commission.</Feedback>}
    {!settlementsEnabled && <Feedback>Partner withdrawals are currently unavailable.</Feedback>}
    {canReadMetrics && <section className="px-panel"><h3>Referral performance</h3>
      <DataState resource={metrics}>{data => <Facts facts={[
        ["Referred revenue", moneyMinor(data.grossRevenueMinor, data.currency)],
        ["Confirmed orders", data.confirmedOrders], ["Acquired customers", data.acquiredCustomers],
      ]} />}</DataState>
    </section>}
    <section className="px-panel"><h3>Commission history</h3>
      <DataState resource={entries}>{data => <>
        {data?.balances && <Facts facts={[
          ["Cleared", moneyMinor(data.balances.clearedMinor, data.balances.currency, data.balances.scale)],
          ["Pending", moneyMinor(data.balances.pendingMinor, data.balances.currency, data.balances.scale)],
          ["Available", moneyMinor(data.balances.availableMinor, data.balances.currency, data.balances.scale)],
          ["Paid", moneyMinor(data.balances.paidMinor, data.balances.currency, data.balances.scale)],
        ]} />}
        <MoneyList items={records(data)} empty="No commission transactions yet." />
        <PageControls data={data} page={entriesPage} setPage={setEntriesPage} />
      </>}</DataState>
    </section>
    <section className="px-panel"><h3>Settlements and financial statements</h3>
      <DataState resource={settlements}>{data => <>
        <MoneyList items={records(data)} empty="No settlements yet." settlement />
        <PageControls data={data} page={settlementsPage} setPage={setSettlementsPage} />
        {Array.isArray(data?.statements) && data.statements.map(statement => safeLink(statement.url) && <p key={statement.statementId}><a href={safeLink(statement.url)} rel="noopener noreferrer">{statement.label || "View financial statement"}</a></p>)}
        {settlementsEnabled && canWithdraw && !readWithdrawal && <Withdrawal api={api} instructions={data?.withdrawal} onChange={() => { entries.reload(); settlements.reload(); }} />}
      </>}</DataState>
      {settlements.data && <div><button className="px-button px-secondary" type="button" disabled={statement.busy} onClick={() => statement.run(async () => {
        saveDownload(await api("/financial-statement", { format: "csv" }), "partner-financial-statement.csv");
      })}>Download financial statement</button><ActionFeedback action={statement} /></div>}
      {canWithdraw && readWithdrawal && <DataState resource={withdrawal}>{data => <>
        <DestinationConfig config={data} save={saveSettlementDestination} onChange={withdrawal.reload} />
        {settlementsEnabled && <Withdrawal api={api} instructions={data} onChange={() => { entries.reload(); settlements.reload(); }} />}
      </>}</DataState>}
    </section>
    {Analytics && <Analytics partnerId={partnerId} />}
    {Assets && <Assets partnerId={partnerId} />}
  </div>;
}
