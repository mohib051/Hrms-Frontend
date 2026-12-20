import { useRef, useState } from "react";
import { AdminCard, Badge, Metrics } from "./adminUi.jsx";
import { Table } from "./common.jsx";
import { AttendanceSessions } from "./AttendanceDetails.jsx";
import {
  attendanceDuration, attendanceExceptionLabels, attendanceExceptions, attendanceReviewStatus,
  attendanceTime, dailyTiming, monthCalendarSlots, summarizeAttendanceMonth,
} from "./attendanceData.js";
import Icon from "./Icon.jsx";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const dateOf = (value) => new Date(`${value}T00:00:00Z`);
const hasRecordedTime = (row) => row.source === "LIVE" || (row.source === "HISTORICAL_IMPORT" && row.actualMinutes != null);
const dateStyles = {
  recorded: { label: "Recorded", dot: "bg-portal-success", cell: "border-portal-success/20 bg-portal-success-bg text-portal-success" },
  leave: { label: "Approved leave", dot: "bg-portal-action", cell: "border-portal-tint-strong bg-portal-tint text-portal-header" },
  active: { label: "Active session", dot: "bg-portal-warning", cell: "border-portal-warning/25 bg-portal-warning-bg text-portal-warning" },
  review: { label: "Needs review", dot: "bg-portal-error", cell: "border-portal-error/25 bg-portal-error-bg text-portal-error" },
  off: { label: "Day off / holiday", dot: "bg-portal-muted", cell: "border-portal-border bg-portal-surface text-portal-muted" },
  upcoming: { label: "Upcoming / not started", dot: "bg-portal-control", cell: "border-portal-border bg-white text-portal-muted" },
};

function Calendar({ period, rowsByDate, today, selectedDate, onSelect }) {
  return <section className="min-w-0 rounded-lg border border-portal-border p-3 sm:p-4" aria-label="Monthly attendance calendar">
    <h3 className="mb-3 text-base">{monthFormat.format(dateOf(`${period}-01`))}</h3>
    <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
      {weekdays.map((weekday) => <span className="pb-1 text-center text-[10px] font-semibold text-portal-muted sm:text-xs" key={weekday}>{weekday}</span>)}
      {monthCalendarSlots(period).map((date, index) => {
        const row = date && rowsByDate.get(date);
        if (!date || !row) return <div key={`empty-${index}`} aria-hidden="true" />;
        const status = attendanceReviewStatus(row, today);
        const style = dateStyles[status.kind];
        const hasTime = hasRecordedTime(row) && date <= today;
        const active = date === selectedDate;
        const label = `${dateFormat.format(dateOf(date))}, ${status.label}${hasTime ? `, ${attendanceDuration(row.workedMs)} net work` : ""}${row.holiday ? `, ${row.holiday}` : ""}`;
        return <button type="button" key={date} title={label} aria-label={label} aria-pressed={active} aria-current={date === today ? "date" : undefined}
          className={`m-0 flex min-h-13 min-w-0 w-full flex-col items-start justify-start gap-1 overflow-hidden rounded-md px-1 py-1.5 text-left font-normal sm:min-h-19 sm:p-2 ${style.cell} ${active ? "ring-2 ring-portal-action ring-offset-1" : ""}`}
          onClick={() => onSelect(date)}>
          <span className="flex w-full items-center justify-between gap-1 text-xs font-semibold tabular-nums"><span>{Number(date.slice(-2))}</span><span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${style.dot}`} /></span>
          {hasTime ? <span className="max-w-full truncate text-[10px] font-semibold tabular-nums sm:text-xs">{attendanceDuration(row.workedMs).replace(" ", "")}</span>
            : <span className="max-w-full truncate text-[9px] font-medium sm:text-xs">{status.kind === "review" ? "Review" : status.kind === "leave" ? "Leave" : status.kind === "off" ? row.holiday ? "Holiday" : "Off" : date > today ? "—" : "Pending"}</span>}
          {hasTime && <span className="hidden text-[10px] leading-tight sm:block">{status.label}</span>}
        </button>;
      })}
    </div>
    <ul aria-label="Attendance status legend" className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-portal-muted">
      {Object.entries(dateStyles).map(([kind, style]) => <li key={kind} className="flex items-center gap-1.5"><span aria-hidden="true" className={`size-2 rounded-full ${style.dot}`} />{style.label}</li>)}
    </ul>
  </section>;
}

function DayDetails({ row, timezone, today }) {
  const status = attendanceReviewStatus(row, today);
  const exceptions = attendanceExceptions(row, today);
  const hasRecord = hasRecordedTime(row);
  const timing = dailyTiming(row);
  return <AdminCard title="Daily attendance" className="h-fit">
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-portal-border pb-3">
      <div><p className="m-0 font-semibold text-portal-header">{dateFormat.format(dateOf(row.workDate))}</p>{row.workDate === today && <p className="mb-0 mt-1 text-xs text-portal-muted">Today · {timezone}</p>}</div>
      <Badge tone={status.tone}>{status.label}</Badge>
    </div>
    {row.holiday && <p className="text-sm text-portal-muted">Holiday · {row.holiday}</p>}
    {row.leaveUnits > 0 && <p className="text-sm text-portal-muted">Approved leave · {row.leaveUnits / 2} {row.leaveUnits === 2 ? "day" : "days"}</p>}
    {row.workDate > today && <p className="feedback feedback-info">Future date · excluded from monthly totals.</p>}
    {exceptions.length > 0 && <ul className="my-3 space-y-1 rounded-md bg-portal-error-bg p-3 text-sm text-portal-error">
      {exceptions.map((reason) => <li key={reason} className="flex items-center gap-2"><Icon name="info" size={15} />{attendanceExceptionLabels[reason]}</li>)}
    </ul>}
    <dl className="my-3 grid grid-cols-2 gap-2">
      {[["Net work", hasRecord ? attendanceDuration(timing.workedMs) : "—"], ["Break time", row.source === "LIVE" ? attendanceDuration(timing.breakMs) : "—"],
        ["First punch in", attendanceTime(row.sessions[0]?.startedAt, timezone, row.workDate)], ["Last punch out", attendanceTime(row.sessions.at(-1)?.endedAt, timezone, row.workDate)]].map(([label, value]) =>
        <div key={label} className="min-w-0 rounded-md bg-portal-surface p-2.5"><dt className="text-xs text-portal-muted">{label}</dt><dd className="mt-1 font-semibold tabular-nums wrap-anywhere">{value}</dd></div>)}
    </dl>
    {row.flags.includes("CROSS_MIDNIGHT") && <p className="text-xs text-portal-muted">A session crossed midnight. Time is recorded against its punch-in date.</p>}
    <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm">Punch sessions</h3><Badge>{row.sessions.length}</Badge></div>
    <AttendanceSessions row={row} timezone={timezone} compact />
  </AdminCard>;
}

function AttendanceTable({ rows, today, timezone, selectedDate, onSelect }) {
  const elapsed = rows.filter((row) => row.workDate <= today).reverse();
  if (!elapsed.length) return <div className="empty-state"><Icon name="calendar" size={25} />No elapsed dates in this month.</div>;
  return <Table headings={["Date", "Status", "First punch in", "Last punch out", "Net work", "Breaks", "Sessions"]}>
    {elapsed.map((row) => {
      const status = attendanceReviewStatus(row, today);
      const reasons = attendanceExceptions(row, today);
      return <tr key={row.workDate} className={row.workDate === selectedDate ? "bg-portal-tint/60" : ""}>
        <td><button type="button" className="text-button !px-0 whitespace-nowrap" onClick={() => onSelect(row.workDate)}>{row.workDate}</button></td>
        <td><Badge tone={status.tone}>{status.label}</Badge>
          {row.source === "HISTORICAL_IMPORT" && <span className="block text-xs text-portal-muted">Imported attendance</span>}
          {reasons.map((reason) => <span className="block text-xs text-portal-error" key={reason}>{attendanceExceptionLabels[reason]}</span>)}
          {row.flags.includes("CROSS_MIDNIGHT") && <span className="block text-xs text-portal-muted">Crossed midnight</span>}</td>
        <td>{attendanceTime(row.sessions[0]?.startedAt, timezone, row.workDate)}</td>
        <td>{attendanceTime(row.sessions.at(-1)?.endedAt, timezone, row.workDate)}</td>
        <td className="whitespace-nowrap font-semibold tabular-nums">{hasRecordedTime(row) ? attendanceDuration(row.workedMs) : "—"}</td>
        <td className="whitespace-nowrap tabular-nums">{row.source === "LIVE" ? attendanceDuration(row.breakMs) : "—"}</td>
        <td><button type="button" className="secondary whitespace-nowrap" onClick={() => onSelect(row.workDate)}>{row.sessions.length ? `View ${row.sessions.length}` : "Details"}</button></td>
      </tr>;
    })}
  </Table>;
}

function ExceptionList({ rows, today, onSelect }) {
  const [filter, setFilter] = useState("");
  const [showAll, setShowAll] = useState(false);
  const exceptions = rows.map((row) => ({ date: row.workDate, reasons: attendanceExceptions(row, today) })).filter(({ reasons }) => reasons.length).reverse();
  const matches = exceptions.filter(({ reasons }) => !filter || reasons.includes(filter));
  return <AdminCard title="Attendance exceptions" className="mt-4" actions={<Badge tone={exceptions.length ? "negative" : "positive"}>{exceptions.length} {exceptions.length === 1 ? "day" : "days"}</Badge>}>
    {!exceptions.length ? <p className="m-0 flex items-center gap-2 text-sm text-portal-success"><Icon name="approvals" size={17} />No attendance exceptions for this month.</p> : <>
      <label className="mb-3 max-w-xs text-xs">Filter exceptions<select value={filter} onChange={(event) => { setFilter(event.target.value); setShowAll(false); }}>
        <option value="">All exceptions</option>{Object.entries(attendanceExceptionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {!matches.length && <p className="m-0 text-sm text-portal-muted">No matching exceptions.</p>}
      <ul className="divide-y divide-portal-border">{matches.slice(0, showAll ? matches.length : 5).map(({ date, reasons }) => <li key={date} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
        <div className="flex flex-wrap items-center gap-2"><span className="min-w-24 font-medium">{shortDate.format(dateOf(date))}</span>{reasons.map((reason) => <Badge key={reason} tone="negative">{attendanceExceptionLabels[reason]}</Badge>)}</div>
        <button type="button" className="text-button text-xs" onClick={() => onSelect(date, true)}>Review date<Icon name="chevron" size={14} /></button>
      </li>)}</ul>
      {matches.length > 5 && <button type="button" className="secondary mt-3 text-xs" onClick={() => setShowAll((value) => !value)}>{showAll ? "Show fewer" : `Show all ${matches.length} dates`}</button>}
    </>}
  </AdminCard>;
}

export default function AttendanceReview({ report, period, metrics, view, onView, livePanel }) {
  const { items, timezone, workDate: today } = report;
  const [selectedDate, setSelectedDate] = useState(() => items.find((row) => row.workDate === today)?.workDate
    || items.filter((row) => row.workDate <= today).at(-1)?.workDate || items[0].workDate);
  const details = useRef(null);
  const rowsByDate = new Map(items.map((row) => [row.workDate, row]));
  const selected = rowsByDate.get(selectedDate) || items[0];
  const totals = summarizeAttendanceMonth(items, today);
  function selectDate(date, scroll = false) {
    setSelectedDate(date);
    if (scroll || view === "table" || window.matchMedia("(max-width: 1279px)").matches) {
      requestAnimationFrame(() => details.current?.scrollIntoView({ block: "start" }));
    }
  }

  return <div className="space-y-4">
    <Metrics values={[
      ["Days attended", totals.daysAttended, "Days with punches or imported work hours"],
      ["Net working time", attendanceDuration(totals.workedMs), "Includes ongoing sessions"],
      ["Break time", attendanceDuration(totals.breakMs), "Recorded breaks"],
      ["Exception days", totals.exceptionDays, "Dates requiring review"],
    ]} />
    {metrics && <p className="m-0 text-xs text-portal-muted">Scheduled attendance coverage <strong>{metrics.totals.knownScheduledDays} / {metrics.eligibilityDays}</strong> · Work update coverage <strong>{metrics.updateDays} / {metrics.workedDays}</strong></p>}
    {livePanel}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-base">Monthly attendance</h3>
      <div className="inline-flex gap-1 rounded-md border border-portal-border bg-portal-surface p-1" role="group" aria-label="Attendance view">
        {[["calendar", "Calendar", "calendar"], ["table", "Table", "reports"]].map(([value, label, icon]) => <button type="button" key={value} aria-pressed={view === value}
          className={`min-h-8 border-transparent px-3 py-1.5 text-xs ${view === value ? "bg-portal-action text-white" : "bg-transparent text-portal-action"}`} onClick={() => onView(value)}><Icon name={icon} size={15} />{label}</button>)}
      </div>
    </div>
    <div className={view === "calendar" ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]" : "space-y-4"}>
      {view === "calendar" ? <Calendar period={period} rowsByDate={rowsByDate} today={today} selectedDate={selected.workDate} onSelect={selectDate} />
        : <AttendanceTable rows={items} today={today} timezone={timezone} selectedDate={selected.workDate} onSelect={selectDate} />}
      <div ref={details} className="min-w-0 scroll-mt-24"><DayDetails row={selected} timezone={timezone} today={today} /></div>
    </div>
    <ExceptionList rows={items} today={today} onSelect={selectDate} />
  </div>;
}
