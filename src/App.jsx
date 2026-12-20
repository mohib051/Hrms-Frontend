import { useCallback, useEffect, useRef, useState } from "react";
import { AccountForm, PasswordSetup, AccountSecurity } from "./AccountForms.jsx";
import { api, auth, renewSession } from "./api.js";
import { normalizeSession, renewalDelay } from "./session.js";
import Portal from "./work/Portal.jsx";
import "./portal.css";

export default function App() {
  const [session, setSession] = useState(null);
  const activeSession = useRef(null);
  const [account, setAccount] = useState(null);
  const [event, setEvent] = useState("");
  const [restoring, setRestoring] = useState(true);
  const [security, setSecurity] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const commitSession = useCallback((value) => {
    const next = normalizeSession(value);
    activeSession.current = next;
    setSession(next);
    if (!next) { setAccount(null); setSecurity(false); }
    setEvent("");
  }, []);

  useEffect(() => {
    let active = true;
    renewSession().then((value) => { if (active) commitSession(value); }, (error) => {
      if (active && ![401, 403].includes(error.status)) setEvent(error.message);
    }).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, [commitSession]);

  useEffect(() => {
    if (!session) return;
    let current = true;
    let timer;
    const isCurrent = () => current && activeSession.current === session;
    const expire = (message) => { commitSession(null); setEvent(message); };
    async function refresh() {
      if (!isCurrent()) return;
      try {
        const value = await renewSession();
        if (isCurrent()) commitSession(value);
      } catch (error) {
        if (!isCurrent()) return;
        if ([400, 401, 403].includes(error.status)) expire("Your session expired. Sign in again.");
        else { setEvent("Could not renew your session. Retrying shortly."); timer = setTimeout(refresh, 15_000); }
      }
    }
    api(session, "/auth/me").then(
      (identity) => { if (isCurrent()) setAccount({ identity }); },
      (error) => { if (isCurrent()) {
        if ([401, 403].includes(error.status)) expire(error.message);
        else setAccount({ error: error.message });
      } },
    );
    timer = setTimeout(refresh, renewalDelay(session));
    return () => { current = false; clearTimeout(timer); };
  }, [session, commitSession]);

  async function signOut() {
    setSigningOut(true);
    try { await auth("/logout", { method: "POST" }); commitSession(null); }
    catch (error) { setEvent(error.message); }
    finally { setSigningOut(false); }
  }

  const identity = account?.identity;
  return <>
    <header className="top"><strong>HRMS</strong>
      {session && <div className="flex flex-wrap gap-2">
        {identity && !identity.passwordSetupRequired && <button className="secondary" onClick={() => setSecurity((open) => !open)}>Account security</button>}
        <button className="secondary" disabled={signingOut} onClick={signOut}>Sign out</button>
      </div>}
    </header>
    <main>
      {event && <p role="status">{event}</p>}
      {restoring ? <p role="status">Restoring your session…</p> : !session && <AccountForm onSignIn={commitSession} />}
      {session && !account && <p role="status">Checking your account…</p>}
      {account?.error && <p className="panel" role="alert">{account.error}</p>}
      {identity?.passwordSetupRequired && <PasswordSetup session={session} onSaved={() => { commitSession(null); setEvent("Password saved. Sign in again."); }} />}
      {identity && !identity.passwordSetupRequired && (security
        ? <AccountSecurity session={session} onSaved={() => { commitSession(null); setEvent("Password saved. Sign in again."); }} onSignedOut={() => { commitSession(null); setEvent("All sessions signed out."); }} />
        : <Portal session={session} identity={identity} />)}
    </main>
  </>;
}
