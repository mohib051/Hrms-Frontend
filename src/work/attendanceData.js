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
  return workDate && date !== String(workDate).slice(0, 10) ? `${date} · ${time}` : time;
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

export const attendanceExceptionLabels = {
  missing: "Missing attendance",
  open: "Earlier session still open",
  correction: "Correction pending",
};

export function attendanceExceptions(row, today) {
  if (row.workDate > today) return [];
  const reasons = [];
  if (row.workDate < today && row.flags.includes("MISSING_ATTENDANCE")) reasons.push("missing");
  if (row.workDate < today && (row.flags.includes("OPEN_ATTENDANCE") || row.sessions.some((session) => !session.endedAt))) reasons.push("open");
  if (row.flags.includes("PENDING_CORRECTION")) reasons.push("correction");
  return reasons;
}

export function attendanceReviewStatus(row, today) {
  const future = row.workDate > today;
  if (attendanceExceptions(row, today).length) return { kind: "review", tone: "negative", label: "Needs review" };
  if (!future && row.sessions.some((session) => !session.endedAt)) return { kind: "active", tone: "pending", label: attendanceStatus(row, today) };
  if (!future && (row.sessions.length || (row.source === "HISTORICAL_IMPORT" && row.actualMinutes != null && row.actualMinutes > 0))) {
    return { kind: "recorded", tone: "positive", label: "Recorded" };
  }
  if (row.holiday) return { kind: "off", tone: "neutral", label: "Holiday" };
  if (row.leaveUnits >= 2) return { kind: "leave", tone: "info", label: "On leave" };
  if (!row.scheduledMinutes) return { kind: "off", tone: "neutral", label: "Day off" };
  if (row.leaveUnits === 1) return { kind: "leave", tone: "info", label: "Half-day leave" };
  if (future) return { kind: "upcoming", tone: "neutral", label: "Upcoming" };
  if (row.workDate === today && row.source === "UNKNOWN") return { kind: "upcoming", tone: "neutral", label: "Not punched in" };
  if (row.source === "HISTORICAL_IMPORT" && row.actualMinutes != null) return { kind: "recorded", tone: "positive", label: "Imported record" };
  return { kind: "upcoming", tone: "neutral", label: "No attendance" };
}

export function summarizeAttendanceMonth(rows, today) {
  const elapsed = rows.filter((row) => row.workDate <= today);
  return {
    daysAttended: elapsed.filter((row) => row.sessions.length > 0 || (row.source === "HISTORICAL_IMPORT" && row.actualMinutes > 0)).length,
    workedMs: elapsed.reduce((total, row) => total + row.workedMs, 0),
    breakMs: elapsed.reduce((total, row) => total + row.breakMs, 0),
    exceptionDays: elapsed.filter((row) => attendanceExceptions(row, today).length > 0).length,
  };
}

export function monthCalendarSlots(period) {
  const [year, month] = period.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const leading = (first.getUTCDay() + 6) % 7;
  const dates = Array.from({ length }, (_, index) => `${period}-${String(index + 1).padStart(2, "0")}`);
  const trailing = (7 - (leading + length) % 7) % 7;
  return [...Array(leading).fill(null), ...dates, ...Array(trailing).fill(null)];
}
