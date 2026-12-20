import { useState } from "react";
import { AdminCard, AdminHeading, Badge, EmployeePicker, Segments } from "./adminUi.jsx";
import { Status, Table } from "./common.jsx";
import { currentMonth, day, localDay, useCommand, useRemote } from "./data.js";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const monthLabel = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const dateLabel = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", weekday: "long", timeZone: "UTC" });
const toDate = (value) => new Date(`${value}T00:00:00Z`);
const dailyHours = (value) => value === 0 ? "Off" : `${(value / 60).toFixed(2).replace(/\.?0+$/, "")} h`;

function Schedules({ session, command }) {
  const result = useRemote(session, "/work-schedules", command.revision);
  return <div className="space-y-4">
    <AdminCard title="Weekly schedules">
      <Status result={result} empty="No custom schedules. The default is 8 hours Monday to Friday." />
      {result.data?.items.length > 0 && <Table headings={["Schedule", ...weekdays]}>
        {result.data.items.map(({ id, name, minutes }) => <tr key={id}>
          <th scope="row" className="p-2 text-left">{name}</th>
          {minutes.map((value, index) => <td key={weekdays[index]} className="whitespace-nowrap tabular-nums">{dailyHours(value)}</td>)}
        </tr>)}
      </Table>}
    </AdminCard>
    <div className="grid gap-4 md:grid-cols-2">
      <AdminCard title="Create schedule">
        <form onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          void command.run("/work-schedules", "POST", {
            name: data.get("name"), minutes: weekdays.map((key) => Number(data.get(key))),
          }, { done: () => form.reset(), text: "Schedule created." });
        }}>
          <label>Schedule name<input name="name" required maxLength={120} /></label>
          <fieldset className="border-portal-border">
            <legend className="text-sm font-medium">Required minutes by day</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {weekdays.map((key, index) => <label className="grid gap-1" key={key}>{key}<input type="number" name={key} min="0" max="1440"
                defaultValue={index === 0 || index === 6 ? 0 : 480} required /></label>)}
            </div>
          </fieldset>
          <button disabled={command.busy}>Create schedule</button>
        </form>
      </AdminCard>
      <AdminCard title="Assign schedule">
        <form onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void command.run(`/work-schedules/assignments/${data.get("employeeId")}`, "PUT", {
            scheduleId: data.get("scheduleId"), startsOn: data.get("startsOn"),
          }, { text: "Schedule assigned." });
        }}>
          <EmployeePicker session={session} required />
          <label>Schedule<select name="scheduleId" required><option value="">Choose a schedule</option>
            {result.data?.items.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label>Effective date<input name="startsOn" type="date" required /></label>
          <button disabled={command.busy || !result.data?.items.length}>Assign schedule</button>
        </form>
      </AdminCard>
    </div>
  </div>;
}

export default function AdminCalendar({ session }) {
  const [view, setView] = useState("holidays");
  const [period, setPeriod] = useState(currentMonth);
  const [selected, setSelected] = useState(localDay);
  const command = useCommand(session);
  const today = localDay();
  const [year, month] = period.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0));
  const firstDay = toDate(`${period}-01`);
  const holidayResult = useRemote(session, view === "holidays"
    ? `/holidays?from=${period}-01&through=${day(lastDay.toISOString())}` : null, command.revision, { keepPrevious: true });
  const holidays = holidayResult.data?.items || [];
  const dates = new Map(holidays.map((item) => [day(item.date), item.name]));

  function chooseMonth(value) {
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(value)) return;
    setPeriod(value);
    setSelected(today.startsWith(value) ? today : `${value}-01`);
  }

  return <>
    <AdminHeading title="Calendar" description="Manage holidays and assign working hours." />
    <Segments label="Calendar views" options={[["holidays", "Holidays"], ["schedules", "Work schedules"]]} value={view} onChange={setView} />
    {command.message && <p role="status" className="rounded-lg bg-portal-tint px-4 py-2 text-sm">{command.message}</p>}
    {view === "schedules" ? <Schedules session={session} command={command} /> : <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <AdminCard title={monthLabel.format(firstDay)} actions={<div className="flex flex-wrap gap-2 [&>button]:mt-0">
        <button type="button" className="secondary text-xs" aria-label="Previous month"
          onClick={() => chooseMonth(new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7))}>Previous</button>
        <button type="button" className="secondary text-xs" onClick={() => chooseMonth(today.slice(0, 7))}>Today</button>
        <button type="button" className="secondary text-xs" aria-label="Next month"
          onClick={() => chooseMonth(new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7))}>Next</button>
      </div>}>
        <label className="mb-3 max-w-48 text-xs font-semibold">Jump to month
          <input type="month" value={period} onChange={(event) => chooseMonth(event.target.value)} />
        </label>
        {(holidayResult.pending || holidayResult.error) && <Status result={holidayResult} empty="" />}
        <div className="grid grid-cols-7 gap-1">
          {weekdays.map((name) => <span key={name} className="pb-1 text-center text-xs font-semibold text-portal-muted">{name}</span>)}
          {weekdays.slice(0, firstDay.getUTCDay()).map((name) => <span key={name} aria-hidden="true" />)}
          {Array.from({ length: lastDay.getUTCDate() }, (_, index) => {
            const value = `${period}-${String(index + 1).padStart(2, "0")}`;
            const name = dates.get(value);
            return <button key={value} type="button" aria-pressed={selected === value} aria-current={today === value ? "date" : undefined}
              aria-label={`${dateLabel.format(toDate(value))}${name ? `, ${name}` : ""}`}
              className={`!m-0 flex min-h-10 w-full flex-col items-center justify-center rounded-md px-0.5 py-1 text-xs tabular-nums sm:min-h-12
                ${selected === value ? "border-portal-action bg-portal-action text-white" : name
                  ? "border-portal-tint-strong bg-portal-tint text-portal-header" : "border-portal-border bg-white text-portal-ink hover:bg-slate-100"}`}
              onClick={() => setSelected(value)}>
              {index + 1}{name && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
            </button>;
          })}
        </div>
      </AdminCard>
      <div className="space-y-4">
        <AdminCard title={dates.has(selected) ? "Edit holiday" : "Add holiday"}>
          <form key={`${selected}-${dates.get(selected) || ""}`} onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void command.run("/holidays", "POST", { name: form.get("name"), date: selected }, { text: "Holiday saved." });
          }}>
            <p className="m-0 text-sm text-portal-ink">{dateLabel.format(toDate(selected))}</p>
            <label>Name<input name="name" required maxLength={120} defaultValue={dates.get(selected) || ""} /></label>
            <div className="flex flex-wrap gap-2 [&>button]:mt-0">
              <button disabled={command.busy || holidayResult.pending || Boolean(holidayResult.error)}>Save holiday</button>
              {dates.has(selected) && <button type="button" className="secondary text-portal-error" disabled={command.busy} onClick={() => {
                if (window.confirm(`Remove ${dates.get(selected)}?`)) void command.run(`/holidays/${selected}`, "DELETE", undefined, { text: "Holiday removed." });
              }}>Remove holiday</button>}
            </div>
          </form>
        </AdminCard>
        <AdminCard title="Holidays this month" actions={holidayResult.data && <Badge>{holidays.length}</Badge>}>
          {holidayResult.data && holidays.length === 0 && <p className="m-0 text-sm text-portal-muted">No holidays scheduled.</p>}
          <ul className="divide-y divide-slate-100">
            {holidays.map((item) => <li key={item.date} className="py-2">
              <button type="button" className="w-full flex-col items-start gap-1 border-0 bg-transparent p-0 text-left text-sm text-portal-ink hover:underline"
                onClick={() => setSelected(day(item.date))}>
                <span className="font-semibold">{item.name}</span><span className="block text-xs text-portal-muted">{dateLabel.format(toDate(day(item.date)))}</span>
              </button>
            </li>)}
          </ul>
        </AdminCard>
      </div>
    </div>}
  </>;
}
