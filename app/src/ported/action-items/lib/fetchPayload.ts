import type { ActionItemsPayload } from "../types";

/*
 * GitSite port: the merge report embedded its payload in <script id="air-data">. The SPA reads the
 * same payload (keys deferred, error, items, people, properties) from the Maestro endpoint.
 * The old client never fetched more data: the server always sent `deferred: false`, and
 * `deferred: true` only meant "no embedded payload" (the page then showed no rows). So there is
 * no follow-up endpoint to call; this one request is the whole load.
 */

export const PAYLOAD_URL = "/b/faciliqMaestro?action=report&name=actionItems";

export class PayloadError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detail?: string,
  ) {
    super(message);
    this.name = "PayloadError";
  }
}

interface Envelope {
  ok?: boolean;
  data?: unknown;
  error?: string;
  detail?: string;
}

export async function fetchActionItems(signal?: AbortSignal): Promise<ActionItemsPayload> {
  const response = await fetch(PAYLOAD_URL, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
    signal,
  });

  let body: Envelope | null = null;
  try {
    body = (await response.json()) as Envelope;
  } catch {
    body = null;
  }

  // A non-JSON 401/403 (or a redirect) is the platform bouncing a signed-out call (see app/src/api.ts);
  // a JSON 403 or a FORBIDDEN envelope is the Maestro saying this account may not see the report.
  if (!body && (response.status === 401 || response.status === 403 || response.redirected)) {
    throw new PayloadError("Your session ended. Sign in again to load this report.", 401);
  }
  if (response.status === 403 || String(body?.error ?? "").toUpperCase() === "FORBIDDEN") {
    throw new PayloadError("Not available for your account", 403);
  }

  if (!response.ok || !body || body.ok !== true) {
    const message = body?.detail || body?.error || `Action Items request failed (${response.status}).`;
    throw new PayloadError(message, response.status, body?.detail);
  }

  const data = body.data as Partial<ActionItemsPayload> | null | undefined;
  if (!data || !Array.isArray(data.items)) {
    throw new PayloadError("Invalid Action Items payload.", response.status);
  }
  if (data.error) {
    throw new PayloadError(String(data.error), response.status);
  }

  return {
    items: data.items,
    people: Array.isArray(data.people) ? data.people : [],
    properties: Array.isArray(data.properties) ? data.properties : [],
    deferred: data.deferred ?? false,
    error: null,
  };
}
