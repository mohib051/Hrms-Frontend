import { useState } from "react";

export default function LeaveRequestForm({ types, initialType = "", busy, onSubmit, onCancel }) {
  const [portion, setPortion] = useState("FULL");
  const [error, setError] = useState("");
  return <form className="max-w-none gap-4" onSubmit={(event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (portion !== "FULL") data.through = data.from;
    if (data.through < data.from) return setError("Choose an end date on or after the start date.");
    setError("");
    void onSubmit(data, () => {
      form.reset();
      setPortion("FULL");
    });
  }}>
    <div className="grid gap-4 sm:grid-cols-2">
      <label>Leave type<select name="leaveTypeId" defaultValue={initialType} required>
        <option value="">Choose a type</option>
        {types.map(({ id, name, units }) => <option value={id} key={id}>
          {name}{units == null ? "" : ` · ${units / 2} days available`}
        </option>)}
      </select></label>
      <label>Duration<select name="portion" value={portion} onChange={(event) => setPortion(event.target.value)}>
        <option value="FULL">Full day(s)</option><option value="FIRST">First half</option><option value="SECOND">Second half</option>
      </select></label>
      <label>{portion === "FULL" ? "Start date" : "Leave date"}<input type="date" name="from" required /></label>
      {portion === "FULL" && <label>End date<input type="date" name="through" required /></label>}
    </div>
    <label>Reason<textarea name="reason" required maxLength={2000} rows={3}
      className="rounded-md border border-portal-control bg-white p-2" /></label>
    {error && <p role="alert" className="my-0 text-sm text-portal-error">{error}</p>}
    <div className="flex flex-wrap justify-end gap-2 [&>button]:mt-0">
      {onCancel && <button type="button" className="secondary" disabled={busy} onClick={onCancel}>Cancel</button>}
      <button disabled={busy}>{busy ? "Sending…" : "Submit request"}</button>
    </div>
  </form>;
}
