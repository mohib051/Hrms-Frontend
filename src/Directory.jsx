import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import EmployeeOverview from "./work/EmployeeOverview.jsx";
import { AdminHeading, Badge, EmployeePicker } from "./work/adminUi.jsx";
import { Table } from "./work/common.jsx";

const catalogs = ["departments", "clients", "projects"];

function profileFields(form) {
  return {
    code: form.get("code"), name: form.get("name"), startDate: form.get("startDate"),
    designation: form.get("designation") || null, departmentId: form.get("departmentId") || null,
    endDate: form.get("endDate") || null,
  };
}

function EmployeeFields({ employee, departments }) {
  return <>
    <label>Employee code<input name="code" defaultValue={employee?.code} maxLength={32} required /></label>
    <label>Full name<input name="name" defaultValue={employee?.name} required /></label>
    <label>Designation<input name="designation" defaultValue={employee?.designation || ""} /></label>
    <label>Start date<input name="startDate" type="date" defaultValue={employee?.startDate} required /></label>
    <label>End date<input name="endDate" type="date" defaultValue={employee?.endDate || ""} /></label>
    <label>Department<select name="departmentId" defaultValue={employee?.department?.id || ""}>
      <option value="">Unassigned</option>
      {departments.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>
  </>;
}

export default function Directory({ session, identity, portal, page }) {
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [records, setRecords] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pageBusy, setPageBusy] = useState(false);
  const [kind, setKind] = useState("departments");
  const [directoryError, setDirectoryError] = useState("");
  const [department, setDepartment] = useState("");
  const [account, setAccount] = useState("");
  const profileHeading = useRef(null);
  const personal = portal === "employee";
  const hr = portal !== "manager" && !personal && identity.privilegedSession && identity.roles.includes("HR_ADMIN");
  const sys = !personal && portal !== "manager" && identity.privilegedSession && identity.roles.includes("SYSTEM_ADMIN");
  const manager = !personal && identity.privilegedSession && identity.roles.includes("MANAGER");
  const codeOnboarding = identity.emailCodeOnboarding;
  const adminDirectory = hr && page === "employees";
  const params = new URLSearchParams({
    search, ...(personal ? { employeeId: identity.employeeId } : {}),
    ...(department ? { departmentId: department } : {}), ...(account ? { active: account } : {}),
  }).toString();

  useEffect(() => {
    let active = true;
    api(session, `/employees?${params}`).then(
      (result) => { if (active) { setRecords({ ...result, params }); setDirectoryError(""); } },
      () => { if (active) setDirectoryError("Could not load the directory."); },
    );
    return () => { active = false; };
  }, [session, params, revision]);

  useEffect(() => {
    let active = true;
    if (hr) {
      Promise.all(catalogs.map(async (path) => {
        const items = [];
        let cursor;
        do {
          const page = await api(session, `/${path}${cursor ? `?cursor=${cursor}` : ""}`);
          items.push(...page.items);
          cursor = page.nextCursor;
        } while (cursor);
        return [path, items];
      })).then(
        (entries) => { if (active) setCatalog(Object.fromEntries(entries)); },
        () => { if (active) setMessage("Could not load departments, clients, and projects."); },
      );
    }
    return () => { active = false; };
  }, [session, revision, hr]);

  async function nextPage() {
    setPageBusy(true);
    try {
      const next = await api(session, `/employees?${params}&cursor=${records.nextCursor}`);
      setRecords((previous) => previous?.params === params && previous.nextCursor === records.nextCursor
        ? { ...next, params, items: [...previous.items, ...next.items] } : previous);
    } catch (error) {
      setDirectoryError(error.message);
    } finally {
      setPageBusy(false);
    }
  }

  async function mutate(path, method, body, success, refreshSelected = false) {
    setBusy(true);
    setMessage("");
    try {
      const result = await api(session, path, { method, body });
      setMessage(typeof success === "function" ? success(result) : success);
      setRevision((value) => value + 1);
      if (refreshSelected) setSelected(await api(session, `/employees/${selected.id}`));
      return true;
    } catch (error) {
      setMessage(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function submit(event, action) {
    event.preventDefault();
    const form = event.currentTarget;
    void action(new FormData(form), form);
  }

  const visibleRecords = records?.params === params ? records : null;
  function openProfile(employee) {
    setSelected(employee);
    if (adminDirectory) requestAnimationFrame(() => profileHeading.current?.focus());
  }

  return <>
    {adminDirectory && <AdminHeading title="Employees" description="Find an employee and review their profile, assignments, and work history.">
      {catalog && <a href="#add-employee" className="rounded-lg bg-portal-action px-4 py-2 text-sm font-semibold text-white">
        {codeOnboarding ? "Add employee" : "Invite employee"}
      </a>}
    </AdminHeading>}
    <p role="status">{message}</p>
    <section className={adminDirectory
      ? "panel rounded-2xl border-slate-200 shadow-sm [&_thead]:bg-slate-50 [&_tbody>tr:hover]:bg-slate-50" : "panel"}>
      <h2>{hr ? "Employee directory" : manager ? "My team" : "My profile"}</h2>
      {(hr || manager) && <form className={adminDirectory ? "mb-4 max-w-none items-end sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]" : "inline"} onSubmit={(event) => {
        event.preventDefault();
        const filters = new FormData(event.currentTarget);
        setSearch(query.trim());
        setDepartment(filters.get("department") || "");
        setAccount(filters.get("account") || "");
      }}>
        <label>Search<input type="search" maxLength={120} placeholder="Name, code, or email" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        {adminDirectory && <>
          <label>Department<select name="department"><option value="">All departments</option><option value="unassigned">Unassigned</option>
            {catalog?.departments.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label>Account<select name="account"><option value="">All accounts</option><option value="true">Active</option><option value="false">Inactive</option></select></label>
        </>}
        <button disabled={pageBusy}>{adminDirectory ? "Apply filters" : "Search"}</button>
      </form>}
      {directoryError && <p role="alert">{directoryError}</p>}
      {!visibleRecords && !directoryError && <p role="status">Loading employees…</p>}
      {visibleRecords?.items.length === 0 && <p>No employees found.</p>}
      {adminDirectory && visibleRecords?.items.length > 0 ? <Table headings={["Employee", "Department", "Manager", "Account"]}>
        {visibleRecords.items.map((employee) => <tr key={employee.id} className={selected?.id === employee.id ? "bg-indigo-50/60" : ""}>
          <td><button type="button" aria-current={selected?.id === employee.id ? "true" : undefined} disabled={busy} onClick={() => openProfile(employee)}
            className="border-0 bg-transparent p-0 text-left font-semibold text-portal-action underline-offset-4 hover:underline">{employee.name}</button>
            <span className="block text-xs text-slate-600">{employee.code}{employee.designation && ` · ${employee.designation}`}</span></td>
          <td>{employee.department?.name || "Unassigned"}</td><td>{employee.manager?.name || "Unassigned"}</td>
          <td><Badge tone={employee.active ? employee.invitationPending ? "pending" : "positive" : "neutral"}>
            {employee.active ? employee.invitationPending ? "Sign-in setup pending" : "Active" : "Inactive"}
          </Badge></td>
        </tr>)}
      </Table> : <ul className="records">
        {visibleRecords?.items.map((employee) => <li key={employee.id}>
          <button className="secondary" disabled={busy} onClick={() => openProfile(employee)}>
            {employee.name} · {employee.code}
          </button>
          <span>{employee.active ? "Active" : "Inactive"}</span>
        </li>)}
      </ul>}
      {visibleRecords?.nextCursor && <button className="secondary mt-3" onClick={nextPage} disabled={pageBusy}>Load more employees</button>}
    </section>

    {selected && <section className="panel" key={selected.id} id="employee-profile">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div><h2 ref={profileHeading} tabIndex={-1} className="m-0 scroll-mt-4">{selected.name}</h2>
          <p className="mt-1 mb-0 text-sm text-slate-600">{selected.code}{selected.designation && ` · ${selected.designation}`}</p></div>
        <Badge tone={selected.active ? "positive" : "neutral"}>{selected.active ? "Active account" : "Inactive account"}</Badge>
      </div>
      <dl className="my-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ["Work email", selected.email], ["Department", selected.department?.name || "Unassigned"],
          ["Reports to", selected.manager?.name || "Unassigned"], ["Start date", selected.startDate],
          ["End date", selected.endDate || "—"], ["Projects", selected.projects.map(({ name }) => name).join(", ") || "Unassigned"],
          ...(adminDirectory ? [["Sign-in setup", selected.invitationPending ? "Pending setup" : "Identity linked"]] : []),
        ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3">
          <dt className="text-xs font-semibold text-slate-600">{label}</dt><dd className="mt-1 text-sm wrap-anywhere">{value}</dd>
        </div>)}
      </dl>
      {(hr || manager) && <details className="text-xs text-slate-600"><summary>Employee reference</summary><code>{selected.id}</code></details>}
      {(hr || manager) && <EmployeeOverview session={session} employeeId={selected.id} />}
      {hr && catalog && <>
        <details><summary>Edit employee profile</summary>
          <form onSubmit={(event) => submit(event, (form) => mutate(`/employees/${selected.id}`, "PATCH",
            profileFields(form), "Profile updated.", true))}>
            <EmployeeFields employee={selected} departments={catalog.departments} />
            <button disabled={busy}>Save profile</button>
          </form>
        </details>
        <details><summary>Assign manager</summary>
          <form onSubmit={(event) => submit(event, (form) => mutate(`/employees/${selected.id}/manager`, "PUT",
            { managerId: form.get("managerId").trim() || null }, "Manager updated.", true))}>
            <EmployeePicker key={selected.manager?.id || "unassigned"} session={session} name="managerId" label="Manager"
              initial={selected.manager} emptyLabel="No manager" exclude={selected.id} />
            <button disabled={busy}>Save manager</button>
          </form>
        </details>
        <details><summary>Assign projects</summary>
          <form onSubmit={(event) => submit(event, (form) => mutate(`/employees/${selected.id}/projects`, "PUT",
            { projectIds: form.getAll("projects") }, "Projects updated.", true))}>
            <label>Projects<select name="projects" multiple defaultValue={selected.projects.map(({ id }) => id)}>
              {catalog.projects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <button disabled={busy}>Save projects</button>
          </form>
        </details>
        {selected.active && <button className="secondary" disabled={busy} onClick={() => mutate(
          `/employees/${selected.id}/invite`, "POST", undefined,
          ({ invitation }) => invitation === "CODE_READY" ? "Employee can request a sign-in code." : "Invitation sent.", true,
        )}>{codeOnboarding ? "Enable email-code sign-in" : "Send invitation"}</button>}
        {identity.employeeId !== selected.id && <button className="secondary" disabled={busy} onClick={() => {
          if (window.confirm(`Block HRMS access for ${selected.name}?`)) void mutate(
            `/employees/${selected.id}/deactivate`, "POST", undefined,
            ({ provider }) => provider === "PENDING"
              ? "HRMS access blocked. Provider update pending. Retry from this profile."
              : "HRMS access blocked.", true,
          );
        }}>{selected.active ? "Deactivate account" : "Retry provider deactivation"}</button>}
        {!selected.active && <button className="secondary" disabled={busy} onClick={() => {
          if (window.confirm(`Restore HRMS access for ${selected.name}?`)) void mutate(
            `/employees/${selected.id}/reactivate`, "POST", undefined, "Access restored. The employee must sign in again.", true,
          );
        }}>Reactivate account</button>}
      </>}
    </section>}

    {hr && catalog && <>
      <section className="panel scroll-mt-4" id="add-employee">
        <h2>{codeOnboarding ? "Add employee" : "Invite employee"}</h2>
        <form onSubmit={(event) => submit(event, async (form, element) => {
          const saved = await mutate("/employees", "POST", { ...profileFields(form), email: form.get("email") },
            ({ invitation }) => {
              if (invitation === "CODE_READY") return "Employee created. They can request a sign-in code.";
              if (invitation === "SENT") return "Employee invited.";
              return "Employee created. Retry sign-in setup from their profile.";
            });
          if (saved) element.reset();
        })}>
          <EmployeeFields departments={catalog.departments} />
          <label>Work email<input name="email" type="email" required /></label>
          <button disabled={busy}>{codeOnboarding ? "Create employee" : "Create and invite"}</button>
        </form>
      </section>
      <section className="panel">
        <h2>Organization setup</h2>
        <form onSubmit={(event) => submit(event, async (form, element) => {
          const saved = await mutate(`/${kind}`, "POST", {
            name: form.get("name"), ...(kind === "projects" ? { clientId: form.get("clientId") } : {}),
          }, "Organization record created.");
          if (saved) element.reset();
        })}>
          <label>Record type<select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="departments">Department</option><option value="clients">Client</option><option value="projects">Project</option>
          </select></label>
          {kind === "projects" && <label>Client<select name="clientId" required>
            <option value="">Choose a client</option>
            {catalog.clients.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>}
          <label>Name<input name="name" required /></label>
          <button disabled={busy}>Create record</button>
        </form>
      </section>
    </>}

    {sys && <section className="panel">
      <h2>Manage roles</h2>
      <form onSubmit={(event) => submit(event, (form) => mutate(
        `/employees/${encodeURIComponent(form.get("employeeId").trim())}/roles`, "PUT",
        { additionalRoles: form.getAll("roles") }, "Roles updated.",
      ))}>
        <label>Employee ID<input name="employeeId" required /></label>
        <fieldset><legend>Replace additional roles</legend>
          {["MANAGER", "HR_ADMIN", "SYSTEM_ADMIN"].map((role) => <label key={role}>
            <input type="checkbox" name="roles" value={role} /> {role.replaceAll("_", " ")}
          </label>)}
        </fieldset>
        <button disabled={busy}>Save roles</button>
      </form>
    </section>}
  </>;
}
