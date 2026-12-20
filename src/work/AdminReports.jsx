import { useState } from "react";
import { download } from "../api.js";
import { can } from "./access.js";
import { AdminCard, AdminHeading, Badge, EmployeePicker, Metrics } from "./adminUi.jsx";
import { Status, Table } from "./common.jsx";
import { currentMonth, hours, human, useRemote } from "./data.js";

function Pages({ cursor, setCursor, next, busy }) {
  if (!cursor && !next) return null;
  return <div className="mt-4 flex flex-wrap gap-2 [&>button]:mt-0">
    {cursor && <button type="button" className="secondary text-sm" disabled={busy} onClick={() => setCursor("")}>First page</button>}
    {next && <button type="button" className="secondary text-sm" disabled={busy} onClick={() => setCursor(next)}>Next page</button>}
  </div>;
}

export function Reports({ session, identity }) {
  const [params, setParams] = useState(() => ({ month: currentMonth(), source: "ALL" }));
  const reportTypes = [["attendance", "Attendance", "attendance.read"], ["leaves", "Leave", "leave.read"], ["timesheets", "Timesheets", "timesheet.read"]]
    .filter(([, , permission]) => can(identity, permission, "ORG") || can(identity, permission, "ASSIGNED"));
  const [kind, setKind] = useState(reportTypes[0]?.[0] || "attendance");
  const [formKind, setFormKind] = useState(reportTypes[0]?.[0] || "attendance");
  const [cursor, setCursor] = useState("");
  const [exportError, setExportError] = useState("");
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
  if (cursor) query.set("cursor", cursor);
  const path = `/reports/${kind}?${query}`;
  const report = useRemote(session, path);
  const hr = can(identity, "directory.read");
  const departments = useRemote(session, hr ? "/departments" : null);
  const clients = useRemote(session, hr ? "/clients" : null);
  const projects = useRemote(session, hr ? "/projects" : null);
  const items = report.data?.items || [];
  const attendance = kind === "attendance";
  const totals = items.reduce((counts, item) => {
    if (attendance) {
      counts.hours += item.totals.actualMinutes;
      counts.covered += item.totals.knownScheduledDays;
      counts.eligible += item.eligibilityDays;
      counts.updated += item.updateDays;
      counts.worked += item.workedDays;
    }
    return counts;
  }, { hours: 0, covered: 0, eligible: 0, updated: 0, worked: 0 });

  return <div className="space-y-4">
    <AdminHeading title="Reports" description="Compare attendance, leave, and timesheets for a selected month." />
    <AdminCard title="Report filters">
      <form className="max-w-none" onSubmit={(event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        setKind(formKind); setParams(fields); setCursor(""); setExportError("");
      }}>
        <div className="grid items-start gap-3 rounded-md bg-portal-surface p-3 sm:grid-cols-3">
          <label className="text-sm font-medium">Report type<select value={formKind} onChange={(event) => setFormKind(event.target.value)}>
            {reportTypes.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label className="text-sm font-medium">Month<input name="month" type="month" defaultValue={params.month} required /></label>
          {formKind === "attendance" && <label className="text-sm font-medium">Attendance source
            <select name="source" defaultValue={params.source || "ALL"}><option value="ALL">All sources</option>
              <option value="LIVE">Live records</option><option value="HISTORICAL_IMPORT">Historical imports</option></select></label>}
        </div>
        <details className="m-0 rounded-lg border border-portal-border p-3">
          <summary className="text-sm font-semibold">Filter by employee or organization</summary>
          <div className="mt-3 grid items-start gap-3 sm:grid-cols-2">
            <EmployeePicker session={session} />
            {hr && <div className="grid gap-2">
              {[[departments, "Department", "departmentId"], [clients, "Client", "clientId"], [projects, "Project", "projectId"]].map(([result, label, name]) =>
                <label className="text-sm font-medium" key={name}>{label}<select name={name}>
                  <option value="">All</option>{result.data?.items.map(({ id, name: choice }) => <option key={id} value={id}>{choice}</option>)}
                </select></label>)}
            </div>}
          </div>
        </details>
        <button>Run report</button>
      </form>
    </AdminCard>
    <AdminCard title={attendance ? "Attendance results" : kind === "leaves" ? "Leave results" : "Timesheet results"}
      actions={report.data && <div className="flex flex-wrap gap-2 [&>button]:mt-0">
        {["xlsx", "csv"].map((format) => <button type="button" className="secondary text-xs" key={format} onClick={() => {
          setExportError("");
          void download(session, `${path}&format=${format}`, `${kind}-${report.data.month}.${format}`).catch((error) => setExportError(error.message));
        }}>Export page as {format === "xlsx" ? "Excel" : "CSV"}</button>)}
      </div>}>
      <Status result={report} empty="No results for these filters." />
      {exportError && <p role="alert" className="feedback feedback-error">{exportError}</p>}
      {report.data && <p className="mt-0 text-sm text-portal-muted">{report.data.month}{attendance && ` · Through ${report.data.through} · ${human(report.data.source)} sources`} · {report.data.timezone}</p>}
      {items.length > 0 && attendance && <>
        <h3 className="mt-4 text-sm font-semibold">Totals for this page</h3>
        <Metrics values={[
          ["Employees", items.length], ["Recorded hours", hours(totals.hours)],
          ["Scheduled days with records", `${totals.covered} / ${totals.eligible}`],
          ["Worked days with updates", `${totals.updated} / ${totals.worked}`],
        ]} />
      </>}
      {items.length > 0 && <Table headings={attendance
        ? ["Employee", "Recorded", "Scheduled target", "Attendance coverage", "Work updates", "Shortfall", "Extra"]
        : ["Employee", "Status", kind === "leaves" ? "Requests" : "Revision"]}>
        {items.map((row) => <tr key={row.id || `${row.employeeId}:${row.status || row.state}`}>
          <td><strong>{attendance ? row.name : row.employee?.name || "Employee"}</strong>
            <span className="block text-xs text-portal-muted">{attendance ? row.code : row.employee?.code || row.employeeId}</span></td>
          {attendance ? <>
            <td>{hours(row.totals.actualMinutes)}</td><td>{hours(row.totals.requiredMinutes)}</td>
            <td>{row.totals.knownScheduledDays} / {row.eligibilityDays}</td><td>{row.updateDays} / {row.workedDays}</td>
            <td>{hours(row.totals.shortfallMinutes)}</td><td>{hours(row.totals.extraMinutes)}</td>
          </> : <><td><Badge>{human(row.status || row.state)}</Badge></td><td>{row._count ?? row.version}</td></>}
        </tr>)}
      </Table>}
      <Pages cursor={cursor} setCursor={setCursor} next={report.data?.nextCursor} busy={report.pending} />
    </AdminCard>
  </div>;
}

const auditTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "long", timeZone: "UTC" });

export function Audit({ session }) {
  const [filters, setFilters] = useState({});
  const [cursor, setCursor] = useState("");
  const [revision, setRevision] = useState(0);
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  if (cursor) query.set("cursor", cursor);
  const result = useRemote(session, `/audit-logs?${query}`, revision);
  return <div className="space-y-4">
    <AdminHeading title="Audit history" description="Review administrative actions and trace the accounts and requests behind them.">
      <button type="button" className="secondary" disabled={result.pending} onClick={() => {
        setCursor(""); setRevision((value) => value + 1);
      }}>Refresh</button>
    </AdminHeading>
    <AdminCard title="Find events">
      <form className="max-w-none items-end sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]" onSubmit={(event) => {
        event.preventDefault();
        setFilters(Object.fromEntries(new FormData(event.currentTarget))); setCursor("");
      }}>
        <label className="text-sm font-medium">Search<input name="search" type="search" maxLength={120} placeholder="Action, actor, or ID" /></label>
        <label className="text-sm font-medium">From (UTC)<input name="from" type="date" /></label>
        <label className="text-sm font-medium">Through (UTC)<input name="through" type="date" /></label>
        <button>Apply filters</button>
      </form>
    </AdminCard>
    <AdminCard title="Events" actions={result.data && <Badge>{result.data.items.length} on this page</Badge>}>
      <Status result={result} empty="No audit events match these filters." />
      {result.data?.items.length > 0 && <ul className="divide-y divide-slate-200">
        {result.data.items.map((row) => {
          const actor = row.actor?.employee;
          return <li key={row.id} className="grid gap-2 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <div className="min-w-0"><strong className="block text-sm capitalize">{human(row.action)}</strong>
              <time dateTime={row.createdAt} className="text-xs text-portal-muted">{auditTime.format(new Date(row.createdAt))}</time></div>
            <div className="min-w-0 text-sm"><span className="block font-medium wrap-anywhere">{actor ? `${actor.name} · ${actor.code}` : row.actor?.email || row.actorId}</span>
              {actor && <span className="text-xs text-portal-muted wrap-anywhere">{row.actor.email}</span>}</div>
            <details className="m-0 text-xs md:col-start-3">
              <summary className="font-semibold text-portal-action">Event details</summary>
              <dl className="mt-2 space-y-2">
                {[["Target ID", row.targetId], ["Request ID", row.requestId], ["Actor ID", row.actorId]].map(([label, value]) =>
                  <div key={label}><dt className="font-semibold">{label}</dt><dd><code>{value}</code></dd></div>)}
              </dl>
            </details>
          </li>;
        })}
      </ul>}
      <Pages cursor={cursor} setCursor={setCursor} next={result.data?.nextCursor} busy={result.pending} />
    </AdminCard>
  </div>;
}
