import type { ApPayload, ProjectNote, ProjectSource, ProjectTabId } from "../types";
import { parseFilterCatalog, type FilterCatalog } from "./filterCatalog";
import { parseCreatedProjectNote, parseProjectNotes, projectNotesUrl } from "./projectNotes";
import { PROJECT_PAGE_SIZE } from "./projectPageParams";
import { serializeProjectView, type ProjectView } from "./projectView";
import { htmlToText } from "./spaLinks";
import {
  parseSavedReports,
  privateReportsOnly,
  type SavedReport,
  type SavedReportSnapshot,
} from "./savedReports";

const DEFAULT_ENDPOINT = "/b/projectsSearch";

function readDataEndpoint(): string {
  const root = typeof document !== "undefined" ? document.getElementById("ap-root") : null;
  const fromDom = root?.getAttribute("data-endpoint")?.trim();
  return fromDom || DEFAULT_ENDPOINT;
}

async function readJsonResponse<T>(response: Response, label: string): Promise<T> {
  const text = await response.text();
  const trimmed = text.trim();

  let parsed: unknown = undefined;
  if (trimmed) {
    try {
      parsed = JSON.parse(trimmed);
    } catch (error) {
      if (!response.ok) {
        throw new Error(`${label} failed (${response.status})`);
      }
      throw new Error(
        error instanceof Error ? error.message : `Could not parse ${label} response.`,
      );
    }
  }

  if (!response.ok) {
    const fromBody =
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as { error?: unknown }).error === "string"
        ? String((parsed as { error: string }).error).trim()
        : "";
    throw new Error(fromBody || `${label} failed (${response.status})`);
  }

  if (!trimmed) {
    throw new Error(`${label} returned an empty response.`);
  }

  return parsed as T;
}

function reportsUrl(action: string): string {
  const base = readDataEndpoint();
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}action=${encodeURIComponent(action)}`;
}

async function postReportsAction(
  action: string,
  fields: Record<string, string>,
  label: string,
): Promise<{ reports?: unknown; error?: string; report?: unknown; restoredPrivateId?: unknown }> {
  return readJsonResponse<{ reports?: unknown; error?: string; report?: unknown; restoredPrivateId?: unknown }>(
    await fetch(reportsUrl(action), {
      method: "POST",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body: new URLSearchParams(fields).toString(),
    }),
    label,
  );
}

export async function fetchFilterCatalog(signal?: AbortSignal): Promise<FilterCatalog> {
  const payload = await readJsonResponse<unknown>(
    await fetch(reportsUrl("filterChoices"), {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal,
    }),
    "Filter lists request",
  );
  return parseFilterCatalog(payload);
}

export async function fetchSavedReports(signal?: AbortSignal): Promise<SavedReport[]> {
  const payload = await readJsonResponse<{ reports?: unknown }>(
    await fetch(reportsUrl("listReports"), {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal,
    }),
    "Saved reports request",
  );
  return parseSavedReports(payload.reports);
}

/** Persists private rows only — org/default rows are stripped before upload. */
export async function persistSavedReports(reports: SavedReport[]): Promise<SavedReport[]> {
  const privateOnly = privateReportsOnly(reports);
  const payload = await postReportsAction(
    "saveReports",
    { reports: JSON.stringify(privateOnly) },
    "Saved reports save",
  );
  return parseSavedReports(payload.reports);
}

export async function shareSavedReport(
  name: string,
  snapshot: SavedReportSnapshot,
  privateId: string,
): Promise<{ reports: SavedReport[]; createdId: string | null }> {
  const payload = await postReportsAction(
    "shareReport",
    { name, snapshot: JSON.stringify(snapshot), privateId },
    "Could not make this report public.",
  );
  const created = payload.report;
  const createdId =
    created && typeof created === "object" && typeof (created as { id?: unknown }).id === "string"
      ? (created as { id: string }).id
      : null;
  const reports = payload.reports ? parseSavedReports(payload.reports) : await fetchSavedReports();
  return { reports, createdId };
}

export async function updateSharedSavedReport(input: {
  id: string;
  name?: string;
  snapshot?: SavedReportSnapshot;
}): Promise<SavedReport[]> {
  const fields: Record<string, string> = { id: input.id };
  if (input.name !== undefined) fields.name = input.name;
  if (input.snapshot !== undefined) fields.snapshot = JSON.stringify(input.snapshot);
  const payload = await postReportsAction("updateSharedReport", fields, "Update shared report");
  if (payload.reports) return parseSavedReports(payload.reports);
  return fetchSavedReports();
}

export async function unshareSavedReport(
  id: string,
): Promise<{ reports: SavedReport[]; restoredPrivateId: string | null }> {
  const payload = await postReportsAction("unshareReport", { id }, "Could not make this report private.");
  const reports = payload.reports ? parseSavedReports(payload.reports) : await fetchSavedReports();
  const restoredPrivateId =
    typeof payload.restoredPrivateId === "string" && payload.restoredPrivateId.trim()
      ? payload.restoredPrivateId.trim()
      : null;
  return { reports, restoredPrivateId };
}

export function projectPageUrl(params: {
  offset: number;
  /** Omit for the whole list in one request — the server treats a blank limit as unpaged. */
  limit?: number | null;
  source?: ProjectTabId;
  view?: ProjectView;
  /** Ask for paid/pending invoice flags on every row. Only the Invoice state filter needs them. */
  invoices?: boolean;
}): string {
  const base = readDataEndpoint();
  const url = new URL(base, "https://projects.local");
  url.searchParams.set("offset", String(params.offset));
  if (params.limit !== null) {
    url.searchParams.set("limit", String(params.limit ?? PROJECT_PAGE_SIZE));
  }
  if (params.source && params.source !== "all") {
    url.searchParams.set("source", params.source);
  }
  if (params.view) {
    url.searchParams.set("view", serializeProjectView(params.view));
  }
  if (params.invoices) {
    url.searchParams.set("invoices", "1");
  }
  return `${url.pathname}${url.search}`;
}

export async function fetchProjectPage(
  params: { offset: number; limit?: number | null; source?: ProjectTabId; view?: ProjectView; invoices?: boolean },
  signal?: AbortSignal,
): Promise<ApPayload> {
  const payload = await readJsonResponse<ApPayload>(
    await fetch(projectPageUrl(params), {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal,
    }),
    "Projects data request",
  );

  if (!Array.isArray(payload.projects)) {
    throw new Error("Invalid projects payload.");
  }

  // GitSite port: descriptions may carry HTML. Never inject it; show plain text.
  for (const project of payload.projects) {
    if (typeof project.description === "string") project.description = htmlToText(project.description);
  }

  return payload;
}

export async function fetchProjectNotes(
  input: { propertyId: string; entryId: string; source: ProjectSource },
  signal?: AbortSignal,
): Promise<ProjectNote[]> {
  const payload = await readJsonResponse<unknown>(
    await fetch(projectNotesUrl(input, readDataEndpoint()), {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal,
    }),
    "Project notes request",
  );
  return parseProjectNotes(payload);
}

export async function postProjectNote(input: {
  propertyId: string;
  entryId: string;
  source: ProjectSource;
  text: string;
  /** Full names written to the note's Recipients. Empty keeps the default notification. */
  recipients?: string[];
}): Promise<ProjectNote> {
  const payload = await readJsonResponse<unknown>(
    await fetch(reportsUrl("addProjectNote"), {
      method: "POST",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body: new URLSearchParams({
        propertyId: input.propertyId,
        entryId: input.entryId,
        source: input.source,
        note: input.text,
        recipients: JSON.stringify(input.recipients ?? []),
      }).toString(),
    }),
    "Save note request",
  );
  return parseCreatedProjectNote(payload);
}

export async function fetchDeferredPayload(signal?: AbortSignal): Promise<ApPayload> {
  return fetchProjectPage({ offset: 0, limit: PROJECT_PAGE_SIZE, source: "all" }, signal);
}
