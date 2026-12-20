import { useState } from "react";
import { api } from "../api.js";
import { useRemote } from "./data.js";
import { Status, Table } from "./common.jsx";
import { AdminCard, AdminHeading, Badge } from "./adminUi.jsx";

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
    <AdminHeading title="Access management" description="Assign roles to accounts and configure the permissions available to each role." />
    {message && <p className="feedback feedback-info" role="status">{message}</p>}
    <AdminCard title="User role assignments">
      <Status result={users} />
      <label className="max-w-xl">User<select value={userId} onChange={(event) => setUserId(event.target.value)}>
        <option value="">Select an account</option>{users.data?.items.filter((item) => item.id !== identity.userId).map((item) => <option key={item.id} value={item.id}>{item.employee?.name || item.email} · {item.email}</option>)}
      </select></label>
      <div className="mt-3 flex flex-wrap gap-2">
        {cursor && <button className="secondary" onClick={() => { setCursor(""); setUserId(""); }}>First page</button>}
        {users.data?.nextCursor && <button className="secondary" onClick={() => { setCursor(users.data.nextCursor); setUserId(""); }}>Next page</button>}
      </div>
      {user && <form className="mt-4 max-w-none" key={`${userId}-${revision}`} onSubmit={(event) => { event.preventDefault(); void save(`/access/users/${userId}/roles`, { roles: new FormData(event.currentTarget).getAll("role") }); }}>
        <div className="flex flex-wrap gap-2">{roles.data?.items.map((item) => <label className="flex items-center gap-2 rounded-md border border-portal-border bg-portal-surface px-3 py-2" key={item.name}><input type="checkbox" name="role" value={item.name}
          defaultChecked={user.roles.some(({ role }) => role === item.name)} disabled={item.name === "EMPLOYEE" && !user.employee} /> {item.name}</label>)}</div>
        <button disabled={busy}>Save user roles</button>
      </form>}
    </AdminCard>
    <AdminCard title="Role permissions" actions={role === "ADMIN" && <Badge tone="info">Fixed administrator permissions</Badge>}><Status result={roles} />
      <label className="mb-4 max-w-xs">Role<select value={role} onChange={(event) => setRole(event.target.value)}>{roles.data?.items.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>
      {selected && <form key={`${role}-${revision}`} className="max-w-none" onSubmit={(event) => {
        event.preventDefault(); const grants = new FormData(event.currentTarget).getAll("grant").map((value) => { const [permission, scope] = value.split(":"); return { permission, scope }; });
        void save(`/access/roles/${role}/permissions`, { grants });
      }}>
        <Table headings={["Permission", "Self", "Assigned", "Organization"]}>
          {roles.data.permissions.filter(({ adminOnly, scopes }) => role === "ADMIN" || (!adminOnly && (role !== "EMPLOYEE" || scopes.includes("SELF")))).map(({ name, scopes }) => <tr key={name}>
            <td><code>{name}</code></td>{["SELF", "ASSIGNED", "ORG"].map((scope) => <td key={scope}>
              {scopes.includes(scope) && (role !== "EMPLOYEE" || scope === "SELF") ? <input name="grant" type="checkbox" value={`${name}:${scope}`} disabled={role === "ADMIN"}
                aria-label={`${name} – ${scope}`} defaultChecked={selected.permissions.some((grant) => grant.permission === name && grant.scope === scope)} /> : <span className="text-portal-muted">—</span>}
            </td>)}
          </tr>)}
        </Table>
        {role !== "ADMIN" && <button disabled={busy}>Save permissions</button>}
      </form>}
    </AdminCard>
  </div>;
}
