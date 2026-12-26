import { useEffect, useState } from "react";
import { api, download, fetchDownloadBlob } from "../api.js";
import { can } from "./access.js";
import { AdminCard, AdminHeading, Badge, EmployeePicker } from "./adminUi.jsx";
import { Status, Table } from "./common.jsx";
import { currentMonth, useRemote } from "./data.js";
import Icon from "./Icon.jsx";
import BulkPayslips from "./BulkPayslips.jsx";

const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const payMonthLabel = (value) => monthFormat.format(new Date(`${value}-01T00:00:00Z`));
const maxBytes = 5 * 1024 * 1024;
const labels = {
  UPLOAD_PENDING: ["Upload pending", "pending"], READY: ["Ready to publish", "pending"], PUBLISHED: ["Published", "positive"],
  SUPERSEDED: ["Replaced", "neutral"], DISCARDED: ["Discarded", "neutral"],
};

function RevisionBadge({ status }) {
  const [label, tone] = labels[status];
  return <Badge tone={tone}>{label}</Badge>;
}

function DownloadButton({ session, path, month, label = "Download PDF" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <>
    <button type="button" className="secondary text-sm" disabled={busy} onClick={async () => {
      setBusy(true); setError("");
      try { await download(session, path, `payslip-${month}.pdf`); }
      catch { setError("Could not download this payslip. Try again."); }
      finally { setBusy(false); }
    }}><Icon name="download" size={15} />{busy ? "Downloading…" : label}</button>
    {error && <span className="block text-xs text-portal-error" role="alert">{error}</span>}
  </>;
}

function PreviewButton({ session, path, title }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function openPreview() {
    setError("");
    // Reserve the tab on the click so the browser allows it after the request completes.
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      setError("Allow pop-ups for HRMS, then try Preview again.");
      return;
    }
    tab.opener = null;
    tab.document.title = "Loading payslip";
    if (tab.document.body) tab.document.body.textContent = "Loading payslip…";
    setBusy(true);
    try {
      const pdf = await fetchDownloadBlob(session, path);
      if (pdf.type.split(";")[0] !== "application/pdf" || !pdf.size) throw new Error("Invalid PDF response");
      if (tab.closed || tab.location.href !== "about:blank") return;
      const url = URL.createObjectURL(pdf);
      try {
        tab.location.replace(url);
      } catch (error) {
        URL.revokeObjectURL(url);
        throw error;
      }
      const timer = window.setInterval(() => {
        if (tab.closed) {
          URL.revokeObjectURL(url);
          window.clearInterval(timer);
        }
      }, 1000);
    } catch {
      if (!tab.closed) tab.close();
      setError("Could not preview this PDF. Try again or download it.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className="secondary inline-flex items-center gap-2 text-sm" disabled={busy}
      aria-label={`Preview ${title} (opens in a new tab)`} onClick={openPreview}>
      <Icon name="preview" size={16} />
      {busy ? "Opening…" : "Preview"}
    </button>
    {error && <span className="basis-full text-xs text-portal-error" role="alert">{error}</span>}
  </>;
}

function PayslipPdfActions({ session, path, month, revision }) {
  const title = `${payMonthLabel(month)} payslip${revision ? `, revision ${revision}` : ""}`;
  return <div className="flex flex-wrap items-center gap-2 [&>button]:mt-0">
    <PreviewButton session={session} path={path} title={title} />
    <DownloadButton session={session} path={path} month={month} />
  </div>;
}

export function EmployeePayroll({ session }) {
  const [cursor, setCursor] = useState("");
  const [year, setYear] = useState("");
  const [refresh, setRefresh] = useState(0);
  const query = new URLSearchParams({ ...(year ? { year } : {}), ...(cursor ? { cursor } : {}) });
  const result = useRemote(session, `/payroll/me?${query}`, refresh, { keepPrevious: true });
  const data = result.data;
  const years = [...new Set([year, ...(data?.years || [])].filter(Boolean))];
  const first = !year && !cursor ? data?.items[0] : null;

  useEffect(() => {
    function onFocus() { setRefresh((value) => value + 1); }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  return <div className="space-y-4">
    <AdminHeading title="Salary & Payroll" description="Download your published monthly payslips.">
      <button type="button" className="secondary text-sm" disabled={result.pending} onClick={() => setRefresh((value) => value + 1)}>Refresh</button>
    </AdminHeading>
    {data && <AdminCard title={payMonthLabel(data.currentMonth)} actions={<Badge tone={data.currentPublished ? "positive" : "neutral"}>
      {data.currentPublished ? "Published" : "Not published yet"}
    </Badge>}>
      {first && <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><span className="rounded-md bg-portal-tint p-3 text-portal-action"><Icon name="payroll" size={24} /></span><div><p className="m-0 text-xs font-semibold text-portal-muted">Latest available payslip</p>
          <p className="m-0 mt-1 text-lg font-semibold">{payMonthLabel(first.payMonth)}</p></div></div>
        <PayslipPdfActions key={first.id} session={session} path={`/payroll/me/payslips/${first.id}/download`} month={first.payMonth} />
      </div>}
      {!first && <div className="empty-state"><Icon name="payroll" size={26} />No published payslips are available yet.</div>}
    </AdminCard>}
    <AdminCard title="Payslip history" actions={<label className="min-w-32 text-sm font-semibold">Year
      <select value={year} onChange={(event) => { setYear(event.target.value); setCursor(""); }}>
        <option value="">All years</option>
        {years.map((value) => <option key={value}>{value}</option>)}
      </select>
    </label>}>
      <Status result={result} empty="There are no published payslips for this selection." />
      {data?.items.length > 0 && <Table headings={["Pay month", "Published", "PDF"]}>
        {data.items.map((item) => <tr key={item.id}>
          <td className="font-semibold">{payMonthLabel(item.payMonth)}</td>
          <td>{dateFormat.format(new Date(item.publishedAt))}</td>
          <td><PayslipPdfActions session={session} path={`/payroll/me/payslips/${item.id}/download`} month={item.payMonth} /></td>
        </tr>)}
      </Table>}
      {(cursor || data?.nextCursor) && <div className="mt-3 flex gap-2 [&>button]:mt-0">
        {cursor && <button type="button" className="secondary" onClick={() => setCursor("")}>First page</button>}
        {data?.nextCursor && <button type="button" className="secondary" onClick={() => setCursor(data.nextCursor)}>Older payslips</button>}
      </div>}
    </AdminCard>
  </div>;
}

async function uploadPdf(session, revisionId, file) {
  return api(session, `/payroll/admin/revisions/${revisionId}/file`, { method: "PUT", body: file, headers: { "Content-Type": "application/pdf" } });
}

const adminPath = "/payroll/admin";

async function stagePdf(session, entry, employeeId, payMonth, replacesRevision) {
  const draft = await api(session, `${adminPath}/uploads`, { method: "POST", body: {
    idempotencyKey: entry.id, employeeId, payMonth, byteSize: entry.file.size, replacesRevision,
  } });
  if (draft.uploadRequired) await uploadPdf(session, draft.id, entry.file);
  return api(session, `${adminPath}/revisions/${draft.id}/verify`, { method: "POST" });
}

function UploadPayslips({ session, replacement, onChanged, onCancel }) {
  const [month, setMonth] = useState(() => replacement?.payMonth || currentMonth());
  const [entries, setEntries] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const locked = entries.some(({ started }) => started);
  const duplicateEmployee = (entry) => entries.some((other) => other.id !== entry.id && other.employee?.id === entry.employee?.id);

  function update(id, fields) {
    setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, ...fields } : entry));
  }

  async function chooseFiles(event) {
    const files = [...event.target.files];
    event.target.value = "";
    setMessage("");
    if (files.length > 15) { setMessage("Choose up to 15 PDFs at a time."); return; }
    if (files.some((file) => !/\.pdf$/i.test(file.name) || !file.size || file.size > maxBytes)) {
      setMessage("Choose PDF files up to 5 MiB each."); return;
    }
    if (!files.length) return;
    setBusy(true);
    let matches = new Map();
    const codes = files.map((file) => file.name.slice(0, -4).toUpperCase());
    try {
      const validCodes = [...new Set(codes.filter((value) => /^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(value)))];
      if (!replacement && validCodes.length) {
        const data = await api(session, `${adminPath}/matches`, { method: "POST", body: { codes: validCodes } });
        matches = new Map(data.items.map((item) => [item.code, item]));
      }
    } catch (error) {
      setMessage(`Automatic matching failed. Select employees manually. ${error.message}`);
    } finally {
      setEntries(files.map((file, index) => ({
        file, id: crypto.randomUUID(), employee: replacement?.employee || matches.get(codes[index]) || null,
      })));
      setBusy(false);
    }
  }

  async function stage(entry) {
    update(entry.id, { started: true, error: "" });
    try {
      const verified = await stagePdf(session, entry, entry.employee.id, month, replacement?.revision ?? null);
      update(entry.id, { status: verified.status });
    } catch (error) {
      update(entry.id, { error: error.message,
        started: !["PAYSLIP_CHANGED", "PAYSLIP_DRAFT_EXISTS"].includes(error.code) });
    }
  }

  async function stageEntries(rows) {
    setBusy(true);
    try {
      for (const row of rows) await stage(row);
      onChanged(month);
    } finally { setBusy(false); }
  }

  async function publishReady() {
    setBusy(true);
    try {
      for (const row of entries.filter(({ status }) => status === "READY")) {
        try {
          await api(session, `${adminPath}/revisions/${row.id}/publish`, { method: "POST" });
          update(row.id, { status: "PUBLISHED", error: "" });
        } catch (error) { update(row.id, { error: error.message }); }
      }
      onChanged(month);
    } finally { setBusy(false); }
  }

  const pending = entries.filter((row) => row.employee && !duplicateEmployee(row) && !row.status);
  const ready = entries.filter(({ status }) => status === "READY");
  return <AdminCard title={replacement ? "Replace a published payslip" : "Upload payslips"}>
    {replacement && <p className="mt-0 text-sm">{replacement.employee.name} · {replacement.employee.code} · Revision {replacement.revision}</p>}
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <label className="text-sm font-medium">Pay month
        <input type="month" value={month} max={currentMonth()} onChange={(event) => setMonth(event.target.value)}
          disabled={busy || locked || Boolean(replacement)} />
      </label>
      <label className="text-sm font-medium">PDF files
        <input type="file" accept=".pdf,application/pdf" multiple={!replacement} onChange={chooseFiles} disabled={busy || locked} />
      </label>
    </div>
    {!replacement && <p className="text-sm text-portal-muted">For automatic matching, name files with the employee code, such as EMP001.pdf.</p>}
    {message && <p role="alert" className="text-sm text-portal-error">{message}</p>}
    {entries.length > 0 && <ul className="my-3 divide-y divide-slate-200 rounded-xl border border-portal-border px-3">
      {entries.map((entry) => <li className="grid items-start gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" key={entry.id}>
        <div><strong className="block text-sm wrap-anywhere">{entry.file.name}</strong>
          {entry.error && <p role="alert" className="m-0 text-xs text-portal-error">{entry.error}</p>}
          {entry.employee && duplicateEmployee(entry) && <p className="m-0 text-xs text-portal-error">Another selected file is mapped to this employee.</p>}
        </div>
        {entry.started || replacement ? <p className="m-0 text-sm">{entry.employee?.name} · {entry.employee?.code}</p>
          : <fieldset className="min-w-0 border-0 p-0" disabled={busy}>
            <legend className="sr-only">Match {entry.file.name}</legend>
            <EmployeePicker session={session} required initial={entry.employee} onSelect={(employee) => update(entry.id, { employee })} />
          </fieldset>}
        <div>
          {entry.status && <RevisionBadge status={entry.status} />}
          {entry.status === "READY" && <div className="mt-2">
            <DownloadButton session={session} path={`${adminPath}/revisions/${entry.id}/download`} month={month} label="Review PDF" />
          </div>}
          {entry.error && !entry.status && pending.includes(entry) && <button type="button" className="secondary text-xs"
            disabled={busy || !month} onClick={() => void stageEntries([entry])}>Retry upload</button>}
        </div>
      </li>)}
    </ul>}
    <div className="mt-3 flex flex-wrap items-center gap-2 [&>button]:mt-0">
      {pending.length > 0 && <button type="button" className="secondary" disabled={busy || !month} onClick={() => void stageEntries(pending)}>
        {busy ? "Working…" : `Upload ${pending.length} for review`}
      </button>}
      {ready.length > 0 && <button type="button" disabled={busy} onClick={publishReady}>
        {replacement ? "Publish replacement" : `Publish ${ready.length} ${ready.length === 1 ? "payslip" : "payslips"}`}
      </button>}
      {locked && <button type="button" className="secondary" disabled={busy} onClick={() => { setEntries([]); if (replacement) onCancel(); }}>
        Start another upload
      </button>}
      {replacement && !locked && <button type="button" className="secondary" disabled={busy} onClick={onCancel}>Cancel replacement</button>}
    </div>
  </AdminCard>;
}

function PayrollHistory({ session, id }) {
  const [before, setBefore] = useState(null);
  const result = useRemote(session, `${adminPath}/payslips/${id}${before ? `?before=${before}` : ""}`);
  return <AdminCard title={result.data ? `Revision history · ${result.data.employee.name}` : "Revision history"}>
    <Status result={result} />
    {result.data?.revisions.length > 0 && <Table headings={["Revision", "Status", "Published", "PDF"]}>
      {result.data.revisions.map((row) => <tr key={row.id}>
        <td>{row.revision}</td><td><RevisionBadge status={row.status} /></td>
        <td>{row.publishedAt ? dateFormat.format(new Date(row.publishedAt)) : "—"}</td>
        <td>{["READY", "PUBLISHED", "SUPERSEDED"].includes(row.status) && <PayslipPdfActions session={session}
          path={`${adminPath}/revisions/${row.id}/download`} month={result.data.payMonth} revision={row.revision} />}</td>
      </tr>)}
    </Table>}
    <div className="mt-3 flex gap-2 [&>button]:mt-0">
      {before && <button type="button" className="secondary" onClick={() => setBefore(null)}>First page</button>}
      {result.data?.nextBefore && <button type="button" className="secondary" onClick={() => setBefore(result.data.nextBefore)}>Older revisions</button>}
    </div>
  </AdminCard>;
}

export function AdminPayroll({ session, identity }) {
  const [bulk, setBulk] = useState(false);
  const canUpload = can(identity, "payroll.upload");
  const canPublish = can(identity, "payroll.publish");
  const [month, setMonth] = useState(currentMonth);
  const [employee, setEmployee] = useState(null);
  const [cursor, setCursor] = useState("");
  const [revision, setRevision] = useState(0);
  const [replacement, setReplacement] = useState(null);
  const [history, setHistory] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const params = new URLSearchParams({
    ...(month ? { month } : {}), ...(employee ? { employeeId: employee.id } : {}), ...(cursor ? { cursor } : {}),
  });
  const result = useRemote(session, `${adminPath}?${params}`, revision, { keepPrevious: true });

  function refresh(period) {
    if (period) { setMonth(period); setCursor(""); }
    setRevision((value) => value + 1);
  }

  async function act(row, action) {
    setBusy(true); setMessage(null);
    try {
      await api(session, `${adminPath}/revisions/${row.id}/${action}`, { method: "POST" });
      setMessage({ text: { publish: "Payslip published.", verify: "PDF verified.", discard: "Draft discarded." }[action] });
      refresh();
    } catch (error) { setMessage({ text: error.message, error: true }); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    <AdminHeading title="Salary & Payroll" description="Review and publish monthly PDF payslips.">
      {canUpload && <button type="button" onClick={() => setBulk(true)}><Icon name="imports" />Bulk upload</button>}
    </AdminHeading>
    {bulk && canUpload && <BulkPayslips session={session} canPublish={canPublish} maxBytes={maxBytes}
      stagePdf={stagePdf} onChanged={refresh} onClose={() => setBulk(false)} />}
    {canUpload && <div id="payslip-upload">
      <UploadPayslips key={replacement ? `${replacement.employee.id}-${replacement.payMonth}-${replacement.revision}` : "new"}
        session={session} replacement={replacement} onCancel={() => setReplacement(null)} onChanged={refresh} />
    </div>}
    <AdminCard title="Payslip records">
      <div className="mb-4 grid items-start gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Filter by pay month
          <input type="month" value={month} onChange={(event) => { setMonth(event.target.value); setCursor(""); setHistory(null); }} />
        </label>
        <EmployeePicker session={session} onSelect={(value) => { setEmployee(value); setCursor(""); setHistory(null); }} />
      </div>
      {message && <p role={message.error ? "alert" : "status"} className={`feedback ${message.error ? "feedback-error" : "feedback-success"}`}>{message.text}</p>}
      <Status result={result} empty="No payslip records match these filters." />
      {result.data?.items.length > 0 && <Table headings={["Employee", "Month", "Versions", "Actions"]}>
        {result.data.items.map((item) => {
          const published = item.revisions.find(({ status }) => status === "PUBLISHED");
          const draft = item.revisions.find(({ status }) => ["READY", "UPLOAD_PENDING"].includes(status));
          return <tr key={item.id}>
            <td><strong>{item.employee.name}</strong><span className="block text-xs text-portal-muted">{item.employee.code}</span></td>
            <td>{payMonthLabel(item.payMonth)}</td>
            <td>{item.revisions.map((row) => <span key={row.id} className="mb-1 block"><RevisionBadge status={row.status} />
              <span className="ml-1 text-xs">v{row.revision}</span></span>)}</td>
            <td><div className="flex flex-wrap gap-1.5 [&>button]:mt-0">
              {draft && <>
                {draft.status === "READY" && <DownloadButton session={session} path={`${adminPath}/revisions/${draft.id}/download`}
                  month={item.payMonth} label="Review PDF" />}
                {(draft.status === "READY" ? canPublish : canUpload) && <button type="button" className="secondary text-xs" disabled={busy}
                  onClick={() => void act(draft, draft.status === "READY" ? "publish" : "verify")}>
                  {draft.status === "READY" ? "Publish" : "Verify upload"}
                </button>}
                {canUpload && <button type="button" className="secondary text-xs" disabled={busy}
                  onClick={() => { if (window.confirm("Discard this unpublished draft?")) void act(draft, "discard"); }}>Discard draft</button>}
              </>}
              {canUpload && published && !draft && <button type="button" className="secondary text-xs" onClick={() => {
                setReplacement({ employee: item.employee, payMonth: item.payMonth, revision: published.revision });
                document.getElementById("payslip-upload")?.scrollIntoView();
              }}>Replace PDF</button>}
              <button type="button" className="secondary text-xs" onClick={() => setHistory(history === item.id ? null : item.id)}>
                {history === item.id ? "Close history" : "History"}
              </button>
            </div></td>
          </tr>;
        })}
      </Table>}
      {(cursor || result.data?.nextCursor) && <div className="mt-3 flex gap-2 [&>button]:mt-0">
        {cursor && <button type="button" className="secondary" onClick={() => setCursor("")}>First page</button>}
        {result.data?.nextCursor && <button type="button" className="secondary" onClick={() => setCursor(result.data.nextCursor)}>Next page</button>}
      </div>}
    </AdminCard>
    {history && <PayrollHistory key={`${history}-${revision}`} session={session} id={history} />}
  </div>;
}
