import { useEffect, useState } from "react";
import { api, download, saveDownloadBlob } from "../api.js";
import { currentMonth, day, human, useRemote } from "./data.js";
import { Status } from "./common.jsx";
import { AdminHeading } from "./adminUi.jsx";
import Icon from "./Icon.jsx";
import TimesheetEmailDialog from "./TimesheetEmailDialog.jsx";
import { loadTimesheetAttachment, timesheetAttachment } from "./timesheetPdf.js";

const dateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: "long", timeZone: "UTC" });
const toDate = (value) => new Date(`${value}T00:00:00Z`);
const hourValue = (minutes) => minutes == null ? "" : String(Number((minutes / 60).toFixed(2)));
const states = {
  DRAFT: ["Draft", "bg-slate-100 text-portal-ink"],
  RETURNED: ["Returned for changes", "bg-portal-warning-bg text-portal-warning"],
  SUBMITTED: ["Awaiting approval", "bg-portal-tint-strong text-portal-header"],
  APPROVED: ["Approved", "bg-portal-success-bg text-portal-success"],
};
const fieldClass = "block w-full scroll-mt-28 rounded-md border border-portal-border bg-white px-2.5 py-2 text-sm focus-visible:outline-2 focus-visible:outline-portal-focus";
const headClass = "px-3 py-3";
const cellClass = "min-w-0 px-3 py-2 align-top";

function fieldsOf(row) {
  return {
    taskText: row.taskText ?? (row.tasks.map(({ title }) => title).join("\n") || row.historicalActivity || ""),
    hours: hourValue(row.totalMinutes ?? row.actualMinutes),
    comments: row.comments ?? [row.historicalComments, ...row.tasks.map(({ remarks }) => remarks)].filter(Boolean).join("\n"),
  };
}

export function TimesheetGrid({ report, edits = {}, onEdit }) {
  const today = day(new Intl.DateTimeFormat("sv-SE", { timeZone: report.timezone || "UTC" }).format(new Date()));

  return <table className="w-full border-collapse text-left text-sm">
    <caption className="sr-only">Daily timesheet for {report.month}</caption>
    <thead className="sr-only bg-portal-surface text-portal-ink md:not-sr-only">
      <tr>
        <th scope="col" className={headClass}>Date</th>
        <th scope="col" className={headClass}>Day</th>
        <th scope="col" className={`${headClass} w-2/5`}>Work Updates / Task</th>
        <th scope="col" className={headClass}>Total Hours</th>
        <th scope="col" className={`${headClass} w-1/4`}>Comments</th>
      </tr>
    </thead>
    <tbody className="block divide-y divide-portal-border md:table-row-group">
      {report.rows.map((row) => {
        const { workDate } = row;
        const date = toDate(workDate);
        const dateLabel = dateFormat.format(date);
        const values = { ...fieldsOf(row), ...edits[workDate] };
        const update = ({ target }) => onEdit(workDate, target.name, target.value);
        return <tr key={workDate} className={`grid grid-cols-2 py-2 md:table-row ${workDate === today ? "bg-portal-tint"
          : row.requiredMinutes === 0 ? "bg-portal-surface" : ""}`}>
          <th scope="row" className={`${cellClass} text-slate-900`}>
            <time dateTime={workDate} className="whitespace-nowrap">{dateLabel}</time>
            {workDate === today && <span className="mt-1 block text-xs font-medium text-portal-action">Today</span>}
          </th>
          <td className={`${cellClass} text-right text-portal-ink md:text-left`}>
            {weekdayFormat.format(date)}
            {row.holiday && <span className="block text-xs text-portal-muted">{row.holiday}</span>}
          </td>
          <td className={`${cellClass} col-span-2 md:table-cell`}>
            <span aria-hidden="true" className="mb-1 block font-medium md:hidden">Work Updates / Task</span>
            {onEdit ? <textarea name="taskText" rows={Math.max(2, Math.min(4, values.taskText.split("\n").length))}
              maxLength={2000} value={values.taskText} onChange={update} aria-label={`Tasks for ${dateLabel}`}
              placeholder="Add a task" className={fieldClass} />
              : <span className="whitespace-pre-wrap wrap-anywhere">{values.taskText || "—"}</span>}
          </td>
          <td className={`${cellClass} tabular-nums`}>
            <span aria-hidden="true" className="mb-1 block font-medium md:hidden">Total Hours</span>
            {onEdit ? <input name="hours" type="number" min="0" max="24" step="0.01" required value={values.hours}
              onChange={update} aria-label={`Total hours for ${dateLabel}`} className={`${fieldClass} max-w-24`} />
              : values.hours || "—"}
          </td>
          <td className={cellClass}>
            <span aria-hidden="true" className="mb-1 block font-medium md:hidden">Comments</span>
            {onEdit ? <textarea name="comments" rows={2} maxLength={2000} value={values.comments} onChange={update}
              aria-label={`Comments for ${dateLabel}`} placeholder="Add a comment" className={fieldClass} />
              : <span className="whitespace-pre-wrap wrap-anywhere">{values.comments || "—"}</span>}
          </td>
        </tr>;
      })}
    </tbody>
  </table>;
}

function MonthSheet({ session, employeeId, detail, busy, refreshing, setBusy, edits, setEdits, onSaved, onReload }) {
  const [message, setMessage] = useState(null);
  const [revision, setRevision] = useState("");
  const [email, setEmail] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const prior = useRemote(session, revision ? `/timesheets/${detail.id}/revisions/${revision}` : null);
  const report = revision ? prior.data?.snapshot : detail.report;
  const editable = !revision && ["DRAFT", "RETURNED"].includes(detail.state);
  const canWithdraw = !revision && detail.state === "SUBMITTED";
  const [label, badge] = states[detail.state];
  const dirty = Object.keys(edits).length > 0;
  const pdfAvailable = Boolean(employeeId && detail.employeeId === employeeId && report?.rows?.length && (!dirty || revision));
  const total = report?.rows.reduce((sum, row) => sum + (editable && edits[row.workDate]?.hours !== undefined
    ? Math.round(Number(edits[row.workDate].hours) * 60) : row.totalMinutes ?? row.actualMinutes ?? 0), 0);
  const lastReturn = detail.state === "RETURNED" && detail.actions.findLast((item) => item.state === "RETURNED");

  function edit(workDate, field, value) {
    setEdits((current) => ({ ...current, [workDate]: { ...current[workDate], [field]: value } }));
    setMessage((current) => current?.error ? current : null);
  }

  async function saveChange(operation, text) {
    setBusy(true);
    setMessage(null);
    try {
      onSaved(await operation());
      setMessage({ text });
    } catch (error) {
      setMessage({ text: error.message, error: true, stale: error.code === "STALE_TIMESHEET" });
    } finally {
      setBusy(false);
    }
  }

  function persist(event) {
    event.preventDefault();
    if (!editable || busy) return;
    const submit = event.nativeEvent.submitter?.value === "submit";
    if (!dirty && !submit) return;
    void saveChange(async () => {
      const rows = Object.entries(edits).map(([workDate, { hours, ...fields }]) => ({
        workDate, ...fields, ...(hours === undefined ? {} : { totalMinutes: Math.round(Number(hours) * 60) }),
      }));
      const id = detail.id || (await api(session, "/timesheets/generate", { method: "POST", body: { month: detail.month } })).id;
      return api(session, `/timesheets/${id}/${submit ? "submit" : "draft"}`, {
        method: submit ? "POST" : "PATCH", body: { rows, expectedVersion: detail.version, expectedDraftVersion: detail.draftVersion },
      });
    }, submit ? "Timesheet submitted for approval." : "Draft saved.");
  }

  function withdraw() {
    if (!canWithdraw || busy || refreshing) return;
    void saveChange(() => api(session, `/timesheets/${detail.id}/withdraw`, {
      method: "POST", body: { expectedVersion: detail.version },
    }), "Submission withdrawn. Edit your draft and resubmit it for approval.");
  }

  async function exportSheet() {
    setMessage(null);
    try {
      await download(session, `/timesheets/${detail.id}/export${revision ? `?version=${revision}` : ""}`,
        `timesheet-${detail.month}.xlsx`);
    } catch (error) {
      setMessage({ text: error.message, error: true });
    }
  }

  async function preparePdf(forEmail) {
    if (!pdfAvailable || pdfBusy || busy) return;
    setMessage(null);
    const selection = { month: detail.month, id: detail.id, version: revision, employeeId, report };
    try {
      timesheetAttachment(report);
      if (forEmail) {
        setEmail(selection);
        return;
      }
      setPdfBusy(true);
      const { pdf, filename } = await loadTimesheetAttachment(session, selection);
      saveDownloadBlob(pdf, filename);
    } catch (error) {
      setMessage({ text: error.message || "Could not generate the timesheet PDF.", error: true });
    } finally {
      setPdfBusy(false);
    }
  }

  return <section aria-labelledby="timesheet-month" className="rounded-xl border border-portal-border bg-white shadow-sm">
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-portal-border p-4 sm:p-5">
      <div>
        <h2 id="timesheet-month" className="mb-2 text-xl">{monthFormat.format(toDate(`${detail.month}-01`))}</h2>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge}`}>{revision ? `Revision ${revision}` : label}</span>
      </div>
      <div className="text-right">
        <span className="block text-xs font-semibold text-portal-muted">Monthly total</span>
        <strong className="text-2xl tabular-nums">{total === undefined ? "—" : `${hourValue(total)} h`}</strong>
      </div>
      {lastReturn?.reason && <p className="m-0 w-full rounded-md bg-portal-warning-bg p-3 text-sm text-portal-warning">{lastReturn.reason}</p>}
    </header>
    <form onSubmit={persist} className="block max-w-none">
      {editable && <p className="m-0 border-b border-portal-border px-4 py-3 text-sm text-portal-ink sm:px-5">
        {detail.version > 0 ? "Edit your draft and submit it for a new approval when it is ready."
          : "Edit tasks, hours and comments in the grid. Regular workdays start at 8 hours. You can fill future dates this month and submit before month-end."}
      </p>}
      {canWithdraw && <p className="m-0 border-b border-portal-border px-4 py-3 text-sm text-portal-ink sm:px-5">
        You can withdraw and resubmit this timesheet while it’s awaiting approval. Once approved, it’s locked.
      </p>}
      {detail.state === "APPROVED" && <div role="status" className="border-b border-emerald-100 bg-portal-success-bg px-4 py-3 text-sm text-portal-success sm:px-5">
        <p className="m-0 font-semibold">This timesheet is approved and locked</p>
        <p className="mb-0 mt-1">Employees can’t edit or withdraw an approved timesheet. Contact HR to request a correction.</p>
      </div>}
      <div className="sticky top-[var(--topbar-height)] z-10 border-b border-portal-border bg-white px-4 py-3 sm:px-5">
        {message && <p role={message.error ? "alert" : "status"} className={`feedback mb-3 mt-0 ${message.error ? "feedback-error" : "feedback-info"}`}>{message.text}</p>}
        <div className="flex flex-wrap items-center gap-2 [&>button]:mt-0">
          {editable && <>
            <button type="submit" value="draft" className="secondary" disabled={busy || !dirty}>Save draft</button>
            <button type="submit" value="submit" disabled={busy || !report?.rows.length}>Submit for approval</button>
            {dirty && <span className="text-sm text-portal-muted">Unsaved changes</span>}
          </>}
          {canWithdraw && <button type="button" className="secondary"
            disabled={busy || refreshing} onClick={withdraw}>Withdraw to edit</button>}
          {detail.id && <button type="button" className="secondary" disabled={busy || (dirty && !revision)}
            onClick={exportSheet}><Icon name="download" size={15} />Download Excel</button>}
          <button type="button" className="secondary" disabled={busy || pdfBusy || !pdfAvailable} onClick={() => void preparePdf(false)}>
            <Icon name="download" size={15} />{pdfBusy ? "Preparing PDF…" : "Download PDF"}
          </button>
          <button type="button" className="secondary" disabled={busy || pdfBusy || !pdfAvailable} onClick={() => void preparePdf(true)}>
            <Icon name="email" size={15} />Send via Email
          </button>
          {message?.stale && <button type="button" className="secondary" onClick={onReload}>Load latest version</button>}
        </div>
      </div>
      <Status result={prior} />
      {report?.rows.length > 0 && <fieldset disabled={busy} className="min-w-0 border-0 p-0">
        <legend className="sr-only">Daily entries</legend>
        <TimesheetGrid key={revision || detail.state} report={report} edits={editable ? edits : {}}
          onEdit={editable ? edit : null} />
      </fieldset>}
      {report?.rows.length === 0 && <p className="px-5">There are no eligible dates in this month.</p>}
      {detail.revisions.length > 0 && <footer className="rounded-b-xl border-t border-portal-border bg-portal-surface p-4 sm:p-5">
        <details className="m-0 text-sm">
          <summary className="font-medium text-portal-action">Submission history</summary>
          <label className="mt-2 max-w-60">View version
            <select value={revision} disabled={busy} onChange={(event) => setRevision(event.target.value)}>
              <option value="">Current timesheet</option>
              {detail.revisions.map((item) => <option key={item.version} value={item.version}>Revision {item.version}</option>)}
            </select>
          </label>
          <ul className="mt-2 space-y-1">
            {detail.actions.map((item) => <li key={item.id}>
              {new Date(item.createdAt).toLocaleString()} · {human(item.state)}{item.reason && ` · ${item.reason}`}
            </li>)}
          </ul>
        </details>
      </footer>}
    </form>
    {email && <TimesheetEmailDialog session={session} selection={email} onClose={() => setEmail(null)} />}
  </section>;
}

export default function EmployeeTimesheets({ session, identity }) {
  const [month, setMonth] = useState(currentMonth);
  const [revision, setRevision] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [saved, setSaved] = useState(null);
  const [edits, setEdits] = useState({});
  const [busy, setBusy] = useState(false);
  const result = useRemote(session, month ? `/timesheets/mine?month=${month}` : null, revision + refresh, { keepPrevious: true });
  const detail = saved && saved.at >= (result.receivedAt ?? 0) ? saved.detail : result.data;
  const dirty = Object.keys(edits).length > 0;
  const awaitingApproval = detail?.state === "SUBMITTED";

  useEffect(() => {
    if (!awaitingApproval || busy) return;
    function refreshStatus() {
      if (!document.hidden) setRefresh((value) => value + 1);
    }
    const timer = window.setInterval(refreshStatus, 30_000);
    window.addEventListener("focus", refreshStatus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshStatus);
    };
  }, [awaitingApproval, busy]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function reset() {
    if (dirty && !window.confirm("Discard your unsaved timesheet changes?")) return false;
    setEdits({});
    setSaved(null);
    return true;
  }

  return <div className="space-y-4">
    <AdminHeading title="Timesheets" description="Review, edit and submit your monthly timesheet.">
      <label className="text-sm font-semibold">Month
        <input type="month" value={month} max={currentMonth()} disabled={busy}
          onChange={(event) => { if (reset()) setMonth(event.target.value); }} />
      </label>
    </AdminHeading>
    {!month && <p>Select a month to view your timesheet.</p>}
    <Status result={result} />
    {detail && <MonthSheet key={`${month}-${revision}`} session={session} employeeId={identity?.employeeId} detail={detail} busy={busy} setBusy={setBusy}
      refreshing={result.pending} edits={edits} setEdits={setEdits} onSaved={(updated) => {
        setSaved({ detail: updated, at: Date.now() });
        setEdits({});
        setRefresh((value) => value + 1);
      }}
      onReload={() => { if (reset()) setRevision((value) => value + 1); }} />}
  </div>;
}
