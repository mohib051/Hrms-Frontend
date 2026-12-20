import { useState } from "react";
import { useRemote } from "./data.js";

export function AdminHeading({ title, description, children }) {
  return <header className="page-heading">
    <div>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {children}
  </header>;
}

export function AdminCard({ title, children, actions, className = "" }) {
  return <section className={`ui-card ${className}`}>
    {(title || actions) && <div className="card-heading">
      {title && <h2>{title}</h2>}{actions}
    </div>}
    {children}
  </section>;
}

export function Segments({ options, value, onChange, label }) {
  return <div role="group" aria-label={label} className="ui-tabs">
    {options.map(([id, text]) => <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}
      >{text}</button>)}
  </div>;
}

export function Badge({ children, tone = "neutral" }) {
  return <span className={`ui-badge badge-${tone} capitalize`}>{children}</span>;
}

export function Metrics({ values }) {
  return <dl className="my-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
    {values.map(([label, value, detail]) => <div key={label} className="ui-metric">
      <dt>{label}</dt>
      <dd className="mt-1 text-xl font-semibold tracking-tight text-portal-header">{value}</dd>
      {detail && <dd className="mt-1 text-xs text-portal-muted">{detail}</dd>}
    </div>)}
  </dl>;
}

export function EmployeePicker({ session, required = false, name = "employeeId", label = "Employee", emptyLabel, initial = null, exclude, eligible, onSelect }) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(initial);
  const result = useRemote(session, `/employees?limit=${eligible ? 100 : 25}&search=${encodeURIComponent(search.trim())}`);
  const options = result.data?.items.filter((employee) => employee.id !== exclude && (!eligible || eligible(employee))) || [];
  return <div className="grid gap-2">
    <label className="text-sm font-medium">Find employee
      <input type="search" maxLength={120} value={search} placeholder="Name, code, or email" onChange={(event) => setSearch(event.target.value)} />
    </label>
    <label className="text-sm font-medium">{label}
      <select name={name} value={selected?.id || ""} required={required}
        onChange={(event) => {
          const employee = options.find(({ id }) => id === event.target.value) || null;
          setSelected(employee);
          onSelect?.(employee);
        }}>
        <option value="">{emptyLabel || (required ? "Choose an employee" : "All employees")}</option>
        {selected && !options.some(({ id }) => id === selected.id) && <option value={selected.id}>{selected.name}{selected.code && ` · ${selected.code}`}</option>}
        {options.map(({ id, name, code }) => <option key={id} value={id}>{name} · {code}</option>)}
      </select>
    </label>
    {result.pending && <small role="status" className="text-portal-muted">Searching employees…</small>}
    {result.error && <small role="alert" className="text-portal-error">{result.error}</small>}
    {eligible && result.data && !options.length && <small className="text-portal-muted">No eligible employees found. Try searching by name or employee code.</small>}
    {result.data?.nextCursor && <small className="text-portal-muted">Search to narrow the employee list.</small>}
  </div>;
}
