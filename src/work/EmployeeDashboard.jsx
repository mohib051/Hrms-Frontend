import { useEffect, useState } from "react";
import LeaveRequestForm from "./LeaveRequestForm.jsx";
import { day, useCommand, useRemote } from "./data.js";

const refreshInterval = 60_000;
const dayLabel = new Intl.DateTimeFormat(undefined, {
  weekday: "long", month: "long", day: "numeric", timeZone: "UTC",
});
const monthLabel = new Intl.DateTimeFormat(undefined, { month: "long", timeZone: "UTC" });
const clockLabel = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function duration(minutes) {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

function Progress({ value, total, label }) {
  if (!total) return null;
  return <progress aria-label={label} value={Math.min(value, total)} max={total}
    className="h-2 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-teal-100 [&::-webkit-progress-value]:bg-teal-600 [&::-moz-progress-bar]:bg-teal-600" />;
}

function Loading({ result }) {
  if (result.error) return <p role="alert" className="text-sm text-red-800">{result.error}</p>;
  return !result.data && <p role="status" className="text-sm text-slate-600">Loading…</p>;
}

function ShiftCard({ attendance, now, operation, onPunch, navigate }) {
  const data = attendance.data;
  const open = data?.open;
  const paused = Boolean(open?.breaks.length);
  const elapsed = Math.floor(((data?.elapsedMs || 0) + (open && !paused ? Math.max(0, now - attendance.receivedAt) : 0)) / 1000);
  const currentDay = !open || day(open.workDate) === data.workDate;
  const recorded = (data?.actualMinutes ?? data?.completedMinutes ?? 0) + (open && currentDay ? Math.floor(elapsed / 60) : 0);
  const target = data?.requiredMinutes ?? 0;
  const state = open ? paused ? "On break" : "Punched in"
    : data?.sessions.length ? "Punched out" : "Ready to punch in";

  return <section className="panel mb-0 flex flex-col gap-5 sm:p-6" aria-labelledby="shift-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="shift-title" className="m-0 text-xl">Today’s shift</h2>
      {data && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${paused
        ? "bg-amber-100 text-amber-900" : open ? "bg-teal-100 text-teal-900" : "bg-slate-100 text-slate-700"}`}>{state}</span>}
    </div>
    <Loading result={attendance} />
    {data && <>
      <div className="rounded-2xl bg-teal-50 px-5 py-4">
        <p className="m-0 text-sm font-medium text-teal-900">{open ? "Current session" : "Recorded today"}</p>
        <p className="my-1 text-4xl font-bold tracking-tight text-teal-950 tabular-nums">
          {duration(open ? Math.floor(elapsed / 60) : recorded)}
        </p>
        {open && <p className="mt-1 mb-0 text-sm text-teal-900">{paused ? "The session timer is paused." : `Started at ${clockLabel.format(new Date(open.startedAt))}`}</p>}
        {open && !currentDay && <p className="mb-0 text-sm font-medium text-amber-900">An earlier session is still open.</p>}
      </div>
      <div className="grid grid-cols-3 gap-2 text-sm">
        <div><span className="text-slate-600">Target</span><strong className="block tabular-nums">{duration(target)}</strong></div>
        <div><span className="text-slate-600">Recorded</span><strong className="block tabular-nums">{duration(recorded)}</strong></div>
        <div><span className="text-slate-600">Remaining</span><strong className="block tabular-nums">{duration(Math.max(0, target - recorded))}</strong></div>
      </div>
      <Progress value={recorded} total={target} label="Progress toward today’s hours target" />
      <div className="flex flex-wrap items-center gap-2 [&>button]:mt-0">
        {!open && <button disabled={operation.busy || attendance.pending} onClick={() => onPunch("punch-in")}>Punch in</button>}
        {open && (paused
          ? <button disabled={operation.busy || attendance.pending} onClick={() => onPunch("breaks/end")}>End break</button>
          : <><button className="secondary" disabled={operation.busy || attendance.pending} onClick={() => onPunch("breaks/start")}>Start break</button>
            <button disabled={operation.busy || attendance.pending} onClick={() => onPunch("punch-out")}>Punch out</button></>)}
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
  return <section className="panel mb-0 flex flex-col gap-4 sm:p-6" aria-labelledby="monthly-hours-title">
    <div>
      <h2 id="monthly-hours-title" className="m-0 text-xl">This month’s work hours</h2>
      {asOf && <p className="mb-0 mt-1 text-sm text-slate-600">{monthLabel.format(asOf)} 1–{asOf.getUTCDate()}</p>}
    </div>
    <Loading result={summary} />
    {metrics && <>
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div><span className="text-sm text-slate-600">Recorded</span><strong className="block text-2xl tabular-nums">{duration(metrics.actualMinutes)}</strong></div>
        <div><span className="text-sm text-slate-600">Target so far</span><strong className="block text-2xl tabular-nums">{duration(metrics.requiredMinutes)}</strong></div>
      </div>
      <Progress value={metrics.actualMinutes} total={metrics.requiredMinutes} label="Recorded hours compared with this month’s target so far" />
      <a className="mt-auto w-fit text-sm font-semibold text-portal-action underline-offset-4 hover:underline"
        href="/employee/timesheets" onClick={(event) => navigate(event, "/employee/timesheets")}>View timesheets</a>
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
        {balances.data && <p className="mb-0 mt-1 text-sm text-slate-600">Calendar year {balances.data.year}{pending
          ? ` · ${pending} pending ${pending === 1 ? "request" : "requests"}` : ""}</p>}
      </div>
      <a href="/employee/leaves" className="text-sm font-semibold text-portal-action underline-offset-4 hover:underline"
        onClick={(event) => navigate(event, "/employee/leaves")}>View leave history</a>
    </div>
    <Loading result={balances} />
    {balances.data && !types.length && <p className="text-sm">No leave types have been configured.</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {types.map((type) => <article key={type.id} className="rounded-xl border border-portal-border bg-slate-50 p-4">
        <h3 className="font-semibold">{type.name}</h3>
        <p className="my-2 text-2xl font-bold text-teal-950 tabular-nums">
          {type.units == null ? "Unmetered" : <>{type.units / 2} <span className="text-sm font-normal text-slate-600">days available</span></>}
        </p>
        {type.annualUnits != null && <p className="my-1 text-sm text-slate-600">{type.annualUnits / 2} days annual allowance</p>}
        {type.pendingUnits > 0 && <p className="my-1 text-sm font-medium text-amber-800">{type.pendingUnits / 2} days pending</p>}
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

  const refresh = () => setRefreshRequest({ at: Date.now() });
  const punch = (action) => shift.run(`/attendance/${action}`, "POST", undefined, {
    headers: { "Idempotency-Key": crypto.randomUUID() }, done: refresh,
  });

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-br from-slate-950 to-teal-900 px-5 py-6 text-white shadow-sm sm:px-7">
      <div>
        {today && <p className="m-0 text-sm font-semibold text-teal-100">{dayLabel.format(new Date(`${today}T00:00:00Z`))}</p>}
        <h1 className="my-1 text-3xl tracking-tight sm:text-4xl">{summary.data?.employeeName
          ? `Welcome, ${summary.data.employeeName}` : "Employee dashboard"}</h1>
        {summary.data?.unread > 0 && <a href="/notifications" className="text-sm text-teal-100 underline"
          onClick={(event) => navigate(event, "/notifications")}>{summary.data.unread} unread notifications</a>}
      </div>
      <div className="text-sm">
        <button type="button" className="secondary border-white" disabled={refreshing} onClick={refresh}>
          {refreshing ? "Refreshing…" : "Refresh now"}
        </button>
        <p className="mb-0 mt-2 text-teal-100">
          {refreshedAt ? `Updated ${clockLabel.format(refreshedAt)} · ` : ""}Auto-refresh in <span className="tabular-nums">{remaining}s</span>
        </p>
      </div>
    </header>
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <ShiftCard attendance={attendance} now={now} operation={shift} onPunch={punch} navigate={navigate} />
      <MonthlyHours summary={summary} today={today} navigate={navigate} />
    </div>
    <LeaveCard session={session} balances={balances} pending={summary.data?.pendingLeave} refresh={refresh} navigate={navigate} />
  </div>;
}
