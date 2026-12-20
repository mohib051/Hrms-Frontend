import { useEffect, useState } from "react";
import LeaveRequestForm from "./LeaveRequestForm.jsx";
import { day, useCommand, useRemote } from "./data.js";
import { AttendanceSessions } from "./AttendanceDetails.jsx";
import { attendanceDuration, attendanceTime, dailyTiming, liveTiming } from "./attendanceData.js";
import Icon from "./Icon.jsx";

const refreshInterval = 60_000;
const dayLabel = new Intl.DateTimeFormat(undefined, {
  weekday: "long", month: "long", day: "numeric", timeZone: "UTC",
});
const monthLabel = new Intl.DateTimeFormat(undefined, { month: "long", timeZone: "UTC" });
const clockLabel = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function Loading({ result }) {
  if (result.error) return <p role="alert" className="feedback feedback-error"><Icon name="info" />{result.error}</p>;
  return !result.data && <p role="status" className="feedback feedback-info"><span className="loading-indicator" />Loading…</p>;
}

function ShiftCard({ attendance, now, operation, onPunch, navigate }) {
  const data = attendance.data;
  const open = data?.open;
  const paused = open?.status === "ON_BREAK";
  const delta = attendance.error ? 0 : Math.max(0, now - (attendance.receivedAt || now));
  const timing = data ? dailyTiming(data, delta) : null;
  const active = open ? liveTiming(open, delta) : null;
  const activeBreak = open?.breaks.find((item) => !item.endedAt);
  const currentBreakMs = activeBreak ? Math.max(0, Date.parse(data.serverTime) - Date.parse(activeBreak.startedAt)) + delta : 0;
  const currentDay = !open || day(open.workDate) === data.workDate;
  const state = open ? paused ? "On break" : "Punched in"
    : data?.sessions.length ? "Punched out" : "Ready to punch in";
  const disabled = operation.busy || attendance.pending || Boolean(attendance.error);

  return <section className="panel mb-0 flex flex-col gap-4" aria-labelledby="shift-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="shift-title" className="m-0 flex items-center gap-2"><Icon name="clock" className="text-portal-action" />Today’s attendance</h2>
      {data && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${paused
        ? "bg-portal-warning-bg text-portal-warning" : open ? "bg-portal-success-bg text-portal-success" : "bg-slate-100 text-portal-ink"}`}>{state}</span>}
    </div>
    <Loading result={attendance} />
    {data && <>
      <div className="rounded-md border border-portal-tint-strong bg-portal-tint px-4 py-3.5">
        <p className="m-0 text-sm font-medium text-portal-header">Total net working time today</p>
        <p className="my-1 text-3xl font-semibold tracking-tight text-portal-header tabular-nums">
          {attendanceDuration(timing.workedMs, true)}
        </p>
        <p className="mb-0 text-xs text-portal-header">All of today’s sessions combined, excluding breaks.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg bg-portal-surface p-3"><span className="text-portal-muted">Total break time</span><strong className="block tabular-nums">{attendanceDuration(timing.breakMs, true)}</strong></div>
        <div className="rounded-lg bg-portal-surface p-3"><span className="text-portal-muted">Completed sessions</span><strong className="block tabular-nums">{data.sessions.filter((session) => session.endedAt).length}</strong></div>
      </div>
      {open && <div className={`rounded-xl border p-3 text-sm ${paused ? "border-amber-200 bg-portal-warning-bg" : "border-portal-tint-strong bg-white"}`}>
        <p className="m-0 font-semibold">{paused ? "Break in progress" : "Current working session"}</p>
        <p className="my-1 text-xl font-bold tabular-nums">{attendanceDuration(paused ? currentBreakMs : active.workedMs, true)}</p>
        <p className="m-0 text-xs text-portal-muted">Punched in at {attendanceTime(open.startedAt, data.timezone, data.workDate)}{paused ? " · Work timer paused" : ""}</p>
        {!currentDay && <p className="mb-0 mt-2 font-medium text-portal-warning">This session started on {day(open.workDate)}. Its time is recorded against that date. Punch out to start a new session today.</p>}
      </div>}
      <div className="flex flex-wrap items-center gap-2 [&>button]:mt-0">
        {!open && <button disabled={disabled} onClick={() => onPunch("punch-in")}>{data.sessions.length ? "Punch in again" : "Punch in"}</button>}
        {open && <><button className="secondary" disabled={disabled} onClick={() => onPunch(paused ? "breaks/end" : "breaks/start")}>{paused ? "End break" : "Take a break"}</button>
          <button disabled={disabled} onClick={() => onPunch("punch-out")}>Punch out</button></>}
        {open && <a href="/employee/daily-updates" className="rounded-md px-2 py-2 text-sm font-semibold text-portal-action underline-offset-4 hover:underline"
          onClick={(event) => navigate(event, "/employee/daily-updates")}>Add a work update</a>}
      </div>
    </>}
    {operation.message && <p className="m-0 text-sm" role="status">{operation.message}</p>}
  </section>;
}

function MonthlyHours({ summary, today, navigate }) {
  const metrics = summary.data?.totals;
  const asOf = today ? new Date(`${today}T00:00:00Z`) : null;
  return <section className="panel mb-0 flex flex-col gap-4" aria-labelledby="monthly-hours-title">
    <div>
      <h2 id="monthly-hours-title" className="m-0 flex items-center gap-2"><Icon name="reports" className="text-portal-action" />This month’s work hours</h2>
      {asOf && <p className="mb-0 mt-1 text-sm text-portal-muted">{monthLabel.format(asOf)} 1–{asOf.getUTCDate()}</p>}
    </div>
    <Loading result={summary} />
    {metrics && <>
      <div className="rounded-md border border-portal-border bg-portal-surface p-4">
        <span className="text-sm text-portal-muted">Net working time</span><strong className="block text-2xl font-semibold text-portal-header tabular-nums">{attendanceDuration(metrics.workedMs)}</strong>
        <p className="mb-0 mt-2 text-xs text-portal-muted">Includes ongoing sessions as of the last refresh.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div><span className="text-portal-muted">Break time</span><strong className="block tabular-nums">{attendanceDuration(metrics.breakMs)}</strong></div>
        <div><span className="text-portal-muted">Days with attendance</span><strong className="block tabular-nums">{metrics.attendanceDays}</strong></div>
      </div>
      <a className="mt-auto w-fit text-sm font-semibold text-portal-action underline-offset-4 hover:underline"
        href="/employee/timesheets" onClick={(event) => navigate(event, "/employee/timesheets")}>View timesheets</a>
    </>}
  </section>;
}

function SessionHistory({ session, attendance, now, refreshRequest }) {
  const [selected, setSelected] = useState("");
  const today = attendance.data?.workDate;
  const previous = useRemote(session, selected && selected !== today ? `/attendance/history?from=${selected}&through=${selected}` : null,
    refreshRequest, { keepPrevious: true });
  const historical = selected && selected !== today;
  const result = historical ? previous : attendance;
  const row = historical ? previous.data?.items[0] : attendance.data;
  const delta = result.error ? 0 : Math.max(0, now - (result.receivedAt || now));
  const timing = row && dailyTiming(row, delta);
  return <section className="panel sm:p-6">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="m-0 text-xl">Attendance sessions</h2><p className="mb-0 mt-1 text-sm text-portal-muted">Review your punch-ins, punch-outs and breaks by date.</p></div>
      {today && <div className="flex flex-wrap items-end gap-2"><label className="text-xs font-semibold">Date
        <input type="date" value={selected || today} max={today} onChange={(event) => setSelected(event.target.value)} />
      </label><button type="button" className="secondary" onClick={() => setSelected("")}>Today</button></div>}
    </div>
    <Loading result={result} />
    {row && <>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 rounded-lg bg-portal-surface p-3 text-sm">
        <span>{row.workDate}</span><span>Work <strong>{attendanceDuration(timing.workedMs)}</strong></span><span>Breaks <strong>{attendanceDuration(timing.breakMs)}</strong></span>
      </div>
      <AttendanceSessions row={row} timezone={result.data.timezone} delta={delta} />
    </>}
  </section>;
}

function LeaveCard({ session, balances, pending, refresh, navigate }) {
  const [selected, setSelected] = useState(null);
  const request = useCommand(session);
  const types = balances.data?.items || [];
  return <section className="panel sm:p-6" aria-labelledby="dashboard-leave-title">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="dashboard-leave-title" className="m-0 text-xl">Leave balances</h2>
        {balances.data && <p className="mb-0 mt-1 text-sm text-portal-muted">Calendar year {balances.data.year}{pending
          ? ` · ${pending} pending ${pending === 1 ? "request" : "requests"}` : ""}</p>}
      </div>
      <a href="/employee/leaves" className="text-sm font-semibold text-portal-action underline-offset-4 hover:underline"
        onClick={(event) => navigate(event, "/employee/leaves")}>View leave history</a>
    </div>
    <Loading result={balances} />
    {balances.data && !types.length && <p className="text-sm">No leave types have been configured.</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {types.map((type) => <article key={type.id} className="rounded-xl border border-portal-border bg-portal-surface p-4">
        <h3 className="font-semibold">{type.name}</h3>
        <p className="my-2 text-2xl font-bold text-portal-header tabular-nums">
          {type.units == null ? "Unmetered" : <>{type.units / 2} <span className="text-sm font-normal text-portal-muted">days available</span></>}
        </p>
        {type.annualUnits != null && <p className="my-1 text-sm text-portal-muted">{type.annualUnits / 2} days annual allowance</p>}
        {type.pendingUnits > 0 && <p className="my-1 text-sm font-medium text-portal-warning">{type.pendingUnits / 2} days pending</p>}
        <button type="button" className="secondary mt-3" aria-expanded={selected === type.id}
          aria-label={`Request ${type.name}`} disabled={request.busy} onClick={() => setSelected(type.id)}>Request leave</button>
      </article>)}
    </div>
    {selected && <div className="mt-4 rounded-xl border border-portal-border p-4">
      <h3 className="mb-3 font-semibold">New leave request</h3>
      <LeaveRequestForm key={selected} types={types} initialType={selected} busy={request.busy}
        onSubmit={(body) => request.run("/leaves/requests", "POST", body, {
          done: () => { setSelected(null); refresh(); }, text: "Leave request sent to HR.",
        })} onCancel={() => setSelected(null)} />
    </div>}
    {request.message && <p role="status" className="mb-0 text-sm">{request.message}</p>}
  </section>;
}

export default function EmployeeDashboard({ session, navigate }) {
  const [refreshRequest, setRefreshRequest] = useState(() => ({ at: Date.now() }));
  const [now, setNow] = useState(Date.now);
  const shift = useCommand(session);
  const attendance = useRemote(session, "/attendance/today", refreshRequest, { keepPrevious: true });
  const summary = useRemote(session, "/dashboard/employee", refreshRequest, { keepPrevious: true });
  const balances = useRemote(session, "/leaves/balance", refreshRequest, { keepPrevious: true });
  const today = attendance.data?.workDate || summary.data?.today?.workDate;
  const refreshing = attendance.pending || summary.pending || balances.pending;
  const stamps = [attendance.receivedAt, summary.receivedAt, balances.receivedAt].filter(Boolean);
  const refreshedAt = stamps.length === 3 ? Math.min(...stamps) : null;
  const remaining = Math.max(0, Math.ceil((refreshRequest.at + refreshInterval - now) / 1000));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setRefreshRequest({ at: Date.now() }), refreshInterval);
    return () => clearTimeout(timer);
  }, [refreshRequest]);

  useEffect(() => {
    const update = () => { if (!document.hidden) setRefreshRequest({ at: Date.now() }); };
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  const refresh = () => setRefreshRequest({ at: Date.now() });
  const punch = (action) => shift.run(`/attendance/${action}`, "POST", undefined, {
    headers: { "Idempotency-Key": crypto.randomUUID() }, done: refresh,
    text: { "punch-in": "Punched in.", "punch-out": "Punched out. Session recorded.", "breaks/start": "Break started.", "breaks/end": "Break ended." }[action],
  });

  return <div className="space-y-5">
    <header className="page-heading">
      <div>
        <h1>{summary.data?.employeeName
          ? `Welcome, ${summary.data.employeeName}` : "Employee dashboard"}</h1>
        {today && <p>{dayLabel.format(new Date(`${today}T00:00:00Z`))}</p>}
        {summary.data?.unread > 0 && <a href="/notifications" className="text-sm text-portal-action underline"
          onClick={(event) => navigate(event, "/notifications")}>{summary.data.unread} unread notifications</a>}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button type="button" className="secondary" disabled={refreshing} onClick={refresh}>
          <Icon name="refresh" size={15} />
          {refreshing ? "Refreshing…" : "Refresh now"}
        </button>
        <p className="m-0 text-portal-muted">
          {refreshedAt ? `Updated ${clockLabel.format(refreshedAt)} · ` : ""}Auto-refresh in <span className="tabular-nums">{remaining}s</span>
        </p>
      </div>
    </header>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <ShiftCard attendance={attendance} now={now} operation={shift} onPunch={punch} navigate={navigate} />
      <MonthlyHours summary={summary} today={today} navigate={navigate} />
    </div>
    <SessionHistory session={session} attendance={attendance} now={now} refreshRequest={refreshRequest} />
    <LeaveCard session={session} balances={balances} pending={summary.data?.pendingLeave} refresh={refresh} navigate={navigate} />
  </div>;
}
