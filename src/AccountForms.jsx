import { useEffect, useState } from "react";
import { auth, callbackUrl } from "./api.js";

function EmailCodeForm({ onSignIn, onPassword, notice }) {
  const [email, setEmail] = useState("");
  const [codeStep, setCodeStep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(notice);
  const [resendReady, setResendReady] = useState(true);

  useEffect(() => {
    if (resendReady) return;
    const timer = setTimeout(() => setResendReady(true), 60_000);
    return () => clearTimeout(timer);
  }, [resendReady]);

  async function sendCode(address) {
    setBusy(true);
    setMessage("");
    try {
      try {
        await auth("/otp", { method: "POST", body: { email: address, create_user: false } });
      } catch (error) {
        if (error.status === 429) {
          setResendReady(false);
          return setMessage("Please wait a minute before requesting another code.");
        }
        if (error.code === "email_address_not_authorized") {
          return setMessage("The email service cannot send codes to this address. Contact your HRMS administrator.");
        }
        if (!["otp_disabled", "user_not_found", "signup_disabled"].includes(error.code)) throw error;
      }
      setEmail(address);
      setCodeStep(true);
      setResendReady(false);
      setMessage("If this email is registered, a sign-in code will arrive shortly.");
    } catch {
      setMessage("We couldn’t send a code right now. Try again or contact your HRMS administrator.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (!codeStep) return sendCode(fields.get("email").trim().toLowerCase());
    setBusy(true);
    setMessage("");
    try {
      const session = await auth("/verify", {
        method: "POST", body: { email, token: fields.get("code").trim(), type: "email" },
      });
      if (!session?.access_token) throw new Error("Missing session");
      onSignIn(session);
    } catch (error) {
      setMessage(error.status === 429
        ? "Too many attempts. Wait a minute before trying again."
        : "The code is invalid or expired. Check it or request a new code.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel auth-panel">
    <h1>{codeStep ? "Enter your email code" : "Sign in"}</h1>
    {codeStep && <p>Enter the six-digit code sent to <strong>{email}</strong>.</p>}
    <form key={codeStep ? "code" : "email"} onSubmit={submit}>
      {codeStep ? <label>Sign-in code<input name="code" type="text" inputMode="numeric"
        autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>
        : <label>Work email<input name="email" type="email" autoComplete="email" defaultValue={email} required /></label>}
      <button disabled={busy || (!codeStep && !resendReady)}>{codeStep ? "Verify and sign in" : "Send code"}</button>
    </form>
    {codeStep && <div className="mt-3 flex flex-wrap gap-2 [&>button]:mt-0">
      <button type="button" className="secondary" disabled={busy || !resendReady} onClick={() => sendCode(email)}>Resend code</button>
      <button type="button" className="secondary" disabled={busy} onClick={() => {
        setCodeStep(false);
        setMessage("");
      }}>Change email</button>
    </div>}
    {onPassword && <button type="button" className="secondary" disabled={busy} onClick={onPassword}>Use password locally</button>}
    <p role="status">{message}</p>
  </section>;
}

export function AccountForm({ callback, onSignIn }) {
  const [pendingCallback, setPendingCallback] = useState(callback?.invalid ? null : callback);
  const [passwordMode, setPasswordMode] = useState(Boolean(pendingCallback));
  const [notice, setNotice] = useState(callback?.invalid ? "This link expired or is invalid. Request an email code to sign in." : "");
  const localhost = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  const passwordAvailable = import.meta.env.DEV && localhost;
  if (passwordMode) return <PasswordForm callback={pendingCallback} onSignIn={onSignIn}
    onEmailCode={(message = "") => { setPendingCallback(null); setPasswordMode(false); setNotice(message); }} />;
  return <EmailCodeForm notice={notice} onSignIn={onSignIn}
    onPassword={passwordAvailable ? () => { setNotice(""); setPasswordMode(true); } : undefined} />;
}

function PasswordForm({ callback, onSignIn, onEmailCode }) {
  const [mode, setMode] = useState(callback && !callback.invalid ? "password" : "login");
  const [message, setMessage] = useState(callback?.invalid ? "This link is invalid or expired. Request a new link." : "");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      if (mode === "recover") {
        try {
          await auth(`/recover?redirect_to=${encodeURIComponent(callbackUrl)}`, {
            method: "POST", body: { email: fields.get("email") },
          });
        } catch (error) {
          if (![400, 404, 422].includes(error.status)) throw error;
        }
        return setMessage("If the account can be recovered, a reset link will be sent.");
      }
      if (mode === "password") {
        await auth("/user", { method: "PUT", session: callback, body: { password: fields.get("password") } });
        try { await auth("/logout", { method: "POST", session: callback }); } catch { /* Session stays in memory. */ }
        return onEmailCode("Password saved. Sign in to continue.");
      }
      const session = await auth("/token?grant_type=password", {
        method: "POST", body: { email: fields.get("email"), password: fields.get("password") },
      });
      onSignIn(session);
    } catch (error) {
      setMessage(mode === "login" && [400, 401].includes(error.status)
        ? "Check your email and password." : error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel auth-panel">
      <h1>{mode === "login" ? "Sign in" : mode === "recover" ? "Reset password" : "Set your password"}</h1>
      <form onSubmit={submit} key={mode}>
        {mode !== "password" && <label>Email<input name="email" type="email" autoComplete="email" required /></label>}
        {mode !== "recover" && <label>Password<input name="password" type="password"
          autoComplete={mode === "password" ? "new-password" : "current-password"}
          minLength={mode === "password" ? 8 : undefined} required /></label>}
        <button disabled={busy}>{mode === "login" ? "Sign in" : mode === "recover" ? "Send reset link" : "Save password"}</button>
      </form>
      {mode !== "password" && <button type="button" className="secondary" onClick={() => {
        setMessage("");
        setMode(mode === "login" ? "recover" : "login");
      }}>{mode === "login" ? "Forgot password?" : "Back to sign in"}</button>}
      <button type="button" className="secondary" disabled={busy} onClick={() => onEmailCode()}>Use email code</button>
      <p role="status">{message}</p>
    </section>
  );
}

export function MultifactorForm({ session, onVerified }) {
  const [factor, setFactor] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function setup() {
    setBusy(true);
    setMessage("");
    try {
      const user = await auth("/user", { session });
      const enrolled = (user.factors || []).find((item) => item.factor_type === "totp" && item.status === "verified");
      if (enrolled) return setFactor(enrolled);
      const pending = (user.factors || []).filter((item) => item.factor_type === "totp" && item.status === "unverified");
      for (const item of pending) await auth(`/factors/${item.id}`, { session, method: "DELETE" });
      setFactor(await auth("/factors", {
        session, method: "POST", body: { factor_type: "totp", friendly_name: "HRMS authenticator" },
      }));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(event) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code");
    setBusy(true);
    setMessage("");
    try {
      const path = `/factors/${factor.id}`;
      const challenge = await auth(`${path}/challenge`, { session, method: "POST", body: {} });
      const next = await auth(`${path}/verify`, {
        session, method: "POST", body: { challenge_id: challenge.id, code },
      });
      onVerified(next);
    } catch {
      setMessage("Could not verify the code. Check the authenticator and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel">
    <h2>Multifactor authentication</h2>
    {!factor && <button onClick={setup} disabled={busy}>Set up or verify authenticator</button>}
    {factor?.totp?.secret && <p>Add this setup key to your authenticator app. <code>{factor.totp.secret}</code></p>}
    {factor && <form onSubmit={verify}>
      <label>Authenticator code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label>
      <button disabled={busy}>Verify code</button>
    </form>}
    <p role="status">{message}</p>
  </section>;
}
