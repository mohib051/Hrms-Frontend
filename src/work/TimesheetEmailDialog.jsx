import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { saveDownloadBlob } from "../api.js";
import { emailComposeLink, validateEmailDraft } from "./emailLinks.js";
import { useRemote } from "./data.js";
import { loadTimesheetAttachment, timesheetAttachment } from "./timesheetPdf.js";

const attachmentNotice = "Your timesheet PDF has been downloaded. Please attach it to the email before sending.";
const draftNotice = "Email draft opened successfully. Attach your downloaded timesheet PDF and send the email.";

export default function TimesheetEmailDialog({ session, selection, onClose }) {
  const dialog = useRef(null);
  const launching = useRef(false);
  const heading = useId();
  const { name, code, period, filename } = timesheetAttachment(selection.report);
  const profile = useRemote(session, `/employees/${selection.employeeId}`);
  const [fields, setFields] = useState(() => ({
    to: null, cc: "", bcc: "",
    subject: `Monthly Timesheet Submission - ${name} - ${period}`,
    body: `Dear Team,\n\nPlease find attached my monthly timesheet for ${period}\nfor your review and approval.\n\nEmployee Name: ${name}\nEmployee ID: ${code}\nReporting Period: ${period}\n\nRegards,\n${name}`,
  }));
  const [outlook, setOutlook] = useState("outlookWork");
  const [file, setFile] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [fallback, setFallback] = useState("");
  const [opened, setOpened] = useState(false);
  const draft = { ...fields, to: fields.to ?? profile.data?.timesheetEmailTo ?? "" };
  const copyText = `To: ${draft.to}\nCC: ${draft.cc}\nBCC: ${draft.bcc}\nSubject: ${draft.subject}\nAttachment: ${filename}\n\n${draft.body}`;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    let active = true;
    loadTimesheetAttachment(session, selection).then(
      (result) => { if (active) setFile(result); },
      (error) => { if (active) setLoadError(error.message || "Could not generate the timesheet PDF."); },
    );
    return () => { active = false; };
  }, [session, selection, attempt]);

  function update(event) {
    const { name, value } = event.target;
    setFields((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    setFallback("");
    setNotice(null);
    setOpened(false);
  }

  function openCompose(provider) {
    if (!file || launching.current || opened) return;
    const validation = validateEmailDraft(draft).errors;
    setErrors(validation);
    setNotice(null);
    setFallback("");
    if (Object.keys(validation).length) {
      dialog.current.querySelector(`[name="${Object.keys(validation)[0]}"]`)?.focus();
      return;
    }
    launching.current = true;
    let tab;
    try {
      const url = emailComposeLink(provider, draft);
      if (url.length > (provider === "default" ? 2000 : 8000)) {
        setNotice({ error: true, text: "This draft is too long for an email link. Copy the template and download the PDF below." });
        return;
      }
      if (provider !== "default") {
        tab = window.open("about:blank", "_blank");
        if (tab) tab.opener = null;
      }
      saveDownloadBlob(file.pdf, file.filename);
      if (provider === "default") {
        const link = document.createElement("a");
        link.href = url;
        link.click();
        setNotice({ text: "Your default email app was requested. If it didn’t open, try Gmail, Outlook, or copy the template.", downloaded: true });
      } else if (tab) {
        tab.location.replace(url);
        setNotice({ text: draftNotice });
      } else {
        setFallback(url);
        setNotice({ error: true, downloaded: true, text: "The browser blocked the compose tab. Use Open compose link below or copy the template." });
      }
      setOpened(true);
    } catch {
      tab?.close();
      setNotice({ error: true, text: "Could not open the email draft. Copy the template and download the PDF below." });
    } finally {
      launching.current = false;
    }
  }

  function downloadOnly() {
    if (!file) return;
    try {
      saveDownloadBlob(file.pdf, file.filename);
      setNotice({ text: attachmentNotice });
    } catch {
      setNotice({ error: true, text: "The timesheet PDF could not be downloaded. Try again." });
    }
  }

  return createPortal(<dialog ref={dialog} aria-labelledby={heading} onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-portal-border bg-white p-0 text-portal-ink shadow-xl backdrop:bg-slate-900/45">
    <div className="flex items-start justify-between gap-3 border-b border-portal-border px-4 py-4 sm:px-6">
      <div><h2 id={heading} className="m-0 text-xl">Send timesheet via email</h2>
        <p className="mb-0 mt-1 text-sm text-portal-muted">Review the draft before opening your email app. You’ll attach the PDF and send it there.</p></div>
      <button type="button" className="secondary shrink-0 text-sm" onClick={onClose}>Close</button>
    </div>
    <div className="space-y-4 p-4 sm:px-6">
      <div className="grid gap-3 sm:grid-cols-2">
        {[["to", "To"], ["cc", "CC"], ["bcc", "BCC"], ["subject", "Subject"]].map(([key, label]) => <label key={key}
          className="text-sm font-semibold">
          {label}{key === "bcc" && " (optional)"}
          <input name={key} value={draft[key]} onChange={update} maxLength={key === "subject" ? 300 : 1000}
            placeholder={key === "to" ? "Manager or other recipient" : key === "cc" ? "HR or Accounts email addresses" : undefined}
            aria-invalid={Boolean(errors[key])} className="font-normal" />
          {errors[key] && <span role="alert" className="text-xs text-portal-error">{errors[key]}</span>}
        </label>)}
      </div>
      <label className="text-sm font-semibold">Email body
        <textarea name="body" rows={9} maxLength={6000} value={draft.body} onChange={update} aria-invalid={Boolean(errors.body)}
          className="w-full rounded-md border border-portal-control p-2 font-normal focus-visible:outline-2 focus-visible:outline-portal-focus" />
        {errors.body && <span role="alert" className="text-xs text-portal-error">{errors.body}</span>}
      </label>
      <p className="m-0 rounded-lg bg-portal-surface p-3 text-sm"><strong>PDF filename</strong> · <span className="wrap-anywhere">{filename}</span></p>
      {!file && !loadError && <p role="status" className="m-0 text-sm">Preparing timesheet PDF…</p>}
      {loadError && <div className="text-sm"><p className="m-0 text-portal-error" role="alert">{loadError}</p>
        <button type="button" className="secondary mt-2 text-sm" onClick={() => { setLoadError(""); setAttempt((value) => value + 1); }}>Retry PDF</button></div>}
      <label className="max-w-64 text-sm font-semibold">Outlook account
        <select value={outlook} onChange={(event) => { setOutlook(event.target.value); setOpened(false); setFallback(""); setNotice(null); }}>
          <option value="outlookWork">Microsoft 365 work account</option><option value="outlookPersonal">Personal Outlook account</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-2 [&>button]:mt-0">
        <button type="button" disabled={!file || opened} onClick={() => openCompose("gmail")}>Send via Gmail</button>
        <button type="button" className="secondary" disabled={!file || opened} onClick={() => openCompose(outlook)}>Send via Outlook</button>
        <button type="button" className="secondary" disabled={!file || opened} onClick={() => openCompose("default")}>Open Default Email App</button>
        {opened && <button type="button" className="secondary" onClick={() => { setOpened(false); setFallback(""); setNotice(null); }}>Choose another email app</button>}
      </div>
      {notice && <div role={notice.error ? "alert" : "status"} className={`rounded-lg p-3 text-sm ${notice.error ? "bg-portal-warning-bg text-portal-warning" : "bg-portal-success-bg text-portal-success"}`}>
        {notice.text}{notice.downloaded && <p className="mb-0 mt-1">{attachmentNotice}</p>}
      </div>}
      {fallback && <a href={fallback} target="_blank" rel="noopener noreferrer" className="font-semibold text-portal-action underline">Open compose link</a>}
      <details className="m-0 rounded-lg border border-portal-border p-3 text-sm">
        <summary className="font-semibold">Copy email template</summary>
        <textarea readOnly value={copyText} rows={5} aria-label="Copyable email template"
          className="mt-2 w-full rounded-md border border-portal-control p-2" onFocus={(event) => event.target.select()} />
        <div className="mt-2 flex flex-wrap gap-2 [&>button]:mt-0">
          <button type="button" className="secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(copyText); setNotice({ text: "Email template copied." }); }
            catch { setNotice({ text: "Select the template text above and copy it manually." }); }
          }}>Copy template</button>
          <button type="button" className="secondary" disabled={!file} onClick={downloadOnly}>Download PDF</button>
        </div>
      </details>
    </div>
  </dialog>, document.body);
}
