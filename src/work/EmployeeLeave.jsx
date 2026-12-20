import { useEffect, useId, useRef, useState } from "react";
import LeaveRequestForm from "./LeaveRequestForm.jsx";
import { Status } from "./common.jsx";
import { day, localDay, useCommand, useRemote } from "./data.js";
import { AdminHeading } from "./adminUi.jsx";

const statuses = {
  PENDING: { label: "Pending approval", color: "bg-portal-warning-bg text-portal-warning" },
  APPROVED: { label: "Approved", color: "bg-portal-success-bg text-portal-success" },
  REJECTED: { label: "Rejected", color: "bg-portal-error-bg text-portal-error" },
  RETURNED: { label: "Returned", color: "bg-slate-200 text-portal-ink" },
  CANCELED: { label: "Canceled", color: "bg-slate-200 text-portal-ink" },
  CANCEL_REQUESTED: { label: "Cancellation pending", color: "bg-portal-warning-bg text-portal-warning" },
};

const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const holidayDay = new Intl.DateTimeFormat(undefined, { day: "numeric", timeZone: "UTC" });
const holidayMonth = new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" });
const holidayWeekday = new Intl.DateTimeFormat(undefined, { weekday: "long", timeZone: "UTC" });

function calendarDate(value) {
  return new Date(`${day(value)}T00:00:00Z`);
}

function dayCount(units) {
  const days = units / 2;
  return `${days} ${days === 1 ? "day" : "days"}`;
}

const balanceCard = "min-h-32 ui-metric";

function LeaveBalances({ result, holidays }) {
  const items = result.data?.items || [];
  const loading = result.pending && !result.data;

  return <section aria-labelledby="leave-balances-title">
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="m-0 text-xl" id="leave-balances-title">Leave balances</h2>
      {result.data && <span className="text-sm text-portal-muted">Calendar year {result.data.year}</span>}
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        {result.pending && <p role="status" className="sr-only">Loading leave balances…</p>}
        <Status result={{ ...result, pending: false }} empty="No leave types have been configured." />
        <div className="grid gap-3 sm:grid-cols-2">
          {loading && ["earned", "sick"].map((type) => <div key={type} aria-hidden="true" className={balanceCard}>
            <div className="h-4 w-2/3 rounded bg-slate-100" />
            <div className="my-3 h-7 w-1/3 rounded bg-slate-100" />
            <div className="h-3 w-1/2 rounded bg-slate-100" />
          </div>)}
          {items.map(({ id, name, units, annualUnits, pendingUnits }) => <article key={id} className={balanceCard}>
            <h3 className="font-semibold text-portal-ink">{name}</h3>
            <div className="my-2 flex flex-wrap items-baseline gap-2">
              <strong className="text-2xl tracking-tight text-portal-header tabular-nums">{units == null ? "No fixed limit" : units / 2}</strong>
              {units != null && <span className="text-sm text-portal-muted">{units === 2 ? "day" : "days"} available</span>}
            </div>
            {annualUnits != null && <p className="mb-0 mt-1 text-sm text-portal-muted">{dayCount(annualUnits)} annual allowance</p>}
            {pendingUnits > 0 && <p className="mb-0 mt-2 w-fit rounded-full bg-portal-warning-bg px-2.5 py-1 text-xs font-semibold text-portal-warning">
              {dayCount(pendingUnits)} pending
            </p>}
          </article>)}
        </div>
      </div>
      <Holidays result={holidays} />
    </div>
  </section>;
}

function Holidays({ result }) {
  const [showAll, setShowAll] = useState(false);
  const items = result.data?.items || [];
  return <aside className="panel mb-0 self-start sm:p-6" aria-labelledby="upcoming-holidays-title">
    <h2 id="upcoming-holidays-title" className="mb-1 text-xl">Upcoming holidays</h2>
    <p className="mt-0 mb-3 text-sm text-portal-muted">Next 60 days</p>
    <Status result={result} empty="No holidays are scheduled in the next 60 days." />
    {items.length > 0 && <ul className="divide-y divide-portal-border">
      {items.slice(0, showAll ? items.length : 4).map((item) => {
        const date = calendarDate(item.date);
        return <li key={item.date} className="flex items-center gap-3 py-3">
          <time dateTime={day(item.date)} className="flex w-13 shrink-0 flex-col items-center rounded-lg bg-portal-tint px-2 py-1.5 font-semibold text-portal-header">
            <span className="text-lg leading-none">{holidayDay.format(date)}</span>
            <span className="text-xs">{holidayMonth.format(date)}</span>
          </time>
          <div className="min-w-0">
            <span className="block font-medium wrap-anywhere">{item.name}</span>
            <span className="text-sm text-portal-muted">{holidayWeekday.format(date)}</span>
          </div>
        </li>;
      })}
    </ul>}
    {items.length > 4 && <button type="button" className="secondary mt-3" aria-expanded={showAll}
      onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer holidays" : "Show all holidays"}</button>}
  </aside>;
}

function CancelLeaveDialog({ item, session, onClose, onSaved }) {
  const dialog = useRef(null);
  const heading = useId();
  const description = useId();
  const command = useCommand(session);
  const pending = item.status === "PENDING";

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog ref={dialog} aria-labelledby={heading} aria-describedby={description}
    onCancel={(event) => { event.preventDefault(); if (!command.busy) onClose(); }}
    className="fixed inset-0 m-auto max-h-[90vh] w-11/12 max-w-lg overflow-y-auto rounded-xl border border-portal-border bg-white p-5 shadow-xl backdrop:bg-slate-950/55 sm:p-6">
    <h2 id={heading} className="mb-1 text-xl">{pending ? "Cancel leave request?" : "Request leave cancellation"}</h2>
    <p id={description} className="mt-1 text-sm text-portal-muted">
      {pending ? "This will withdraw your request from the approval queue." : "Your leave stays approved until HR or your manager reviews the cancellation."}
    </p>
    <form onSubmit={(event) => {
      event.preventDefault();
      const reason = new FormData(event.currentTarget).get("reason");
      void command.run(`/leaves/requests/${item.id}/cancel`, "POST", { reason }, {
        done: () => onSaved(pending ? "Leave request canceled." : "Cancellation request submitted."),
      });
    }}>
      <label>Reason for canceling<textarea name="reason" required maxLength={2000} rows={3}
        className="rounded-md border border-portal-control bg-white p-2 focus-visible:outline-2 focus-visible:outline-portal-focus" /></label>
      {command.message && <p role="alert" className="m-0 text-sm text-portal-error">{command.message}</p>}
      <div className="flex flex-wrap justify-end gap-2 [&>button]:mt-0">
        <button type="button" className="secondary" disabled={command.busy} onClick={onClose}>Keep request</button>
        <button disabled={command.busy}>{command.busy ? "Saving…" : pending ? "Cancel request" : "Submit cancellation"}</button>
      </div>
    </form>
  </dialog>;
}

function HistoryEntry({ item, onCancel }) {
  const status = statuses[item.status];
  const from = shortDate.format(calendarDate(item.from));
  const through = shortDate.format(calendarDate(item.through));
  const lastNote = item.actions?.filter((action) => action.decision !== "PENDING" && action.reason)
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt))[0];
  return <li className="rounded-xl border border-portal-border p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 className="font-semibold">{item.leaveType.name}</h3>
        <p className="mb-0 mt-1 text-sm text-portal-ink">{from === through ? from : `${from} – ${through}`}</p>
      </div>
      {status && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.color}`}>{status.label}</span>}
    </div>
    <p className="mb-0 mt-2 text-sm text-portal-muted">{dayCount(item.days.length)} · Submitted {shortDate.format(calendarDate(item.createdAt))}</p>
    {(item.reason || lastNote) && <details className="mt-2 text-sm">
      <summary className="font-semibold text-portal-action">View request details</summary>
      {item.reason && <p className="my-2 whitespace-pre-wrap wrap-anywhere"><span className="font-medium">Reason</span> · {item.reason}</p>}
      {lastNote && <p className="my-2 whitespace-pre-wrap wrap-anywhere"><span className="font-medium">Latest note</span> · {lastNote.reason}</p>}
    </details>}
    {["PENDING", "APPROVED"].includes(item.status) && <button type="button" className="secondary mt-3 text-sm"
      onClick={() => onCancel(item)}>{item.status === "PENDING" ? "Cancel request" : "Request cancellation"}</button>}
  </li>;
}

export default function EmployeeLeave({ session, identity }) {
  const historyHeading = useRef(null);
  const [filter, setFilter] = useState("");
  const [cursor, setCursor] = useState("");
  const [canceling, setCanceling] = useState(null);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [historyMessage, setHistoryMessage] = useState("");
  const submit = useCommand(session);
  const revision = submit.revision + historyRevision;
  const balances = useRemote(session, "/leaves/balance", revision, { keepPrevious: true });
  const params = new URLSearchParams({ employeeId: identity.employeeId });
  if (filter) params.set("status", filter);
  if (cursor) params.set("cursor", cursor);
  const requests = useRemote(session, `/leaves/requests?${params}`, revision);
  const [holidayPath] = useState(() => {
    const start = localDay();
    const end = calendarDate(start);
    end.setUTCDate(end.getUTCDate() + 59);
    return `/holidays?from=${start}&through=${day(end.toISOString())}`;
  });
  const holidays = useRemote(session, holidayPath);
  const types = balances.data?.items || [];

  return <div className="space-y-5">
    <AdminHeading title="Leave" description="View your available leave, upcoming holidays and time-off requests." />
    <LeaveBalances result={balances} holidays={holidays} />
    <section className="panel mb-0 sm:p-6" aria-labelledby="request-leave-title">
      <h2 id="request-leave-title" className="mb-1 text-xl">Request time off</h2>
      <p className="mb-4 mt-1 text-sm text-portal-muted">Days are deducted after approval. Pending requests appear separately in your balance.</p>
      {types.length ? <LeaveRequestForm types={types} busy={submit.busy}
        onSubmit={(body, reset) => submit.run("/leaves/requests", "POST", body, {
          done: () => { reset(); setCursor(""); setFilter(""); setHistoryMessage(""); },
          text: "Leave request sent to HR.",
        })} /> : <p className="mb-0 text-sm text-portal-muted">
          {balances.pending ? "Loading leave types…" : balances.error ? "Leave types are unavailable." : "A leave type is needed before you can submit a request."}
        </p>}
      {submit.message && <p role="status" className="mb-0 text-sm">{submit.message}</p>}
    </section>
    <section className="panel sm:p-6" aria-labelledby="leave-history-title">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 id="leave-history-title" className="m-0 text-xl" ref={historyHeading} tabIndex={-1}>Request history</h2>
        <label className="min-w-44 text-sm">Filter by status
          <select value={filter} onChange={(event) => { setFilter(event.target.value); setCursor(""); setHistoryMessage(""); }}>
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      {historyMessage && <p role="status" className="rounded-md bg-portal-tint px-3 py-2 text-sm text-portal-header">{historyMessage}</p>}
      <Status result={requests} empty={filter ? "No requests match this status." : "You haven’t submitted a leave request yet."} />
      {requests.data?.items.length > 0 && <ul className="space-y-3">
        {requests.data.items.map((item) => <HistoryEntry key={item.id} item={item} onCancel={setCanceling} />)}
      </ul>}
      <div className="mt-3 flex flex-wrap gap-2 [&>button]:mt-0">
        {cursor && <button type="button" className="secondary" onClick={() => setCursor("")}>First page</button>}
        {requests.data?.nextCursor && <button type="button" className="secondary" onClick={() => setCursor(requests.data.nextCursor)}>Next page</button>}
      </div>
    </section>
    {canceling && <CancelLeaveDialog session={session} item={canceling} onClose={() => setCanceling(null)} onSaved={(message) => {
      setCanceling(null);
      setHistoryMessage(message);
      setCursor("");
      setHistoryRevision((value) => value + 1);
      requestAnimationFrame(() => historyHeading.current?.focus());
    }} />}
  </div>;
}
