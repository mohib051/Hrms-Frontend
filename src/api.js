const apiUrl = (import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1").replace(/\/$/, "");
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const authConfigured = Boolean(supabaseUrl && publishableKey);
export const sessionKey = `hrms:session:${supabaseUrl}:${apiUrl}`;
export const callbackUrl = `${window.location.origin}/auth/callback`;

async function request(url, { body, headers, method = "GET" }) {
  let response;
  try {
    response = await fetch(url, {
      method, headers, body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error("Could not reach the service. Try again.");
  }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error?.message || "The request could not be completed.");
    error.status = response.status;
    error.code = data?.error?.code ?? data?.error_code ?? data?.code;
    throw error;
  }
  return data;
}

export function auth(path, { session, body, method } = {}) {
  return request(`${supabaseUrl}/auth/v1${path}`, {
    body, method,
    headers: {
      apikey: publishableKey,
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
  });
}

let pendingRenewal;
export function renewSession(refreshToken) {
  if (pendingRenewal?.token === refreshToken) return pendingRenewal.request;
  const renewal = { token: refreshToken };
  renewal.request = auth("/token?grant_type=refresh_token", {
    method: "POST", body: { refresh_token: refreshToken },
  }).finally(() => {
    if (pendingRenewal === renewal) pendingRenewal = undefined;
  });
  pendingRenewal = renewal;
  return renewal.request;
}

export function api(session, path, { body, method, headers } = {}) {
  return request(`${apiUrl}${path}`, {
    body, method,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(body !== undefined ? { "Content-Type": body instanceof Blob ? body.type : "application/json" } : {}),
      ...headers,
    },
  });
}

export async function fetchDownloadBlob(session, path) {
  const response = await fetch(`${apiUrl}${path}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("The export could not be downloaded.");
  return response.blob();
}

export function saveDownloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function download(session, path, name) {
  saveDownloadBlob(await fetchDownloadBlob(session, path), name);
}

export function readCallback() {
  if (window.location.pathname !== "/auth/callback") return null;
  const values = new URLSearchParams(window.location.hash.slice(1));
  history.replaceState(null, "", "/");
  const type = values.get("type");
  const accessToken = values.get("access_token");
  if (!["invite", "recovery"].includes(type) || !accessToken) return { invalid: true };
  return {
    access_token: accessToken,
    refresh_token: values.get("refresh_token"),
    expires_in: Number(values.get("expires_in")) || 3600,
  };
}
