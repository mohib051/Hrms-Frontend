import { useEffect, useId, useRef, useState } from "react";
import { EmployeePicker } from "./adminUi.jsx";
import Icon from "./Icon.jsx";

export function EmployeeDialog({ title, description, onClose, onSave, form: Form, formProps }) {
  const dialog = useRef(null);
  const heading = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  async function save(body) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(body);
      onClose();
    } catch (failure) {
      setError(failure.message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby={heading} onCancel={(event) => {
    event.preventDefault();
    if (!saving.current) onClose();
  }} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-lg border border-portal-border bg-white p-0 shadow-xl backdrop:bg-slate-950/45">
    <header className="flex items-start justify-between gap-3 border-b border-portal-border p-5">
      <div><h2 id={heading} className="m-0 text-xl">{title}</h2>{description && <p className="mb-0 mt-1 text-portal-muted">{description}</p>}</div>
      <button type="button" className="text-button shrink-0 !p-2" disabled={busy} aria-label="Close dialog" onClick={onClose}><Icon name="close" /></button>
    </header>
    <div className="p-5">
      {error && <p role="alert" className="feedback feedback-error mb-4 mt-0"><Icon name="info" />{error}</p>}
      <Form {...formProps} busy={busy} save={save} cancel={onClose} />
    </div>
  </dialog>;
}

function FormActions({ busy, cancel, label, disabled = false }) {
  return <div className="col-span-full mt-2 flex flex-wrap justify-end gap-2 border-t border-portal-border pt-4">
    <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancel</button>
    <button disabled={busy || disabled}>{busy ? "Saving…" : label}</button>
  </div>;
}

export function EmployeeForm({ employee, departments, busy, save, cancel }) {
  return <form className="max-w-none gap-4 sm:grid-cols-2" onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void save({
      code: fields.get("code"), name: fields.get("name"), designation: fields.get("designation") || null,
      startDate: fields.get("startDate"), endDate: fields.get("endDate") || null,
      departmentId: fields.get("departmentId") || null,
      ...(!employee ? { email: fields.get("email") } : {}),
    });
  }}>
    <label>Full name<input name="name" defaultValue={employee?.name} required /></label>
    <label>Employee code<input name="code" defaultValue={employee?.code} maxLength={32} required /></label>
    <label>Designation<input name="designation" defaultValue={employee?.designation || ""} /></label>
    <label>Department<select name="departmentId" defaultValue={employee?.department?.id || ""}>
      <option value="">Unassigned</option>{departments.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    <label>Start date<input name="startDate" type="date" defaultValue={employee?.startDate} required /></label>
    <label>End date <span className="text-xs font-normal text-portal-muted">Optional</span><input name="endDate" type="date" defaultValue={employee?.endDate || ""} /></label>
    {!employee && <label className="sm:col-span-2">Work email<input name="email" type="email" required /></label>}
    {employee && <p className="m-0 text-sm text-portal-muted sm:col-span-2">Work email: {employee.email}</p>}
    <FormActions busy={busy} cancel={cancel} label={employee ? "Save profile" : "Create employee"} />
  </form>;
}

export function ManagerForm({ session, employee, busy, save, cancel }) {
  const [manager, setManager] = useState(employee.manager);
  return <form className="max-w-none gap-4" onSubmit={(event) => {
    event.preventDefault();
    void save({ managerId: new FormData(event.currentTarget).get("managerId").trim() || null });
  }}>
    <div className="rounded-md border border-portal-border bg-portal-surface p-3">
      <p className="m-0 text-xs font-semibold text-portal-muted">Current reporting manager</p>
      <p className="m-0 mt-1 font-semibold">{employee.manager?.name || "Unassigned"}</p>
    </div>
    <p className="m-0 text-sm text-portal-muted">Choose an active employee with the Manager role, or select No manager to remove the assignment.</p>
    <EmployeePicker session={session} name="managerId" label="Reporting manager" emptyLabel="No manager" initial={employee.manager}
      exclude={employee.id} eligible={(candidate) => candidate.active && candidate.roles?.includes("MANAGER")} onSelect={setManager} />
    {manager && <div className="rounded-md border border-portal-tint-strong bg-portal-tint p-3 text-sm"><strong>Selected manager</strong><p className="m-0 mt-1">{manager.name} · {manager.code}</p></div>}
    <FormActions busy={busy} cancel={cancel} label="Save manager" />
  </form>;
}

export function ProjectForm({ employee, projects, clients, busy, save, cancel }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(() => employee.projects.map(({ id }) => id));
  const allProjects = [...new Map([...employee.projects, ...projects].map((project) => [project.id, project])).values()]
    .sort((a, b) => a.name.localeCompare(b.name));
  const visible = allProjects.filter((project) => project.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const clientNames = new Map(clients.map(({ id, name }) => [id, name]));
  return <form className="max-w-none gap-4" onSubmit={(event) => { event.preventDefault(); void save({ projectIds: selected }); }}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="m-0 font-semibold text-portal-header">{selected.length} selected <span className="text-xs font-normal text-portal-muted">of up to 50</span></p>
      <button type="button" className="text-button text-xs" disabled={busy || !selected.length} onClick={() => setSelected([])}>Clear selection</button>
    </div>
    <label>Search projects<input type="search" placeholder="Enter a project name" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="max-h-64 overflow-y-auto rounded-md border border-portal-border" role="group" aria-label="Available projects">
      {visible.length ? visible.map((project) => {
        const checked = selected.includes(project.id);
        return <label key={project.id} className={`flex cursor-pointer items-center gap-3 border-b border-portal-border p-3 last:border-b-0 ${checked ? "bg-portal-tint" : "hover:bg-portal-surface"}`}>
          <input type="checkbox" checked={checked} disabled={busy || (!checked && selected.length >= 50)} onChange={() => setSelected((previous) =>
            checked ? previous.filter((id) => id !== project.id) : [...previous, project.id])} />
          <span className="min-w-0 flex-1"><span className="block wrap-anywhere font-semibold">{project.name}</span>{clientNames.has(project.clientId) && <span className="block text-xs text-portal-muted">{clientNames.get(project.clientId)}</span>}</span>
          {checked && <span className="ui-badge badge-info shrink-0">Selected</span>}
        </label>;
      }) : <p className="m-0 p-4 text-center text-portal-muted">{query ? "No projects match your search." : "No projects are available."}</p>}
    </div>
    <FormActions busy={busy} cancel={cancel} label="Save projects" disabled={selected.length > 50} />
  </form>;
}

export function OrganizationForm({ clients, busy, save, cancel }) {
  const [kind, setKind] = useState("departments");
  return <form className="max-w-none gap-4" onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void save({ kind, body: { name: fields.get("name"), ...(kind === "projects" ? { clientId: fields.get("clientId") } : {}) } });
  }}>
    <label>Record type<select value={kind} onChange={(event) => setKind(event.target.value)}>
      <option value="departments">Department</option><option value="clients">Client</option><option value="projects">Project</option>
    </select></label>
    {kind === "projects" && <label>Client<select name="clientId" required><option value="">Choose a client</option>
      {clients.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>}
    <label>Name<input name="name" required /></label>
    <FormActions busy={busy} cancel={cancel} label="Create record" />
  </form>;
}
