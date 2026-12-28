import { NO_SUB_STATUS } from "../../projects-search/lib/projectFilters";
import { statusStyle } from "../../projects-search/shared/statusBadge";
import { classicUrl, spaLink } from "../../incident-reports/lib/spaLinks";
import { contractorIdFromDecisionKey, contractorPath } from "../../../lib/contractorLinks";
import {
  NO_LINK,
  anchorAttrs,
  genericLink,
  incidentLink,
  pendingLink,
  projectLink,
  propertyLink,
  rowAttrs,
  type HomeLink,
} from "./links";
import {
  bindBackHome,
  initAdminDrawer,
  initArrangeMode,
  initQuickCreate,
  sampleResponse,
  type FullPageConfig,
  type WidgetId,
  type WriteContext,
} from "./homeWrites";
import { bindTileChooser, type TileLinks } from "./tileChooser";

/*
 * Homepage 2.0 client, ported from faciliq-relate-apps
 * apps/merge-reports/vanilla/user-homepage-v2/static/script.ts. The server renders the shell
 * (#fh2Root with one .fh2Widget per widget and a JSON #fh2Config); this fills each widget from
 * /b/homepage and /b/projectsSearch (same tenant, same-origin on the GitSite host).
 *
 * Differences from the classic client:
 *   - mountHome(root) works inside `root` only (no document lookups) and returns a dispose that
 *     aborts every in-flight read.
 *   - Writes post to the same classic endpoints as the classic client: Mark read / Mark all read
 *     here (/b/notifications); Quick create, Customize homepage (template drawer, arrange mode)
 *     and the sample data of previews in ./homeWrites.ts. Classic reloaded the page after a
 *     write; here the mount navigates within the SPA and asks Home to fetch the page again.
 *   - Approve / Reject on pending rows are rendered as links that open the item, the same as the
 *     classic "openOnly" rows (the decision is made on the item page).
 *   - Links resolve per widget (see ./links.ts): SPA routes carry data-spa, classic pages open
 *     in a new tab.
 */

/** tileLinks: tiles with several destinations, by tile key. */
type PageConfig = FullPageConfig & { tileLinks?: TileLinks };

interface PendingActions {
  approve: boolean;
  decline: boolean;
  approveLabel?: string;
  declineLabel?: string;
  /** The viewer signs on the item page, not here. */
  openOnly?: boolean;
}

interface PendingItem {
  kind: string;
  kindLabel: string;
  title: string;
  detail: string;
  property: string;
  amount: number | null;
  when: string | null;
  url: string;
  reportUrl: string;
  decisionKey?: string;
  actions?: PendingActions;
}

interface ProjectRow {
  id: string;
  viewUrl: string | null;
  source: "capex" | "rm";
  ticketNumber: string;
  propertyId: string;
  propertyName: string;
  propertyNumber: string;
  description: string;
  status: string;
  subStatus?: string;
  type: string;
  expectedDate: string;
  supervisor: string;
}

const KIND_COLORS: Record<string, string> = {
  capex: "#3b82f6",
  nextYear: "#3b82f6",
  revenue: "#3b82f6",
  solar: "#3b82f6",
  insurance: "#3b82f6",
  pca: "#3b82f6",
  rm: "#eab308",
  invoice: "#a855f7",
  ir: "#ef4444",
  completion: "#22c55e",
  siteAudit: "#22c55e",
  changeOrder: "#f97316",
  contractor: "#a855f7",
  actionItem: "#f97316",
};

/** Projects Search status labels that mean the project is closed. */
const CLOSED_STATUS_LABELS = ["Completed, pending invoice", "Cancelled", "Rejected", "Converted"];

/** In the form's order, the same list Projects Search offers. */
const STATUS_OPTIONS = [
  "Proposed not submitted",
  "Submitted for approval",
  "Approved",
  "RFP requested",
  "Assignment sent",
  "Contract sent",
  "Assigned",
  "Contracted",
  "Completed, pending verification",
  "Completed, invoiced",
  "Completed, closed",
  "Completed, pending invoice",
  "Cancelled",
  "Rejected",
  "Converted",
];

const PROJECTS_LIMIT = 60;
/** The two report tabs every org has (layout.ts BUILTIN_REPORTS). */
const BUILTIN_REPORT_IDS = ["propertyProjects", "supervisedProjects"];
/** Rows a project table shows before "Show all". */
const PROJECTS_PREVIEW = 8;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function esc(value: unknown): string {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function statusKey(label: string): string {
  return String(label || "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

/** Project status pills (the homepage's own map; see styles.css .fh2Status--*). */
const STATUS_TONES: Record<string, string> = {
  proposed: "proposed",
  proposednotsubmitted: "proposed",
  submitted: "submitted",
  submittedforapproval: "submitted",
  approved: "approved",
  approvednotawarded: "approved",
  outtobid: "out-to-bid",
  rfprequested: "out-to-bid",
  rfpsent: "out-to-bid",
  assignmentsent: "assignment-sent",
  contractsent: "contract-sent",
  assigned: "assigned",
  contracted: "contracted",
  bidawarded: "contracted",
  scheduled: "scheduled",
  jobdone: "job-done",
  jobdoneawaitingverification: "job-done",
  completedawaitingverification: "job-done",
  completedpendingverification: "job-done",
  invoiced: "invoiced",
  completedinvoiced: "invoiced",
  invoicesubmitted: "invoiced",
  paid: "paid",
  paidclosedout: "paid",
  completedclosed: "paid",
  complete: "completed",
  completed: "completed",
  workcompleteawaitinginvoice: "completed",
  completedpendinginvoice: "completed",
  cancelled: "cancelled",
  canceled: "cancelled",
  rejected: "rejected",
  converted: "converted",
};

function statusClass(label: string): string {
  return `fh2Status--${STATUS_TONES[statusKey(label)] || "other"}`;
}

function parseWhen(value: string | null | undefined): Date | null {
  if (!value) return null;
  const text = String(value).trim();
  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) return new Date(Number(us[3]), Number(us[1]) - 1, Number(us[2]));
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

function relativeTime(value: string | null | undefined): string {
  const date = parseWhen(value);
  if (!date) return "";
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (Math.abs(minutes) < 60) return minutes <= 1 ? "just now" : `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function shortDate(value: string | null | undefined): string {
  const date = parseWhen(value);
  if (!date) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** "Name - Number": the one format for a property everywhere on the homepage. */
function propertyDisplay(name: string | null | undefined, number: string | null | undefined): string {
  const n = String(name || "").trim();
  const num = String(number || "").trim();
  if (!n) return num;
  return num && num !== n ? `${n} - ${num}` : n;
}

function money(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "";
  return value.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

const CHECK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ARROW_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const EXPORT_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CHEVRON_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SORT_ARROW_SVG = `<svg class="fh2SortArrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function emptyGood(text: string): string {
  return `<div class="fh2Empty fh2Empty--good">${CHECK_SVG} ${esc(text)}</div>`;
}

function errorBox(message: string): string {
  return `<div class="fh2Error">${esc(message)}</div>`;
}

function viewAllHtml(link: HomeLink, label = "View all"): string {
  return link.href ? `<a class="fh2ViewAll"${anchorAttrs(link)}>${esc(label)} ${ARROW_SVG}</a>` : "";
}

function chipHtml(value: string, label: string, count: number | null, pressed: boolean): string {
  return `<button type="button" class="fh2Chip" data-value="${esc(value)}" aria-pressed="${pressed ? "true" : "false"}">${esc(label)}${
    count != null ? ` <small>${count}</small>` : ""
  }</button>`;
}

function bindChips(container: HTMLElement, onChange: (value: string) => void): void {
  container.addEventListener("click", (event) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>(".fh2Chip");
    if (!target || !container.contains(target)) return;
    container.querySelectorAll<HTMLButtonElement>(".fh2Chip").forEach((chip) => chip.setAttribute("aria-pressed", "false"));
    target.setAttribute("aria-pressed", "true");
    onChange(target.dataset.value || "");
  });
}

/** A translucent "working" layer over a card so an action never looks like nothing happened. */
function showOverlay(host: HTMLElement, text: string): () => void {
  host.classList.add("fh2HasOverlay");
  const layer = document.createElement("div");
  layer.className = "fh2Overlay";
  layer.setAttribute("role", "status");
  layer.innerHTML = `<span class="fh2Spinner" aria-hidden="true"></span><span>${esc(text)}</span>`;
  host.appendChild(layer);
  return () => {
    layer.remove();
    host.classList.remove("fh2HasOverlay");
  };
}

function sortableThHtml(key: string, label: string, activeKey: string | null, dir: 1 | -1, extraClass = ""): string {
  const active = activeKey === key;
  return `<th class="fh2Th fh2Th--sortable${active ? ` is-sorted is-${dir === -1 ? "desc" : "asc"}` : ""}${extraClass ? ` ${extraClass}` : ""}" data-sort="${esc(key)}" aria-sort="${
    active ? (dir === -1 ? "descending" : "ascending") : "none"
  }"><button type="button" class="fh2ThBtn" title="Sort by ${esc(label)}">${esc(label)}${SORT_ARROW_SVG}</button></th>`;
}

function cellHtml(value: string | null | undefined): string {
  const text = String(value || "").trim();
  return text ? `<span class="fh2Cell" title="${esc(text)}">${esc(text)}</span>` : `<span class="fh2Blank">—</span>`;
}

/** The ticket is never cut: widen its column to the longest rendered ticket when needed. */
function fitReportsTicketColumn(tableEl: HTMLTableElement | null): void {
  const th = tableEl?.querySelector<HTMLElement>("thead th");
  if (!tableEl || !th || th.getBoundingClientRect().width === 0) return;
  let need = 0;
  for (const td of tableEl.querySelectorAll<HTMLElement>("tbody td.fh2Ticket")) {
    const style = getComputedStyle(td);
    const text = (td.firstElementChild as HTMLElement | null)?.scrollWidth ?? 0;
    need = Math.max(need, text + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 2);
  }
  if (need <= th.getBoundingClientRect().width) return;
  tableEl.classList.add("fh2ReportsTable--fitTicket");
  tableEl.style.setProperty("--fh2-ticket-w", `${Math.ceil(need)}px`);
}

function projectRowHtml(row: ProjectRow, index: number): string {
  const ticketText = String(row.ticketNumber || "").trim();
  const link = row.viewUrl ? projectLink(row.viewUrl, row.source) : NO_LINK;
  const ticket =
    link.href && ticketText
      ? `<a class="fh2TicketLink fh2Cell"${anchorAttrs(link)} title="${esc(ticketText)}">${esc(ticketText)}</a>`
      : cellHtml(ticketText);
  const property = propertyDisplay(row.propertyName, row.propertyNumber);
  const classes = [link.href ? "is-link" : "", index % 2 === 1 ? "is-striped" : ""].filter(Boolean).join(" ");
  return `
    <tr${classes ? ` class="${classes}"` : ""}${rowAttrs(link)}>
      <td class="fh2Ticket">${ticket}</td>
      <td class="fh2Desc">${cellHtml(row.description)}</td>
      <td>${cellHtml(property)}</td>
      <td class="fh2Nowrap"><span class="fh2Status ${statusClass(row.status)}">${esc(statusStyle("project", row.status || "")?.label || row.status || "—")}</span></td>
      <td>${cellHtml(row.subStatus)}</td>
      <td>${cellHtml(`${row.source === "capex" ? "CapEx" : "R&M"}${row.type ? ` · ${row.type}` : ""}`)}</td>
      <td>${cellHtml(row.expectedDate)}</td>
    </tr>`;
}

/** A pending / incident / vendor row: colored bar, title, meta, side text and an open chevron. */
function plainRowHtml(opts: { color: string; link: HomeLink; title: string; metaHtml: string; side: string }): string {
  const linked = !!opts.link.href;
  const title = linked ? `<a${anchorAttrs(opts.link)}>${esc(opts.title)}</a>` : esc(opts.title);
  return `
    <div class="fh2PendRow${linked ? " is-link" : ""}" style="--kind:${esc(opts.color)}"${rowAttrs(opts.link)}>
      <span class="fh2PendBar" aria-hidden="true"></span>
      <span class="fh2PendMain">
        <span class="fh2PendTitle">${title}</span>
        <span class="fh2PendMeta">${opts.metaHtml}</span>
      </span>
      <span class="fh2PendSide">${opts.side}${linked ? `<a class="fh2PendOpen"${anchorAttrs(opts.link)} aria-label="Open">${CHEVRON_SVG}</a>` : ""}</span>
    </div>`;
}

// ---------------------------------------------------------------------------
// CSV export of a report tab (a read: every row matching its filters)
// ---------------------------------------------------------------------------

interface ExportRow extends ProjectRow {
  priority?: string;
  asset?: string;
  assignedContractor?: string;
  budget?: number | null;
  estimate?: number | null;
  finalCost?: number | null;
  pendingWith?: string;
  createdDate?: string;
  createdBy?: string;
  completionDate?: string;
}

const EXPORT_COLUMNS: Array<{ label: string; cell: (row: ExportRow) => string }> = [
  { label: "Project link", cell: (row) => (row.viewUrl ? classicUrl(row.viewUrl) : "") },
  { label: "Ticket #", cell: (row) => row.ticketNumber || "" },
  { label: "Property", cell: (row) => propertyDisplay(row.propertyName, row.propertyNumber) },
  { label: "Source", cell: (row) => (row.source === "rm" ? "R&M" : "Capex") },
  { label: "Project", cell: (row) => row.description || "" },
  { label: "Status", cell: (row) => row.status || "" },
  { label: "Type", cell: (row) => row.type || "" },
  { label: "Priority", cell: (row) => row.priority || "" },
  { label: "Asset", cell: (row) => row.asset || "" },
  { label: "Supervisor", cell: (row) => row.supervisor || "" },
  { label: "Assigned contractor", cell: (row) => row.assignedContractor || "" },
  { label: "Expected date", cell: (row) => row.expectedDate || "" },
  { label: "Budget", cell: (row) => (row.budget == null ? "" : String(row.budget)) },
  { label: "Estimate", cell: (row) => (row.estimate == null ? "" : String(row.estimate)) },
  { label: "Final cost", cell: (row) => (row.finalCost == null ? "" : String(row.finalCost)) },
  { label: "Pending with", cell: (row) => row.pendingWith || "" },
  { label: "Created", cell: (row) => row.createdDate || "" },
  { label: "Created by", cell: (row) => row.createdBy || "" },
  { label: "Completion date", cell: (row) => row.completionDate || "" },
  { label: "Sub status", cell: (row) => row.subStatus || "" },
];

/** A spreadsheet runs a cell starting with one of these as a formula. */
function csvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function buildCsv(rows: ExportRow[]): string {
  const header = EXPORT_COLUMNS.map((column) => csvField(column.label)).join(",");
  const body = rows.map((row) => EXPORT_COLUMNS.map((column) => csvField(column.cell(row))).join(","));
  return [header, ...body].join("\r\n");
}

function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function fileSlug(name: string): string {
  return (
    String(name || "report")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "report"
  );
}

// ---------------------------------------------------------------------------
// Property picker (the Reports widget's property filter)
// ---------------------------------------------------------------------------

interface PropertyChoice {
  id: string;
  label: string;
}

const PROPERTY_LIST_MAX = 60;

interface PropertyPicker {
  /** Re-read the choices (after more rows loaded) and keep the current selection if it still exists. */
  refresh(): void;
  /** Select by id without firing onChange ("" clears). */
  set(id: string): void;
}

function initPropertyPicker(
  host: HTMLElement,
  choices: () => PropertyChoice[],
  initialId: string,
  onChange: (id: string) => void,
  options: { placeholder: string },
  timers: Set<number>,
): PropertyPicker {
  const noop: PropertyPicker = { refresh: () => undefined, set: () => undefined };
  const input = host.querySelector<HTMLInputElement>('[data-role="property-search"]');
  const list = host.querySelector<HTMLElement>('[data-role="property-list"]');
  const clear = host.querySelector<HTMLButtonElement>('[data-role="property-clear"]');
  if (!input || !list || !clear) return noop;
  let properties = choices();
  let selected: PropertyChoice | null = properties.find((p) => p.id === initialId) || null;
  let matches: PropertyChoice[] = [];
  let highlighted = -1;
  let closeTimer = 0;

  const commit = (choice: PropertyChoice | null) => {
    selected = choice;
    input.value = choice ? choice.label : "";
    clear.hidden = !choice;
    onChange(choice ? choice.id : "");
  };
  const close = () => {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    highlighted = -1;
  };
  const renderList = () => {
    const query = input.value.trim().toLowerCase();
    matches = (query ? properties.filter((p) => p.label.toLowerCase().includes(query)) : properties).slice(0, PROPERTY_LIST_MAX);
    if (!matches.length) {
      list.innerHTML = `<div class="fh2ComboEmpty">No property matches "${esc(input.value.trim())}".</div>`;
    } else {
      list.innerHTML = matches
        .map(
          (p, index) =>
            `<div class="fh2ComboOpt${index === highlighted ? " is-active" : ""}${selected && selected.id === p.id ? " is-selected" : ""}" role="option" data-role="property-option" data-id="${esc(p.id)}" aria-selected="${
              selected && selected.id === p.id ? "true" : "false"
            }">${esc(p.label)}</div>`,
        )
        .join("");
    }
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };
  const open = () => {
    window.clearTimeout(closeTimer);
    highlighted = -1;
    renderList();
  };

  input.placeholder = options.placeholder;
  input.disabled = false;
  if (selected) {
    input.value = selected.label;
    clear.hidden = false;
  }

  input.addEventListener("focus", () => {
    input.select();
    open();
  });
  input.addEventListener("input", () => {
    highlighted = -1;
    renderList();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) open();
      if (!matches.length) return;
      highlighted = event.key === "ArrowDown" ? (highlighted + 1) % matches.length : (highlighted - 1 + matches.length) % matches.length;
      renderList();
      const active = list.querySelector<HTMLElement>(".fh2ComboOpt.is-active");
      if (active) active.scrollIntoView({ block: "nearest" });
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const pick = highlighted >= 0 ? matches[highlighted] : matches.length === 1 ? matches[0] : null;
      if (pick) {
        commit(pick);
        close();
      }
      return;
    }
    if (event.key === "Escape") {
      close();
      input.value = selected ? selected.label : "";
    }
  });
  input.addEventListener("blur", () => {
    // Give a click on an option time to land before the list closes.
    closeTimer = window.setTimeout(() => {
      timers.delete(closeTimer);
      close();
      input.value = selected ? selected.label : "";
    }, 160);
    timers.add(closeTimer);
  });
  list.addEventListener("mousedown", (event) => {
    const option = (event.target as HTMLElement).closest<HTMLElement>('[data-role="property-option"]');
    if (!option) return;
    event.preventDefault();
    const pick = properties.find((p) => p.id === option.dataset.id);
    if (pick) commit(pick);
    close();
  });
  clear.addEventListener("click", () => {
    commit(null);
    input.focus();
  });
  return {
    refresh() {
      properties = choices();
      if (selected && !properties.some((p) => p.id === selected!.id)) selected = null;
      if (!list.hidden) renderList();
    },
    set(id) {
      properties = choices();
      selected = properties.find((p) => p.id === id) || null;
      input.value = selected ? selected.label : "";
      clear.hidden = !selected;
    },
  };
}

// ---------------------------------------------------------------------------
// Reports widget types
// ---------------------------------------------------------------------------

type BuiltinReportId = "propertyProjects" | "supervisedProjects";

interface CatalogReport {
  id: string;
  name: string;
  description: string;
  kind: "builtin" | "preset" | "shared";
  tab: "all" | "capex" | "rm";
  view: Record<string, unknown> | null;
}

interface ReportsState {
  rows: ProjectRow[];
  total: number;
  type: "" | "capex" | "rm";
  status: string;
  subStatus: string;
  property: string;
  expanded: boolean;
  loaded: boolean;
  sortKey: string | null;
  sortDir: 1 | -1;
}

const REPORT_COLUMNS: Array<{ key: string; label: string }> = [
  { key: "ticketNumber", label: "Ticket #" },
  { key: "description", label: "Description" },
  { key: "propertyName", label: "Property" },
  { key: "status", label: "Status" },
  { key: "subStatus", label: "Sub status" },
  { key: "type", label: "Project type" },
  { key: "expectedDate", label: "Expected Date" },
];

interface BuiltinYear {
  from: string;
  to: string;
  label: string;
}

function readBuiltinYear(value: any): BuiltinYear | null {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!value || !iso.test(String(value.from || "")) || !iso.test(String(value.to || ""))) return null;
  return { from: value.from, to: value.to, label: String(value.label || "") };
}

interface IncidentRow {
  id: string;
  ticket: string;
  type: string;
  description: string;
  urgent: boolean;
  submitted: boolean;
  status: string;
  pendingWith: string;
  when: string | null;
  property: string;
  propertyId: string;
  url: string;
}

interface VendorIssue {
  code: string;
  label: string;
  state: "expired" | "expiring" | "packet";
  date: string | null;
  days: number | null;
}

interface VendorRow {
  id: string;
  name: string;
  url: string;
  issues: VendorIssue[];
}

interface BudgetRow {
  id: string;
  label: string;
  url: string;
  planned: number;
  committed: number;
  spent: number;
  count: number;
}

interface NotificationRow {
  relId: string;
  subject: string;
  content: string;
  date: string;
  time: string;
  actionUrl: string;
}

function vendorWorst(row: VendorRow): VendorIssue["state"] {
  if (row.issues.some((i) => i.state === "expired")) return "expired";
  if (row.issues.some((i) => i.state === "expiring")) return "expiring";
  return "packet";
}

function vendorIssueHtml(issue: VendorIssue): string {
  if (issue.state === "packet") return `<span class="fh2Status fh2Status--pending">Packet incomplete</span>`;
  const days = issue.days == null ? 0 : issue.days;
  const when = days < 0 ? `expired ${-days}d ago` : days === 0 ? "expires today" : `expires in ${days}d`;
  return `<span class="fh2Status ${issue.state === "expired" ? "fh2Status--bad" : "fh2Status--warn"}" title="${esc(issue.date || "")}">${esc(issue.label)}: ${esc(when)}</span>`;
}

function vendorRowHtml(row: VendorRow): string {
  const worst = vendorWorst(row);
  const color = worst === "expired" ? "#ef4444" : worst === "expiring" ? "#f97316" : "#eab308";
  const soonest = row.issues.filter((i) => typeof i.days === "number").map((i) => i.days as number);
  const side = soonest.length ? esc(shortDate(row.issues.find((i) => i.days === Math.min(...soonest))?.date)) : "";
  // The contractor opens in the SPA staff view (by its record id); classic when there is none.
  const link = row.id ? spaLink(contractorPath(row.id)) : genericLink(row.url);
  return plainRowHtml({ color, link, title: row.name, metaHtml: row.issues.map(vendorIssueHtml).join(""), side });
}

function incidentRowHtml(row: IncidentRow): string {
  const color = row.urgent ? "#ef4444" : "#f97316";
  const title = [row.ticket, row.type || row.description || "Incident report"].filter(Boolean).join(" · ");
  const pill = row.submitted
    ? `<span class="fh2Status fh2Status--active">${esc(row.status || "In progress")}</span>`
    : `<span class="fh2Status fh2Status--pending">Not submitted</span>`;
  const meta = [row.property, row.pendingWith ? `Pending with ${row.pendingWith}` : ""].filter(Boolean);
  return plainRowHtml({
    color,
    link: incidentLink(row.url),
    title,
    metaHtml: `${row.urgent ? `<span class="fh2Kind fh2Kind--urgent">Urgent</span>` : ""}${pill}${meta.map((m) => `<span>${esc(m)}</span>`).join("")}`,
    side: esc(shortDate(row.when)),
  });
}

/**
 * Read-only pending row. Approve / Reject render as links to the item (the classic "openOnly"
 * form), so the decision is made on the item's own page; no decision is posted from here.
 */
function pendingRowHtml(item: PendingItem): string {
  const color = KIND_COLORS[item.kind] || "#3b82f6";
  const meta = [item.property, money(item.amount), item.detail].filter(Boolean);
  // A vendor approval opens the contractor in the SPA staff view (its record id is in the decision key).
  const vendorId = item.kind === "contractor" ? contractorIdFromDecisionKey(item.decisionKey) : "";
  const link = vendorId ? spaLink(contractorPath(vendorId)) : pendingLink(item.kind, item.url || item.reportUrl || "");
  const linked = !!link.href;
  const title = esc(item.title || item.kindLabel);
  const raw = item.url || item.reportUrl || "";
  // Sign-off happens on the item's classic page (the SPA entry page does not sign yet).
  const signLink = genericLink(raw);
  const actions = item.actions && (item.decisionKey || item.actions.openOnly) && signLink.href ? item.actions : null;
  const button = (role: "approve" | "decline", label: string) =>
    `<a class="fh2Btn fh2Btn--${role}"${anchorAttrs(signLink)} title="Open to ${role === "approve" ? "approve" : "reject"}">${esc(label)}</a>`;
  const buttons = actions
    ? `<span class="fh2PendActions">${actions.approve ? button("approve", actions.approveLabel || "Approve") : ""}${
        actions.decline ? button("decline", actions.declineLabel || "Reject") : ""
      }</span>`
    : "";
  return `
    <div class="fh2PendRow${linked ? " is-link" : ""}" style="--kind:${esc(color)}"${rowAttrs(link)}>
      <span class="fh2PendBar" aria-hidden="true"></span>
      <span class="fh2PendMain">
        <span class="fh2PendTitle">${linked ? `<a${anchorAttrs(link)}>${title}</a>` : title}</span>
        <span class="fh2PendMeta"><span class="fh2Kind">${esc(item.kindLabel)}</span>${meta.map((part) => `<span>${esc(part)}</span>`).join("")}</span>
      </span>
      <span class="fh2PendSide">${esc(relativeTime(item.when))}${buttons}${
        linked ? `<a class="fh2PendOpen"${anchorAttrs(link)} aria-label="Open">${CHEVRON_SVG}</a>` : ""
      }</span>
    </div>`;
}

function notificationRowHtml(n: NotificationRow): string {
  const link = genericLink(n.actionUrl);
  const linked = !!link.href;
  return `
    <div class="fh2NotifRow${linked ? " is-link" : ""}" data-notif-rel-id="${esc(n.relId)}"${rowAttrs(link)}>
      <span class="fh2NotifDot" aria-hidden="true"></span>
      <div class="fh2NotifMain">
        ${linked ? `<a class="fh2NotifSubject"${anchorAttrs(link)}>${esc(n.subject)}</a>` : `<div class="fh2NotifSubject">${esc(n.subject)}</div>`}
        ${n.content ? `<div class="fh2NotifContent">${esc(n.content)}</div>` : ""}
        <div class="fh2NotifWhen">${esc(n.date)}${n.time ? ` · ${esc(n.time)}` : ""}</div>
      </div>
      <button type="button" class="fh2IconBtn fh2NotifMarkRead" data-notif-rel-id="${esc(n.relId)}" title="Mark read" aria-label="Mark read">${CHECK_SVG}</button>
    </div>`;
}

/** The notification badge cache the classic shell keeps; cleared after a mark read, as classic does. */
export function clearNotificationCache(): void {
  try {
    const cache = JSON.parse(sessionStorage.getItem("bs_notif_cache") || "{}");
    delete cache.internalNotifications;
    sessionStorage.setItem("bs_notif_cache", JSON.stringify(cache));
  } catch {
    /* ignore */
  }
}

function budgetBarHtml(row: BudgetRow): string {
  const planned = row.planned > 0 ? row.planned : 0;
  const pct = (value: number) => (planned > 0 ? Math.min(100, Math.round((value / planned) * 100)) : 0);
  const over = planned > 0 && row.spent > planned;
  const title = planned > 0 ? `${pct(row.spent)}% of planned spent, ${pct(row.committed)}% committed` : "No planned amount";
  return `<div class="fh2Bar${over ? " is-over" : ""}" title="${esc(title)}"><span class="fh2Bar__committed" style="width:${pct(row.committed)}%"></span><span class="fh2Bar__spent" style="width:${pct(row.spent)}%"></span></div>`;
}

function budgetRowHtml(row: BudgetRow, total = false): string {
  const link = row.url && !total ? propertyLink(row.url) : NO_LINK;
  const label = link.href ? `<a${anchorAttrs(link)}>${esc(row.label)}</a>` : esc(row.label);
  return `
    <tr class="${total ? "fh2BudgetTotals" : link.href ? "is-link" : ""}"${rowAttrs(link)}>
      <td class="fh2Ticket">${label}</td>
      <td class="fh2Nowrap fh2Money fh2Muted">${row.count}</td>
      <td class="fh2Nowrap fh2Money">${esc(money(row.planned))}</td>
      <td class="fh2Nowrap fh2Money">${esc(money(row.committed))}</td>
      <td class="fh2Nowrap fh2Money${row.planned > 0 && row.spent > row.planned ? " fh2Money--over" : ""}">${esc(money(row.spent))}</td>
      <td class="fh2BarCell">${budgetBarHtml(row)}</td>
    </tr>`;
}

// ---------------------------------------------------------------------------
// Mount
// ---------------------------------------------------------------------------

/**
 * Fill the Homepage 2.0 shell already injected under `root`. Returns a dispose that aborts
 * every in-flight read and clears timers; listeners live on nodes under `root`, which the
 * caller removes.
 */
export interface HomeV2Options {
  /** The SPA URL's query when the page mounted. */
  search: string;
  navigate: (path: string) => void;
  reload: () => void;
}

export function mountHomeV2(root: HTMLElement, opts: HomeV2Options): () => void {
  const page = root.querySelector<HTMLElement>("#fh2Root");
  const configNode = root.querySelector<HTMLElement>("#fh2Config");
  if (!page || !configNode) return () => undefined;
  let config: PageConfig;
  try {
    config = JSON.parse(configNode.textContent || "null");
  } catch {
    return () => undefined;
  }
  if (!config) return () => undefined;

  const abort = new AbortController();
  const timers = new Set<number>();
  let disposed = false;
  let builtinYear: BuiltinYear | null = null;
  /** The org's sub statuses; empty where it has none, and then there is no filter. */
  let subStatusNames: string[] = [];

  const disposers: Array<() => void> = [];
  // Template previews and arrange mode: widget reads answer with sample data (admins only, as classic).
  const sampleMode = !!(config.layout.sample && config.user.canConfigure);

  async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
    if (sampleMode && (!init || !init.method || init.method === "GET")) {
      const sample = sampleResponse(url, config.endpoints);
      if (sample !== undefined) return sample as T;
    }
    const res = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" }, signal: abort.signal, ...init });
    const text = await res.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!res.ok) {
      const message = body && typeof body.error === "string" ? body.error : `${res.status} ${res.statusText}`;
      throw new Error(message || "Request failed");
    }
    if (body && typeof body === "object" && typeof body.error === "string" && body.error) throw new Error(body.error);
    return body as T;
  }

  const widget = (id: WidgetId) => page.querySelector<HTMLElement>(`.fh2Widget[data-widget="${id}"]`);

  const setCount = (id: string, count: number) => {
    const node = root.querySelector<HTMLElement>(`#${id}`);
    if (!node) return;
    node.textContent = String(count);
    node.hidden = false;
    node.classList.toggle("fh2Count--zero", count === 0);
  };

  /** After an await: stop if unmounted (also covers the abort). */
  const gone = () => disposed;

  // ---- Notifications: rows, then Mark read / Mark all read (/b/notifications, as classic) ----
  async function initNotifications(): Promise<void> {
    const host = widget("notifications");
    const list = host?.querySelector<HTMLElement>('[data-role="notif-list"]');
    const actions = host?.querySelector<HTMLElement>('[data-role="notif-actions"]');
    if (!host || !list) return;
    type Payload = { rows: NotificationRow[]; total: number; wired: boolean };
    let payload: Payload;
    try {
      payload = await fetchJson<Payload>(`${config.endpoints.homepage}?action=notifications`);
    } catch (err: any) {
      if (gone()) return;
      list.innerHTML = errorBox(`Notifications could not load: ${err.message}`);
      return;
    }
    if (gone()) return;
    if (!payload.wired) {
      list.innerHTML = `<div class="fh2Empty">Notifications are not set up on this org yet.</div>`;
      return;
    }
    const rows = payload.rows || [];
    let remaining = payload.total || rows.length;
    setCount("fh2NotifCount", remaining);
    list.innerHTML = rows.length ? rows.map(notificationRowHtml).join("") : emptyGood("You're all caught up.");
    if (actions && rows.length) actions.innerHTML = `<button type="button" class="fh2LinkBtn" id="fh2NotifMarkAll">Mark all read</button>`;
    const markAll = actions?.querySelector<HTMLButtonElement>("#fh2NotifMarkAll") || null;
    const notificationsUrl = config.endpoints.notifications || "/b/notifications";

    const refreshEmpty = () => {
      setCount("fh2NotifCount", Math.max(0, remaining));
      if (list.querySelectorAll(".fh2NotifRow").length === 0) {
        list.innerHTML = emptyGood("You're all caught up.");
        if (markAll) markAll.remove();
      }
    };
    const removeRow = (row: HTMLElement) => {
      row.classList.add("is-leaving");
      const id = window.setTimeout(() => {
        timers.delete(id);
        row.remove();
        refreshEmpty();
      }, 180);
      timers.add(id);
    };
    // Sample rows (previews) are not real notifications: nothing is posted for them.
    const post = (url: string) =>
      sampleMode ? Promise.resolve(new Response("Success")) : fetch(url, { method: "POST", credentials: "same-origin" });

    list.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>(".fh2NotifMarkRead");
      if (!button) return;
      event.preventDefault();
      const relId = button.dataset.notifRelId;
      if (!relId) return;
      button.disabled = true;
      const hide = showOverlay(host, "Marking notification read…");
      post(`${notificationsUrl}?action=markRead&entryId=${encodeURIComponent(relId)}`)
        .then((res) => {
          if (!res.ok) throw new Error("markRead failed");
          clearNotificationCache();
          remaining -= 1;
          const row = button.closest<HTMLElement>(".fh2NotifRow");
          if (row) removeRow(row);
        })
        .catch((err) => {
          console.error("fh2 markRead:", err);
          button.disabled = false;
        })
        .finally(hide);
    });

    if (markAll) {
      markAll.addEventListener("click", () => {
        markAll.disabled = true;
        const hide = showOverlay(host, "Marking all notifications read…");
        post(`${notificationsUrl}?action=markAllRead`)
          .then((res) => {
            if (!res.ok) throw new Error("markAllRead failed");
            clearNotificationCache();
            remaining = 0;
            list.querySelectorAll<HTMLElement>(".fh2NotifRow").forEach(removeRow);
          })
          .catch((err) => {
            console.error("fh2 markAllRead:", err);
            markAll.disabled = false;
          })
          .finally(hide);
      });
    }
  }

  // ---- Pending actions (read-only) ----
  async function initPendingActions(): Promise<void> {
    const host = widget("pendingActions");
    const list = host?.querySelector<HTMLElement>('[data-role="pending-list"]');
    const chips = host?.querySelector<HTMLElement>('[data-role="pending-filters"]');
    if (!host || !list || !chips) return;
    const errors: string[] = [];
    type PendingPayload = { items: PendingItem[]; truncated?: boolean };
    const [approvals, actionItems] = await Promise.all<PendingPayload>([
      fetchJson<PendingPayload>(`${config.endpoints.homepage}?action=listPendingTasks`).catch((err) => {
        errors.push(`Approvals could not load: ${err.message}`);
        return { items: [] };
      }),
      fetchJson<PendingPayload>(`${config.endpoints.homepage}?action=actionItems`).catch((err) => {
        errors.push(`Action items could not load: ${err.message}`);
        return { items: [] };
      }),
    ]);
    if (gone()) return;
    const items: PendingItem[] = [...(approvals.items || []), ...(actionItems.items || [])];
    items.sort((a, b) => (parseWhen(b.when)?.getTime() ?? 0) - (parseWhen(a.when)?.getTime() ?? 0));
    const kinds = new Map<string, { label: string; count: number }>();
    for (const item of items) {
      const entry = kinds.get(item.kind) || { label: item.kindLabel, count: 0 };
      entry.count += 1;
      kinds.set(item.kind, entry);
    }
    let activeKind = "";
    if (kinds.size > 1) {
      chips.innerHTML =
        chipHtml("", "All", items.length, true) +
        Array.from(kinds.entries())
          .map(([kind, meta]) => chipHtml(kind, meta.label, meta.count, false))
          .join("");
      chips.hidden = false;
    }
    const render = () => {
      setCount("fh2PendingCount", items.length);
      const body = items.length
        ? items.map((item) => (!activeKind || item.kind === activeKind ? pendingRowHtml(item) : "")).join("")
        : emptyGood("Nothing waiting on you.");
      const truncated = Boolean(approvals.truncated || actionItems.truncated);
      list.innerHTML =
        errors.map(errorBox).join("") +
        (body.trim() ? body : emptyGood("Nothing of this kind is waiting on you.")) +
        (truncated ? `<div class="fh2Empty">Showing the most recent items. Open View all for the rest.</div>` : "");
    };
    bindChips(chips, (value) => {
      activeKind = value;
      render();
    });
    render();
  }

  // ---- Reports ----
  function supervisorFilterName(): string {
    return (config.user.supervisorName || "").trim();
  }

  function builtinView(id: BuiltinReportId, state: ReportsState): string {
    const filters: Record<string, unknown> = {
      statuses: state.status && state.status !== "open" && state.status !== "all" ? [state.status] : [],
      subStatuses: state.subStatus ? [state.subStatus] : [],
      types: [],
      properties: state.property ? [state.property] : [],
      supervisors: id === "supervisedProjects" && supervisorFilterName() ? [supervisorFilterName()] : [],
      priorities: [],
      assets: [],
      unitIds: [],
      peopleIds: [],
      ownershipEntities: [],
      expectedDateFrom: builtinYear ? builtinYear.from : "",
      expectedDateTo: builtinYear ? builtinYear.to : "",
    };
    if (state.status === "open") filters.excluded = { statuses: CLOSED_STATUS_LABELS };
    return JSON.stringify({
      source: state.type || "all",
      sortKey: state.sortKey || "expectedDate",
      sortDir: state.sortKey ? state.sortDir : -1,
      filters,
      search: "",
      searchKeys: [],
    });
  }

  /** Projects Search with the built-in tab's filters in its URL keys (see the classic client). */
  function builtinViewAllUrl(id: BuiltinReportId, state: ReportsState): string {
    const base = config.links.projectsSearch;
    if (!base) return "";
    const params = new URLSearchParams();
    params.set("report", state.type === "capex" ? "preset-capex-all" : state.type === "rm" ? "preset-rm-all" : "new");
    if (id === "supervisedProjects" && supervisorFilterName()) params.append("supervisor", supervisorFilterName());
    if (state.status === "open") for (const label of CLOSED_STATUS_LABELS) params.append("not-status", label);
    else if (state.status && state.status !== "all") params.append("status", state.status);
    if (state.subStatus) params.append("subStatus", state.subStatus);
    if (state.property) params.append("property", state.property);
    params.set("from", builtinYear ? builtinYear.from : "");
    if (builtinYear) params.set("to", builtinYear.to);
    return base + (base.includes("?") ? "&" : "?") + params.toString();
  }

  function savedViewAllUrl(reportId: string): string {
    const base = config.links.projectsSearch;
    if (!base) return "";
    return `${base}${base.includes("?") ? "&" : "?"}report=${encodeURIComponent(reportId)}`;
  }

  function savedView(report: CatalogReport, state: ReportsState): string {
    const view = report.view || {};
    return JSON.stringify({
      source: (view.source as string) || report.tab || "all",
      sortKey: state.sortKey || (view.sortKey === undefined ? null : view.sortKey),
      sortDir: state.sortKey ? state.sortDir : view.sortDir === -1 ? -1 : 1,
      filters: view.filters || {},
      search: "",
      searchKeys: [],
    });
  }

  async function loadSupervisedScope(slot: HTMLElement): Promise<void> {
    try {
      const scope = await fetchJson<{ total: number; visible: number; hidden: number; hiddenProperties: { label: string; count: number }[] }>(
        `${config.endpoints.homepage}?action=supervisedScope`,
      );
      if (gone() || !scope.hidden) return;
      const names = scope.hiddenProperties.map((p) => p.label).filter(Boolean);
      slot.innerHTML = `<div class="fh2ScopeNote"><strong>${scope.hidden}</strong> ${
        scope.hidden === 1 ? "project you supervise is" : "projects you supervise are"
      } on ${scope.hiddenProperties.length === 1 ? "a property" : "properties"} outside your access${
        names.length ? `: ${esc(names.join(", "))}` : ""
      }. Ask an admin to add ${scope.hiddenProperties.length === 1 ? "it" : "them"} to your profile to see ${scope.hidden === 1 ? "it" : "them"} here.</div>`;
      slot.dataset.loaded = "1";
    } catch (err) {
      if (!gone()) console.warn("home supervisedScope:", err);
    }
  }

  /** Reports shared with everyone on Projects Search. Private reports are left out. */
  async function loadSharedReports(): Promise<CatalogReport[]> {
    try {
      const payload = await fetchJson<{ reports: any[]; subStatuses?: string[] }>(`${config.endpoints.projectsSearch}?action=listReports`);
      subStatusNames = Array.isArray(payload.subStatuses) ? payload.subStatuses : [];
      return (payload.reports || [])
        .filter((r) => r && r.source === "org" && typeof r.id === "string" && r.snapshot && typeof r.snapshot === "object")
        .map((r) => {
          const snapshot = r.snapshot as Record<string, unknown>;
          const tab = snapshot.tab === "capex" || snapshot.tab === "rm" ? snapshot.tab : "all";
          return {
            id: r.id,
            name: String(r.name || r.id),
            description: "Shared with everyone on Projects Search",
            kind: "shared" as const,
            tab,
            view: { source: tab, sortKey: snapshot.sortKey ?? null, sortDir: snapshot.sortDir ?? 1, filters: snapshot.filters || {} },
          };
        });
    } catch (err) {
      if (!gone()) console.warn("home listReports:", err);
      return [];
    }
  }

  async function loadReportCatalog(): Promise<Map<string, CatalogReport>> {
    const [catalog, shared] = await Promise.all([
      fetchJson<{ reports: CatalogReport[]; budgetYear?: unknown }>(`${config.endpoints.homepage}?action=reportCatalog`).then((p) => {
        builtinYear = readBuiltinYear(p.budgetYear);
        return p.reports || [];
      }),
      loadSharedReports(),
    ]);
    return new Map([...catalog, ...shared].map((r) => [r.id, r] as const));
  }

  async function exportReport(host: HTMLElement, name: string, url: string): Promise<void> {
    const hide = showOverlay(host, "Preparing the export…");
    try {
      const payload = await fetchJson<{ projects: ExportRow[] }>(url);
      if (gone()) return;
      const rows = Array.isArray(payload.projects) ? payload.projects : [];
      const stamp = new Date().toISOString().slice(0, 10);
      downloadCsv(`${fileSlug(name)}-${stamp}.csv`, buildCsv(rows));
    } catch (err: any) {
      if (!gone()) window.alert(`Could not export: ${err.message}`);
    } finally {
      hide();
    }
  }

  async function initReportsWidget(): Promise<void> {
    const host = widget("reports");
    if (!host) return;
    const tabsEl = host.querySelector<HTMLElement>('[data-role="report-tabs"]');
    const scopeNote = host.querySelector<HTMLElement>('[data-role="scope-note"]');
    const table = host.querySelector<HTMLElement>('[data-role="table"]');
    const toolbar = host.querySelector<HTMLElement>('[data-role="toolbar"]');
    const typeChips = host.querySelector<HTMLElement>('[data-role="type-chips"]');
    const statusSelect = host.querySelector<HTMLSelectElement>('[data-role="status-select"]');
    const propertyFilter = host.querySelector<HTMLElement>('[data-role="property-filter"]');
    const foot = host.querySelector<HTMLElement>('[data-role="foot"]');
    const viewAllSlot = host.querySelector<HTMLElement>('[data-role="view-all"]');
    if (!tabsEl || !table || !toolbar || !typeChips || !statusSelect || !propertyFilter || !foot) return;

    let catalog: Map<string, CatalogReport>;
    try {
      catalog = await loadReportCatalog();
    } catch (err: any) {
      if (!gone()) table.innerHTML = errorBox(`Reports could not load: ${err.message}`);
      return;
    }
    if (gone()) return;
    const wanted = config.layout.reports && config.layout.reports.length ? config.layout.reports : BUILTIN_REPORT_IDS;
    let reports = wanted.map((id) => catalog.get(id)).filter((r): r is CatalogReport => !!r);
    if (!reports.length) reports = BUILTIN_REPORT_IDS.map((id) => catalog.get(id)).filter((r): r is CatalogReport => !!r);
    if (!reports.length) {
      table.innerHTML = `<div class="fh2Empty">No reports are set up for your homepage.</div>`;
      return;
    }

    const subStatusSelect = subStatusNames.length ? document.createElement("select") : null;
    const states = new Map<string, ReportsState>();
    const stateOf = (report: CatalogReport): ReportsState => {
      let state = states.get(report.id);
      if (!state) {
        state = { rows: [], total: 0, type: "", status: "open", subStatus: "", property: "", expanded: false, loaded: false, sortKey: null, sortDir: 1 };
        states.set(report.id, state);
      }
      return state;
    };
    const effectiveSort = (report: CatalogReport, state: ReportsState): { key: string | null; dir: 1 | -1 } => {
      if (state.sortKey) return { key: state.sortKey, dir: state.sortDir };
      if (report.kind === "builtin") return { key: "expectedDate", dir: -1 };
      const view = report.view || {};
      return { key: typeof view.sortKey === "string" ? view.sortKey : null, dir: view.sortDir === -1 ? -1 : 1 };
    };
    const properties = new Map<string, string>();
    const propertyChoices = (): PropertyChoice[] =>
      Array.from(properties.entries())
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([name, label]) => ({ id: name, label }));
    let propertyPicker: PropertyPicker = { refresh: () => undefined, set: () => undefined };
    let active = reports[0];
    let loadSeq = 0;

    const sourceParam = (report: CatalogReport, state: ReportsState): string =>
      report.kind === "builtin" ? state.type : report.tab === "all" ? "" : report.tab;
    const viewFor = (report: CatalogReport, state: ReportsState): string =>
      report.kind === "builtin" ? builtinView(report.id as BuiltinReportId, state) : savedView(report, state);
    const searchUrl = (report: CatalogReport, state: ReportsState, limit: number | null): string =>
      `${config.endpoints.projectsSearch}?offset=0${limit ? `&limit=${limit}` : ""}${sourceParam(report, state) ? `&source=${sourceParam(report, state)}` : ""}&view=${encodeURIComponent(
        viewFor(report, state),
      )}`;
    const viewAllFor = (report: CatalogReport, state: ReportsState): HomeLink =>
      genericLink(report.kind === "builtin" ? builtinViewAllUrl(report.id as BuiltinReportId, state) : savedViewAllUrl(report.id));
    const emptyText = (report: CatalogReport, state: ReportsState): string => {
      if (report.kind !== "builtin") return "No projects in this report.";
      const noFilter = state.status === "open" && !state.type && !state.subStatus && !state.property;
      if (!noFilter) return "No projects match these filters.";
      return report.id === "supervisedProjects" ? "No open projects where you are the supervisor." : "No open projects on your properties.";
    };

    const renderTabs = () => {
      if (reports.length < 2) {
        tabsEl.hidden = true;
        return;
      }
      tabsEl.innerHTML = reports
        .map((report) => {
          const state = states.get(report.id);
          return chipHtml(report.id, report.name, state && state.loaded ? state.total : null, report.id === active.id);
        })
        .join("");
      tabsEl.hidden = false;
    };

    const render = () => {
      const report = active;
      const state = stateOf(report);
      const builtin = report.kind === "builtin";
      setCount("fh2ReportsCount", state.total);
      renderTabs();
      toolbar.hidden = !builtin;
      propertyFilter.hidden = !(builtin && report.id === "propertyProjects" && properties.size > 1);
      if (scopeNote) scopeNote.hidden = !(builtin && report.id === "supervisedProjects" && scopeNote.dataset.loaded === "1");

      if (builtin && report.id === "supervisedProjects" && !config.user.supervisorName) {
        table.innerHTML = `<div class="fh2Empty">We could not read your name, so supervised projects cannot be listed.</div>`;
        foot.hidden = true;
        if (viewAllSlot) viewAllSlot.innerHTML = "";
        return;
      }
      const rows = state.rows;
      if (!rows.length) {
        table.innerHTML = `<div class="fh2Empty">${esc(emptyText(report, state))}</div>`;
      } else {
        const shown = state.expanded ? rows : rows.slice(0, PROJECTS_PREVIEW);
        const sort = effectiveSort(report, state);
        table.innerHTML = `
          <table class="fh2Table fh2ReportsTable">
            <thead><tr>${REPORT_COLUMNS.map((column) => sortableThHtml(column.key, column.label, sort.key, sort.dir)).join("")}</tr></thead>
            <tbody>${shown.map(projectRowHtml).join("")}</tbody>
          </table>`;
        fitReportsTicketColumn(table.querySelector<HTMLTableElement>("table.fh2ReportsTable"));
      }
      const shownCount = state.expanded ? rows.length : Math.min(rows.length, PROJECTS_PREVIEW);
      const toggle =
        rows.length > PROJECTS_PREVIEW
          ? `<button type="button" class="fh2LinkBtn" data-role="toggle-rows">${state.expanded ? "Show fewer" : `Show all ${rows.length} loaded`}</button>`
          : "";
      const allLink = viewAllFor(report, state);
      foot.innerHTML =
        `<span class="fh2FootLeft"><span>Showing ${shownCount} of ${state.total} project${state.total === 1 ? "" : "s"}${builtin && builtinYear && builtinYear.label ? ` in ${esc(builtinYear.label)}` : ""}</span>${toggle}</span>` +
        `<span class="fh2FootRight">${viewAllHtml(allLink)}</span>`;
      foot.hidden = false;
      if (viewAllSlot) {
        viewAllSlot.innerHTML =
          `<button type="button" class="fh2LinkBtn fh2Export" data-role="export" ${state.total ? "" : "disabled"} title="Download every project in this report as CSV">${EXPORT_SVG} Export</button>` +
          viewAllHtml(allLink);
      }
    };

    const load = async (report: CatalogReport): Promise<boolean> => {
      const state = stateOf(report);
      const seq = ++loadSeq;
      const hide = state.rows.length ? showOverlay(host, "Loading projects…") : () => undefined;
      try {
        const payload = await fetchJson<{ projects: ProjectRow[]; total?: number }>(searchUrl(report, state, PROJECTS_LIMIT));
        if (gone() || (seq !== loadSeq && report.id !== active.id)) return false;
        state.rows = Array.isArray(payload.projects) ? payload.projects : [];
        state.total = typeof payload.total === "number" ? payload.total : state.rows.length;
        state.loaded = true;
        if (report.kind === "builtin" && report.id === "propertyProjects") {
          for (const row of state.rows) {
            const name = (row.propertyName || "").trim();
            if (name && !properties.has(name)) properties.set(name, propertyDisplay(name, row.propertyNumber));
          }
          propertyPicker.refresh();
        }
        return true;
      } catch (err: any) {
        if (!gone() && report.id === active.id) table.innerHTML = errorBox(`Projects could not load: ${err.message}`);
        return false;
      } finally {
        hide();
      }
    };

    const show = async (report: CatalogReport) => {
      active = report;
      const state = stateOf(report);
      if (report.kind === "builtin" && report.id === "supervisedProjects" && !config.user.supervisorName) {
        render();
        return;
      }
      if (report.kind === "builtin") {
        typeChips
          .querySelectorAll<HTMLButtonElement>(".fh2Chip")
          .forEach((chip) => chip.setAttribute("aria-pressed", chip.dataset.value === state.type ? "true" : "false"));
        statusSelect.value = state.status;
        if (subStatusSelect) subStatusSelect.value = state.subStatus;
        propertyPicker.set(state.property);
      }
      if (!state.loaded) {
        table.innerHTML = `<div class="fh2Skeleton" aria-hidden="true"><div class="fh2SkeletonRow"><span></span><span></span></div><div class="fh2SkeletonRow"><span></span><span></span></div></div>`;
        foot.hidden = true;
        renderTabs();
        if (!(await load(report))) return;
      }
      render();
      if (report.kind === "builtin" && report.id === "supervisedProjects" && scopeNote && scopeNote.dataset.loaded !== "1") {
        void loadSupervisedScope(scopeNote).then(() => {
          if (!gone() && active.id === "supervisedProjects") scopeNote.hidden = scopeNote.dataset.loaded !== "1";
        });
      }
    };

    const refetch = async () => {
      const state = stateOf(active);
      state.expanded = false;
      if (await load(active)) render();
    };

    typeChips.innerHTML = chipHtml("", "All", null, true) + chipHtml("capex", "CapEx", null, false) + chipHtml("rm", "R&M", null, false);
    bindChips(typeChips, (value) => {
      stateOf(active).type = value as ReportsState["type"];
      void refetch();
    });
    statusSelect.innerHTML =
      `<option value="open">Open</option><option value="all">All statuses</option>` +
      STATUS_OPTIONS.map((status) => `<option value="${esc(status)}">${esc(status)}</option>`).join("");
    statusSelect.addEventListener("change", () => {
      stateOf(active).status = statusSelect.value;
      void refetch();
    });
    if (subStatusSelect) {
      // The server's own (hidden) label where its Homepage build has one; this one replaces it.
      host.querySelector('[data-role="sub-status-filter"]')?.remove();
      subStatusSelect.innerHTML =
        `<option value="">All</option>` + [NO_SUB_STATUS, ...subStatusNames].map((name) => `<option value="${esc(name)}">${esc(name)}</option>`).join("");
      const label = document.createElement("label");
      label.className = "fh2Select";
      label.innerHTML = "<span>Sub status</span>";
      label.append(subStatusSelect);
      propertyFilter.before(label);
      subStatusSelect.addEventListener("change", () => {
        stateOf(active).subStatus = subStatusSelect.value;
        void refetch();
      });
    }
    propertyPicker = initPropertyPicker(
      propertyFilter,
      propertyChoices,
      "",
      (id) => {
        stateOf(active).property = id;
        void refetch();
      },
      { placeholder: "All properties" },
      timers,
    );
    bindChips(tabsEl, (value) => {
      const next = reports.find((r) => r.id === value);
      if (next && next.id !== active.id) void show(next);
    });
    // Header click: sort that column on the server; a second click flips it.
    table.addEventListener("click", (event) => {
      const th = (event.target as HTMLElement).closest<HTMLElement>("th[data-sort]");
      if (!th || !table.contains(th)) return;
      const key = th.dataset.sort || "";
      if (!key) return;
      const state = stateOf(active);
      const current = effectiveSort(active, state);
      state.sortKey = key;
      state.sortDir = current.key === key ? ((current.dir * -1) as 1 | -1) : key === "expectedDate" ? -1 : 1;
      void refetch();
    });
    foot.addEventListener("click", (event) => {
      const toggle = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-role="toggle-rows"]');
      if (!toggle) return;
      const state = stateOf(active);
      state.expanded = !state.expanded;
      render();
    });
    host.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-role="export"]');
      if (!button || button.disabled) return;
      void exportReport(host, active.name, searchUrl(active, stateOf(active), null));
    });

    await show(active);
  }

  // ---- Open incidents ----
  async function initOpenIncidents(): Promise<void> {
    const host = widget("openIncidents");
    const list = host?.querySelector<HTMLElement>('[data-role="incident-list"]');
    const chips = host?.querySelector<HTMLElement>('[data-role="incident-filters"]');
    if (!host || !list || !chips) return;
    type Payload = { items: IncidentRow[]; total: number; truncated?: boolean; counts: { urgent: number; notSubmitted: number } };
    let payload: Payload;
    try {
      payload = await fetchJson<Payload>(`${config.endpoints.homepage}?action=openIncidents`);
    } catch (err: any) {
      if (!gone()) list.innerHTML = errorBox(`Incidents could not load: ${err.message}`);
      return;
    }
    if (gone()) return;
    const items = payload.items || [];
    const counts = payload.counts || { urgent: 0, notSubmitted: 0 };
    let filter = "";
    const render = () => {
      setCount("fh2IncidentsCount", payload.total || 0);
      if (!items.length) {
        list.innerHTML = emptyGood("No open incidents on your properties.");
        return;
      }
      const rows = items.filter((r) => !filter || (filter === "urgent" ? r.urgent : !r.submitted));
      list.innerHTML =
        (rows.length ? rows.map(incidentRowHtml).join("") : `<div class="fh2Empty">No incidents match this filter.</div>`) +
        (payload.truncated ? `<div class="fh2Empty">Showing the ${items.length} most urgent and recent. Open View all for the rest.</div>` : "");
    };
    if (items.length && (counts.urgent || counts.notSubmitted)) {
      chips.innerHTML =
        chipHtml("", "All", payload.total, true) +
        (counts.urgent ? chipHtml("urgent", "Urgent", counts.urgent, false) : "") +
        (counts.notSubmitted ? chipHtml("draft", "Not submitted", counts.notSubmitted, false) : "");
      chips.hidden = false;
      bindChips(chips, (value) => {
        filter = value;
        render();
      });
    }
    render();
  }

  // ---- Vendor compliance ----
  async function initVendorCompliance(): Promise<void> {
    const host = widget("vendorCompliance");
    const list = host?.querySelector<HTMLElement>('[data-role="vendor-list"]');
    const chips = host?.querySelector<HTMLElement>('[data-role="vendor-filters"]');
    if (!host || !list || !chips) return;
    type Payload = {
      items: VendorRow[];
      total: number;
      truncated?: boolean;
      counts: { expired: number; expiring: number; packet: number };
      leadDays: number;
    };
    let payload: Payload;
    try {
      payload = await fetchJson<Payload>(`${config.endpoints.homepage}?action=vendorCompliance`);
    } catch (err: any) {
      if (!gone()) list.innerHTML = errorBox(`Vendors could not load: ${err.message}`);
      return;
    }
    if (gone()) return;
    const items = payload.items || [];
    const counts = payload.counts || { expired: 0, expiring: 0, packet: 0 };
    let filter = "";
    const render = () => {
      setCount("fh2VendorsCount", payload.total || 0);
      if (!items.length) {
        list.innerHTML = emptyGood(`Every active vendor is insured for the next ${payload.leadDays || 30} days.`);
        return;
      }
      const rows = items.filter((r) => {
        if (!filter) return true;
        if (filter === "packet") return r.issues.some((i) => i.state === "packet");
        return vendorWorst(r) === filter;
      });
      list.innerHTML =
        (rows.length ? rows.map(vendorRowHtml).join("") : `<div class="fh2Empty">No vendors match this filter.</div>`) +
        (payload.truncated ? `<div class="fh2Empty">Showing the ${items.length} most urgent. Open View all for the rest.</div>` : "");
    };
    if (items.length) {
      chips.innerHTML =
        chipHtml("", "All", payload.total, true) +
        (counts.expired ? chipHtml("expired", "Expired", counts.expired, false) : "") +
        (counts.expiring ? chipHtml("expiring", "Expiring soon", counts.expiring, false) : "") +
        (counts.packet ? chipHtml("packet", "Packet incomplete", counts.packet, false) : "");
      chips.hidden = false;
      bindChips(chips, (value) => {
        filter = value;
        render();
      });
    }
    render();
  }

  // ---- Budget snapshot ----
  async function initBudgetSnapshot(): Promise<void> {
    const host = widget("budgetSnapshot");
    const table = host?.querySelector<HTMLElement>('[data-role="budget-table"]');
    const foot = host?.querySelector<HTMLElement>('[data-role="budget-foot"]');
    if (!host || !table || !foot) return;
    type Payload = { year: number; rows: BudgetRow[]; totals: BudgetRow; more: number; propertyCount: number; excluded: number };
    let payload: Payload;
    try {
      payload = await fetchJson<Payload>(`${config.endpoints.homepage}?action=budgetSnapshot`);
    } catch (err: any) {
      if (!gone()) table.innerHTML = errorBox(`Budget snapshot could not load: ${err.message}`);
      return;
    }
    if (gone()) return;
    const rows = payload.rows || [];
    setCount("fh2BudgetCount", payload.totals ? payload.totals.count : 0);
    if (!rows.length) {
      table.innerHTML = `<div class="fh2Empty">No approved Budgeted CapEx for ${payload.year} yet.</div>`;
      return;
    }
    const intro = host.querySelector<HTMLElement>('[data-role="budget-intro"]');
    if (intro) {
      intro.innerHTML = `
        <p class="fh2BudgetLead">Budgeted CapEx for <strong>${payload.year}</strong> across your ${payload.propertyCount} propert${payload.propertyCount === 1 ? "y" : "ies"}.</p>
        <dl class="fh2BudgetKey">
          <div><dt>Planned</dt><dd>Approved budget</dd></div>
          <div><dt>Committed</dt><dd>Contracted or assigned to a vendor</dd></div>
          <div><dt>Spent</dt><dd>Final cost to date</dd></div>
        </dl>`;
      intro.hidden = false;
    }
    const columns: Array<{ key: keyof BudgetRow; label: string }> = [
      { key: "label", label: "Property" },
      { key: "count", label: "Projects" },
      { key: "planned", label: "Planned" },
      { key: "committed", label: "Committed" },
      { key: "spent", label: "Spent" },
    ];
    let sortKey: keyof BudgetRow = "planned";
    let sortDir: 1 | -1 = -1;
    const sorted = () =>
      rows.slice().sort((a, b) => {
        const left = a[sortKey];
        const right = b[sortKey];
        const cmp = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right));
        return cmp * sortDir || a.label.localeCompare(b.label);
      });
    const renderTable = () => {
      table.innerHTML = `
        <table class="fh2Table fh2BudgetTable">
          <thead><tr>${columns
            .map((column) => sortableThHtml(column.key, column.label, sortKey, sortDir, column.key === "label" ? "" : "fh2Th--num"))
            .join("")}<th class="fh2BarHead"><span class="fh2BarKey">% of planned: <i class="fh2BarKey__committed"></i>Committed <i class="fh2BarKey__spent"></i>Spent</span></th></tr></thead>
          <tbody>${sorted()
            .map((row) => budgetRowHtml(row))
            .join("")}</tbody>
          ${payload.totals ? `<tfoot>${budgetRowHtml(payload.totals, true)}</tfoot>` : ""}
        </table>`;
    };
    table.addEventListener("click", (event) => {
      const th = (event.target as HTMLElement).closest<HTMLElement>("th[data-sort]");
      if (!th) return;
      const key = th.dataset.sort as keyof BudgetRow;
      if (!columns.some((c) => c.key === key)) return;
      if (sortKey === key) sortDir = (sortDir * -1) as 1 | -1;
      else {
        sortKey = key;
        sortDir = key === "label" ? 1 : -1;
      }
      renderTable();
    });
    renderTable();
    const note = `Top ${rows.length} properties by planned amount${payload.more ? `, plus ${payload.more} more in the totals` : ""}. Cancelled, converted and rejected projects are not included.`;
    foot.innerHTML = `<span class="fh2FootLeft fh2FootNote"><span>${esc(note)}</span></span>${viewAllHtml(genericLink(config.links.capexDashboard), "CapEx dashboard")}`;
    foot.hidden = false;
  }

  const quiet = (p: Promise<void>) =>
    p.catch((err) => {
      if (!gone()) console.error("home widget:", err);
    });
  void quiet(initNotifications());
  void quiet(initPendingActions());
  void quiet(initReportsWidget());
  void quiet(initOpenIncidents());
  void quiet(initVendorCompliance());
  void quiet(initBudgetSnapshot());

  // ---- Writes: template drawer, arrange mode, Quick create (./homeWrites.ts) ----
  const ctx: WriteContext = {
    host: root,
    config,
    search: opts.search,
    fetchJson,
    navigate: opts.navigate,
    reload: opts.reload,
    onDispose: (fn) => disposers.push(fn),
    esc,
    errorBox,
    showOverlay,
    loadSharedReports,
    initPropertyPicker: (host, choices, initialId, onChange, options) => initPropertyPicker(host, choices, initialId, onChange, options, timers),
  };
  bindBackHome(ctx, page);
  initAdminDrawer(ctx, page);
  initArrangeMode(ctx, page);
  initQuickCreate(ctx, page);
  disposers.push(bindTileChooser(root, config.tileLinks, esc));

  // A template preview's sample rows point nowhere ("#"); keep their clicks on the page.
  if (sampleMode && !config.layout.editing) {
    const grid = page.querySelector<HTMLElement>("#fh2Grid");
    const block = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("a[href], [data-href]") && !target.closest("[data-role='back-home']")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    if (grid) {
      grid.addEventListener("click", block, true);
      disposers.push(() => grid.removeEventListener("click", block, true));
    }
  }

  return () => {
    disposed = true;
    abort.abort();
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    for (const fn of disposers.splice(0)) {
      try {
        fn();
      } catch {
        // keep disposing
      }
    }
  };
}

/**
 * The Old Homepage's admin bar (Dynamic Home for an admin): Customize homepage opens the same
 * template drawer, and preview notes get their "Back to my homepage" link. Returns a dispose.
 */
export function mountLegacyAdminBar(root: HTMLElement, opts: HomeV2Options): () => void {
  const bar = root.querySelector<HTMLElement>("#fh2LegacyRoot");
  const configNode = bar?.querySelector<HTMLElement>("#fh2Config");
  if (!bar || !configNode) return () => undefined;
  let config: PageConfig;
  try {
    config = JSON.parse(configNode.textContent || "null");
  } catch {
    return () => undefined;
  }
  if (!config) return () => undefined;
  const abort = new AbortController();
  const timers = new Set<number>();
  const disposers: Array<() => void> = [];
  async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" }, signal: abort.signal, ...init });
    const text = await res.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!res.ok) throw new Error((body && typeof body.error === "string" ? body.error : `${res.status} ${res.statusText}`) || "Request failed");
    if (body && typeof body === "object" && typeof body.error === "string" && body.error) throw new Error(body.error);
    return body as T;
  }
  const ctx: WriteContext = {
    host: root,
    config,
    search: opts.search,
    fetchJson,
    navigate: opts.navigate,
    reload: opts.reload,
    onDispose: (fn) => disposers.push(fn),
    esc,
    errorBox,
    showOverlay,
    // Reports shared on Projects Search, for the drawer's report picker (as on Homepage 2.0).
    loadSharedReports: () =>
      fetchJson<{ reports: any[] }>(`${config.endpoints.projectsSearch}?action=listReports`)
        .then((p) =>
          (p.reports || [])
            .filter((r) => r && r.source === "org" && typeof r.id === "string" && r.snapshot && typeof r.snapshot === "object")
            .map((r) => ({ id: String(r.id), name: String(r.name || r.id) })),
        )
        .catch(() => []),
    initPropertyPicker: (host, choices, initialId, onChange, options) => initPropertyPicker(host, choices, initialId, onChange, options, timers),
  };
  bindBackHome(ctx, bar);
  initAdminDrawer(ctx, bar);
  return () => {
    abort.abort();
    for (const id of timers) window.clearTimeout(id);
    for (const fn of disposers.splice(0)) fn();
  };
}
