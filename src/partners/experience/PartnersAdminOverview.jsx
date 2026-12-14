import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronRight, Search, X } from "lucide-react";
import AdminDataGrid from "../../components/admin/AdminDataGrid.jsx";
import { Badge } from "../../components/admin/AdminMetrics.jsx";
import { ActionFeedback, DataState, Facts, Feedback, Field } from "./components.jsx";
import { useAction, useResource } from "./hooks.js";
import { partnerStatuses, suggestSlug } from "./adminRegistry.js";
import { dateTime, label, pathPart, programmes, records, safeLink } from "./model.js";

const applicationStatuses = ["SUBMITTED", "IN_REVIEW", "APPROVED", "DECLINED"];
const slugPattern = "[a-z0-9]+(-[a-z0-9]+)*";
const programmeName = id => programmes.find(item => item.id === id)?.name ?? label(id);

export function PartnerBadge({ status }) {
  return <Badge status={{ SUBMITTED: "PENDING", IN_REVIEW: "REVIEWING", SUSPENDED: "WAITING", REVOKED: "CLOSED", DECLINED: "REJECTED" }[status] ?? status}>{label(status)}</Badge>;
}

function Filter({ label: title, value, onChange, options, empty }) {
  const id = useId();
  return <div className="partner-filter"><label htmlFor={id}>{title}</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)}>
      <option value="">{empty}</option>
      {options.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
    </select>
  </div>;
}

const programmeOptions = programmes.map(item => [item.id, item.name]);
const statusOptions = statuses => statuses.map(status => [status, label(status)]);

const registryColumns = [
  { key: "displayName", label: "Partner", render: row => <div className="partner-grid-name"><div><strong>{row.displayName}</strong><small>{row.slug}</small></div>{row.category === "INSTITUTIONAL" && <ChevronRight className="hidden shrink-0 text-zinc-500 md:block" size={14} aria-hidden="true" />}</div> },
  { key: "category", label: "Programme", filterValue: row => programmeName(row.category), render: row => programmeName(row.category) },
  { key: "status", label: "Status", render: row => <PartnerBadge status={row.status} /> },
  { key: "primaryContact", label: "Primary contact", filterValue: row => row.primaryContact?.name, render: row => row.primaryContact?.name || "—" },
  { key: "createdAt", label: "Created", render: row => dateTime(row.createdAt) },
];

export function Registry({ resource, onOpen }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const search = query.trim().toLowerCase();
  return <section aria-labelledby="registry-heading" className="partner-collection">
    <div className="partner-section-heading"><h3 id="registry-heading">Partner registry</h3></div>
    <div className="partner-filter-bar">
      <label className="partner-filter partner-search"><span>Search partners</span><span className="partner-search-field">
        <Search size={15} aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Name, slug, email or ID" />
      </span></label>
      <Filter label="Status" value={status} onChange={setStatus} options={statusOptions(partnerStatuses)} empty="All statuses" />
      <Filter label="Programme" value={category} onChange={setCategory} options={programmeOptions} empty="All programmes" />
    </div>
    <DataState resource={resource} loading="Loading the partner registry…">{items => {
      const rows = items.filter(item => (!status || item.status === status) && (!category || item.category === category) &&
        (!search || [item.displayName, item.legalName, item.slug, item.partnerId, item.primaryContact?.name, item.primaryContact?.email]
          .some(value => value?.toLowerCase().includes(search))));
      const filtered = Boolean(search || status || category);
      return <>
        <p className="partner-count" role="status">{rows.length.toLocaleString()} {rows.length === 1 ? "partner" : "partners"}</p>
        <AdminDataGrid key={JSON.stringify([search, status, category])} tableId="partner-registry" simple defaultPageSize={10}
          columns={registryColumns} rows={rows} onRow={onOpen} canOpenRow={row => row.category === "INSTITUTIONAL"} rowLabel={row => "Open " + row.displayName + " details"}
          empty={filtered ? "No partners match these filters." : "No partners have been provisioned."} />
      </>;
    }}</DataState>
  </section>;
}

export function PartnerDrawer({ title, subtitle, close, busy, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return <dialog ref={dialog} className="partner-drawer" aria-labelledby="partner-drawer-title"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <header className="partner-drawer-header">
      <div><h2 id="partner-drawer-title">{title}</h2><p>{subtitle}</p></div>
      <button type="button" className="partner-button partner-icon" aria-label="Close details" disabled={busy} onClick={close}><X size={17} /></button>
    </header>
    <div className="partner-drawer-body">{children}</div>
  </dialog>;
}

export function ProvisionDrawer({ api, application, close, onCreated }) {
  const [displayName, setDisplayName] = useState(application?.business.organisationName ?? "");
  const [manualSlug, setManualSlug] = useState(null);
  const action = useAction();
  const suggestion = suggestSlug(displayName);
  return <PartnerDrawer title="New Partner"
    subtitle={application ? "From approved application · " + application.business.organisationName : "Provision an institutional workspace."}
    close={close} busy={action.busy}>
    <form className="px-form" onSubmit={event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const read = key => String(values.get(key) ?? "").trim();
      void action.run(async () => {
        const partner = await api("/", { method: "POST", body: {
          category: "INSTITUTIONAL", displayName: read("displayName"), legalName: read("legalName"), slug: read("slug"),
          primaryContact: { name: read("contactName"), email: read("contactEmail") },
          ...(application && { sourceApplicationId: application.applicationId }),
        } });
        if (!partner?.partnerId) throw new Error("The new partner could not be confirmed.");
        onCreated(partner);
      });
    }}>
      <fieldset className="partner-create-fields" disabled={action.busy}>
        <legend>Institution</legend>
        <div className="px-grid2">
          <Field label="Display name"><input name="displayName" required maxLength={120} value={displayName} onChange={event => setDisplayName(event.target.value)} /></Field>
          <Field label="Legal name"><input name="legalName" required maxLength={180} defaultValue={application?.business.organisationName} /></Field>
        </div>
        <Field label="Public slug"><input name="slug" required minLength={2} maxLength={60} pattern={slugPattern}
          autoCapitalize="none" spellCheck={false} aria-describedby="partner-slug-help"
          value={manualSlug ?? suggestion} onChange={event => setManualSlug(event.target.value)} /></Field>
        <div className="partner-slug-help" id="partner-slug-help">
          <span>Use 2–60 lowercase letters, digits or single hyphens.</span>
          {manualSlug !== null && manualSlug !== suggestion && <button className="partner-link" type="button" onClick={() => setManualSlug(null)}>Use suggested slug</button>}
        </div>
      </fieldset>
      <fieldset className="partner-create-fields" disabled={action.busy}>
        <legend>Primary contact</legend>
        <div className="px-grid2">
          <Field label="Contact name"><input name="contactName" required maxLength={120} defaultValue={application?.contact.name} /></Field>
          <Field label="Contact email"><input name="contactEmail" required type="email" maxLength={254} defaultValue={application?.contact.email} /></Field>
        </div>
      </fieldset>
      <ActionFeedback action={action} />
      <div className="partner-drawer-actions">
        <button type="button" className="partner-button" disabled={action.busy} onClick={close}>Cancel</button>
        <button type="submit" className="partner-button partner-primary" disabled={action.busy}>{action.busy ? "Creating…" : "Create partner"} <ArrowRight size={15} /></button>
      </div>
    </form>
  </PartnerDrawer>;
}

const applicationColumns = [
  { key: "organisation", label: "Organisation", filterValue: row => row.business.organisationName, render: row => <><strong>{row.business.organisationName}</strong><small>{row.contact.name}</small></> },
  { key: "category", label: "Programme", filterValue: row => programmeName(row.category), render: row => programmeName(row.category) },
  { key: "status", label: "Status", render: row => <PartnerBadge status={row.status} /> },
  { key: "createdAt", label: "Submitted", render: row => dateTime(row.createdAt) },
];

function ApplicationReview({ item, api, close, onReviewed, onProvision }) {
  const [decision, setDecision] = useState("");
  const action = useAction();
  const canReview = ["SUBMITTED", "IN_REVIEW"].includes(item.status);
  const website = safeLink(item.business.website);
  return <PartnerDrawer title={item.business.organisationName} subtitle={programmeName(item.category) + " application"} close={close} busy={action.busy}>
    <div className="partner-review">
      <div className="partner-review-summary">
        <PartnerBadge status={item.status} />
        {item.createdAt && <span>Submitted {dateTime(item.createdAt)}</span>}
      </div>
      <Facts facts={[
        ["Contact", item.contact.name], ["Work email", item.contact.email], ["Country", item.business.countryCode],
        ["Students", item.business.studentCount], ["Promotion channels", item.business.promotionChannels], ["Brokerage", item.business.brokerageDetails],
      ]} />
      {website && <a className="partner-link" href={website} target="_blank" rel="noopener noreferrer">Organisation website <ArrowUpRight size={14} /></a>}
      {item.business.description && <section><h3>About the organisation</h3><p>{item.business.description}</p></section>}
      {item.review?.note && <section><h3>Last review note</h3><p>{item.review.note}</p></section>}
    </div>
    {canReview && <form className="px-form partner-review-form" onSubmit={event => {
      event.preventDefault();
      const note = String(new FormData(event.currentTarget).get("note") ?? "").trim();
      if (decision !== "IN_REVIEW" && !window.confirm((decision === "APPROVED" ? "Approve" : "Decline") + " this application? This records the final decision.")) return;
      void action.run(async () => {
        await api("/applications/" + pathPart(item.applicationId) + "/review", { method: "PATCH", body: { status: decision, note } });
        onReviewed();
      });
    }}>
      <h3>Review application</h3>
      <fieldset className="partner-create-fields" disabled={action.busy}>
        <label className="px-field"><span>Decision</span><select required value={decision} onChange={event => setDecision(event.target.value)}>
          <option value="">Choose a decision</option><option value="IN_REVIEW">Move to review</option>
          <option value="APPROVED">Approve</option><option value="DECLINED">Decline</option>
        </select></label>
        <Field label="Review note"><textarea name="note" required maxLength={1000} rows={3} /></Field>
      </fieldset>
      <ActionFeedback action={action} />
      <div className="partner-drawer-actions"><button type="submit" className="partner-button partner-primary" disabled={action.busy}>{action.busy ? "Saving…" : "Record decision"}</button></div>
    </form>}
    {item.status === "APPROVED" && item.category === "INSTITUTIONAL" && <div className="partner-drawer-actions">
      <button className="partner-button partner-primary" type="button" onClick={() => onProvision(item)}>Provision institution <ArrowRight size={15} /></button>
    </div>}
  </PartnerDrawer>;
}

export function Applications({ api, onProvision, refreshMetrics }) {
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState("");
  const params = new URLSearchParams({ page: String(page) });
  if (status) params.set("status", status);
  if (category) params.set("category", category);
  const path = "/applications?" + params.toString();
  const read = useCallback(signal => api(path, { signal }), [api, path]);
  const resource = useResource(path, read);
  return <section className="partner-collection" aria-labelledby="applications-heading">
    <div className="partner-section-heading"><h3 id="applications-heading">Applications</h3></div>
    <div className="partner-filter-bar">
      <Filter label="Application status" value={status} onChange={value => { setStatus(value); setPage(1); }} options={statusOptions(applicationStatuses)} empty="All statuses" />
      <Filter label="Programme" value={category} onChange={value => { setCategory(value); setPage(1); }} options={programmeOptions} empty="All programmes" />
    </div>
    {notice && <p className="partner-count" role="status">{notice}</p>}
    <DataState resource={resource} loading="Loading applications…">{data => {
      const rows = records(data);
      if (!rows) return <Feedback>Application records are currently unavailable.</Feedback>;
      const pages = Math.max(1, data.pagination?.totalPages ?? 1);
      return <>
        <AdminDataGrid tableId="partner-applications" simple serverPaged columns={applicationColumns} rows={rows} onRow={setSelected}
          rowLabel={item => "Review " + item.business.organisationName} empty="No matching applications." />
        <div className="partner-page-controls">
          <span>{data.pagination?.total ?? rows.length} applications · Page {page} of {pages}</span>
          <button type="button" className="partner-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <button type="button" className="partner-button" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </>;
    }}</DataState>
    {selected && <ApplicationReview item={selected} api={api} close={() => setSelected(null)}
      onProvision={item => { setSelected(null); onProvision(item); }}
      onReviewed={() => {
        setSelected(null);
        setNotice("Application decision recorded.");
        if (page > 1) setPage(1); else resource.reload();
        refreshMetrics();
      }} />}
  </section>;
}
