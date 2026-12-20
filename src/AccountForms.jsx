import { useEffect, useState } from "react";
import { auth } from "./api.js";
import { AdminHeading, Badge } from "./work/adminUi.jsx";

export function AccountForm({ onSignIn }) {
  const [mode, setMode] = useState("otp");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  function switchMode(value) { setMode(value); setSent(false); setMessage(""); }
  async function requestCode(value) {
    await auth(mode === "reset" ? "/password/forgot" : "/otp/request", { method: "POST", body: { email: value } });
    setEmail(value); setSent(true); setCooldown(60);
    setMessage("If your account is active, an email code will arrive shortly.");
  }
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const address = String(fields.get("email") || email).trim().toLowerCase();
    setBusy(true); setMessage("");
    try {
      if (mode === "password") onSignIn(await auth("/login", { method: "POST", body: { email: address, password: fields.get("password") } }));
      else if (!sent) await requestCode(address);
      else if (mode === "reset") {
        await auth("/password/reset", { method: "POST", body: { email, code: fields.get("code"), password: fields.get("password") } });
        switchMode("password"); setMessage("Password reset. Sign in with your new password.");
      } else onSignIn(await auth("/otp/verify", { method: "POST", body: { email, code: fields.get("code") } }));
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  return <section className="panel auth-panel">
    <h1>{mode === "reset" ? "Reset password" : "Sign in"}</h1>
    <p className="mb-5 mt-1 text-portal-muted">{mode === "reset" ? "Verify your work email to create a new password." : "Access your Infystrat HRMS workspace."}</p>
    <div className="auth-tabs" role="group" aria-label="Sign-in method">
      <button type="button" aria-pressed={mode === "otp"} onClick={() => switchMode("otp")} disabled={busy}>Email OTP</button>
      <button type="button" aria-pressed={mode === "password"} onClick={() => switchMode("password")} disabled={busy}>Password</button>
    </div>
    <form key={`${mode}-${sent}`} onSubmit={submit}>
      {sent ? <><p>Enter the code sent to {email}.</p><label>Code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label></>
        : <label>Work email<input name="email" type="email" autoComplete="email" defaultValue={email} required /></label>}
      {(mode === "password" || (mode === "reset" && sent)) && <label>{mode === "reset" ? "New password" : "Password"}<input name="password" type="password" autoComplete={mode === "reset" ? "new-password" : "current-password"} minLength={mode === "reset" ? 8 : undefined} maxLength={mode === "reset" ? 128 : 254} required /></label>}
      <button disabled={busy || (mode !== "password" && !sent && cooldown > 0)}>{busy ? "Please wait…" : mode === "password" ? "Sign in" : !sent ? "Send code" : mode === "reset" ? "Reset password" : "Verify and sign in"}</button>
    </form>
    {sent && <div className="auth-actions"><button type="button" className="secondary" disabled={busy || cooldown > 0} onClick={async () => {
      setBusy(true); try { await requestCode(email); } catch (error) { setMessage(error.message); } finally { setBusy(false); }
    }}>{cooldown ? `Resend in ${cooldown}s` : "Resend code"}</button>
      <button type="button" className="secondary" onClick={() => setSent(false)} disabled={busy}>Change email</button></div>}
    <button type="button" className="text-button mt-3 px-0" onClick={() => switchMode(mode === "reset" ? "password" : "reset")} disabled={busy}>{mode === "reset" ? "Back to sign in" : "Forgot password?"}</button>
    {message && <p className="feedback feedback-info mt-4" role="status">{message}</p>}
  </section>;
}

export function PasswordSetup({ session, onSaved, optional = false }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return <section className="panel auth-panel">
    <h2>{optional ? "Set or change password" : "Choose a new password"}</h2>
    <p className="text-portal-muted">Use at least 8 characters.</p>
    <form onSubmit={async (event) => {
      event.preventDefault(); const fields = new FormData(event.currentTarget);
      if (fields.get("password") !== fields.get("confirm")) { setMessage("Passwords do not match."); return; }
      setBusy(true); setMessage("");
      try { await auth(optional ? "/password/change" : "/password/setup", { session, method: "POST", body: { password: fields.get("password"), currentPassword: fields.get("currentPassword") || undefined } }); onSaved(); }
      catch (error) { setMessage(error.message); } finally { setBusy(false); }
    }}>
      <label>Current password{optional && " (if set)"}<input name="currentPassword" type="password" autoComplete="current-password" required={!optional} /></label>
      <label>New password<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
      <label>Confirm new password<input name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
      <button disabled={busy}>Save password</button>
    </form>
    {message && <p className="feedback feedback-info" role="status">{message}</p>}
  </section>;
}

export function AccountSecurity({ session, onSaved, onSignedOut }) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    auth("/sessions", { session }).then((result) => { if (active) setData(result); }, (error) => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [session, revision]);
  return <><AdminHeading title="Account security" description="Manage your password and active sign-in sessions." />
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"><PasswordSetup session={session} onSaved={onSaved} optional />
    <section className="panel"><h2>Active sessions</h2>
      {!data && !message && <p role="status" className="feedback feedback-info"><span className="loading-indicator" />Loading sessions…</p>}
      {data?.items.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-portal-border py-3">
        <span>Created {new Date(item.createdAt).toLocaleString()}</span>
        {item.id === data.currentSessionId ? <Badge tone="positive">Current session</Badge> : <button className="secondary" onClick={async () => {
          try { await auth(`/sessions/${item.id}`, { session, method: "DELETE" }); setRevision((value) => value + 1); } catch (error) { setMessage(error.message); }
        }}>Revoke</button>}
      </div>)}
      <button className="button-danger mt-4" onClick={async () => { try { await auth("/logout-all", { session, method: "POST" }); onSignedOut(); } catch (error) { setMessage(error.message); } }}>Sign out all sessions</button>
      {message && <p className="feedback feedback-info" role="status">{message}</p>}
    </section></div></>;
}
