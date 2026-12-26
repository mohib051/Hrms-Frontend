import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { EmployeePicker, Badge } from "./adminUi.jsx";
import { Table } from "./common.jsx";
import { currentMonth } from "./data.js";
import { employeePayslips, payslipMonth, uploadIssue } from "./bulkPayroll.js";
import Icon from "./Icon.jsx";

function Preview({ file }) {
  const anchor = useRef(null);
  useEffect(() => {
    const link = URL.createObjectURL(file);
    anchor.current.href = link;
    return () => URL.revokeObjectURL(link);
  }, [file]);
  return <a ref={anchor} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-portal-action hover:underline"
    aria-label={`Preview ${file.name}`}><Icon name="preview" size={16} />Preview</a>;
}

export default function BulkPayslips({ session, canPublish, maxBytes, stagePdf, onChanged, onClose }) {
  const dialog = useRef(null);
  const [employee, setEmployee] = useState(null);
  const [rows, setRows] = useState([]);
  const [existing, setExisting] = useState(null);
  const [checkError, setCheckError] = useState("");
  const [check, setCheck] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const latest = currentMonth();
  const locked = rows.some((row) => row.started);
  const ready = rows.filter((row) => row.status === "READY" && row.selected);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (!employee) return;
    let active = true;
    employeePayslips((path) => api(session, path), employee.id).then(
      (records) => { if (active) setExisting(records); },
      (error) => { if (active) setCheckError(error.message); },
    );
    return () => { active = false; };
  }, [employee, session, check]);

  function update(id, fields) {
    setRows((previous) => previous.map((row) => row.id === id ? { ...row, ...fields } : row));
  }

  function choose(event) {
    const files = Array.from(event.target.files);
    event.target.value = "";
    if (!files.length) return;
    setMessage("");
    setRows(files.map((file) => ({ file, id: crypto.randomUUID(), month: payslipMonth(file.name) })));
  }

  function review(row) {
    const revisions = existing?.get(row.month) || [];
    const published = row.started ? row.published : revisions.find(({ status }) => status === "PUBLISHED");
    const issue = row.started ? "" : uploadIssue(row, rows, existing || new Map(), latest, maxBytes);
    return { ...row, published, issue };
  }

  const reviewed = rows.map(review);
  const uploadable = reviewed.filter((row) => !row.status && !row.issue);

  async function run(batch, publish = false) {
    if (busy || !batch.length) return;
    if (publish && !window.confirm(`Publish ${batch.length} payslip(s) for ${employee.name} (${employee.code})?\n${batch.map((row) => row.month).join(", ")}`)) return;
    setBusy(true);
    setMessage("");
    let success = 0;
    try {
      for (const row of batch) {
        update(row.id, { started: true, published: row.published, progress: publish ? "Publishing…" : "Uploading and verifying…", error: "" });
        try {
          const result = publish
            ? await api(session, `/payroll/admin/revisions/${row.id}/publish`, { method: "POST" })
            : await stagePdf(session, row, employee.id, row.month, row.published?.revision ?? null);
          update(row.id, { status: result.status, selected: result.status === "READY", progress: "" });
          success++;
        } catch (error) {
          const conflict = ["PAYSLIP_CHANGED", "PAYSLIP_DRAFT_EXISTS"].includes(error.code);
          update(row.id, { error: error.message, progress: "", conflict, selected: !conflict && row.selected });
        }
      }
      setMessage(`${success} of ${batch.length} ${publish ? "published" : "verified"}. ${batch.length - success} failed.`);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="bulk-title" onCancel={(event) => {
    event.preventDefault();
    if (!busy) onClose();
  }} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-5xl overflow-y-auto rounded-lg border border-portal-border bg-white p-0 shadow-xl backdrop:bg-slate-950/45">
    <header className="flex items-start justify-between gap-3 border-b border-portal-border p-4">
      <div><h2 id="bulk-title" className="m-0 text-xl">Bulk upload</h2>
        <p className="mb-0 text-portal-muted">Upload several months for one employee. Use filenames like jack-2026-10.pdf.</p></div>
      <button type="button" className="secondary" disabled={busy} onClick={onClose}>Close</button>
    </header>
    <div className="space-y-4 p-4">
      {!rows.length && <EmployeePicker session={session} label="Employee" onSelect={(value) => {
        setExisting(null); setCheckError(""); setEmployee(value);
      }} />}
      {employee && <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-portal-tint p-3">
        <strong>{employee.name} · {employee.code}</strong>
        {!locked && rows.length > 0 && <button type="button" className="secondary" onClick={() => { setRows([]); setMessage(""); }}>Change employee</button>}
      </div>}
      {employee && !existing && !checkError && <p role="status">Checking existing payslips…</p>}
      {checkError && <p role="alert" className="feedback feedback-error">{checkError}
        <button type="button" className="secondary" onClick={() => { setCheckError(""); setCheck((value) => value + 1); }}>Retry check</button></p>}
      {employee && existing && !locked && <label>Monthly PDFs · 5 MiB each
        <input type="file" multiple accept=".pdf,application/pdf" onChange={choose} disabled={busy} />
        {rows.length > 0 && <span className="text-xs text-portal-muted">Choosing files again replaces the current selection.</span>}
      </label>}
      {rows.length > 0 && <Table headings={["Filename", "Pay month", "Preview", "Status", "Action"]}>
        {reviewed.map((row) => <tr key={row.id}>
          <td className="min-w-40 wrap-anywhere">{row.file.name}</td>
          <td className="min-w-44"><input type="month" aria-label={`Pay month for ${row.file.name}`} value={row.month} max={latest}
            disabled={busy || row.started} onChange={(event) => update(row.id, { month: event.target.value, replace: false })} /></td>
          <td>{/\.pdf$/i.test(row.file.name) && row.file.size > 0 && row.file.size <= maxBytes && <Preview file={row.file} />}</td>
          <td className="min-w-48">
            {row.published && !row.started && <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(row.replace)} disabled={busy}
              onChange={(event) => update(row.id, { replace: event.target.checked })} />Replace published revision {row.published.revision}</label>}
            {row.progress ? <span role="status">{row.progress}</span> : row.error || row.issue
              ? <span className="block text-xs text-portal-error" role="alert">{row.error || row.issue}</span>
              : <Badge tone={row.status ? "positive" : "neutral"}>{row.status === "PUBLISHED" ? "Published" : row.status === "READY" ? "Verified" : "Ready to upload"}</Badge>}
          </td>
          <td>{!row.started && <button type="button" className="secondary" disabled={busy} onClick={() => setRows((list) => list.filter((item) => item.id !== row.id))}>Remove</button>}
            {row.error && !row.status && !row.conflict && <button type="button" className="secondary" disabled={busy} onClick={() => run([row])}>Retry upload</button>}
            {row.status === "READY" && canPublish && !row.conflict && <label className="flex items-center gap-2"><input type="checkbox" checked={row.selected} disabled={busy}
              onChange={(event) => update(row.id, { selected: event.target.checked })} />Publish</label>}
          </td>
        </tr>)}
      </Table>}
      {message && <p role="status" className="feedback feedback-info">{message}</p>}
      {rows.length > 0 && <div className="flex flex-wrap items-center gap-3">
        {uploadable.length > 0 && <button type="button" disabled={busy || !existing} onClick={() => run(uploadable)}>Upload and verify ({uploadable.length})</button>}
        {canPublish && ready.length > 0 && <button type="button" disabled={busy} onClick={() => run(ready, true)}>Publish selected ({ready.length})</button>}
        {locked && <button type="button" className="secondary" disabled={busy} onClick={() => {
          if (rows.some((row) => row.status !== "PUBLISHED") && !window.confirm("Clear this batch? Saved drafts remain in Payslip records.")) return;
          setRows([]); setMessage(""); setExisting(null); setCheckError(""); setCheck((value) => value + 1);
        }}>Start another batch</button>}
      </div>}
    </div>
  </dialog>;
}
