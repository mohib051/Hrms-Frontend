import { day } from "./data.js";

export function attendanceDuration(ms, seconds = false) {
  const total = Math.floor(Math.max(0, ms || 0) / 1000);
  const minutes = Math.floor(total / 60);
  const label = `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
  return seconds ? `${label} ${String(total % 60).padStart(2, "0")}s` : label;
}

export function attendanceTime(value, timezone, workDate) {
  if (!value) return "—";
  const stamp = new Date(value);
  const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: timezone }).format(stamp);
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone }).format(stamp);
  return workDate && date !== day(workDate) ? `${date} · ${time}` : time;
}

export function liveTiming(session, delta = 0) {
  return {
    workedMs: (session.workedMs || 0) + (session.status === "WORKING" ? delta : 0),
    breakMs: (session.breakMs || 0) + (session.status === "ON_BREAK" ? delta : 0),
  };
}

export function dailyTiming(row, delta = 0) {
  const active = row.sessions.find((session) => !session.endedAt);
  return {
    workedMs: row.workedMs + (active?.status === "WORKING" ? delta : 0),
    breakMs: row.breakMs + (active?.status === "ON_BREAK" ? delta : 0),
  };
}

export function attendanceStatus(row, today) {
  if (row.sessions.some((session) => !session.endedAt)) {
    if (row.workDate < today) return "Earlier session open";
    return row.sessions.some((session) => session.status === "ON_BREAK") ? "On break" : "Working";
  }
  if (row.sessions.length || row.source === "HISTORICAL_IMPORT") return "Recorded";
  if (row.workDate > today) return "Upcoming";
  if (row.leaveUnits >= 2) return "On leave";
  if (!row.scheduledMinutes) return row.holiday || "Day off";
  return "No attendance";
}
