import { useCallback, useEffect, useRef, useState } from "react";
import { AccountForm, MultifactorForm } from "./AccountForms.jsx";
import { api, auth, authConfigured, readCallback, renewSession, sessionKey } from "./api.js";
import { normalizeSession, readSession, renewalDelay, writeSession } from "./session.js";
import Portal from "./work/Portal.jsx";
import "./portal.css";

const callback = readCallback();
if (callback && !callback.invalid) writeSession(sessionKey, null);

export default function App() {
  const [session, setSession] = useState(() => authConfigured ? readSession(sessionKey) : null);
  const activeSession = useRef(session);
  const [account, setAccount] = useState(null);
  const [event, setEvent] = useState("");
  const [entryCallback, setEntryCallback] = useState(callback);

  const commitSession = useCallback((value) => {
    const next = normalizeSession(value);
    activeSession.current = next;
    writeSession(sessionKey, next);
    setSession(next);
    setAccount(null);
    setEvent("");
  }, []);

  useEffect(() => {
    if (!session) return;
    let current = true;
    let timer;
    const isCurrent = () => current && activeSession.current === session;
    const expire = (message) => {
      commitSession(null);
      setEvent(message);
    };

    async function refresh() {
      if (!isCurrent()) return;
      if (!session.refresh_token) {
        expire("Your session expired. Sign in to continue.");
        return;
      }
      try {
        const renewed = normalizeSession(await renewSession(session.refresh_token));
        if (!renewed) throw new Error("Session response is missing tokens");
        if (isCurrent()) commitSession(renewed);
      } catch (error) {
        if (!isCurrent()) return;
        if ([400, 401, 403].includes(error.status)) {
          expire("Your session expired. Sign in to continue.");
        } else {
          setEvent("Couldn’t renew your session yet. Retrying shortly.");
          timer = setTimeout(refresh, 15_000);
        }
      }
    }

    if (session.expires_at * 1000 > Date.now()) {
      api(session, "/auth/me").then(
        (identity) => { if (isCurrent()) setAccount({ token: session.access_token, identity }); },
        (error) => {
          if (!isCurrent()) return;
          if (error.code === "FRESH_LOGIN_REQUIRED") expire(error.message);
          else setAccount({ token: session.access_token, error: error.message });
        },
      );
    }
    timer = setTimeout(refresh, renewalDelay(session));
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [session, commitSession]);

  function signOut() {
    commitSession(null);
    setEntryCallback(null);
    void auth("/logout", { method: "POST", session }).catch(() => {});
  }

  const currentAccount = account?.token === session?.access_token ? account : null;
  const identity = currentAccount?.identity;
  const needsMfa = identity?.mfaRequired;

  return <>
    <header className="top"><strong>HRMS</strong>
      {session && <button className="secondary" onClick={signOut}>Sign out</button>}
    </header>
    <main>
      {event && <p role="status">{event}</p>}
      {!authConfigured && <section className="panel"><h1>Sign-in setup required</h1>
        <p>Configure Supabase Auth to access the HRMS portal.</p></section>}
      {authConfigured && !session && <>
        <AccountForm callback={entryCallback} onSignIn={(value) => {
          setEntryCallback(null);
          commitSession(value);
        }} />
      </>}
      {session && !currentAccount && <p role="status">Checking your account…</p>}
      {currentAccount?.error && <p className="panel" role="alert">{currentAccount.error}</p>}
      {identity && needsMfa && <MultifactorForm session={session} onVerified={commitSession} />}
      {identity && !needsMfa && <Portal session={session} identity={identity} />}
    </main>
  </>;
}
