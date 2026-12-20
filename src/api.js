const apiUrl = (import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1").replace(/\/$/, "");
async function request(url, { body, headers, method = "GET", credentials = "omit" }) {
  let response;
  try {
    response = await fetch(url, {
      method, headers, credentials, body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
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

export function auth(path, { session, body, method = "GET" } = {}) {
  return request(`${apiUrl}/auth${path}`, {
    body, method, credentials: "include",
    headers: { "X-HRMS-Request": "1", ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
  });
}

let pendingRenewal;
export function renewSession() {
  if (!pendingRenewal) {
    const renew = () => auth("/refresh", { method: "POST" });
    const request = navigator.locks ? navigator.locks.request("hrms-refresh", renew) : renew();
    pendingRenewal = request.finally(() => { pendingRenewal = undefined; });
  }
  return pendingRenewal;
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
