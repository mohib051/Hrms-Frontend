import { useState } from "react";
import { api } from "../api.js";
import { can } from "./access.js";
import { AdminCard, AdminHeading, Badge, Segments } from "./adminUi.jsx";
import { Status } from "./common.jsx";
import { useCommand, useRemote } from "./data.js";
import EmployeeOverview from "./EmployeeOverview.jsx";
import { EmployeeDialog, EmployeeForm, ManagerForm, ProjectForm } from "./EmployeeManagement.jsx";
import Icon from "./Icon.jsx";

function EmployeeDetails({ employee, showReference, onEdit, canEdit }) {
  return <AdminCard title="Employment information" actions={canEdit && <button type="button" className="secondary" onClick={onEdit}>
    <Icon name="edit" size={16} />Edit employee profile</button>}>
    <dl className="grid gap-x-8 gap-y-0 sm:grid-cols-2">
      {[["Full name", employee.name], ["Employee code", employee.code], ["Work email", employee.email],
        ["Designation", employee.designation || "Unassigned"], ["Department", employee.department?.name || "Unassigned"],
        ["Start date", employee.startDate], ["End date", employee.endDate || "—"]].map(([label, value]) => <div key={label} className="min-w-0 border-b border-portal-border py-3">
        <dt className="text-xs font-semibold text-portal-muted">{label}</dt><dd className="mt-1 font-medium wrap-anywhere">{value}</dd>
      </div>)}
    </dl>
    {showReference && <details className="text-xs text-portal-muted"><summary>Employee reference</summary><code>{employee.id}</code></details>}
  </AdminCard>;
}

function Assignments({ employee, canAssign, onManager, onProjects }) {
  return <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
    <AdminCard title="Reporting manager" actions={canAssign && <button type="button" className="secondary" onClick={onManager}><Icon name="edit" size={16} />Assign manager</button>}>
      <div className="flex items-center gap-3 rounded-md bg-portal-surface p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-portal-tint text-portal-action"><Icon name="profile" size={22} /></span>
        <div className="min-w-0"><p className="m-0 font-semibold wrap-anywhere">{employee.manager?.name || "No reporting manager"}</p>
          <p className="mb-0 mt-1 text-xs text-portal-muted">{employee.manager?.code || "Unassigned"}</p></div>
      </div>
    </AdminCard>
    <AdminCard title="Assigned projects" actions={canAssign && <button type="button" className="secondary" onClick={onProjects}><Icon name="plus" size={16} />Assign projects</button>}>
      {employee.projects.length ? <ul className="divide-y divide-portal-border">
        {employee.projects.map((project) => <li key={project.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-portal-tint text-portal-action"><Icon name="projects" /></span>
          <span className="min-w-0 font-medium wrap-anywhere">{project.name}</span>
        </li>)}
      </ul> : <div className="empty-state"><Icon name="projects" size={24} />No projects assigned.</div>}
      {employee.projects.length > 0 && <p className="mb-0 mt-3 border-t border-portal-border pt-3 text-xs text-portal-muted">{employee.projects.length} assigned {employee.projects.length === 1 ? "project" : "projects"}</p>}
    </AdminCard>
  </div>;
}

function AccountAccess({ employee, command, onChange, refreshing }) {
  function update(action, text) {
    void command.run(`/employees/${employee.id}/${action}`, "POST", undefined, { done: onChange, text });
  }
  return <AdminCard title="Account access">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-portal-border bg-portal-surface p-4">
      <div><p className="m-0 font-semibold">Current account status</p><p className="mb-0 mt-1 text-portal-muted">{employee.email}</p></div>
      <Badge tone={employee.active ? "positive" : "neutral"}>{employee.status}</Badge>
    </div>
    <div className="mt-4 space-y-3">
      {employee.active ? <>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-portal-border pb-3">
          <div><h3>Suspend account</h3><p className="m-0 text-sm text-portal-muted">Temporarily disable this employee's sign-in.</p></div>
          <button type="button" className="secondary" disabled={command.busy || refreshing} onClick={() => update("suspend", "Account suspended.")}>Suspend account</button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3>Deactivate account</h3><p className="m-0 text-sm text-portal-muted">Disable access for an inactive employee.</p></div>
          <button type="button" className="button-danger" disabled={command.busy || refreshing} onClick={() => {
            if (window.confirm(`Deactivate ${employee.name}?`)) update("deactivate", "Account deactivated.");
          }}>Deactivate account</button>
        </div>
      </> : <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3>Activate account</h3><p className="m-0 text-sm text-portal-muted">Enable sign-in for this employee.</p></div>
        <button type="button" disabled={command.busy || refreshing} onClick={() => update("activate", "Account activated. Employee can sign in.")}>Activate account</button>
      </div>}
    </div>
    {command.message && <p role="status" className="feedback feedback-info mt-4">{command.message}</p>}
  </AdminCard>;
}

export default function EmployeeProfile({ session, identity, employeeId, personal, catalog, catalogError, onRetryCatalog, navigate, onChanged }) {
  const [revision, setRevision] = useState(0);
  const [section, setSection] = useState("profile");
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState("");
  const result = useRemote(session, `/employees/${employeeId}`, revision, { keepPrevious: true });
  const accountCommand = useCommand(session);
  const employee = result.data;
  const manager = !personal && can(identity, "employee.read", "ASSIGNED");
  const canCreate = !personal && can(identity, "employee.create");
  const canEdit = canCreate && can(identity, "employee.update") && Boolean(catalog);
  const canAssign = canCreate && can(identity, "employee.assign") && Boolean(catalog);
  const activity = can(identity, "attendance.read", "ORG");
  const manageAccount = !personal && can(identity, "employee.manage_account") && identity.employeeId !== employee?.id;
  const tabs = [["profile", "Profile"], ["assignments", "Assignments"], ...(activity ? [["activity", "Activity"]] : []), ...(manageAccount ? [["account", "Account access"]] : [])];
  const activeSection = tabs.some(([id]) => id === section) ? section : "profile";

  function refresh() {
    setRevision((value) => value + 1);
    onChanged?.();
  }

  async function save(path, method, body, text) {
    await api(session, path, { method, body });
    setNotice(text);
    refresh();
  }

  return <div className="space-y-4">
    {personal && employee && <AdminHeading title="My profile" description="View your employment details and assignments." />}
    {!personal && <a className="inline-flex items-center gap-1.5 text-sm font-semibold text-portal-action hover:underline" href="/admin/employees" onClick={(event) => navigate(event, "/admin/employees")}><Icon name="back" size={16} />Back to employees</a>}
    {!employee ? <><AdminHeading title={personal ? "My profile" : "Employee profile"} /><AdminCard><Status result={result} />{result.error && <button type="button" className="secondary" onClick={refresh}>Retry</button>}</AdminCard></> : <>
      <section className="ui-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-portal-tint text-xl font-semibold text-portal-action" aria-hidden="true">{employee.name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
          <div className="min-w-0"><h1 className="m-0 wrap-anywhere">{employee.name}</h1><p className="mb-0 mt-1 text-portal-muted">{employee.code}{employee.designation && ` · ${employee.designation}`}{employee.department && ` · ${employee.department.name}`}</p></div>
        </div>
        <Badge tone={employee.active ? "positive" : employee.invitationPending ? "pending" : "neutral"}>{employee.status}</Badge>
      </section>
      {notice && <p className="feedback feedback-success" role="status">{notice}</p>}
      {result.error && <p className="feedback feedback-error" role="alert">{result.error} <button type="button" className="secondary" onClick={refresh}>Retry</button></p>}
      {catalogError && canCreate && <p className="feedback feedback-error" role="alert">{catalogError}<button type="button" className="secondary" onClick={onRetryCatalog}>Retry</button></p>}
      {!personal && <Segments label="Employee profile sections" options={tabs} value={activeSection} onChange={(value) => { setSection(value); setNotice(""); }} />}
      {(personal || activeSection === "profile") && <EmployeeDetails employee={employee} showReference={canCreate || manager} canEdit={canEdit && !result.pending} onEdit={() => setDialog("edit")} />}
      {(personal || activeSection === "assignments") && <Assignments employee={employee} canAssign={canAssign && !result.pending} onManager={() => setDialog("manager")} onProjects={() => setDialog("projects")} />}
      {activity && (personal || activeSection === "activity") && <EmployeeOverview session={session} employeeId={employee.id} />}
      {activeSection === "account" && manageAccount && <AccountAccess employee={employee} command={accountCommand} onChange={refresh} refreshing={result.pending} />}
      {dialog === "edit" && canEdit && <EmployeeDialog title="Edit employee profile" description={`Update employment details for ${employee.name}.`} onClose={() => setDialog(null)}
        form={EmployeeForm} formProps={{ employee, departments: catalog.departments }} onSave={(body) => save(`/employees/${employee.id}`, "PATCH", body, "Profile updated.")} />}
      {dialog === "manager" && canAssign && <EmployeeDialog title="Assign reporting manager" description={employee.name} onClose={() => setDialog(null)}
        form={ManagerForm} formProps={{ session, employee }} onSave={(body) => save(`/employees/${employee.id}/manager`, "PUT", body, "Manager updated.")} />}
      {dialog === "projects" && canAssign && <EmployeeDialog title="Assign projects" description={`Select projects for ${employee.name}.`} onClose={() => setDialog(null)}
        form={ProjectForm} formProps={{ employee, projects: catalog.projects, clients: catalog.clients }} onSave={(body) => save(`/employees/${employee.id}/projects`, "PUT", body, "Projects updated.")} />}
    </>}
  </div>;
}
