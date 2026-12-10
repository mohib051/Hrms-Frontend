import { useState } from "react";
import { useRemote } from "./data.js";

export function AdminHeading({ title, description, children }) {
  return <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="m-0 text-2xl tracking-tight text-slate-950 sm:text-3xl">{title}</h1>
      {description && <p className="mt-1 mb-0 text-sm text-slate-600">{description}</p>}
    </div>
    {children}
  </header>;
}

export function AdminCard({ title, children, actions, className = "" }) {
  return <section className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5
    [&_thead]:bg-slate-50 [&_thead]:text-slate-700 [&_tbody>tr:hover]:bg-slate-50 ${className}`}>
    {(title || actions) && <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      {title && <h2 className="m-0 text-lg">{title}</h2>}{actions}
    </div>}
    {children}
  </section>;
}

export function Segments({ options, value, onChange, label }) {
  return <div role="group" aria-label={label} className="mb-4 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 [&>button]:mt-0">
    {options.map(([id, text]) => <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}
      className={`rounded-lg border-0 px-3 py-2 text-sm font-semibold ${id === value
        ? "bg-portal-header text-white" : "bg-transparent text-slate-700 hover:bg-white"}`}>{text}</button>)}
  </div>;
}

export function Badge({ children, tone = "neutral" }) {
  const tones = {
    neutral: "bg-slate-100 text-slate-800", positive: "bg-emerald-50 text-emerald-900",
    pending: "bg-amber-50 text-amber-950", negative: "bg-rose-50 text-rose-900",
  };
  return <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${tones[tone]}`}>{children}</span>;
}

export function Metrics({ values }) {
  return <dl className="my-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
    {values.map(([label, value, detail]) => <div key={label} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <dt className="text-xs font-semibold text-slate-700">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tracking-tight text-slate-950 tabular-nums">{value}</dd>
      {detail && <dd className="mt-1 text-xs text-slate-600">{detail}</dd>}
    </div>)}
  </dl>;
}

export function EmployeePicker({ session, required = false, name = "employeeId", label = "Employee", emptyLabel, initial = null, exclude, onSelect }) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(initial);
  const result = useRemote(session, `/employees?limit=25&search=${encodeURIComponent(search.trim())}`);
  const options = result.data?.items.filter(({ id }) => id !== exclude) || [];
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
    {result.pending && <small role="status" className="text-slate-600">Searching employees…</small>}
    {result.error && <small role="alert" className="text-red-800">{result.error}</small>}
    {result.data?.nextCursor && <small className="text-slate-600">Search to narrow the employee list.</small>}
  </div>;
}
