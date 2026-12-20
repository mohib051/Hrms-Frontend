import { useState } from "react";
import { Panel, Status, Table } from "./common.jsx";
import { EmployeePicker } from "./adminUi.jsx";
import { day, hours, human, localDay, useCommand, useRemote } from "./data.js";

const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function submit(event, callback) {
  event.preventDefault();
  const form = event.currentTarget;
  callback(new FormData(form), form);
}

export function TeamHome({ session, portal }) {
  const [cursor, setCursor] = useState("");
  const result = useRemote(session, `/dashboard/${portal}${cursor ? `?cursor=${cursor}` : ""}`);
  return <Panel title={portal === "admin" ? "Organization attendance" : "Team attendance"}>
    <Status result={result} />
    {result.data && <>
      <p>{result.data.workDate} · {result.data.timezone} · {result.data.activeEmployees} active employees</p>
      <p>{result.data.pending.corrections} attendance corrections · {result.data.pending.leave} leave approvals · {result.data.pending.timesheets} timesheets pending</p>
      <Table headings={["Employee", "Status", "Attendance", "Approved leave"]}>
        {result.data.items.map((row) => <tr key={row.employeeId}>
          <td>{row.name} · {row.code}</td><td>{row.active ? "Active" : "Inactive"}</td>
          <td>{row.open ? "Open session" : row.punched ? "Recorded" : row.scheduled ? "Not punched in" : "Non-working day"}</td><td>{row.leaveUnits / 2} days</td>
        </tr>)}
      </Table>
      <div className="mt-3 flex flex-wrap gap-2 [&>button]:mt-0">
        {cursor && <button className="secondary" onClick={() => setCursor("")}>First page</button>}
        {result.data.nextCursor && <button onClick={() => setCursor(result.data.nextCursor)}>Next page</button>}
      </div>
    </>}
  </Panel>;
}

export function LeaveAdmin({ session }) {
  const command = useCommand(session);
  const types = useRemote(session, "/leaves/types", command.revision);
  const policies = useRemote(session, "/leave-policies", command.revision);
  const [adjustment, setAdjustment] = useState(() => crypto.randomUUID());
  const options = types.data?.items.map(({ id, name }) => <option key={id} value={id}>{name}</option>);
  return <>
    <p role="status">{command.message}</p>
    <Panel title="Leave types">
      <Status result={types} />
      {types.data?.items.map(({ id, code, name }) => <p key={id}>{name} · {code}</p>)}
      <form onSubmit={(event) => submit(event, (data, form) => command.run("/leaves/types", "POST",
        { code: data.get("code"), name: data.get("name"), balanceRequired: data.has("balanceRequired") }, { done: () => form.reset() }))}>
        <label>Code<input name="code" maxLength={24} required /></label><label>Name<input name="name" maxLength={120} required /></label>
        <label className="flex items-center"><input type="checkbox" name="balanceRequired" defaultChecked /> Charge leave to a balance</label>
        <button disabled={command.busy}>Create leave type</button>
      </form>
    </Panel>
    <Panel title="Entitlement and accrual">
      <Status result={policies} />
      {policies.data?.items.map((item) => <p key={item.id}>{item.leaveType.name} · {item.annualUnits / 2} days · {human(item.accrual)} · effective {day(item.startsOn)}</p>)}
      <form onSubmit={(event) => submit(event, (data) => command.run("/leave-policies", "POST", {
        leaveTypeId: data.get("leaveTypeId"), startsOn: data.get("startsOn"), annualUnits: Number(data.get("days")) * 2,
        accrual: data.get("accrual"), carryCapUnits: Number(data.get("carryDays")) * 2,
      }))}>
        <label>Leave type<select name="leaveTypeId" required><option value="">Choose a type</option>{options}</select></label>
        <label>Effective date<input type="date" name="startsOn" required /></label>
        <label>Annual entitlement in days<input type="number" step=".5" min="0" max="366" name="days" required /></label>
        <label>Accrual<select name="accrual"><option value="MANUAL">Manual allocation</option><option value="ANNUAL">Annual credit</option>
          <option value="MONTHLY">Monthly credit</option></select></label>
        <label>Maximum carry-forward days<input type="number" step=".5" min="0" max="366" name="carryDays" defaultValue="0" required /></label>
        <button disabled={command.busy}>Save policy</button>
      </form>
    </Panel>
    <Panel title="Opening balances and adjustments">
      <form onSubmit={(event) => submit(event, (data, form) => command.run("/leaves/ledger/adjust", "POST", {
        employeeId: data.get("employeeId").trim(), leaveTypeId: data.get("leaveTypeId"), year: Number(data.get("year")),
        units: Number(data.get("days")) * 2, reason: data.get("reason"), reference: adjustment,
      }, { done: () => { setAdjustment(crypto.randomUUID()); form.reset(); } }))}>
        <label>Employee ID<input name="employeeId" required /></label>
        <label>Leave type<select name="leaveTypeId" required><option value="">Choose a type</option>{options}</select></label>
        <label>Year<input type="number" min="2000" max="2099" name="year" defaultValue={localDay().slice(0, 4)} required /></label>
        <label>Days to add or deduct<input type="number" step=".5" min="-366" max="366" name="days" required /></label>
        <label>Reason<input name="reason" maxLength={2000} required /></label>
        <button disabled={command.busy}>Post adjustment</button>
      </form>
    </Panel>
  </>;
}

export function ImportAdmin({ session }) {
  const command = useCommand(session);
  const [selected, setSelected] = useState(null);
  const [excluded, setExcluded] = useState([]);
  const [cursor, setCursor] = useState("");
  const batches = useRemote(session, `/imports${cursor ? `?cursor=${cursor}` : ""}`, command.revision);
  const preview = useRemote(session, selected ? `/imports/${selected}/preview` : null, command.revision);
  function open(id) { setSelected(id); setExcluded([]); }
  return <>
    <Panel title="Import historical timesheets">
      <p>Choose an employee and month, then upload an XLSX workbook to review its rows before confirming.</p>
      <form onSubmit={(event) => submit(event, (data) => {
        const file = data.get("workbook");
        const query = new URLSearchParams({ filename: file.name, employeeId: data.get("employeeId"), month: data.get("month") });
        if (data.get("sheet").trim()) query.set("sheet", data.get("sheet").trim());
        void command.run(`/imports/timesheets?${query}`, "POST", new Blob([file], { type: mime }), {
          done: ({ id }) => open(id), text: "Workbook staged.",
        });
      })}>
        <EmployeePicker session={session} required />
        <label>Timesheet month<input name="month" type="month" required aria-describedby="import-month-hint" />
          <span id="import-month-hint" className="text-xs text-slate-600">Choose the month shown in the workbook’s daily rows.</span>
        </label>
        <label>Worksheet name (optional)<input name="sheet" maxLength={31} aria-describedby="import-sheet-hint" />
          <span id="import-sheet-hint" className="text-xs text-slate-600">Leave blank to use the first worksheet, or enter the exact Excel tab name.</span>
        </label>
        <label>Workbook<input type="file" name="workbook" accept=".xlsx" required /></label>
        <button disabled={command.busy}>Generate preview</button>
      </form>
      <p role="status">{command.message}</p>
    </Panel>
    <Panel title="Import batches">
      <Status result={batches} />
      {batches.data?.items.map((item) => <p key={item.id}><button className="secondary" onClick={() => open(item.id)}>
        {item.employee.name} · {item.month} · {human(item.status)}
      </button></p>)}
      {cursor && <button className="secondary" onClick={() => setCursor("")}>First page</button>}
      {batches.data?.nextCursor && <button onClick={() => setCursor(batches.data.nextCursor)}>Next page</button>}
    </Panel>
    {selected && <Panel title="Import preview">
      <Status result={preview} />
      {preview.data && <>
        <p>{preview.data.employee.name} · {preview.data.month} · {human(preview.data.status)}</p>
        <p>Reported total {hours(preview.data.metadata.sourceMinutes)} · Recomputed {hours(preview.data.metadata.computedMinutes)}</p>
        {preview.data.metadata.warnings?.length > 0 && <p>{preview.data.metadata.warnings.map(human).join(" · ")}</p>}
        <Table headings={["Date", "Hours", "Activity", "Warnings", "Include"]}>
          {preview.data.rows.map((row) => <tr key={row.id}>
            <td>{day(row.workDate)}</td><td>{hours(row.reportedMinutes)}</td><td>{row.activity || "—"}</td>
            <td>{[...(row.conflict ? ["Conflicting record"] : []), ...row.warnings.map(human)].join(" · ")}</td>
            <td>{preview.data.status === "NEEDS_REVIEW"
              ? <input type="checkbox" aria-label={`Include ${day(row.workDate)}`} disabled={row.conflict} checked={!row.conflict && !excluded.includes(day(row.workDate))}
                onChange={(event) => setExcluded((values) => event.target.checked
                  ? values.filter((value) => value !== day(row.workDate)) : [...values, day(row.workDate)])} />
              : row.accepted ? "Accepted" : "Excluded"}</td>
          </tr>)}
        </Table>
        {preview.data.status === "NEEDS_REVIEW" && <button className="mt-3" disabled={command.busy} onClick={() => {
          const excludedDates = [...new Set([...excluded, ...preview.data.rows.filter(({ conflict }) => conflict).map(({ workDate }) => day(workDate))])];
          if (window.confirm("Commit the selected historical rows?")) void command.run(`/imports/${selected}/confirm`, "POST", {
            expectedVersion: preview.data.version, excludedDates,
          });
        }}>Confirm import</button>}
        {preview.data.status === "COMPLETED" && <form className="mt-3" onSubmit={(event) => submit(event, (data) => {
          if (window.confirm("Reverse this historical batch?")) void command.run(`/imports/${selected}/reverse`, "POST", { reason: data.get("reason") });
        })}>
          <label>Reason for reversal<input name="reason" required maxLength={2000} /></label><button disabled={command.busy}>Reverse import</button>
        </form>}
        <p role="status">{command.message}</p>
      </>}
    </Panel>}
  </>;
}

export function Notifications({ session, identity, navigate }) {
  const command = useCommand(session);
  const [cursor, setCursor] = useState("");
  const result = useRemote(session, `/notifications${cursor ? `?cursor=${cursor}` : ""}`, command.revision);
  return <Panel title="Notifications">
    <Status result={result} />
    {result.data?.items.map((item) => <div key={item.id} className="border-b border-portal-border py-2">
      <p>{item.message} · {new Date(item.createdAt).toLocaleString()}</p>
      {item.type === "LEAVE_ADMIN" && identity.permissions.some(({ permission, scope }) => permission === "leave.read" && scope === "ORG") &&
        <a className="mr-3 text-sm font-semibold text-portal-action underline" href="/admin/approvals"
          onClick={(event) => navigate(event, "/admin/approvals")}>Open approvals</a>}
      {!item.readAt && <button className="secondary" disabled={command.busy} onClick={() => command.run(`/notifications/${item.id}/read`, "PATCH")}>Mark read</button>}
    </div>)}
    {cursor && <button className="secondary mt-3" onClick={() => setCursor("")}>First page</button>}
    {result.data?.nextCursor && <button className="mt-3" onClick={() => setCursor(result.data.nextCursor)}>Next page</button>}
    <p role="status">{command.message}</p>
  </Panel>;
}
