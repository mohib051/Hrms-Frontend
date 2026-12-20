import { useState } from "react";
import { api } from "../api.js";
import { currentMonth, useRemote } from "./data.js";
import { Status, Table } from "./common.jsx";
import { TimesheetGrid } from "./EmployeeTimesheets.jsx";
import { can } from "./access.js";
import { AdminHeading, Badge } from "./adminUi.jsx";

export function Projects({ session, identity }) {
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const result = useRemote(session, "/projects", revision);
  return <><AdminHeading title="Projects" description="View and manage projects available to your account." /><section className="panel"><h2>Project list</h2><Status result={result} />{message && <p className="feedback feedback-info" role="status">{message}</p>}
    {result.data?.items.map((project) => <form key={`${project.id}-${revision}`} className="max-w-none items-end border-b border-portal-border py-3 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={async (event) => {
      event.preventDefault(); const name = new FormData(event.currentTarget).get("name");
      try { await api(session, `/projects/${project.id}`, { method: "PATCH", body: { name } }); setRevision((value) => value + 1); setMessage("Project updated."); }
      catch (error) { setMessage(error.message); }
    }}><label>Project name<input name="name" defaultValue={project.name} required maxLength={120} readOnly={!can(identity,"project.manage_assigned")} /></label>
      {can(identity,"project.manage_assigned") && <button>Save</button>}</form>)}
  </section></>;
}

function Draft({ session, id }) {
  const [edits, setEdits] = useState({});
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const result = useRemote(session, `/timesheets/${id}/editable`, revision);
  const data = result.data;
  return <section className="panel"><h2>Editable timesheet</h2><Status result={result} />
    {data && <form className="max-w-none" onSubmit={async (event) => {
      event.preventDefault(); setBusy(true);
      try {
        const rows = Object.entries(edits).map(([workDate, { hours, ...fields }]) => ({ workDate, ...fields, ...(hours === undefined ? {} : { totalMinutes: Math.round(Number(hours) * 60) }) }));
        await api(session, `/timesheets/${id}/editable`, { method: "PATCH", body: { expectedVersion: data.version, expectedDraftVersion: data.draftVersion, rows } });
        setEdits({}); setRevision((value) => value + 1); setMessage("Draft saved. Employee must submit the revised timesheet.");
      } catch (error) { setMessage(error.message); } finally { setBusy(false); }
    }}><p>{data.report.employee.name} · {data.month}</p><TimesheetGrid report={data.report} edits={edits} onEdit={(day, field, value) => setEdits((previous) => ({ ...previous, [day]: { ...previous[day], [field]: value } }))} />
      <button disabled={busy || !Object.keys(edits).length}>Save draft</button></form>}
    <p role="status">{message}</p>
  </section>;
}

export function AssignedTimesheets({ session }) {
  const [month, setMonth] = useState(currentMonth);
  const [selected, setSelected] = useState(null);
  const result = useRemote(session, `/timesheets?view=editable&month=${month}`);
  return <><AdminHeading title="Timesheet drafts" description="Review and update editable timesheets for assigned employees." /><section className="panel"><div className="card-heading"><h2>Assigned timesheet drafts</h2><label>Month<input type="month" value={month} onChange={(event) => { setMonth(event.target.value); setSelected(null); }} /></label></div>
    <Status result={result} empty="No editable timesheets for this month." />
    {result.data?.items.length > 0 && <Table headings={["Employee", "Month", "Status", "Action"]}>{result.data.items.map((item) => <tr key={item.id}>
      <td>{item.employee.name}</td><td>{item.month}</td><td><Badge>{item.state}</Badge></td><td><button className="secondary" onClick={() => setSelected(item.id)}>Edit draft</button></td></tr>)}</Table>}
  </section>{selected && <Draft key={selected} session={session} id={selected} />}</>;
}
