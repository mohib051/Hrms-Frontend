import assert from "node:assert/strict";
import test from "node:test";
import { attendanceExceptions, attendanceReviewStatus, monthCalendarSlots, summarizeAttendanceMonth } from "../src/work/attendanceData.js";

const today = "2026-12-20";
const hour = 3_600_000;
const row = (workDate, overrides = {}) => ({ workDate, sessions: [], flags: [], source: "UNKNOWN", actualMinutes: null,
  scheduledMinutes: 480, leaveUnits: 0, holiday: null, workedMs: 0, breakMs: 0, ...overrides });

test("calendar aligns a leap-year month to Monday-first weeks", () => {
  const slots = monthCalendarSlots("2024-02");
  assert.equal(slots.length % 7, 0);
  assert.equal(slots.indexOf("2024-02-01"), 3);
  assert.equal(slots.filter(Boolean).length, 29);
  assert.equal(slots.filter(Boolean).at(-1), "2024-02-29");
  assert.equal(monthCalendarSlots("2026-12").filter(Boolean).length, 31);
});

test("normal active attendance, leave and holidays are distinct from exceptions", () => {
  const active = row(today, { source: "LIVE", sessions: [{ endedAt: null, status: "ON_BREAK" }], flags: ["OPEN_ATTENDANCE"] });
  assert.deepEqual(attendanceExceptions(active, today), []);
  assert.equal(attendanceReviewStatus(active, today).label, "On break");
  assert.equal(attendanceReviewStatus({ ...active, workDate: "2026-12-19" }, today).kind, "review");
  assert.equal(attendanceReviewStatus(row("2026-12-19", { leaveUnits: 2 }), today).kind, "leave");
  assert.equal(attendanceReviewStatus(row("2026-12-25", { scheduledMinutes: 0, holiday: "Christmas" }), today).kind, "off");
  assert.equal(attendanceReviewStatus(row(today), today).label, "Not punched in");
  assert.equal(attendanceReviewStatus(row("2026-12-21", { flags: ["MISSING_ATTENDANCE"] }), today).kind, "upcoming");
});

test("monthly totals include elapsed attendance and count exception dates once", () => {
  const rows = [
    row("2026-12-17", { source: "LIVE", sessions: [{ endedAt: "2026-12-17T12:00:00Z" }], workedMs: 8 * hour, breakMs: hour }),
    row("2026-12-18", { source: "LIVE", sessions: [{ endedAt: null }], workedMs: 2 * hour, flags: ["OPEN_ATTENDANCE", "PENDING_CORRECTION"] }),
    row("2026-12-19", { flags: ["MISSING_ATTENDANCE"] }),
    row(today, { source: "HISTORICAL_IMPORT", actualMinutes: 120, workedMs: 2 * hour }),
    row("2026-12-21", { source: "HISTORICAL_IMPORT", actualMinutes: 480, workedMs: 8 * hour }),
  ];
  assert.deepEqual(attendanceExceptions(rows[1], today), ["open", "correction"]);
  assert.deepEqual(summarizeAttendanceMonth(rows, today), { daysAttended: 3, workedMs: 12 * hour, breakMs: hour, exceptionDays: 2 });
  assert.equal(attendanceReviewStatus(rows.at(-1), today).kind, "upcoming");
});
