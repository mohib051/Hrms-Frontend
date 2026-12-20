import { useRef, useState } from "react";
import { download } from "../api.js";
import { can } from "./access.js";
import { Status, Table } from "./common.jsx";
import { AdminCard, AdminHeading, Badge, Segments } from "./adminUi.jsx";
import { currentMonth, day, hours, human, useCommand, useRemote } from "./data.js";
import { TimesheetGrid } from "./EmployeeTimesheets.jsx";

function ReportRows({ report }) {
  return <>
    <p>Total hours · {hours(report.totals.totalMinutes ?? report.totals.actualMinutes)}</p>
    <TimesheetGrid report={report} />
  </>;
}

function SheetDetail({ session, identity, id, onDecision }) {
  const operation = useCommand(session);
  const [version, setVersion] = useState("");
  const result = useRemote(session, `/timesheets/${id}?view=submitted`, operation.revision);
  const old = useRemote(session, version ? `/timesheets/${id}/revisions/${version}` : null);
  const [exportError, setExportError] = useState("");
  const detail = result.data;
  const own = identity.employeeId === detail?.employeeId;
  const reopen = can(identity, "timesheet.reopen");
  return <AdminCard title="Timesheet details">
    <Status result={result} />
    {detail && <>
      <p>{detail.report.employee.name} · {detail.month} · {human(detail.state)}</p>
      {["DRAFT", "RETURNED"].includes(detail.state) && <p className="text-sm text-portal-muted">
        Showing the last submitted version. The employee must resubmit to request another approval.
      </p>}
      {detail.revisions.length > 0 && <label className="max-w-xs">Snapshot<select value={version} onChange={(event) => setVersion(event.target.value)}>
        <option value="">Latest submission</option>
        {detail.revisions.map((item) => <option key={item.version} value={item.version}>Revision {item.version}</option>)}
      </select></label>}
      <Status result={old} />
      {(!version || old.data) && <ReportRows report={version ? old.data.snapshot : detail.report} />}
      <button className="secondary mt-3" onClick={() => {
        setExportError("");
        void download(session, `/timesheets/${id}/export?version=${version || detail.version}`, `timesheet-${detail.month}.xlsx`)
          .catch((error) => setExportError(error.message));
      }}>Download Excel</button>
      {exportError && <p role="alert">{exportError}</p>}
      {detail.actions.length > 0 && <ul className="my-3 divide-y divide-portal-border rounded-md border border-portal-border px-3">
        {detail.actions.map((item) => <li className="flex flex-wrap items-center gap-2 py-2 text-sm" key={item.id}><Badge>{human(item.state)}</Badge><time className="text-portal-muted">{new Date(item.createdAt).toLocaleString()}</time>{item.reason && <span>{item.reason}</span>}</li>)}
      </ul>}
      {!version && !own && can(identity, "timesheet.review") && detail.state === "SUBMITTED" && <form className="mt-4" onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        void operation.run(`/timesheets/${id}/review`, "POST", {
          expectedVersion: detail.version, decision: values.get("decision"), reason: values.get("reason").trim() || undefined,
        }, { done: onDecision });
      }}>
        <label>Decision<select name="decision"><option value="APPROVED">Approve</option><option value="RETURNED">Return for changes</option></select></label>
        <label>Reviewer note<input name="reason" maxLength={2000} /></label>
        <button disabled={operation.busy}>Record decision</button>
      </form>}
      {!version && !own && detail.state === "APPROVED" && reopen && <form className="mt-4" onSubmit={(event) => {
        event.preventDefault();
        void operation.run(`/timesheets/${id}/reopen`, "POST", {
          expectedVersion: detail.version, reason: new FormData(event.currentTarget).get("reason"),
        }, { done: onDecision });
      }}>
        <label>Reason for reopening<input name="reason" required maxLength={2000} /></label>
        <button disabled={operation.busy}>Reopen timesheet</button>
      </form>}
      <p role="status">{operation.message}</p>
    </>}
  </AdminCard>;
}

function TimesheetReviewQueue({ session, identity }) {
  const [period, setPeriod] = useState(currentMonth);
  const [state, setState] = useState("SUBMITTED");
  const [selected, setSelected] = useState(null);
  const [revision, setRevision] = useState(0);
  const [detailRevision, setDetailRevision] = useState(0);
  const [cursor, setCursor] = useState("");
  const details = useRef(null);
  const suffix = new URLSearchParams({
    view: "submitted",
    ...(period ? { month: period } : {}),
    ...(state ? { state } : {}),
    ...(cursor ? { cursor } : {}),
  });
  const result = useRemote(session, `/timesheets?${suffix}`, revision, { keepPrevious: true });
  const refreshQueue = () => setRevision((value) => value + 1);
  return <>
    <AdminCard title="Timesheet review queue" className="mb-4">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label>Month<input type="month" value={period} onChange={(event) => { setCursor(""); setSelected(null); setPeriod(event.target.value); }} /></label>
        <label>Status<select value={state} onChange={(event) => { setCursor(""); setSelected(null); setState(event.target.value); }}>
          <option value="">All</option><option value="SUBMITTED">Submitted</option><option value="APPROVED">Approved</option><option value="RETURNED">Returned</option>
        </select></label>
        <button type="button" className="secondary" disabled={result.pending}
          onClick={() => { refreshQueue(); setDetailRevision((value) => value + 1); }}>Refresh queue</button>
      </div>
      <Status result={result} empty="No timesheets match these filters." />
      {result.data?.items.length > 0 && <Table headings={["Employee", "Month", "Status", "Revision", "Details"]}>
        {result.data.items.map((item) => <tr key={item.id}>
          <td><strong>{item.employee.name}</strong><span className="block text-xs text-portal-muted">{item.employee.code}</span></td>
          <td>{item.month}</td><td><Badge tone={item.state === "SUBMITTED" ? "pending" : item.state === "APPROVED" ? "positive" : "neutral"}>{human(item.state)}</Badge></td>
          <td>{item.version || "—"}</td>
          <td><button type="button" className="secondary text-xs" onClick={() => {
            setSelected(item.id); requestAnimationFrame(() => details.current?.focus());
          }}>View submission</button></td>
        </tr>)}
      </Table>}
      {(cursor || result.data?.nextCursor) && <div className="mt-3 flex flex-wrap gap-2 [&>button]:mt-0">
        {cursor && <button type="button" className="secondary" onClick={() => setCursor("")}>First page</button>}
        {result.data?.nextCursor && <button type="button" className="secondary" onClick={() => setCursor(result.data.nextCursor)}>Next page</button>}
      </div>}
    </AdminCard>
    {selected && <div ref={details} tabIndex={-1} className="scroll-mt-4">
      <SheetDetail key={`${selected}-${detailRevision}`} session={session} identity={identity} id={selected} onDecision={refreshQueue} />
    </div>}
  </>;
}

const queues = [
  ["leave", "Leave requests"], ["cancellations", "Leave cancellations"], ["timesheets", "Timesheets"], ["corrections", "Attendance corrections"],
];

function RequestQueue({ session, identity, section }) {
  const command = useCommand(session);
  const [cursor, setCursor] = useState("");
  const [refresh, setRefresh] = useState(0);
  const corrections = section === "corrections";
  const cancellations = section === "cancellations";
  const endpoint = corrections ? "/attendance/corrections" : "/leaves/requests";
  const result = useRemote(session, `${endpoint}?status=${cancellations ? "CANCEL_REQUESTED" : "PENDING"}${cursor ? `&cursor=${cursor}` : ""}`,
    command.revision + refresh, { keepPrevious: true });
  const items = result.data?.items.filter((item) => item.employeeId !== identity.employeeId) || [];
  return <>
    {command.message && <p className="rounded-lg bg-portal-tint p-3 text-sm" role="status">{command.message}</p>}
    <AdminCard title={queues.find(([id]) => id === section)[1]} actions={<button type="button" className="secondary text-sm"
      disabled={result.pending || command.busy} onClick={() => { setRefresh((value) => value + 1); setCursor(""); }}>Refresh queue</button>}>
      {(result.pending || result.error) && <Status result={{ ...result, data: undefined }} />}
      {result.data && items.length === 0 && <p className="m-0 text-sm text-portal-muted">No requests to review on this page.</p>}
      <ul className="divide-y divide-slate-200">
        {items.map((item) => <li key={item.id} className="py-3 first:pt-0">
          <details className="m-0 rounded-xl border border-portal-border bg-portal-surface p-3">
            <summary className="text-sm font-semibold">
              {item.employee.name} · {item.employee.code}
              <span className="ml-2"><Badge tone="pending">{cancellations ? "Cancellation requested" : "Pending"}</Badge></span>
              <span className="mt-1 block font-normal text-portal-ink">{corrections ? day(item.workDate)
                : `${item.leaveType.name} · ${day(item.from)} – ${day(item.through)} · ${item.days.length / 2} days`}</span>
            </summary>
            {corrections && <p className="text-sm">{new Date(item.startedAt).toLocaleString()} – {new Date(item.endedAt).toLocaleString()}</p>}
            {item.reason && <p className="rounded-lg bg-white p-3 text-sm whitespace-pre-wrap">{item.reason}</p>}
            {can(identity, corrections ? "attendance.review" : "leave.review") && <form className="mt-3 max-w-none sm:grid-cols-2" onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              void command.run(`${endpoint}/${item.id}/review`, "POST", { decision: values.get("decision"), reason: values.get("reason") },
                { text: "Decision recorded." });
            }}>
              <label className="text-sm font-medium">Decision<select name="decision" required><option value="">Choose a decision</option>
                <option value="APPROVED">Approve</option><option value="RETURNED">Return for changes</option><option value="REJECTED">Reject</option>
              </select></label>
              <label className="text-sm font-medium">Reviewer note<input name="reason" required maxLength={2000} /></label>
              <button disabled={command.busy}>Record decision</button>
            </form>}
          </details>
        </li>)}
      </ul>
      {(cursor || result.data?.nextCursor) && <div className="mt-3 flex flex-wrap gap-2 [&>button]:mt-0">
        {cursor && <button type="button" className="secondary" onClick={() => setCursor("")}>First page</button>}
        {result.data?.nextCursor && <button type="button" className="secondary" onClick={() => setCursor(result.data.nextCursor)}>Next page</button>}
      </div>}
    </AdminCard>
  </>;
}

export function Approvals({ session, identity }) {
  const available = queues.filter(([name]) => { const permission = name === "timesheets" ? "timesheet.read" : name === "corrections" ? "attendance.review" : "leave.read"; return can(identity, permission, "ORG") || can(identity, permission, "ASSIGNED"); });
  const [selected, setSection] = useState(available[0]?.[0]);
  const section = available.some(([name]) => name === selected) ? selected : available[0]?.[0];
  if (!section) return <p>No review queues are available.</p>;
  return <>
    <AdminHeading title="Approvals" description="Review pending requests and submitted timesheets." />
    <Segments label="Approval queues" options={available} value={section} onChange={setSection} />
    {section === "timesheets" ? <TimesheetReviewQueue session={session} identity={identity} />
      : <RequestQueue key={section} session={session} identity={identity} section={section} />}
  </>;
}
