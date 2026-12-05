/*
 * GitSite port: the classic page read its payload from #ap-data. The SPA asks the Maestro
 * endpoint for the same payload: { ok: true, data } or { ok: false, error, detail }.
 */

export type ReportResult<T> =
  | { status: "ready"; payload: T }
  | { status: "forbidden" }
  | { status: "error"; message: string };

const ENDPOINT = "/b/faciliqMaestro";

export function reportUrl(name: string, params: Record<string, string> = {}): string {
  const search = new URLSearchParams({ action: "report", name });
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  return `${ENDPOINT}?${search.toString()}`;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function fetchReport<T>(url: string, signal?: AbortSignal): Promise<ReportResult<T>> {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
    signal,
  });
  if (response.status === 403) return { status: "forbidden" };
  const raw = (await response.text()).trim();
  let body: unknown = null;
  if (raw) {
    try {
      body = JSON.parse(raw);
    } catch {
      return { status: "error", message: response.ok ? "The report sent a response that is not JSON." : `Request failed (${response.status}).` };
    }
  }
  const envelope = (body && typeof body === "object" ? body : {}) as { ok?: unknown; data?: unknown; error?: unknown; detail?: unknown };
  if (envelope.ok === true && envelope.data && typeof envelope.data === "object") {
    return { status: "ready", payload: envelope.data as T };
  }
  if (text(envelope.error).toUpperCase() === "FORBIDDEN") return { status: "forbidden" };
  const message = text(envelope.detail) || text(envelope.error) || (response.ok ? "The report sent no data." : `Request failed (${response.status}).`);
  return { status: "error", message };
}
