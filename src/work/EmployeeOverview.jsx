import { useEffect, useState } from "react";
import { AdminCard, Badge, Metrics, Segments } from "./adminUi.jsx";
import { Status, Table } from "./common.jsx";
import { currentMonth, day, human, useRemote } from "./data.js";
import { TimesheetGrid } from "./EmployeeTimesheets.jsx";
import { AttendanceSessions } from "./AttendanceDetails.jsx";
import { attendanceDuration, attendanceStatus, attendanceTime, liveTiming } from "./attendanceData.js";
import AttendanceReview from "./AttendanceReview.jsx";

const sections = [
  ["attendance", "Attendance"], ["tasks", "Work updates"], ["leave", "Leave"], ["timesheets", "Timesheets"],
];
const headings = {
  tasks: ["Date", "Work update", "Project", "Status"],
  leave: ["Leave dates", "Type / reason", "Days", "Status"],
  timesheets: ["Month", "Status", "Revision", "Submission"],
};

function RecordCells({ section, item, onSelect }) {
  if (section === "tasks") return <>
    <td>{day(item.workDate)}</td><td><strong>{item.title}</strong>{item.remarks && <span className="block whitespace-pre-wrap">{item.remarks}</span>}</td>
    <td>{item.project?.name || item.projectName || "—"}</td><td><Badge>{human(item.status)}</Badge></td>
  </>;
  if (section === "leave") return <>
    <td>{day(item.from)}{day(item.from) !== day(item.through) && ` – ${day(item.through)}`}</td>
    <td><strong>{item.leaveType.name}</strong>{item.reason && <span className="block whitespace-pre-wrap">{item.reason}</span>}</td>
    <td>{item.days.length / 2}</td><td><Badge tone={item.status === "APPROVED" ? "positive" : "neutral"}>{human(item.status)}</Badge></td>
  </>;
  return <>
    <td>{item.month}</td><td><Badge tone={item.state === "APPROVED" ? "positive" : "neutral"}>{human(item.state)}</Badge></td>
    <td>{item.version || "—"}</td>
    <td>{item.version > 0 && <button type="button" className="secondary text-xs" onClick={() => onSelect(item.id)}>View submission</button>}</td>
  </>;
}

function LiveAttendance({ result }) {
  const row = result.data;
  if (!row) return <Status result={result} />;
  const open = row.open;
  const earlier = open && day(open.workDate) !== row.workDate;
  const status = earlier ? "Earlier session open" : attendanceStatus(row, row.workDate);
  return <section className="rounded-md border border-portal-border bg-portal-surface p-3.5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2"><h3 className="m-0 font-semibold">Live attendance today</h3><Badge tone={earlier ? "negative" : open?.status === "ON_BREAK" ? "pending" : open ? "positive" : "neutral"}>{status}</Badge></div>
      <span className="text-xs text-portal-muted">{row.workDate} · {row.timezone} · Updated {attendanceTime(row.serverTime, row.timezone)}</span>
    </div>
    {result.error && <p role="alert" className="text-sm text-portal-error">Refresh failed. Displaying the last recorded update.</p>}
    <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-portal-border pt-3 sm:grid-cols-4">
      {[
      ["Net working time today", attendanceDuration(row.workedMs)],
      ["Total break time today", attendanceDuration(row.breakMs)],
      ["First punch in", attendanceTime(row.sessions[0]?.startedAt, row.timezone, row.workDate)],
      ["Completed sessions", row.sessions.filter((session) => session.endedAt).length],
      ].map(([label, value]) => <div key={label}><dt className="text-xs text-portal-muted">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
    </dl>
    {earlier && <p className="text-sm font-medium text-portal-warning">Open since {attendanceTime(open.startedAt, row.timezone, row.workDate)}. Net work in this session: {attendanceDuration(liveTiming(open).workedMs)}. Review the original work date.</p>}
    <details><summary className="cursor-pointer text-sm font-semibold">Today’s punch details</summary>
      <div className="mt-3"><AttendanceSessions row={row} timezone={row.timezone} /></div>
    </details>
    <p className="mb-0 mt-2 text-xs text-portal-muted">Auto-refresh every 15 seconds.</p>
  </section>;
}

export default function EmployeeOverview({ session, employeeId }) {
  const [period, setPeriod] = useState(currentMonth);
  const [section, setSection] = useState("attendance");
  const [attendanceView, setAttendanceView] = useState("calendar");
  const [cursor, setCursor] = useState("");
  const [selected, setSelected] = useState(null);
  const [revision, setRevision] = useState(0);
  const [year, month] = period.split("-").map(Number);
  const through = year && month ? new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) : "";
  const scope = `employeeId=${employeeId}`;
  const params = `${scope}&from=${period}-01&through=${through}`;
  const paths = {
    attendance: `/attendance/history?${params}`,
    tasks: `/daily-tasks?${params}`,
    leave: `/leaves/requests?${params}`,
    timesheets: `/timesheets?${scope}&month=${period}&view=submitted`,
  };
  const summary = useRemote(session, period ? `/employees/${employeeId}/analytics?month=${period}` : null, revision, { keepPrevious: true });
  const result = useRemote(session, period ? `${paths[section]}${cursor ? `&cursor=${cursor}` : ""}` : null, revision, { keepPrevious: true });
  const live = useRemote(session, section === "attendance" ? `/attendance/today?${scope}` : null, revision, { keepPrevious: true });
  const balance = useRemote(session, section === "leave" && year ? `/leaves/balance?${scope}&year=${year}` : null);
  const submission = useRemote(session, selected ? `/timesheets/${selected}?view=submitted` : null);
  const metrics = summary.data?.items[0];
  function resetRecords() { setCursor(""); setSelected(null); }
  useEffect(() => {
    if (section !== "attendance") return;
    const refresh = () => { if (!document.hidden) setRevision((value) => value + 1); };
    const timer = setInterval(refresh, 15_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [section]);

  return <AdminCard title="Employee activity" className="mt-5" actions={<div className="flex flex-wrap items-end gap-2"><button className="secondary text-sm" type="button" disabled={section === "attendance" && (live.pending || result.pending)} onClick={() => setRevision((value) => value + 1)}>Refresh activity</button><label className="text-sm font-semibold">Activity month
    <input type="month" value={period} onChange={(event) => { setPeriod(event.target.value); resetRecords(); }} />
  </label></div>}>
    {((section !== "attendance" && !summary.data) || summary.error) && <Status result={summary} />}
    {section !== "attendance" && metrics && <Metrics values={[
      ["Net working time", attendanceDuration(metrics.totals.workedMs), `Through ${summary.data.through}`],
      ["Break time", attendanceDuration(metrics.totals.breakMs)],
      ["Attendance coverage", `${metrics.totals.knownScheduledDays} / ${metrics.eligibilityDays}`, "Scheduled days with records"],
      ["Work update coverage", `${metrics.updateDays} / ${metrics.workedDays}`, "Worked days with updates"],
    ]} />}
    <Segments label="Employee records" options={sections} value={section} onChange={(value) => { setSection(value); resetRecords(); }} />
    {section === "attendance" && !result.data?.items.length && <LiveAttendance result={live} />}
    {!period && <p className="text-sm text-portal-muted">Select a month to view activity.</p>}
    {section === "leave" && <>
      <Status result={balance} empty="No leave balances configured." />
      {balance.data?.items.length > 0 && <Metrics values={balance.data.items.map(({ name, units, annualUnits, pendingUnits }) => [
        `${name} · ${year}`, units == null ? "No fixed limit" : `${units / 2} days available`,
        `${annualUnits == null ? "" : `${annualUnits / 2} days annual allowance · `}${pendingUnits / 2} days pending`,
      ])} />}
    </>}
    {(!result.data || result.error || !result.data.items.length) && <Status result={result} empty="No records for this month." />}
    {section === "attendance" && result.data?.items.length > 0 && <AttendanceReview key={period} report={result.data} period={period} metrics={metrics}
      view={attendanceView} onView={setAttendanceView} livePanel={<LiveAttendance result={live} />} />}
    {section !== "attendance" && result.data?.items.length > 0 && <Table headings={headings[section]}>
      {result.data.items.map((item) => <tr key={item.id || item.workDate}>
        <RecordCells section={section} item={item} onSelect={setSelected} />
      </tr>)}
    </Table>}
    {result.data?.truncated && <p className="text-sm text-portal-muted">Showing the latest 200 work updates in this month.</p>}
    {(cursor || result.data?.nextCursor) && <div className="mt-3 flex flex-wrap gap-2 [&>button]:mt-0">
      {cursor && <button type="button" className="secondary" onClick={resetRecords}>First page</button>}
      {result.data?.nextCursor && <button type="button" className="secondary" onClick={() => {
        setCursor(result.data.nextCursor); setSelected(null);
      }}>Next page</button>}
    </div>}
    {selected && <section className="mt-4 rounded-xl border border-portal-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Submitted timesheet {submission.data && `· Revision ${submission.data.version}`}</h3>
        <button type="button" className="secondary text-xs" onClick={() => setSelected(null)}>Close</button>
      </div>
      <Status result={submission} />
      {submission.data && <TimesheetGrid report={submission.data.report} />}
    </section>}
  </AdminCard>;
}
