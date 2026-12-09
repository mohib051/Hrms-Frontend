import { useState } from "react";
import { AdminCard, Badge, Metrics, Segments } from "./adminUi.jsx";
import { Status, Table } from "./common.jsx";
import { currentMonth, day, hours, human, useRemote } from "./data.js";
import { TimesheetGrid } from "./EmployeeTimesheets.jsx";

const sections = [
  ["attendance", "Attendance"], ["tasks", "Work updates"], ["leave", "Leave"], ["timesheets", "Timesheets"],
];
const headings = {
  attendance: ["Date", "Recorded", "Scheduled target", "Source / exceptions"],
  tasks: ["Date", "Work update", "Project", "Status"],
  leave: ["Leave dates", "Type / reason", "Days", "Status"],
  timesheets: ["Month", "Status", "Revision", "Submission"],
};

function RecordCells({ section, item, onSelect }) {
  if (section === "attendance") return <>
    <td>{item.workDate}</td><td>{hours(item.actualMinutes)}</td><td>{hours(item.requiredMinutes)}</td>
    <td><span className="capitalize">{human(item.source)}</span>
      {item.flags.length > 0 && <span className="block text-xs text-amber-900">{item.flags.map(human).join(" · ")}</span>}</td>
  </>;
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

export default function EmployeeOverview({ session, employeeId }) {
  const [period, setPeriod] = useState(currentMonth);
  const [section, setSection] = useState("attendance");
  const [cursor, setCursor] = useState("");
  const [selected, setSelected] = useState(null);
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
  const summary = useRemote(session, period ? `/employees/${employeeId}/analytics?month=${period}` : null);
  const result = useRemote(session, period ? `${paths[section]}${cursor ? `&cursor=${cursor}` : ""}` : null);
  const balance = useRemote(session, section === "leave" && year ? `/leaves/balance?${scope}&year=${year}` : null);
  const submission = useRemote(session, selected ? `/timesheets/${selected}?view=submitted` : null);
  const metrics = summary.data?.items[0];
  function resetRecords() { setCursor(""); setSelected(null); }

  return <AdminCard title="Employee activity" className="mt-5" actions={<label className="text-sm font-semibold">Activity month
    <input type="month" value={period} onChange={(event) => { setPeriod(event.target.value); resetRecords(); }} />
  </label>}>
    <Status result={summary} />
    {metrics && <Metrics values={[
      ["Recorded hours", hours(metrics.totals.actualMinutes), `Through ${summary.data.through}`],
      ["Scheduled hours", hours(metrics.totals.requiredMinutes)],
      ["Attendance coverage", `${metrics.totals.knownScheduledDays} / ${metrics.eligibilityDays}`, "Scheduled days with records"],
      ["Work update coverage", `${metrics.updateDays} / ${metrics.workedDays}`, "Worked days with updates"],
    ]} />}
    <Segments label="Employee records" options={sections} value={section} onChange={(value) => { setSection(value); resetRecords(); }} />
    {!period && <p className="text-sm text-slate-600">Select a month to view activity.</p>}
    {section === "leave" && <>
      <Status result={balance} empty="No leave balances configured." />
      {balance.data?.items.length > 0 && <Metrics values={balance.data.items.map(({ name, units, annualUnits, pendingUnits }) => [
        `${name} · ${year}`, units == null ? "No fixed limit" : `${units / 2} days available`,
        `${annualUnits == null ? "" : `${annualUnits / 2} days annual allowance · `}${pendingUnits / 2} days pending`,
      ])} />}
    </>}
    <Status result={result} empty="No records for this month." />
    {result.data?.items.length > 0 && <Table headings={headings[section]}>
      {result.data.items.map((item) => <tr key={item.id || item.workDate}>
        <RecordCells section={section} item={item} onSelect={setSelected} />
      </tr>)}
    </Table>}
    {result.data?.truncated && <p className="text-sm text-slate-600">Showing the latest 200 work updates in this month.</p>}
    {(cursor || result.data?.nextCursor) && <div className="mt-3 flex flex-wrap gap-2 [&>button]:mt-0">
      {cursor && <button type="button" className="secondary" onClick={resetRecords}>First page</button>}
      {result.data?.nextCursor && <button type="button" className="secondary" onClick={() => {
        setCursor(result.data.nextCursor); setSelected(null);
      }}>Next page</button>}
    </div>}
    {selected && <section className="mt-4 rounded-xl border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Submitted timesheet {submission.data && `· Revision ${submission.data.version}`}</h3>
        <button type="button" className="secondary text-xs" onClick={() => setSelected(null)}>Close</button>
      </div>
      <Status result={submission} />
      {submission.data && <TimesheetGrid report={submission.data.report} />}
    </section>}
  </AdminCard>;
}
