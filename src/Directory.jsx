import { useEffect, useState } from "react";
import { api } from "./api.js";
import { can } from "./work/access.js";
import { AdminHeading, Badge } from "./work/adminUi.jsx";
import { Status, Table } from "./work/common.jsx";
import EmployeeProfile from "./work/EmployeeProfile.jsx";
import { EmployeeDialog, EmployeeForm, OrganizationForm } from "./work/EmployeeManagement.jsx";
import Icon from "./work/Icon.jsx";

const catalogs = ["departments", "clients", "projects"];

function EmployeeTable({ employees, navigate }) {
  return <Table headings={["Employee", "Department", "Reporting manager", "Account status", "Action"]}>
    {employees.map((employee) => {
      const href = `/admin/employees/${employee.id}`;
      return <tr key={employee.id}>
        <td><div className="flex min-w-52 items-center gap-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-md bg-portal-tint font-semibold text-portal-action">
            {employee.name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
          </span>
          <div className="min-w-0"><a href={href} onClick={(event) => navigate(event, href)} className="block font-semibold text-portal-action hover:underline wrap-anywhere">{employee.name}</a>
            <span className="block text-xs text-portal-muted">{employee.code}{employee.designation && ` · ${employee.designation}`}</span>
          </div>
        </div></td>
        <td>{employee.department?.name || "Unassigned"}</td>
        <td>{employee.manager?.name || "Unassigned"}</td>
        <td><Badge tone={employee.active ? "positive" : employee.invitationPending ? "pending" : "neutral"}>{employee.status}</Badge></td>
        <td><a href={href} onClick={(event) => navigate(event, href)} className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-portal-action hover:underline" aria-label={`View profile for ${employee.name}`}>
          View profile<Icon name="chevron" size={14} />
        </a></td>
      </tr>;
    })}
  </Table>;
}

export default function Directory({ session, identity, portal, employeeId, navigate }) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [account, setAccount] = useState("");
  const [records, setRecords] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [revision, setRevision] = useState(0);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [directoryError, setDirectoryError] = useState("");
  const [catalogError, setCatalogError] = useState("");
  const [pageBusy, setPageBusy] = useState(false);
  const [dialog, setDialog] = useState(null);
  const personal = portal === "employee";
  const hr = !personal && can(identity, "employee.create");
  const adminDirectory = !personal && can(identity, "employee.read", "ORG");
  const params = new URLSearchParams({ search, ...(department ? { departmentId: department } : {}), ...(account ? { active: account } : {}) }).toString();

  useEffect(() => {
    if (personal) return;
    let active = true;
    api(session, `/employees?${params}`).then(
      (result) => { if (active) { setRecords({ ...result, params }); setDirectoryError(""); } },
      (error) => { if (active) setDirectoryError(error.message || "Could not load the directory."); },
    );
    return () => { active = false; };
  }, [session, params, revision, personal]);

  useEffect(() => {
    if (!hr) return;
    let active = true;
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
      (entries) => { if (active) { setCatalog(Object.fromEntries(entries)); setCatalogError(""); } },
      (error) => { if (active) setCatalogError(error.message || "Could not load departments, clients, and projects."); },
    );
    return () => { active = false; };
  }, [session, catalogRevision, hr]);

  const visibleRecords = records?.params === params ? records : null;
  function refreshList() { setRevision((value) => value + 1); }

  async function nextPage() {
    if (pageBusy || !visibleRecords?.nextCursor) return;
    setPageBusy(true);
    try {
      const next = await api(session, `/employees?${params}&cursor=${visibleRecords.nextCursor}`);
      setRecords((previous) => previous?.params === params && previous.nextCursor === visibleRecords.nextCursor
        ? { ...next, params, items: [...previous.items, ...next.items] } : previous);
    } catch (error) { setDirectoryError(error.message); }
    finally { setPageBusy(false); }
  }

  if (personal || employeeId) return <EmployeeProfile key={personal ? identity.employeeId : employeeId} session={session} identity={identity}
    employeeId={personal ? identity.employeeId : employeeId} personal={personal} catalog={catalog} catalogError={catalogError}
    onRetryCatalog={() => setCatalogRevision((value) => value + 1)} navigate={navigate} onChanged={refreshList} />;

  return <>
    <AdminHeading title={adminDirectory ? "Employees" : "My team"} description="Find employees and open their profiles, assignments and work history.">
      {hr && <div className="flex flex-wrap gap-2">
        <button type="button" className="secondary" disabled={!catalog} onClick={() => setDialog("organization")}><Icon name="settings" size={16} />Organization setup</button>
        <button type="button" disabled={!catalog} onClick={() => setDialog("add")}><Icon name="plus" size={17} />Add employee</button>
      </div>}
    </AdminHeading>
    {notice && <p className="feedback feedback-success" role="status">{notice}</p>}
    {catalogError && <p className="feedback feedback-error" role="alert">{catalogError}<button type="button" className="secondary" onClick={() => setCatalogRevision((value) => value + 1)}>Retry</button></p>}
    <section className="panel">
      <div className="card-heading"><h2>Employee directory</h2>{visibleRecords && <span className="text-xs text-portal-muted">{visibleRecords.items.length} {visibleRecords.items.length === 1 ? "employee" : "employees"} shown</span>}</div>
      <form key={`${department}-${account}-${search}`} className={`mb-4 max-w-none items-end rounded-md border border-portal-border bg-portal-surface p-3 ${adminDirectory ? "sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]" : "sm:grid-cols-[minmax(0,1fr)_auto]"}`} onSubmit={(event) => {
        event.preventDefault();
        const filters = new FormData(event.currentTarget);
        setDirectoryError("");
        setSearch(query.trim());
        setDepartment(filters.get("department") || "");
        setAccount(filters.get("account") || "");
        refreshList();
      }}>
        <label>Search employees<input type="search" maxLength={120} placeholder="Name, employee code or email" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        {adminDirectory && <>
          <label>Department<select name="department" defaultValue={department}><option value="">All departments</option><option value="unassigned">Unassigned</option>
            {catalog?.departments.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label>Account status<select name="account" defaultValue={account}><option value="">All accounts</option><option value="true">Active</option><option value="false">Inactive</option></select></label>
        </>}
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={pageBusy}>{adminDirectory ? "Apply filters" : "Search"}</button>
          {(search || department || account || query) && <button type="button" className="secondary" disabled={pageBusy} onClick={() => {
            setQuery(""); setSearch(""); setDepartment(""); setAccount(""); setDirectoryError(""); refreshList();
          }}>Clear</button>}
        </div>
      </form>
      <Status result={{ data: visibleRecords, pending: !visibleRecords && !directoryError, error: directoryError }} empty="No employees match the selected filters." />
      {visibleRecords?.items.length > 0 && <EmployeeTable employees={visibleRecords.items} navigate={navigate} />}
      {visibleRecords?.nextCursor && <button type="button" className="secondary mt-4" onClick={nextPage} disabled={pageBusy}>{pageBusy ? "Loading…" : "Load more employees"}</button>}
      {directoryError && <button type="button" className="secondary mt-3" onClick={refreshList}>Retry</button>}
    </section>
    {dialog === "add" && hr && catalog && <EmployeeDialog title="Add employee" description="Create an employee account and employment record." onClose={() => setDialog(null)} form={EmployeeForm} formProps={{ departments: catalog.departments }} onSave={async (body) => {
      const result = await api(session, "/employees", { method: "POST", body });
      setNotice(result.invitation === "ACTIVE" ? "Employee created and activated." : "Employee created. Activate the account from their profile.");
      refreshList();
    }} />}
    {dialog === "organization" && hr && catalog && <EmployeeDialog title="Organization setup" description="Create a department, client or project." onClose={() => setDialog(null)} form={OrganizationForm} formProps={{ clients: catalog.clients }} onSave={async ({ kind, body }) => {
      await api(session, `/${kind}`, { method: "POST", body });
      setNotice("Organization record created.");
      setCatalogRevision((value) => value + 1);
      refreshList();
    }} />}
  </>;
}
