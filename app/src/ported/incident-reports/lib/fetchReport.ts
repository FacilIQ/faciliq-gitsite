import type { IncidentReportsPayload } from "../types";

/*
 * GitSite port: the merge report embedded its payload in <script id="ap-data">. The SPA reads the
 * same payload from the Maestro endpoint, which runs the report's own server code. `view` is the
 * classic page's menu altId (the Maestro's menu shim answers for it, with `_id=spa`); `from`, `to` and `setlocation` are the date range and
 * location the classic page read from its own query string.
 */

const ENDPOINT = "/b/faciliqMaestro";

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

export interface ScopeParams {
  from: string;
  to: string;
  setlocation: string;
}

export function reportUrl(view: string, scope: ScopeParams): string {
  const params = new URLSearchParams({ action: "report", name: "incidentReports", view, _id: "spa" });
  for (const [key, value] of Object.entries(scope)) if (value) params.set(key, value);
  return `${ENDPOINT}?${params.toString()}`;
}

export async function fetchIncidentReports(view: string, scope: ScopeParams, signal?: AbortSignal): Promise<IncidentReportsPayload> {
  const response = await fetch(reportUrl(view, scope), {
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

  // A non-JSON 401/403 (or a redirect) is the platform bouncing a signed-out call; a JSON 403 or a
  // FORBIDDEN envelope is the Maestro saying this account may not see the report.
  if (!body && (response.status === 401 || response.status === 403 || response.redirected)) {
    throw new PayloadError("Your session ended. Sign in again to load this report.", 401);
  }
  if (response.status === 403 || String(body?.error ?? "").toUpperCase() === "FORBIDDEN") {
    throw new PayloadError("Not available for your account", 403);
  }
  if (!response.ok || !body || body.ok !== true) {
    throw new PayloadError(body?.error || `Incident reports request failed (${response.status}).`, response.status, body?.detail);
  }

  const data = body.data as Partial<IncidentReportsPayload> | null | undefined;
  if (!data || !Array.isArray(data.rows)) throw new PayloadError("Invalid incident reports payload.", response.status);
  return {
    view: data.view ?? "incidentReportsAll",
    title: data.title ?? "Incident Reports",
    rows: data.rows,
    units: Array.isArray(data.units) ? data.units : [],
    unit: data.unit ?? "",
    from: data.from ?? "",
    to: data.to ?? "",
    users: Array.isArray(data.users) ? data.users : [],
    // The server's own load error comes back as a warning on an empty list, as on the classic page.
    error: data.error ?? null,
  };
}
