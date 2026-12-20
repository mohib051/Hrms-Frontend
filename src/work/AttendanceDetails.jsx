import { attendanceDuration, attendanceTime, liveTiming } from "./attendanceData.js";

export function AttendanceSessions({ row, timezone, delta = 0, compact = false }) {
  if (!row.sessions.length) return <p className="my-2 text-sm text-portal-muted">{row.source === "HISTORICAL_IMPORT"
    ? "Imported attendance has a daily total only." : "No punch-in sessions recorded for this date."}</p>;
  return <ol className="space-y-2">
    {row.sessions.map((session, index) => {
      const timing = liveTiming(session, delta);
      return <li key={session.id} className="rounded-xl border border-portal-border bg-white p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">Session {index + 1}</span>
          <span className={`rounded-full px-2 py-1 text-xs font-medium ${session.status === "WORKING" ? "bg-portal-success-bg text-portal-success"
            : session.status === "ON_BREAK" ? "bg-portal-warning-bg text-portal-warning" : "bg-slate-100 text-portal-ink"}`}>
            {session.status === "WORKING" ? "Working" : session.status === "ON_BREAK" ? "On break" : "Completed"}
          </span>
        </div>
        <dl className={`mt-3 grid grid-cols-2 gap-3 text-sm ${compact ? "" : "sm:grid-cols-4"}`}>
          {[["Punch in", attendanceTime(session.startedAt, timezone, row.workDate)],
            ["Punch out", attendanceTime(session.endedAt, timezone, row.workDate)],
            ["Break time", attendanceDuration(timing.breakMs)], ["Net working time", attendanceDuration(timing.workedMs)]].map(([label, value]) =>
            <div key={label}><dt className="text-xs text-portal-muted">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
        </dl>
        {session.breaks.length > 0 && <details className="mt-3 border-t border-portal-border pt-2 text-xs text-portal-muted">
          <summary className="cursor-pointer font-medium">{session.breaks.length} {session.breaks.length === 1 ? "break" : "breaks"}</summary>
          <ul className="mt-2 space-y-1">{session.breaks.map((item) => <li key={item.id}>
            {attendanceTime(item.startedAt, timezone, row.workDate)} – {item.endedAt ? attendanceTime(item.endedAt, timezone, row.workDate) : "Ongoing"}
          </li>)}</ul>
        </details>}
      </li>;
    })}
  </ol>;
}
