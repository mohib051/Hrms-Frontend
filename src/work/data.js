import { useEffect, useState } from "react";
import { api } from "../api.js";

export const day = (date) => date ? String(date).slice(0, 10) : "";
export const localDay = () => new Intl.DateTimeFormat("sv-SE").format(new Date());
export const hours = (minutes) => minutes == null ? "Unknown" : `${(minutes / 60).toFixed(2)} h`;
export const human = (value) => String(value).toLowerCase().replaceAll("_", " ");
export const currentMonth = () => localDay().slice(0, 7);

export function useRemote(session, path, revision = 0, { keepPrevious = false } = {}) {
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!path) return;
    let current = true;
    api(session, path).then(
      (data) => { if (current) setState({ session, path, revision, data, receivedAt: Date.now() }); },
      (error) => {
        if (current) setState((previous) => ({
          ...(keepPrevious && previous && previous.session === session && previous.path === path ? previous : {}),
          session, path, revision, error: error.message,
        }));
      },
    );
    return () => { current = false; };
  }, [session, path, revision, keepPrevious]);
  if (state && state.session === session && state.path === path) {
    if (state.revision === revision) return state;
    if (keepPrevious) return { data: state.data, receivedAt: state.receivedAt, pending: true };
  }
  return { pending: Boolean(path) };
}

export function useCommand(session) {
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function run(path, method, body, { headers, done, text = "Saved." } = {}) {
    setBusy(true);
    setMessage("");
    try {
      const result = await api(session, path, { method, body, headers });
      if (done) done(result);
      setRevision((value) => value + 1);
      setMessage(text);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, message, revision };
}
