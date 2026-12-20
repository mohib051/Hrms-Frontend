export function normalizeSession(value, now = Date.now()) {
  if (typeof value?.access_token !== "string" || !value.access_token) return null;
  const expiresIn = Number(value.expires_in);
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) return null;
  return { access_token: value.access_token, expires_in: expiresIn, expires_at: Number(value.expires_at) || now / 1000 + expiresIn };
}

export function renewalDelay(session, now = Date.now()) {
  return Math.max(0, session.expires_at * 1000 - now - 30_000);
}
