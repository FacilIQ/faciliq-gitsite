// Internal Notes and unit head title columns come from the CapEx report's own endpoint
// (/b/projectsSearch, projects-search-events), asked for this property's projects in the page's
// date range. The page's platform lists do not carry notes or unit heads, and this keeps the
// values the same as on the report. Fails open: the columns stay blank.
import { fetchFilterCatalog, fetchProjectPage } from "../projects-search/lib/fetchPayload";
import { EMPTY_PROJECT_FILTERS } from "../projects-search/lib/projectFilters";
import type { ProjectView } from "../projects-search/lib/projectView";
import type { Project } from "../projects-search/types";
import type { PropertyProjectRow, PropertyProjectsPayload } from "./types";
import type { UnitHeadTitle } from "./view";

export interface Enrichment {
  titles: UnitHeadTitle[];
  /** The org's sub status names; empty when it has none, and for a contractor. */
  subStatuses: string[];
  /** The report's row for each project on this page, by entry id (the notes dialog needs it). */
  byId: Map<string, Project>;
}

export function enrichmentView(payload: Pick<PropertyProjectsPayload, "source" | "propertyName" | "from" | "to">): ProjectView {
  return {
    source: payload.source,
    sortKey: null,
    sortDir: 1,
    filters: {
      ...EMPTY_PROJECT_FILTERS,
      unitLabels: {},
      peopleLabels: {},
      properties: [payload.propertyName],
      expectedDateFrom: payload.from,
      expectedDateTo: payload.to,
    },
    search: "",
    searchKeys: [],
  };
}

export async function loadEnrichment(payload: PropertyProjectsPayload, signal?: AbortSignal): Promise<Enrichment> {
  const [catalog, page] = await Promise.all([
    fetchFilterCatalog(signal).catch(() => null),
    fetchProjectPage({ offset: 0, limit: null, source: payload.source, view: enrichmentView(payload) }, signal),
  ]);
  const byId = new Map<string, Project>();
  for (const project of page.projects) byId.set(project.id, project);
  return { titles: catalog?.reportTitles ?? [], subStatuses: catalog?.subStatuses ?? [], byId };
}

/**
 * Rows with the report's note count and unit head holders, and its property number and unit where
 * the page's server could not read them (Details has no access to the Property Information form).
 * A project the report did not return keeps blanks.
 */
export function applyEnrichment(rows: readonly PropertyProjectRow[], enrichment: Enrichment): PropertyProjectRow[] {
  return rows.map((row) => {
    const project = enrichment.byId.get(row.id);
    if (!project) return row;
    const next: PropertyProjectRow = {
      ...row,
      internalNoteCount: project.internalNoteCount ?? 0,
      propertyNumber: row.propertyNumber || project.propertyNumber || "",
      unit: row.unit || project.unit || "",
    };
    for (const title of enrichment.titles) {
      const key = `title:${title.id}` as const;
      next[key] = (project as unknown as Record<string, string | undefined>)[key] ?? "";
    }
    return next;
  });
}
