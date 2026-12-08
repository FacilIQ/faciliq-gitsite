/** @jsxImportSource preact */
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { BASENAME, stripBase } from "../../lib/base";
import type { FormData } from "../../lib/fields";
import { maestroGet } from "../../lib/useMaestro";
import { EMPTY_PROJECT_FILTERS } from "../projects-search/lib/projectFilters";
import { EMPTY_PROJECT_VIEW, serializeProjectView } from "../projects-search/lib/projectView";
import { STATUS_OPTIONS, TYPE_OPTIONS } from "../projects-search/lib/staticFilterOptions";
import { htmlToText, isPlainClick, spaProjectPath } from "../projects-search/lib/spaLinks";
import type { ApPayload, Project } from "../projects-search/types";
import { PropertyProjects } from "./PropertyProjects";
import type { PropertyProjectRow, PropertyProjectsPayload, PropertySource } from "./types";
import "./styles.css";

/*
 * A property's Capex Details or R&M Details tab (classic merge reports current-year-capex and
 * repair-and-maintenance, both vanilla/shared/propertyProjects). Classic read the property's own
 * platform lists with the CapEx report's row reader (toProjectRow). The SPA asks that report's
 * endpoint, /b/projectsSearch, for the same rows: the view names this property and the Expected
 * Date range, the endpoint filters on the server, and rows from another property of the same
 * name are dropped here by id.
 */

const ENDPOINT = "/b/projectsSearch";

/** Classic's Project type picklists split by source (the org picklist is not readable here). */
const RM_TYPES = new Set(["Break/fix", "Preventive maintenance"]);

/**
 * The org's Project type and Status picklists and whether the caller may add a project, from the
 * project form as the Maestro serves it (an entry's field options). Null when it cannot be read.
 */
async function readPicklists(recordId: string, form: string): Promise<{ types: string[]; statuses: string[]; canEdit: boolean } | null> {
  const list = await maestroGet<FormData>("form", { recordId, form });
  const canEdit = list.canEdit !== false;
  const first = list.entries[0];
  if (!first) return { types: [], statuses: [], canEdit };
  const one = await maestroGet<FormData>("form", { recordId, form, entryId: first.id });
  const fields = (one.entries[0] ?? first).fields;
  const labels = (key: string) => (fields[key]?.options ?? []).map((o) => o.label.trim()).filter(Boolean);
  // Scheduled is retired but still an option on some orgs (classic readFilterOptions drops it).
  return { types: labels("typeOfProject"), statuses: labels("status").filter((s) => s.toLowerCase() !== "scheduled"), canEdit };
}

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
    pendingWith: project.pendingWith,
    assignedContractor: project.assignedContractor,
    budget: project.budget,
    estimate: project.estimate,
    contractedAmount: project.contractedAmount,
    expectedDate: project.expectedDate,
    finalCost: project.finalCost,
  };
}

async function loadRows(source: PropertySource, recordId: string, propertyName: string, from: string, to: string, signal: AbortSignal): Promise<PropertyProjectRow[]> {
  const view = {
    ...EMPTY_PROJECT_VIEW,
    source,
    filters: { ...EMPTY_PROJECT_FILTERS, properties: [propertyName], expectedDateFrom: from, expectedDateTo: to },
  };
  const params = new URLSearchParams({ offset: "0", source, view: serializeProjectView(view) });
  const response = await fetch(`${ENDPOINT}?${params}`, { credentials: "same-origin", headers: { Accept: "application/json" }, signal });
  const text = await response.text();
  let body: (ApPayload & { error?: string }) | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (!response.ok || !body || !Array.isArray(body.projects)) {
    throw new Error(body?.error || `The projects did not load (${response.status}).`);
  }
  return body.projects.filter((p) => p.propertyId === recordId).map((p) => toRow(p, source));
}

export interface PropertyProjectsTabProps {
  recordId: string;
  /** The property's name: the endpoint's property filter matches on it. */
  propertyName: string;
  source: PropertySource;
  /** The form the create button opens (projects / maintenanceReq). */
  form: string;
  /** False hides "+ Capex Project" (view-only access or no create). */
  canCreate: boolean;
}

export function PropertyProjectsTab({ recordId, propertyName, source, form, canCreate }: PropertyProjectsTabProps) {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState(() => savedRange(source));
  const [lists, setLists] = useState<{ types: string[]; statuses: string[]; canEdit: boolean } | null>(null);
  const [state, setState] = useState<{ rows: PropertyProjectRow[] | null; error: string }>({ rows: null, error: "" });

  useEffect(() => {
    if (!propertyName) return;
    const ctl = new AbortController();
    setState((s) => ({ rows: s.rows, error: "" }));
    loadRows(source, recordId, propertyName, range.from, range.to, ctl.signal)
      .then((rows) => setState({ rows, error: "" }))
      .catch((err) => {
        if (!ctl.signal.aborted) setState({ rows: [], error: err instanceof Error ? err.message : String(err) });
      });
    return () => ctl.abort();
  }, [source, recordId, propertyName, range.from, range.to]);

  useEffect(() => {
    let live = true;
    readPicklists(recordId, form)
      .then((l) => { if (live) setLists(l); })
      .catch(() => { if (live) setLists(null); });
    return () => { live = false; };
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

  const onRange = useCallback((from: string, to: string) => {
    try {
      localStorage.setItem(rangeKey(source), JSON.stringify({ from, to }));
    } catch {
      /* private mode: the range lasts for this visit */
    }
    setRange({ from, to });
  }, [source]);

  const payload: PropertyProjectsPayload | null = state.rows
    ? {
        source,
        propertyId: recordId,
        rows: state.rows,
        typeOptions: lists?.types.length ? lists.types : TYPE_OPTIONS.filter((t) => (source === "rm") === RM_TYPES.has(t)),
        statusOptions: lists?.statuses.length ? lists.statuses : [...STATUS_OPTIONS],
        from: range.from,
        to: range.to,
        viewOnly: !canCreate || lists?.canEdit === false,
        assetTree: "",
        notesReport: "",
        error: state.error || null,
      }
    : null;

  return (
    <div id="ap-root" data-app="property-projects" ref={rootRef}>
      {payload ? (
        <PropertyProjects
          key={`${range.from}|${range.to}`}
          payload={payload}
          onRange={onRange}
          onOpen={(href) => navigate(stripBase(href))}
          onCreate={() => navigate(`/properties/${encodeURIComponent(recordId)}/${form}/new`)}
        />
      ) : (
        <div class="ap-route-state">Loading projects…</div>
      )}
    </div>
  );
}
