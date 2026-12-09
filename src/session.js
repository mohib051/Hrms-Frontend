export function normalizeSession(value, now = Date.now()) {
  if (typeof value?.access_token !== "string" || !value.access_token) return null;
  const ttl = Number(value.expires_in);
  const expiresIn = Number.isFinite(ttl) && ttl > 0 ? ttl : 3600;
  const expiry = Number(value.expires_at);
  return {
    access_token: value.access_token,
    refresh_token: typeof value.refresh_token === "string" ? value.refresh_token : null,
    expires_in: expiresIn,
    expires_at: Number.isFinite(expiry) && expiry > 0 ? expiry : now / 1000 + expiresIn,
  };
}

export function readSession(key) {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(key));
    if (!Number.isFinite(value?.expires_at) || value.expires_at <= 0) return null;
    return normalizeSession(value);
  } catch {
    return null;
  }
}

export function writeSession(key, session) {
  try {
    if (session) window.sessionStorage.setItem(key, JSON.stringify(session));
    else window.sessionStorage.removeItem(key);
  } catch {
    // Sign-in still works for the current page when browser storage is blocked.
  }
}

export function renewalDelay(session, now = Date.now()) {
  const lead = session.refresh_token ? Math.min(60, session.expires_in / 2) * 1000 : 0;
  return Math.max(0, session.expires_at * 1000 - now - lead);
}
