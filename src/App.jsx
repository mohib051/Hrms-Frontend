import { useCallback, useEffect, useRef, useState } from "react";
import { AccountForm, PasswordSetup, AccountSecurity } from "./AccountForms.jsx";
import { api, auth, renewSession } from "./api.js";
import { normalizeSession, renewalDelay } from "./session.js";
import Portal from "./work/Portal.jsx";
import logoWhite from "./assets/logo-white.svg";
import logoCover from "./assets/logo-cover.svg";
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
  if (identity && !identity.passwordSetupRequired) return <Portal session={session} identity={identity} security={security}
    onSecurity={() => setSecurity((open) => !open)} onSignOut={signOut} signingOut={signingOut} notice={event}
    securityContent={<AccountSecurity session={session} onSaved={() => { commitSession(null); setEvent("Password saved. Sign in again."); }}
      onSignedOut={() => { commitSession(null); setEvent("All sessions signed out."); }} />} />;

  return <div className="auth-layout">
    <aside className="auth-brand">
      <img src={logoWhite} alt="Infystrat Software Services" />
      <p>Human Resources Management System</p>
    </aside>
    <main className="auth-content">
      <img className="auth-mobile-logo" src={logoCover} alt="Infystrat Software Services" />
      {session && <button className="secondary auth-signout" disabled={signingOut} onClick={signOut}>Sign out</button>}
      <div className="auth-form-area">
        {event && <p className="feedback feedback-info" role="status">{event}</p>}
        {restoring ? <p role="status" className="feedback feedback-info">Restoring your session…</p> : !session && <AccountForm onSignIn={commitSession} />}
        {session && !account && <p role="status" className="feedback feedback-info">Checking your account…</p>}
        {account?.error && <p className="feedback feedback-error" role="alert">{account.error}</p>}
        {identity?.passwordSetupRequired && <PasswordSetup session={session} onSaved={() => { commitSession(null); setEvent("Password saved. Sign in again."); }} />}
      </div>
    </main>
  </div>;
}
