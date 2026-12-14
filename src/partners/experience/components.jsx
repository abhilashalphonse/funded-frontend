import { useState } from "react";
import { useAction } from "./hooks.js";
import logo from "../../assets/ACG.png";
import { brandingLogo } from "./transport.js";
import { safeLink } from "./model.js";
import "./experience.css";

export function PartnerHeader({ children }) {
  return <header className="px-header"><div className="px-wrap">
    <a href="/" aria-label="ACG Funded home"><img width="96" src={logo} alt="ACG Funded" /></a>
    <nav aria-label="Partners navigation">{children}</nav>
  </div></header>;
}

export function Brand({ identity }) {
  const [badLogo, setBadLogo] = useState(null);
  if (!identity?.displayName) return null;
  const { brandingId, displayName } = identity;
  return <span className="px-brand">
    {brandingId && badLogo !== brandingId && <img src={brandingLogo(brandingId)} alt="" width="34" height="34" onError={() => setBadLogo(brandingId)} />}
    <span>{displayName}</span>
  </span>;
}

export function Journey({ title, children, brand }) {
  return <div className="px-app">
    <PartnerHeader><a href="/partners">Partners home</a></PartnerHeader>
    <main className="px-wrap px-journey">
      {brand && <Brand key={brand.brandingId} identity={brand} />}
      <h1>{title}</h1>
      {children}
    </main>
  </div>;
}

export function Feedback({ error, children, onRetry }) {
  return <div className={error ? "px-feedback px-error" : "px-feedback"} role={error ? "alert" : "status"}>
    {children || error?.message}
    {onRetry && <button className="px-inline" type="button" onClick={onRetry}>Try again</button>}
  </div>;
}

export function DataState({ resource, loading = "Loading…", children }) {
  if (resource.error) return <Feedback error={resource.error} onRetry={resource.reload} />;
  if (resource.loading) return <Feedback>{loading}</Feedback>;
  return children(resource.data);
}

export function Field({ label, children }) {
  return <label className="px-field"><span>{label}</span>{children}</label>;
}

export function Facts({ facts }) {
  return <dl className="px-facts">{facts.filter(([, value]) => value != null && value !== "").map(([name, value]) =>
    <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}

export function ActionFeedback({ action }) {
  return action.error ? <Feedback error={action.error} /> : action.success ? <Feedback>{action.success}</Feedback> : null;
}

export function CopyLink({ value, label, share = false }) {
  const link = safeLink(value);
  const action = useAction();
  if (!link) return null;
  const url = new URL(link, window.location.origin).href;
  return <div className="px-copy">
    <Field label={label}><input readOnly value={url} onFocus={event => event.currentTarget.select()} /></Field>
    {navigator.clipboard?.writeText && <button type="button" className="px-button px-secondary" aria-label={"Copy " + label}
      onClick={() => action.run(() => navigator.clipboard.writeText(url), "Copied.")}>Copy</button>}
    {share && navigator.share && <button type="button" className="px-button px-secondary" aria-label={"Share " + label}
      onClick={() => action.run(async () => {
        try { await navigator.share({ title: label, url }); }
        catch (error) { if (error.name !== "AbortError") throw error; }
      })}>Share</button>}
    <ActionFeedback action={action} />
  </div>;
}
