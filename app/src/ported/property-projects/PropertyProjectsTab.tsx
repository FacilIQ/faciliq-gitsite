/** @jsxImportSource preact */
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { BASENAME, stripBase } from "../../lib/base";
import type { Entry, FormData } from "../../lib/fields";
import { maestroGet } from "../../lib/useMaestro";
import { STATUS_OPTIONS } from "../projects-search/lib/staticFilterOptions";
import { htmlToText, isPlainClick, spaProjectPath } from "../projects-search/lib/spaLinks";
import type { Project } from "../projects-search/types";
import { PropertyProjectsPage } from "./PropertyProjects";
import { applyEnrichment, loadEnrichment, type Enrichment } from "./projectEnrichment";
import type { PropertyProjectRow, PropertyProjectsPayload, PropertySource } from "./types";
import type { DateRange } from "./reload";
import "../projects-search/styles.css";
import "./styles.css";

/*
 * A property's Capex Details or R&M Details tab: classic merge reports current-year-capex and
 * repair-and-maintenance (vanilla/shared/propertyProjects). Classic read the property's platform
 * lists on the server, then asked the CapEx report's endpoint (/b/projectsSearch) for the same
 * projects' notes and unit heads. Here that one endpoint read gives the rows too: the view names this
 * property and the Expected Date range, and rows of another property with the same name are dropped
 * by id. Picklists come from the project form (Maestro `form`), Property Settings' hidden project
 * types from Maestro `propertySettings` when the caller may read it.
 */

const ENDPOINT = "/b/projectsSearch";
/** Change orders share the project list but classic Capex/R&M Details leaves them out. */
const CHANGE_ORDER_TICKET = /-CO\d+$/;

/** The saved Expected Date range (classic kept it in user data: minDateCap / maxDateCap). */
function rangeKey(source: PropertySource): string {
  return `fq.propertyProjects.${source}.range`;
}

function savedRange(source: PropertySource): { from: string; to: string } {
  const year = new Date().getFullYear();
  const fallback = { from: `${year}-01-01`, to: `${year}-12-31` };
  try {
    const raw = JSON.parse(localStorage.getItem(rangeKey(source)) || "null");
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    return raw && iso.test(raw.from) && iso.test(raw.to) ? { from: raw.from, to: raw.to } : fallback;
  } catch {
    return fallback;
  }
}

/** The report's row as classic's server built it (shared/propertyProjects/server.ts readPropertyProjects). */
function toRow(project: Project, source: PropertySource): PropertyProjectRow {
  const path = spaProjectPath({ viewUrl: project.viewUrl, source });
  return {
    id: project.id,
    viewUrl: path ? BASENAME + path : "",
    ticketNumber: project.ticketNumber,
    createdDate: project.createdDate,
    type: project.type,
    createdBy: project.createdBy,
    description: htmlToText(project.description || ""),
    asset: project.asset || "",
    status: project.status,
    subStatus: project.subStatus || "",
    pendingWith: project.pendingWith,
    assignedContractor: project.assignedContractor,
    budget: project.budget,
    estimate: project.estimate,
    contractedAmount: project.contractedAmount,
    expectedDate: project.expectedDate,
    finalCost: project.finalCost,
    supervisor: project.supervisor,
    priority: project.priority,
    completionDate: project.completionDate,
    source,
    propertyName: project.propertyName,
    propertyNumber: project.propertyNumber,
    unit: project.unit || "",
    internalNoteCount: null,
  };
}

interface Picklists {
  types: string[];
  hiddenTypes: string[];
  statuses: string[];
  canEdit: boolean;
}

/** Option labels of a field on one entry. */
function optionLabels(entry: Entry | undefined, key: string): string[] {
  return (entry?.fields[key]?.options ?? []).map((o) => o.label.trim()).filter(Boolean);
}

/** Property Settings "Hide project types", by label; [] when this user may not read Property Settings. */
async function settingsHiddenTypes(): Promise<string[]> {
  try {
    const data = await maestroGet<{ entry: Entry }>("propertySettings", {});
    const field = data.entry?.fields.hideProjectTypes;
    const ids = Array.isArray(field?.value) ? (field!.value as unknown[]).map(String) : [];
    const byId = new Map((field?.options ?? []).map((o) => [o.value, o.label.trim()]));
    return ids.map((id) => byId.get(id) || "").filter(Boolean);
  } catch {
    return [];
  }
}

/** The project form's Project type and Status picklists, and whether the caller may add a project. */
async function readPicklists(recordId: string, form: string): Promise<Picklists> {
  const list = await maestroGet<FormData & { hiddenProjectTypes?: string[] }>("form", { recordId, form });
  // The form list carries the setting for any staff caller; older Maestro builds do not, so fall
  // back to Property Settings (admins only).
  const hiddenTypes = Array.isArray(list.hiddenProjectTypes) ? list.hiddenProjectTypes : await settingsHiddenTypes();
  const canEdit = list.canEdit !== false;
  const first = list.entries[0];
  if (!first) return { types: [], hiddenTypes, statuses: [], canEdit };
  const one = await maestroGet<FormData>("form", { recordId, form, entryId: first.id });
  const entry = one.entries[0] ?? first;
  const hidden = hiddenTypes.map((t) => t.toLowerCase());
  return {
    types: optionLabels(entry, "typeOfProject").filter((t) => !hidden.includes(t.toLowerCase())),
    hiddenTypes,
    // Scheduled is retired but still an option on some orgs (classic readFilterOptions drops it).
    statuses: optionLabels(entry, "status").filter((s) => s.toLowerCase() !== "scheduled"),
    canEdit,
  };
}

export interface PropertyProjectsTabProps {
  recordId: string;
  /** The property's name: the endpoint's property filter matches on it. */
  propertyName: string;
  source: PropertySource;
  /** The form "+ Capex Project" opens (projects / maintenanceReq). */
  form: string;
  /** False hides "+ Capex Project" (view-only access). */
  canCreate: boolean;
}

export function PropertyProjectsTab({ recordId, propertyName, source, form, canCreate }: PropertyProjectsTabProps) {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const [range] = useState(() => savedRange(source));
  const [lists, setLists] = useState<Picklists | null | undefined>(undefined); // undefined: loading; null: unreadable
  const [state, setState] = useState<{ rows: PropertyProjectRow[] | null; enrichment: Enrichment | null; error: string }>({
    rows: null,
    enrichment: null,
    error: "",
  });

  /** One range's rows with their notes and unit heads, from the report endpoint. */
  const loadRows = useCallback(
    async (next: DateRange, signal?: AbortSignal) => {
      const enrichment = await loadEnrichment({ source, propertyName, from: next.from, to: next.to } as PropertyProjectsPayload, signal ?? new AbortController().signal);
      const mine = [...enrichment.byId.values()].filter((p) => p.propertyId === recordId && !CHANGE_ORDER_TICKET.test(p.ticketNumber));
      return { rows: applyEnrichment(mine.map((p) => toRow(p, source)), enrichment), enrichment };
    },
    [source, recordId, propertyName],
  );

  // The first load only: a new range reloads the rows in place (PropertyProjects onLoadRange).
  useEffect(() => {
    if (!propertyName) return;
    const ctl = new AbortController();
    setState({ rows: null, enrichment: null, error: "" });
    loadRows(range, ctl.signal)
      .then((got) => setState({ ...got, error: "" }))
      .catch((err) => {
        if (!ctl.signal.aborted) setState({ rows: [], enrichment: null, error: err instanceof Error ? err.message : String(err) });
      });
    return () => ctl.abort();
  }, [loadRows, range]);

  useEffect(() => {
    let live = true;
    readPicklists(recordId, form)
      .then((l) => live && setLists(l))
      .catch(() => live && setLists(null));
    return () => {
      live = false;
    };
  }, [recordId, form]);

  // Plain clicks on the ticket links go through the router instead of a full reload.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || !isPlainClick(event)) return;
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement) || target.target === "_blank") return;
      const path = stripBase(target.getAttribute("href") ?? "");
      if (!path.startsWith("/properties/")) return;
      event.preventDefault();
      navigate(path);
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [navigate]);

  const onLoadRange = useCallback(
    async (next: DateRange) => {
      const got = await loadRows(next);
      try {
        localStorage.setItem(rangeKey(source), JSON.stringify(next));
      } catch {
        /* private mode: the range lasts for this visit */
      }
      return { ...got, error: null };
    },
    [loadRows, source],
  );

  const payload: PropertyProjectsPayload | null = state.rows
    ? {
        source,
        propertyId: recordId,
        propertyName,
        rows: state.rows,
        typeOptions: lists?.types ?? [],
        hiddenTypeOptions: lists?.hiddenTypes ?? [],
        statusOptions: lists?.statuses.length ? lists.statuses : [...STATUS_OPTIONS],
        subStatusOptions: state.enrichment?.subStatuses ?? [],
        from: range.from,
        to: range.to,
        viewOnly: !canCreate || lists?.canEdit === false,
        assetTree: "",
        notesReport: "",
        error: state.error || null,
      }
    : null;

  return (
    <div id="ap-root" data-app="property-projects" data-endpoint={ENDPOINT} ref={rootRef}>
      {payload && lists !== undefined ? (
        <PropertyProjectsPage
          payload={payload}
          initialEnrichment={state.enrichment}
          onLoadRange={onLoadRange}
          onOpen={(href) => navigate(stripBase(href))}
          onCreate={() => navigate(`/properties/${encodeURIComponent(recordId)}/${form}/new`)}
        />
      ) : (
        <div class="ap-route-state">Loading projects…</div>
      )}
    </div>
  );
}
