import { useEffect, useId, useRef, useState } from "react";
import { Panel, Status, Table } from "./common.jsx";
import { day, localDay, useCommand, useRemote } from "./data.js";
import { AdminHeading } from "./adminUi.jsx";

const statuses = {
  COMPLETED: { label: "Completed", color: "bg-portal-success-bg text-portal-success" },
  IN_PROGRESS: { label: "In progress", color: "bg-portal-tint text-portal-action" },
  BLOCKED: { label: "Blocked", color: "bg-portal-warning-bg text-portal-warning" },
};

function projectName(item) {
  return item?.projectName || item?.project?.name || "";
}

function WorkUpdateForm({ initial, projects, busy, onSave, onCancel }) {
  const suggestions = useId();
  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const name = fields.get("project").trim();
    onSave({
      workDate: fields.get("workDate"), title: fields.get("title"), status: fields.get("status"),
      projectName: name || null, remarks: fields.get("remarks") || null,
    }, form);
  }

  return <form className="max-w-none gap-4" onSubmit={submit}>
    <label>Task
      <input name="title" maxLength={500} defaultValue={initial?.title} required />
    </label>
    <div className="grid gap-4 sm:grid-cols-3">
      <label>Project
        <input name="project" list={suggestions} maxLength={120} defaultValue={projectName(initial)}
          placeholder="Enter a project name" />
        <datalist id={suggestions}>
          {[...new Set(projects.map(({ name }) => name))].map((name) => <option key={name} value={name} />)}
        </datalist>
      </label>
      <label>Work date
        <input type="date" name="workDate" defaultValue={day(initial?.workDate) || localDay()} required />
      </label>
      <label>Status
        <select name="status" defaultValue={initial?.status || "COMPLETED"}>
          {Object.entries(statuses).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
    </div>
    <label>Notes <span className="text-xs font-normal text-portal-muted">Optional</span>
      <textarea name="remarks" defaultValue={initial?.remarks || ""} maxLength={2000} rows={3}
        className="rounded-md border border-portal-control p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-portal-focus" />
    </label>
    <div className="flex flex-wrap justify-end gap-2 border-t border-portal-border pt-4 [&>button]:mt-0">
      {onCancel && <button type="button" className="secondary" disabled={busy} onClick={onCancel}>Cancel</button>}
      <button disabled={busy}>{busy ? "Saving…" : initial ? "Save changes" : "Add work update"}</button>
    </div>
  </form>;
}

function EditWorkUpdate({ session, item, projects, onSaved, onCancel }) {
  const dialog = useRef(null);
  const heading = useId();
  const operation = useCommand(session);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby={heading} onCancel={(event) => {
    event.preventDefault();
    if (!operation.busy) onCancel();
  }} className="fixed inset-0 m-auto max-h-[90vh] w-11/12 max-w-2xl overflow-y-auto rounded-xl border border-portal-border bg-white p-5 shadow-xl backdrop:bg-slate-950/55 sm:p-7">
    <h2 id={heading}>Edit work update</h2>
    <WorkUpdateForm initial={item} projects={projects} busy={operation.busy}
      onSave={(data) => operation.run(`/daily-tasks/${item.id}`, "PATCH", data, { done: onSaved })}
      onCancel={onCancel} />
    {operation.message && <p role="alert" className="text-sm text-portal-error">{operation.message}</p>}
  </dialog>;
}

function WorkUpdateFilter({ dates, onApply }) {
  const [error, setError] = useState("");
  function apply(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const from = values.get("from");
    const through = values.get("through");
    if (from > through) return setError("Choose an end date on or after the start date.");
    setError("");
    onApply({ from, through });
  }

  return <section className="mb-4 rounded-md border border-portal-border bg-portal-surface p-3">
    <h3 className="mb-2 text-sm font-semibold">Filter by date</h3>
    <form className="max-w-none sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={apply}>
      <label>Start date<input className="bg-white" type="date" name="from" defaultValue={dates.from} required /></label>
      <label>End date<input className="bg-white" type="date" name="through" defaultValue={dates.through} required /></label>
      <button>Apply filter</button>
    </form>
    {error && <p role="alert" className="mb-0 text-sm text-portal-error">{error}</p>}
  </section>;
}

export default function WorkUpdates({ session, identity }) {
  const [dates, setDates] = useState(() => {
    const today = localDay();
    return { from: `${today.slice(0, 7)}-01`, through: today };
  });
  const [editing, setEditing] = useState(null);
  const [editRevision, setEditRevision] = useState(0);
  const [editMessage, setEditMessage] = useState("");
  const historyHeading = useRef(null);
  const add = useCommand(session);
  const remove = useCommand(session);
  const updates = useRemote(session, `/daily-tasks?${new URLSearchParams(dates)}`, add.revision + remove.revision + editRevision);
  const profile = useRemote(session, `/employees/${identity.employeeId}`);
  const projects = profile.data?.projects || [];

  return <>
    <AdminHeading title="Work updates" description="Record tasks and review your daily work history." />
    <Panel title="Add work update">
      <WorkUpdateForm projects={projects} busy={add.busy} onSave={(data, form) =>
        add.run("/daily-tasks", "POST", data, { done: () => form.reset(), text: "Work update added." })} />
      {add.message && <p role="status" className="feedback feedback-info">{add.message}</p>}
    </Panel>
    <section className="panel" aria-labelledby="work-update-history">
      <h2 id="work-update-history" ref={historyHeading} tabIndex={-1}>Work update history</h2>
      <WorkUpdateFilter dates={dates} onApply={setDates} />
      <Status result={updates} empty="No work updates in this date range." />
      {updates.data?.items.length > 0 && <Table headings={["Date", "Task", "Project", "Status", "Actions"]}>
        {updates.data.items.map((item) => <tr key={item.id}>
          <td className="whitespace-nowrap">{day(item.workDate)}</td>
          <td className="min-w-40 font-medium wrap-anywhere">{item.title}</td>
          <td className="wrap-anywhere">{projectName(item) || "—"}</td>
          <td><span className={`inline-block whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${statuses[item.status]?.color}`}>
            {statuses[item.status]?.label}
          </span></td>
          <td><div className="flex flex-wrap gap-2 [&>button]:mt-0">
            <button className="secondary" aria-label={`Edit ${item.title}`} onClick={() => {
              setEditMessage("");
              setEditing(item);
            }}>Edit</button>
            <button className="button-danger" aria-label={`Remove ${item.title}`} disabled={remove.busy} onClick={() => {
              if (window.confirm("Remove this work update?")) {
                setEditMessage("");
                void remove.run(`/daily-tasks/${item.id}`, "DELETE", undefined, { text: "Work update removed." });
              }
            }}>Remove</button>
          </div></td>
        </tr>)}
      </Table>}
      {updates.data?.truncated && <p>Choose a shorter date range to see additional updates.</p>}
      {(editMessage || remove.message) && <p role="status" className="text-sm">{editMessage || remove.message}</p>}
    </section>
    {editing && <EditWorkUpdate session={session} item={editing} projects={projects}
      onSaved={() => {
        setEditing(null);
        setEditRevision((value) => value + 1);
        setEditMessage("Work update saved.");
        requestAnimationFrame(() => historyHeading.current?.focus());
      }} onCancel={() => setEditing(null)} />}
  </>;
}
