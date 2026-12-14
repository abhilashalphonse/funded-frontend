import { useId } from "react";
import { CirclePause } from "lucide-react";
import { label } from "./model.js";

export function PortalPanel({ title, description, className = "", children }) {
  const heading = useId();
  return <section className={"px-panel ip-panel " + className} aria-labelledby={heading}>
    <header className="ip-panel-heading"><h3 id={heading}>{title}</h3>{description && <p>{description}</p>}</header>
    {children}
  </section>;
}

export function PortalNotice({ title, children }) {
  return <div className="ip-notice" role="status"><CirclePause size={18} aria-hidden="true" />
    <div><strong>{title}</strong>{children && <p>{children}</p>}</div>
  </div>;
}

export function WorkspaceHeading({ title, children, action }) {
  return <div className="ip-page-heading"><div><h2>{title}</h2><p>{children}</p></div>{action}</div>;
}

export function PortalEmpty({ title, children }) {
  return <div className="ip-empty-state"><strong>{title}</strong>{children && <p>{children}</p>}</div>;
}

export function PortalStatus({ value }) {
  const tone = ["ACTIVE", "PAID", "SETTLED", "REDEEMED", "ACTIVATED", "CLEARED"].includes(value) ? "positive"
    : ["FAILED", "REVOKED", "CANCELLED", "EXPIRED"].includes(value) ? "muted" : "pending";
  return <span className="ip-status" data-tone={tone}>{label(value)}</span>;
}

export function PortalSelect({ title, children, ...props }) {
  const id = useId();
  return <div className="px-field"><label htmlFor={id}>{title}</label><select id={id} {...props}>{children}</select></div>;
}

export function PortalTable({ title, columns, items, itemKey }) {
  return <div className="px-table-scroll ip-table-scroll" tabIndex={0} role="region" aria-label={title}>
    <table className="ip-table" role="table">
      <thead role="rowgroup"><tr role="row">{columns.map(column => <th key={column.name} role="columnheader" scope="col">{column.name}</th>)}</tr></thead>
      <tbody role="rowgroup">{items.map(item => <tr key={itemKey(item)} role="row">
        <th role="rowheader" scope="row">{columns[0].value(item)}</th>
        {columns.slice(1).map(column => {
          const value = column.value(item);
          return <td key={column.name} role="cell" data-empty={value === "—" ? "true" : undefined}>
            <span className="ip-card-label" aria-hidden="true">{column.name}</span><div>{value}</div>
          </td>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}
