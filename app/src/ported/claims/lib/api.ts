// Calls to the Claims endpoint (/b/claims). It checks the claims permission on every call, so a
// viewer without it gets a 403 and the page shows no claim data. GitSite port: the list is the
// only call this page makes (GET ?action=list, read-only). The classic page's #ap-data held only
// `{ deferred: true, error: null }` and the endpoint path; nothing else is read from it.
import type { ClaimsListPayload } from "../types";

const ENDPOINT = "/b/claims";

/** The endpoint's own message when it sent one, so the page can show it as it is. */
export class ClaimsError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function read<T>(response: Response): Promise<T> {
  const text = (await response.text()).trim();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  // A non-JSON 401/403 (or a redirect) is the platform bouncing a signed-out call.
  if (!body && (response.status === 401 || response.status === 403 || response.redirected)) {
    throw new ClaimsError("Your session ended. Sign in again to load claims.", 401);
  }
  if (!response.ok || !body || body.ok === false) {
    throw new ClaimsError((body && body.error) || `Claims request failed (${response.status}).`, response.status);
  }
  return body as T;
}

function get<T>(params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const query = new URLSearchParams(params).toString();
  return fetch(`${ENDPOINT}?${query}`, { credentials: "same-origin", headers: { Accept: "application/json" }, signal }).then(
    (response) => read<T>(response),
  );
}

export async function fetchClaims(signal?: AbortSignal): Promise<ClaimsListPayload> {
  const data = await get<ClaimsListPayload>({ action: "list" }, signal);
  if (!Array.isArray(data.claims)) throw new ClaimsError("Invalid claims payload.", 200);
  return data;
}
