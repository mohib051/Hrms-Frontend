import { useEffect, useState } from "react";
import { useRemote } from "./data.js";
import { Status } from "./common.jsx";
import Icon from "./Icon.jsx";

const overviewPath = "/dashboard/admin/overview";
const refreshInterval = 30_000;
const number = new Intl.NumberFormat();
const fullDate = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const date = (value) => new Date(`${value}T00:00:00Z`);
const percent = (value, total) => total ? Math.round(value * 100 / total) : 0;
const styles = {
  working: { label: "Checked in", pill: "bg-portal-success-bg text-portal-success" },
  onBreak: { label: "On break", pill: "bg-portal-warning-bg text-portal-warning" },
  earlierOpen: { label: "Earlier session open", pill: "bg-portal-error-bg text-portal-error" },
  recorded: { label: "Punched out", pill: "bg-portal-tint text-portal-header" },
  notRecorded: { label: "No attendance yet", pill: "bg-portal-warning-bg text-portal-warning" },
  onLeave: { label: "On leave", pill: "bg-violet-50 text-violet-900" },
  off: { label: "Off schedule", pill: "bg-slate-100 text-portal-ink" },
};
const approvalRows = [
  ["leave", "Leave requests"],
  ["cancellations", "Leave cancellations"],
  ["timesheets", "Timesheets"],
  ["corrections", "Attendance corrections"],
];
const timesheetRows = [
  ["approved", "Approved", "bg-portal-success"],
  ["submitted", "Awaiting review", "bg-portal-action"],
  ["returned", "Returned", "bg-portal-warning"],
  ["draft", "Draft", "bg-portal-muted"],
  ["notStarted", "Not started", "bg-slate-300"],
];
const cardStyle = "ui-card";
const linkStyle = "w-fit text-sm font-semibold text-portal-action underline-offset-4 hover:underline";

function DashboardLink({ path, navigate, children }) {
  return <a href={path} onClick={(event) => navigate(event, path)} className={linkStyle}>{children}</a>;
}

function Metric({ label, value, detail, icon }) {
  return <div className="ui-metric">
    <dt className="flex items-start justify-between gap-2"><span>{label}</span><span className="rounded-md bg-portal-tint p-2 text-portal-action"><Icon name={icon} size={17} /></span></dt>
    <dd className="mt-1 text-2xl font-semibold tracking-tight text-portal-header tabular-nums">{value}</dd>
    <dd className="mt-1 text-xs leading-relaxed text-portal-muted">{detail}</dd>
  </div>;
}

function AttendanceTrend({ trend, attendance, navigate }) {
  const max = Math.max(1, ...trend.map(({ expected }) => expected));
  return <section className={cardStyle} aria-labelledby="attendance-trend">
    <h2 id="attendance-trend" className="m-0 text-lg">Attendance over 7 days</h2>
    <p className="mt-1 mb-4 text-sm text-portal-muted">Recorded attendance among employees expected to work</p>
    <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-portal-muted">
      <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-portal-action" /> Recorded</li>
      <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-portal-tint-strong" /> No record</li>
    </ul>
    <ul className="space-y-2.5">
      {trend.map(({ workDate, checkedIn, expected }) => <li key={workDate}
        className="grid grid-cols-[6.25rem_minmax(0,1fr)_auto] items-center gap-2.5 text-xs">
        <time dateTime={workDate} className="whitespace-nowrap text-portal-ink">{shortDate.format(date(workDate))}</time>
        <div aria-hidden="true" className="h-3 rounded-full bg-portal-surface">
          {expected > 0 && <div className="h-full overflow-hidden rounded-full bg-portal-tint-strong" style={{ width: `${percent(expected, max)}%` }}>
            <div className="h-full rounded-full bg-portal-action" style={{ width: `${percent(checkedIn, expected)}%` }} />
          </div>}
        </div>
        <span className="min-w-10 text-right font-semibold whitespace-nowrap tabular-nums" aria-label={`${checkedIn} of ${expected} recorded`}>
          {checkedIn}/{expected}
        </span>
      </li>)}
    </ul>
    <div className="mt-5 border-t border-portal-border pt-4">
      <h3 className="mb-2 text-sm font-semibold">Today’s attendance</h3>
      <ul className="mb-4 flex flex-wrap gap-2">
        {Object.entries(styles).map(([key, { label, pill }]) => <li key={key} className={`rounded-full px-2.5 py-1 text-xs ${pill}`}>
          {label} <strong className="ml-1 tabular-nums">{number.format(attendance[key])}</strong>
        </li>)}
      </ul>
      <DashboardLink path="/admin/reports" navigate={navigate}>View reports</DashboardLink>
    </div>
  </section>;
}

function ApprovalsCard({ approvals, navigate }) {
  return <section className={`${cardStyle} flex flex-col`} aria-labelledby="pending-approvals">
    <h2 id="pending-approvals" className="m-0 text-lg">Pending approvals</h2>
    <dl className="my-3 divide-y divide-slate-100">
      {approvalRows.map(([key, label]) => <div key={key} className="flex items-center justify-between gap-3 py-3">
        <dt className="text-sm font-medium text-portal-ink">{label}</dt>
        <dd className={`rounded-md px-2 py-1 text-sm font-semibold tabular-nums ${approvals[key] ? "bg-portal-warning-bg text-portal-warning" : "bg-portal-surface text-portal-ink"}`}>
          {number.format(approvals[key])}
        </dd>
      </div>)}
    </dl>
    <div className="mt-auto"><DashboardLink path="/admin/approvals" navigate={navigate}>Open approvals</DashboardLink></div>
  </section>;
}

function DepartmentCard({ departments }) {
  return <section className={cardStyle} aria-labelledby="department-attendance">
    <h2 id="department-attendance" className="m-0 text-lg">Attendance by department</h2>
    <p className="mt-1 mb-3 text-sm text-portal-muted">Recorded / expected today</p>
    {departments.length ? <ul className="max-h-64 space-y-3 overflow-y-auto pr-1">
      {departments.map(({ id, name, employees, expected, checkedIn }) => <li key={id}>
        <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
          <span className="min-w-0 wrap-anywhere font-medium">{name} <span className="text-xs font-normal text-portal-muted">({number.format(employees)})</span></span>
          <span className="shrink-0 text-xs font-semibold tabular-nums">{number.format(checkedIn)}/{number.format(expected)}</span>
        </div>
        <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-portal-action" style={{ width: `${percent(checkedIn, expected)}%` }} />
        </div>
      </li>)}
    </ul> : <p className="mb-0 text-sm text-portal-muted">No active employees.</p>}
  </section>;
}

function TimesheetCard({ month, timesheets, total }) {
  return <section className={cardStyle} aria-labelledby="monthly-timesheets">
    <h2 id="monthly-timesheets" className="m-0 text-lg">Monthly timesheets</h2>
    <p className="mt-1 mb-4 text-sm text-portal-muted">{monthName.format(date(`${month}-01`))} · Active employees</p>
    {total > 0 && <div aria-hidden="true" className="mb-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
      {timesheetRows.map(([key, , color]) => <span key={key} className={color} style={{ flex: timesheets[key] }} />)}
    </div>}
    <dl className="space-y-2">
      {timesheetRows.map(([key, label, color]) => <div key={key} className="flex justify-between gap-3 text-sm">
        <dt className="flex items-center gap-2 text-portal-ink"><span aria-hidden="true" className={`size-2 rounded-full ${color}`} />{label}</dt>
        <dd className="font-semibold tabular-nums">{number.format(timesheets[key])}</dd>
      </div>)}
    </dl>
  </section>;
}

function CalendarCard({ holidays, navigate }) {
  return <section className={cardStyle} aria-labelledby="upcoming-holiday">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="upcoming-holiday" className="m-0 text-lg">Upcoming holidays</h2>
      <DashboardLink path="/admin/calendar" navigate={navigate}>Open calendar</DashboardLink>
    </div>
    <p className="mt-1 mb-2 text-sm text-portal-muted">Next 30 days</p>
    {holidays.length ? <ul className="divide-y divide-slate-100">
      {holidays.map(({ date: workDate, name }) => <li key={workDate} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-sm">
        <span className="font-medium wrap-anywhere">{name}</span>
        <time dateTime={workDate} className="text-portal-muted">{shortDate.format(date(workDate))}</time>
      </li>)}
    </ul> : <p className="mb-0 text-sm text-portal-muted">No holidays scheduled.</p>}
  </section>;
}

function AttendanceRoster({ result, departments, search, setSearch, department, setDepartment, status, setStatus, setPage, navigate }) {
  const roster = result.data?.roster;
  return <section className={cardStyle} aria-labelledby="attendance-roster">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="attendance-roster" className="m-0 text-lg">Today’s employee roster</h2>
      <DashboardLink path="/admin/employees" navigate={navigate}>Employee directory</DashboardLink>
    </div>
    <div className="my-4 grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <label className="text-xs font-semibold text-portal-ink">Search
        <input type="search" value={search} maxLength={100} placeholder="Name or employee code"
          className="text-sm font-normal" onChange={(event) => setSearch(event.target.value)} />
      </label>
      <label className="text-xs font-semibold text-portal-ink">Department
        <select value={department} className="text-sm font-normal" onChange={(event) => setDepartment(event.target.value)}>
          <option value="">All departments</option>
          {departments.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="text-xs font-semibold text-portal-ink">Attendance
        <select value={status} className="text-sm font-normal" onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(styles).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
    </div>
    {(!roster || result.error) && <Status result={result} />}
    {roster?.total === 0 && <p className="mb-0 text-sm text-portal-muted">No employees match these filters.</p>}
    {roster?.total > 0 && <>
      <div className="table-wrap" role="region" aria-label="Attendance roster" tabIndex={0}>
        <table className="data-table">
          <caption className="sr-only">Today’s employee attendance and work updates</caption>
          <thead className="bg-portal-surface text-portal-ink"><tr>
            <th scope="col" className="p-2.5">Employee</th>
            <th scope="col" className="hidden p-2.5 sm:table-cell">Department</th>
            <th scope="col" className="p-2.5">Attendance</th>
            <th scope="col" className="p-2.5">Work update</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {roster.items.map((row) => <tr key={row.employeeId}>
              <th scope="row" className="p-2.5 text-left">
                <span className="block font-semibold wrap-anywhere">{row.name}</span>
                <span className="block text-xs font-normal text-portal-muted">{row.code}</span>
                <span className="block text-xs font-normal text-portal-muted sm:hidden">{row.department}</span>
              </th>
              <td className="hidden p-2.5 sm:table-cell">{row.department}</td>
              <td className="p-2.5">
                <span className={`inline-block rounded-full px-2 py-1 ${styles[row.status].pill}`}>{styles[row.status].label}</span>
                {row.leaveUnits === 1 && <span className="mt-1 block text-xs text-portal-muted">Half-day leave</span>}
              </td>
              <td className="p-2.5 text-portal-ink">{row.hasUpdate ? "Posted" : "No update"}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-portal-muted">{number.format((roster.page - 1) * roster.pageSize + 1)}–{number.format((roster.page - 1) * roster.pageSize + roster.items.length)} of {number.format(roster.total)}</span>
        <div className="flex gap-2 [&>button]:mt-0">
          <button type="button" className="secondary text-xs" disabled={result.pending || roster.page === 1} onClick={() => setPage(roster.page - 1)}>Previous</button>
          <button type="button" className="secondary text-xs" disabled={result.pending || roster.page * roster.pageSize >= roster.total}
            onClick={() => setPage(roster.page + 1)}>Next</button>
        </div>
      </div>
    </>}
  </section>;
}

export default function AdminDashboard({ session, navigate }) {
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const params = new URLSearchParams();
  if (query) params.set("search", query);
  if (department) params.set("department", department);
  if (status) params.set("status", status);
  if (page > 1) params.set("page", page);
  const overview = useRemote(session, overviewPath, revision, { keepPrevious: true });
  const filtered = useRemote(session, params.size ? `${overviewPath}?${params}` : null, revision, { keepPrevious: true });
  const report = overview.data;
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const update = () => { if (!document.hidden) setRevision((value) => value + 1); };
    const timer = setInterval(update, refreshInterval);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const today = report?.trend.at(-1);
  const stamp = report && new Intl.DateTimeFormat(undefined, {
    hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: report.timezone, timeZoneName: "short",
  }).format(new Date(report.updatedAt));

  return <div className="space-y-4">
    <header className="page-heading">
      <div>
        <h1>Admin dashboard</h1>
        {report && <p className="mt-1 mb-0 text-sm text-portal-muted">{fullDate.format(date(report.workDate))}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs text-portal-muted">{stamp ? `Updated ${stamp} · Every 30s` : "Refreshes every 30s"}</span>
        <button type="button" disabled={overview.pending} className="secondary text-sm" onClick={refresh}>
          <Icon name="refresh" size={15} />
          {overview.pending ? "Refreshing…" : "Refresh now"}
        </button>
      </div>
    </header>
    {(overview.error || !report) && <div className={cardStyle}><Status result={overview} /></div>}
    {report && <>
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Active employees" value={number.format(report.activeEmployees)} detail={`${number.format(today.expected)} expected to work today`} icon="employees" />
        <Metric label="Attendance coverage" value={today.expected ? `${percent(today.checkedIn, today.expected)}%` : "—"}
          detail={today.expected ? `${today.checkedIn} of ${today.expected} expected staff recorded` : "No employees expected to work"} icon="reports" />
        <Metric label="Currently working" value={number.format(report.attendance.working)} detail={`${number.format(report.attendance.onBreak || 0)} on break · ${number.format(report.attendance.earlierOpen || 0)} earlier sessions open`} icon="clock" />
        <Metric label="Work updates today" value={`${number.format(report.workUpdates.posted)}/${number.format(report.workUpdates.expected)}`}
          detail="Expected staff who posted an update" icon="tasks" />
      </dl>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <AttendanceTrend trend={report.trend} attendance={report.attendance} navigate={navigate} />
        <ApprovalsCard approvals={report.approvals} navigate={navigate} />
        <DepartmentCard departments={report.departments} />
        <TimesheetCard month={report.month} timesheets={report.timesheets} total={report.activeEmployees} />
      </div>
      <AttendanceRoster result={params.size ? filtered : overview} departments={report.departments} search={search} setSearch={setSearch}
        department={department} setDepartment={(value) => { setDepartment(value); setPage(1); }}
        status={status} setStatus={(value) => { setStatus(value); setPage(1); }} setPage={setPage} navigate={navigate} />
      <CalendarCard holidays={report.holidays} navigate={navigate} />
    </>}
  </div>;
}
