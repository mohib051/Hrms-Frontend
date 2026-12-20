import { useState } from "react";
import { Panel, Status, Table } from "./common.jsx";
import { AdminHeading, Badge, EmployeePicker, Metrics } from "./adminUi.jsx";
import Icon from "./Icon.jsx";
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
  return <><AdminHeading title={portal === "admin" ? "Organization attendance" : "Team attendance"} description="Review attendance and outstanding work requests." /><Panel title="Attendance overview">
    <Status result={result} />
    {result.data && <>
      <p className="text-portal-muted">{result.data.workDate} · {result.data.timezone}</p>
      <Metrics values={[["Active employees", result.data.activeEmployees], ["Attendance corrections", result.data.pending.corrections], ["Leave approvals", result.data.pending.leave], ["Timesheets pending", result.data.pending.timesheets]]} />
      <Table headings={["Employee", "Status", "Attendance", "Approved leave"]}>
        {result.data.items.map((row) => <tr key={row.employeeId}>
          <td><strong>{row.name}</strong><span className="block text-xs text-portal-muted">{row.code}</span></td><td><Badge tone={row.active ? "positive" : "neutral"}>{row.active ? "Active" : "Inactive"}</Badge></td>
          <td><Badge tone={row.open ? "positive" : row.punched ? "info" : row.scheduled ? "pending" : "neutral"}>{row.open ? "Open session" : row.punched ? "Recorded" : row.scheduled ? "Not punched in" : "Non-working day"}</Badge></td><td>{row.leaveUnits / 2} days</td>
        </tr>)}
      </Table>
      <div className="mt-3 flex flex-wrap gap-2 [&>button]:mt-0">
        {cursor && <button className="secondary" onClick={() => setCursor("")}>First page</button>}
        {result.data.nextCursor && <button onClick={() => setCursor(result.data.nextCursor)}>Next page</button>}
      </div>
    </>}
  </Panel></>;
}

export function LeaveAdmin({ session }) {
  const command = useCommand(session);
  const types = useRemote(session, "/leaves/types", command.revision);
  const policies = useRemote(session, "/leave-policies", command.revision);
  const [adjustment, setAdjustment] = useState(() => crypto.randomUUID());
  const options = types.data?.items.map(({ id, name }) => <option key={id} value={id}>{name}</option>);
  return <>
    <AdminHeading title="Leave policies" description="Configure leave types, annual entitlements and employee balance adjustments." />
    {command.message && <p role="status" className="feedback feedback-info">{command.message}</p>}
    <div className="grid items-start gap-4 xl:grid-cols-2">
    <Panel title="Leave types">
      <Status result={types} />
      {!!types.data?.items.length && <Table headings={["Leave type", "Code"]}>{types.data.items.map(({ id, code, name }) => <tr key={id}><td>{name}</td><td><code>{code}</code></td></tr>)}</Table>}
      <form className="mt-4 max-w-none" onSubmit={(event) => submit(event, (data, form) => command.run("/leaves/types", "POST",
        { code: data.get("code"), name: data.get("name"), balanceRequired: data.has("balanceRequired") }, { done: () => form.reset() }))}>
        <label>Code<input name="code" maxLength={24} required /></label><label>Name<input name="name" maxLength={120} required /></label>
        <label className="flex items-center"><input type="checkbox" name="balanceRequired" defaultChecked /> Charge leave to a balance</label>
        <button disabled={command.busy}>Create leave type</button>
      </form>
    </Panel>
    <Panel title="Entitlement and accrual">
      <Status result={policies} />
      {!!policies.data?.items.length && <Table headings={["Leave type", "Allowance", "Accrual", "Effective date"]}>{policies.data.items.map((item) => <tr key={item.id}><td>{item.leaveType.name}</td><td>{item.annualUnits / 2} days</td><td>{human(item.accrual)}</td><td>{day(item.startsOn)}</td></tr>)}</Table>}
      <form className="mt-4 max-w-none" onSubmit={(event) => submit(event, (data) => command.run("/leave-policies", "POST", {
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
    </div>
    <Panel title="Opening balances and adjustments">
      <form className="max-w-none sm:grid-cols-2" onSubmit={(event) => submit(event, (data, form) => command.run("/leaves/ledger/adjust", "POST", {
        employeeId: data.get("employeeId").trim(), leaveTypeId: data.get("leaveTypeId"), year: Number(data.get("year")),
        units: Number(data.get("days")) * 2, reason: data.get("reason"), reference: adjustment,
      }, { done: () => { setAdjustment(crypto.randomUUID()); form.reset(); } }))}>
        <label>Employee ID<input name="employeeId" required /></label>
        <label>Leave type<select name="leaveTypeId" required><option value="">Choose a type</option>{options}</select></label>
        <label>Year<input type="number" min="2000" max="2099" name="year" defaultValue={localDay().slice(0, 4)} required /></label>
        <label>Days to add or deduct<input type="number" step=".5" min="-366" max="366" name="days" required /></label>
        <label>Reason<input name="reason" maxLength={2000} required /></label>
        <button className="self-end" disabled={command.busy}>Post adjustment</button>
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
    <AdminHeading title="Imports" description="Upload historical timesheet workbooks and review the records before importing." />
    <div className="grid items-start gap-4 xl:grid-cols-2">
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
          <span id="import-month-hint" className="text-xs text-portal-muted">Choose the month shown in the workbook’s daily rows.</span>
        </label>
        <label>Worksheet name (optional)<input name="sheet" maxLength={31} aria-describedby="import-sheet-hint" />
          <span id="import-sheet-hint" className="text-xs text-portal-muted">Leave blank to use the first worksheet, or enter the exact Excel tab name.</span>
        </label>
        <label>Workbook<input type="file" name="workbook" accept=".xlsx" required /></label>
        <button disabled={command.busy}>Generate preview</button>
      </form>
      {command.message && <p role="status" className="feedback feedback-info">{command.message}</p>}
    </Panel>
    <Panel title="Import batches">
      <Status result={batches} />
      {!!batches.data?.items.length && <Table headings={["Employee", "Month", "Status", "Action"]}>{batches.data.items.map((item) => <tr key={item.id}>
        <td>{item.employee.name}</td><td>{item.month}</td><td><Badge>{human(item.status)}</Badge></td><td><button className="secondary" onClick={() => open(item.id)}>View</button></td>
      </tr>)}</Table>}
      {cursor && <button className="secondary" onClick={() => setCursor("")}>First page</button>}
      {batches.data?.nextCursor && <button onClick={() => setCursor(batches.data.nextCursor)}>Next page</button>}
    </Panel>
    </div>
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
  return <><AdminHeading title="Notifications" description="Review updates and requests requiring your attention." /><Panel title="Inbox">
    <Status result={result} />
    {result.data?.items.map((item) => <div key={item.id} className="flex flex-wrap items-start gap-3 border-b border-portal-border py-3">
      <span className={`rounded-md p-2 ${item.readAt ? "bg-portal-surface text-portal-muted" : "bg-portal-tint text-portal-action"}`}><Icon name="notifications" /></span>
      <div className="min-w-0 flex-1"><p className="m-0 font-medium wrap-anywhere">{item.message}</p><p className="mb-0 mt-1 text-xs text-portal-muted">{new Date(item.createdAt).toLocaleString()}</p>
      {item.type === "LEAVE_ADMIN" && identity.permissions.some(({ permission, scope }) => permission === "leave.read" && scope === "ORG") &&
        <a className="mr-3 text-sm font-semibold text-portal-action underline" href="/admin/approvals"
          onClick={(event) => navigate(event, "/admin/approvals")}>Open approvals</a>}</div>
      {!item.readAt && <button className="secondary text-xs" disabled={command.busy} onClick={() => command.run(`/notifications/${item.id}/read`, "PATCH")}>Mark read</button>}
    </div>)}
    {cursor && <button className="secondary mt-3" onClick={() => setCursor("")}>First page</button>}
    {result.data?.nextCursor && <button className="mt-3" onClick={() => setCursor(result.data.nextCursor)}>Next page</button>}
    <p role="status">{command.message}</p>
  </Panel></>;
}
