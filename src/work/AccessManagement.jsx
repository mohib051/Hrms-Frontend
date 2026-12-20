import { useState } from "react";
import { api } from "../api.js";
import { useRemote } from "./data.js";
import { Status } from "./common.jsx";

export default function AccessManagement({ session, identity }) {
  const [revision, setRevision] = useState(0);
  const [role, setRole] = useState("MANAGER");
  const [userId, setUserId] = useState("");
  const [cursor, setCursor] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const roles = useRemote(session, "/access/roles", revision);
  const users = useRemote(session, `/access/users${cursor ? `?cursor=${cursor}` : ""}`, revision);
  const selected = roles.data?.items.find((item) => item.name === role);
  const user = users.data?.items.find((item) => item.id === userId);
  async function save(path, body) {
    setBusy(true); setMessage("");
    try { await api(session, path, { method: "PUT", body }); setRevision((value) => value + 1); setMessage("Changes saved."); }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4">
    <section className="panel"><h2>Access management</h2><p role="status">{message}</p>
      <Status result={users} />
      <label>User<select value={userId} onChange={(event) => setUserId(event.target.value)}>
        <option value="">Select an account</option>{users.data?.items.filter((item) => item.id !== identity.userId).map((item) => <option key={item.id} value={item.id}>{item.employee?.name || item.email} · {item.email}</option>)}
      </select></label>
      <div className="flex gap-2">
        {cursor && <button className="secondary" onClick={() => { setCursor(""); setUserId(""); }}>First page</button>}
        {users.data?.nextCursor && <button className="secondary" onClick={() => { setCursor(users.data.nextCursor); setUserId(""); }}>Next page</button>}
      </div>
      {user && <form key={`${userId}-${revision}`} onSubmit={(event) => { event.preventDefault(); void save(`/access/users/${userId}/roles`, { roles: new FormData(event.currentTarget).getAll("role") }); }}>
        {roles.data?.items.map((item) => <label key={item.name}><input type="checkbox" name="role" value={item.name}
          defaultChecked={user.roles.some(({ role }) => role === item.name)} disabled={item.name === "EMPLOYEE" && !user.employee} /> {item.name}</label>)}
        <button disabled={busy}>Save user roles</button>
      </form>}
    </section>
    <section className="panel"><h2>Role permissions</h2><Status result={roles} />
      <label>Role<select value={role} onChange={(event) => setRole(event.target.value)}>{roles.data?.items.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>
      {selected && <form key={`${role}-${revision}`} className="max-w-none" onSubmit={(event) => {
        event.preventDefault(); const grants = new FormData(event.currentTarget).getAll("grant").map((value) => { const [permission, scope] = value.split(":"); return { permission, scope }; });
        void save(`/access/roles/${role}/permissions`, { grants });
      }}>
        <div className="grid gap-2 sm:grid-cols-2">{roles.data.permissions.filter(({ adminOnly, scopes }) => role === "ADMIN" || (!adminOnly && (role !== "EMPLOYEE" || scopes.includes("SELF")))).map(({ name, scopes }) => <fieldset key={name} className="rounded-lg border border-portal-border p-3">
          <legend>{name}</legend>{scopes.filter((scope) => role !== "EMPLOYEE" || scope === "SELF").map((scope) => <label key={scope}><input name="grant" type="checkbox" value={`${name}:${scope}`} disabled={role === "ADMIN"}
            defaultChecked={selected.permissions.some((grant) => grant.permission === name && grant.scope === scope)} /> {scope}</label>)}</fieldset>)}</div>
        {role !== "ADMIN" && <button disabled={busy}>Save permissions</button>}
      </form>}
    </section>
  </div>;
}
