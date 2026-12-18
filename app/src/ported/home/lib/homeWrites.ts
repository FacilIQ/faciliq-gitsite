import { withClassicSite } from '../../../lib/classicSiteLinks'
import { BASENAME } from "../../../lib/base";
import { createdRecordUrl } from "../../../lib/createdUrl";
import { classicUrl, entryLink } from "../../incident-reports/lib/spaLinks";
import { assetPickerHtml, bindAssetPicker, readPickedAsset, type AssetTree } from "./assetPicker";

/*
 * Homepage 2.0 writes, ported from faciliq-relate-apps
 * apps/merge-reports/vanilla/user-homepage-v2/static/script.ts:
 *   - Quick create (createAndNav on /b/propertyAssets and /b/siteAudits, the property pages' own
 *     flows). Classic opened the new entry's Relate page; here its ids are read from that URL and
 *     the SPA editor opens it (/properties/<record>/<form>/<entry>).
 *   - Customize homepage: the template drawer and arrange mode (/b/homepage layouts / saveLayouts).
 *     Classic reloaded the page with ?configure / ?template / ?editTemplate; here the client
 *     navigates within the SPA and Home fetches the page again (Home.tsx passes template,
 *     editTemplate and asTitle to the Maestro, which runs the classic server code).
 *     Ported from the main-branch client (Unit Head titles keyed by entry id, PR #463).
 *   - Sample data for template previews and arrange mode (widgets read it instead of the
 *     admin's own records).
 * Same request bodies as the classic client. SweetAlert is not on the GitSite: its two dialogs
 * (asset picker, evaluation type) are a small local dialog with the same content.
 */

// ---------------------------------------------------------------------------
// Types (classic PageConfig and layout.ts)
// ---------------------------------------------------------------------------

export type WidgetId = "pendingActions" | "notifications" | "reports" | "openIncidents" | "vendorCompliance" | "budgetSnapshot";

/** full = own row; half / wide / narrow share a row (3 + 3, 4 + 2, 2 + 4 of six columns). */
type WidgetWidth = "half" | "wide" | "narrow" | "full";
type WidgetWidths = Partial<Record<WidgetId, WidgetWidth>>;

interface WidgetMeta {
  id: WidgetId;
  label: string;
  description: string;
  size: WidgetWidth;
  sizes: WidgetWidth[];
}

interface NavConfig {
  enabled: boolean;
  tiles: string[] | null;
}

interface QuickConfig {
  enabled: boolean;
  kinds: string[] | null;
}

interface QuickKind {
  id: string;
  label: string;
}

interface NavTileMeta {
  key: string;
  title: string;
  color: string;
  icon: string;
}

interface HomeTemplate {
  id: string;
  name: string;
  builtin: boolean;
  legacy: boolean;
  widgets: WidgetId[];
  nav: NavConfig;
  reports: string[] | null;
  quick: QuickConfig;
  widths: WidgetWidths;
}

interface LayoutConfig {
  version: 2;
  templates: HomeTemplate[];
  /** Unit Heads entry id -> template id; missing means Old Homepage. */
  assignments: Record<string, string>;
  /** Old name-keyed assignments that matched no current title: normalized name -> template id. */
  unmatched?: Record<string, string>;
  drafts: Record<string, HomeTemplate>;
}

export interface FullPageConfig {
  user: {
    firstName: string;
    supervisorName: string;
    recordId: string;
    draftKey?: string;
    isSuper: boolean;
    canConfigure: boolean;
    titles: string[];
  };
  layout: {
    widgets: WidgetId[];
    reports: string[];
    templateName: string;
    editing: boolean;
    sample?: boolean;
    config: LayoutConfig | null;
  };
  quickKinds: QuickKind[];
  navTiles: NavTileMeta[];
  links: Record<string, string>;
  endpoints: { homepage: string; projectsSearch: string; notifications: string; propertyAssets: string; siteAudits: string };
  widgets: WidgetMeta[];
}

/** What the mount gives the write features. */
export interface WriteContext {
  /** The mount element (inside #ap-root): page overlays and dialogs go here so the scoped CSS applies. */
  host: HTMLElement;
  config: FullPageConfig;
  /** The SPA URL's query when the page mounted. */
  search: string;
  fetchJson<T>(url: string, init?: RequestInit): Promise<T>;
  /** Router navigation (path without the /spa basename). */
  navigate(path: string): void;
  /** Fetch the Home page again (the classic page reloaded). */
  reload(): void;
  /** Registers a cleanup for unmount. */
  onDispose(fn: () => void): void;
  esc(value: unknown): string;
  errorBox(message: string): string;
  showOverlay(host: HTMLElement, text: string): () => void;
  /** Reports shared on Projects Search (the drawer's report picker lists them). */
  loadSharedReports(): Promise<Array<{ id: string; name: string }>>;
  initPropertyPicker(
    host: HTMLElement,
    choices: () => Array<{ id: string; label: string }>,
    initialId: string,
    onChange: (id: string) => void,
    options: { placeholder: string },
  ): unknown;
}

const BUILTIN_REPORT_IDS = ["propertyProjects", "supervisedProjects"];

// ---------------------------------------------------------------------------
// Navigation, overlays, dialog
// ---------------------------------------------------------------------------

/** Home's SPA path with query parameters changed (classic pageUrl). */
export function homeUrl(search: string, overrides: Record<string, string | null>): string {
  const params = new URLSearchParams(search);
  for (const key of Object.keys(overrides)) {
    const value = overrides[key];
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
}

/** Navigate to a Home URL and fetch the page again (the classic page reloaded). */
function goHome(ctx: WriteContext, overrides: Record<string, string | null>): void {
  ctx.navigate(homeUrl(ctx.search, overrides));
  ctx.reload();
}

/** A whole-page "working" layer (classic showPageOverlay), inside the mount so the CSS applies. */
export function showPageOverlay(host: HTMLElement, esc: (v: unknown) => string, text: string): () => void {
  const layer = document.createElement("div");
  layer.className = "fh2PageOverlay";
  layer.setAttribute("role", "status");
  layer.setAttribute("aria-live", "polite");
  layer.innerHTML = `<span class="fh2Spinner" aria-hidden="true"></span><span>${esc(text)}</span>`;
  host.appendChild(layer);
  return () => layer.remove();
}

interface DialogOptions<T> {
  title: string;
  html: string;
  /** Extra class on the panel (the asset picker reads `.asset-picker`). */
  className?: string;
  confirmText: string;
  cancelText?: string;
  onOpen?: (panel: HTMLElement, confirm: HTMLButtonElement) => void;
  /** Returns the value to resolve with, or throws an Error whose message is shown in the dialog. */
  preConfirm: (panel: HTMLElement) => Promise<T> | T;
}

/** A modal dialog (stands in for the classic SweetAlert). Resolves null on cancel. */
function openDialog<T>(host: HTMLElement, opts: DialogOptions<T>, esc: (v: unknown) => string): Promise<T | null> {
  return new Promise((resolve) => {
    const layer = document.createElement("div");
    layer.className = "fh2DialogLayer";
    layer.innerHTML = `
      <div class="fh2Dialog${opts.className ? ` ${esc(opts.className)}` : ""}" role="dialog" aria-modal="true" aria-label="${esc(opts.title)}">
        <div class="fh2DialogHead">
          <h2>${esc(opts.title)}</h2>
          <button type="button" class="fh2IconBtn" data-role="dialog-cancel" aria-label="Close">&#x2715;</button>
        </div>
        <div class="fh2DialogBody">${opts.html}</div>
        <div class="fh2DialogError" data-role="dialog-error" hidden></div>
        <div class="fh2DialogFoot">
          <button type="button" class="fh2Btn fh2Btn--ghost" data-role="dialog-cancel">${esc(opts.cancelText || "Cancel")}</button>
          <button type="button" class="fh2Btn" data-role="dialog-confirm">${esc(opts.confirmText)}</button>
        </div>
      </div>`;
    host.appendChild(layer);
    const panel = layer.querySelector<HTMLElement>(".fh2Dialog")!;
    const confirm = layer.querySelector<HTMLButtonElement>('[data-role="dialog-confirm"]')!;
    const error = layer.querySelector<HTMLElement>('[data-role="dialog-error"]')!;
    let busy = false;
    const finish = (value: T | null) => {
      document.removeEventListener("keydown", onKey);
      layer.remove();
      resolve(value);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) finish(null);
    };
    document.addEventListener("keydown", onKey);
    layer.addEventListener("click", async (event) => {
      const target = event.target as HTMLElement;
      if (busy) return;
      if (target === layer || target.closest('[data-role="dialog-cancel"]')) {
        finish(null);
        return;
      }
      if (!target.closest('[data-role="dialog-confirm"]') || confirm.disabled) return;
      busy = true;
      confirm.disabled = true;
      error.hidden = true;
      try {
        finish(await opts.preConfirm(panel));
      } catch (err: any) {
        busy = false;
        confirm.disabled = false;
        error.textContent = err && err.message ? err.message : String(err);
        error.hidden = false;
      }
    });
    if (opts.onOpen) opts.onOpen(panel, confirm);
  });
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { credentials: "same-origin" });
  const text = await res.text();
  if (!res.ok) throw new Error(text.replace(/<[^>]*>/g, " ").trim().slice(0, 200) || `${res.status} ${res.statusText}`);
  return text;
}

// ---------------------------------------------------------------------------
// Quick create
// ---------------------------------------------------------------------------

type QuickForm = "capexProj" | "repairMaint" | "incidentReport" | "siteAuditNew";

const QUICK_LABELS: Record<QuickForm, string> = {
  capexProj: "Creating CapEx project…",
  repairMaint: "Creating R&M request…",
  incidentReport: "Creating incident report…",
  siteAuditNew: "Creating site evaluation…",
};

/** The form the new entry is on, for its SPA editor route. */
const QUICK_ENTRY_FORM: Record<QuickForm, string> = {
  capexProj: "projects",
  repairMaint: "maintenanceReq",
  incidentReport: "incidentReport",
  siteAuditNew: "siteAuditForm",
};

interface AuditType {
  id: string;
  name: string;
}

const QUICK_PROPERTY_KEY = "fh2QuickProperty";

export function initQuickCreate(ctx: WriteContext, page: ParentNode): void {
  const strip = page.querySelector<HTMLElement>('[data-role="quick-strip"]');
  if (!strip) return;
  const { config, esc } = ctx;
  const combo = strip.querySelector<HTMLElement>('[data-role="property-combo"]');
  const input = strip.querySelector<HTMLInputElement>('[data-role="property-search"]');
  const buttons = Array.from(strip.querySelectorAll<HTMLButtonElement>('[data-role="create"]'));
  if (!combo || !input || !buttons.length) return;

  const showQuickError = (message: string) => {
    const hint = strip.querySelector<HTMLElement>('[data-role="quick-hint"]');
    if (!hint) return;
    hint.innerHTML = ctx.errorBox(message);
    hint.hidden = false;
  };

  /**
   * The property pages' own flow: createAndNav commits the new entry and answers its Relate URL.
   * The SPA opens that entry's editor (classic opened the Relate page).
   */
  const createAndNav = async (propertyId: string, form: QuickForm, extra: { assetId?: string; auditTypeId?: string }) => {
    const hide = showPageOverlay(ctx.host, esc, QUICK_LABELS[form]);
    try {
      const usp = new URLSearchParams();
      usp.append("action", "createAndNav");
      usp.append("propertyId", propertyId);
      usp.append("form", form);
      if (form === "siteAuditNew") usp.append("auditTypeId", extra.auditTypeId || "");
      else usp.append("assetId", extra.assetId || "");
      // Same double-encoding the property pages use, so `_dest` round-trips the same way.
      usp.append("dest", encodeURIComponent(window.location.href));
      const endpoint = form === "siteAuditNew" ? config.endpoints.siteAudits : config.endpoints.propertyAssets;
      const answer = (await fetchText(`${endpoint}?${usp.toString()}`)).trim();
      // Only a link on this site or the classic site is followed.
      const url = createdRecordUrl(answer);
      if (!url) throw new Error(/^(https?:|\/)/i.test(answer) || !answer ? "No record URL came back." : answer);
      // Every form, the new site evaluation included, opens in the SPA (evaluations: the section wizard).
      const link = entryLink(url, QUICK_ENTRY_FORM[form]);
      if (link && link.spa) {
        hide();
        ctx.navigate(link.path);
      } else window.location.href = withClassicSite(classicUrl(url));
    } catch (err: any) {
      hide();
      showQuickError(`Could not create it: ${err.message}`);
    }
  };

  const pickAssetAndCreate = async (propertyId: string, kind: "capex" | "rm") => {
    const hide = ctx.showOverlay(strip, "Loading assets…");
    let tree: AssetTree;
    try {
      tree = JSON.parse(await fetchText(`${config.endpoints.propertyAssets}?action=getSummaryJsonLight&propertyId=${encodeURIComponent(propertyId)}`));
      if (!tree || !tree.groups) throw new Error("no asset groups came back");
    } catch (err: any) {
      hide();
      showQuickError(`Assets could not load: ${err.message}`);
      return;
    }
    hide();
    const assetId = await openDialog<string>(
      ctx.host,
      {
        title: kind === "capex" ? "CapEx project" : "R&M request",
        html: assetPickerHtml(tree),
        className: "asset-picker",
        confirmText: "Confirm",
        onOpen: (panel, confirm) => bindAssetPicker(panel, confirm),
        preConfirm: async (panel) => {
          const picked = readPickedAsset(panel.parentElement || panel);
          if (!picked) throw new Error("Please select an asset");
          let id = picked.assetId;
          if (id === "null") {
            try {
              id = (
                await fetchText(
                  `${config.endpoints.propertyAssets}?action=addAsset&propertyId=${encodeURIComponent(propertyId)}&defaultAssetId=${encodeURIComponent(
                    picked.defaultId,
                  )}&buildingId=${encodeURIComponent(picked.buildingId)}&editOnly=true`,
                )
              ).trim();
            } catch (err: any) {
              throw new Error(`Failed to create asset: ${err.message}`);
            }
          }
          return id;
        },
      },
      esc,
    );
    if (assetId) await createAndNav(propertyId, kind === "capex" ? "capexProj" : "repairMaint", { assetId: String(assetId) });
  };

  /** The site-audit page's own rule: one type goes straight in, several ask which. */
  const pickAuditTypeAndCreate = async (propertyId: string, auditTypes: AuditType[]) => {
    if (!auditTypes.length) {
      showQuickError("This org has no site evaluation types set up yet.");
      return;
    }
    if (auditTypes.length === 1) {
      await createAndNav(propertyId, "siteAuditNew", { auditTypeId: auditTypes[0].id });
      return;
    }
    const typeId = await openDialog<string>(
      ctx.host,
      {
        title: "What type of evaluation is this?",
        html: `<select class="fh2DialogSelect" data-role="audit-type">${auditTypes
          .map((type) => `<option value="${esc(type.id)}">${esc(type.name)}</option>`)
          .join("")}</select>`,
        confirmText: "Create",
        preConfirm: (panel) => panel.querySelector<HTMLSelectElement>('[data-role="audit-type"]')?.value || "",
      },
      esc,
    );
    if (typeId) await createAndNav(propertyId, "siteAuditNew", { auditTypeId: String(typeId) });
  };

  void (async () => {
    type Payload = { properties: Array<{ id: string; label: string }>; total: number; auditTypes?: AuditType[] };
    let payload: Payload;
    try {
      payload = await ctx.fetchJson<Payload>(`${config.endpoints.homepage}?action=properties`);
    } catch (err: any) {
      if (err && err.name === "AbortError") return;
      input.placeholder = "Properties could not load";
      showQuickError(`Properties could not load: ${err.message}`);
      return;
    }
    const properties = payload.properties || [];
    const auditTypes = Array.isArray(payload.auditTypes) ? payload.auditTypes : [];
    const auditButton = buttons.find((b) => b.dataset.kind === "audit");
    if (auditButton) auditButton.hidden = auditTypes.length === 0;
    if (!properties.length) {
      input.placeholder = "No properties on your profile";
      return;
    }
    let remembered = "";
    try {
      remembered = localStorage.getItem(QUICK_PROPERTY_KEY) || "";
    } catch {
      remembered = "";
    }
    let propertyId = properties.length === 1 ? properties[0].id : properties.some((p) => p.id === remembered) ? remembered : "";
    const sync = () => {
      for (const button of buttons) button.disabled = !propertyId;
    };
    ctx.initPropertyPicker(
      combo,
      () => properties,
      propertyId,
      (id) => {
        propertyId = id;
        try {
          if (id) localStorage.setItem(QUICK_PROPERTY_KEY, id);
          else localStorage.removeItem(QUICK_PROPERTY_KEY);
        } catch {
          /* per-viewer convenience only */
        }
        sync();
      },
      { placeholder: "Type a property name or number…" },
    );
    sync();

    let busy = false;
    strip.addEventListener("click", async (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-role="create"]');
      if (!button || button.disabled || busy) return;
      if (!propertyId) {
        input.focus();
        return;
      }
      // Template previews and arrange mode show a sample strip: nothing is created there.
      if (config.layout.sample) return;
      busy = true;
      try {
        const kind = button.dataset.kind;
        if (kind === "incident") await createAndNav(propertyId, "incidentReport", {});
        else if (kind === "audit") await pickAuditTypeAndCreate(propertyId, auditTypes);
        else if (kind === "capex" || kind === "rm") await pickAssetAndCreate(propertyId, kind);
      } finally {
        busy = false;
      }
    });
  })();
}

// ---------------------------------------------------------------------------
// Sample data for template previews and arrange mode (classic sampleResponse)
// ---------------------------------------------------------------------------

const SAMPLE_ROWS = 14;

function sampleIso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86400000).toISOString();
}

function sampleDateLabel(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86400000).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const sampleProperty = (n: number) => `Sample Property ${n} - ${100 + n}`;
const sampleRange = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

const SAMPLE_SIGN_ACTIONS = { approve: true, decline: true, notes: { approve: "none", decline: "required" } };

const SAMPLE_PENDING_KINDS: Array<[string, string, string]> = [
  ["capex", "CapEx approval", "CP"],
  ["rm", "R&M approval", "RM"],
  ["invoice", "Invoice approval", "INV"],
  ["completion", "Completion verification", "CP"],
  ["nextYear", "Next year CapEx", "CP"],
  ["changeOrder", "Change order", "CO"],
];

function samplePending() {
  return {
    items: sampleRange(SAMPLE_ROWS - 2).map((n) => {
      const [kind, kindLabel, prefix] = SAMPLE_PENDING_KINDS[(n - 1) % SAMPLE_PENDING_KINDS.length];
      return {
        kind,
        kindLabel,
        title: `${prefix}-SAMPLE-${String(1000 + n)}`,
        detail: "Sample Vendor Co.",
        property: sampleProperty(((n - 1) % 6) + 1),
        amount: 500 * n,
        when: sampleIso(n),
        url: "#",
        reportUrl: "#",
        decisionKey: `sample|${n}`,
        actions: SAMPLE_SIGN_ACTIONS,
      };
    }),
  };
}

function sampleActionItems() {
  return {
    items: sampleRange(2).map((n) => ({
      kind: "actionItem",
      kindLabel: "Action item",
      title: `Sample action item ${n}`,
      detail: "Follow up on a sample task",
      property: sampleProperty(n),
      amount: null,
      when: sampleIso(n * 2),
      url: "#",
      reportUrl: "#",
      decisionKey: `sample-action|${n}`,
      actions: { approve: true, approveLabel: "Complete", decline: false, notes: { approve: "none", decline: "none" } },
    })),
  };
}

function sampleNotifications() {
  const rows = sampleRange(SAMPLE_ROWS).map((n) => ({
    relId: `sample-${n}`,
    subject: `Sample notification ${n}`,
    content: "This is example text showing where a notification's message appears.",
    date: sampleDateLabel(n),
    time: "9:00AM",
    actionUrl: "",
  }));
  return { rows: rows.slice(0, 6), total: rows.length, wired: true };
}

const SAMPLE_STATUSES = ["Approved", "Contracted", "Assigned", "RFP requested", "Submitted for approval", "Completed, pending verification"];

function sampleProjects() {
  const projects = sampleRange(SAMPLE_ROWS * 3).map((n) => {
    const capex = n % 3 !== 0;
    const property = ((n - 1) % 6) + 1;
    return {
      id: `sample-${n}`,
      viewUrl: "#",
      source: capex ? "capex" : "rm",
      ticketNumber: `${capex ? "CP" : "RM"}-SAMPLE-${String(2000 + n)}`,
      propertyId: `sample-property-${property}`,
      propertyName: `Sample Property ${property}`,
      propertyNumber: String(100 + property),
      description: `Sample ${capex ? "project" : "repair"} ${n}`,
      status: SAMPLE_STATUSES[(n - 1) % SAMPLE_STATUSES.length],
      type: capex ? "Budgeted Capex" : "Repair",
      expectedDate: sampleIso(-n * 7).slice(0, 10),
      supervisor: "Sample Supervisor",
    };
  });
  return { projects, total: projects.length };
}

function sampleIncidents() {
  const items = sampleRange(SAMPLE_ROWS).map((n) => ({
    id: `sample-${n}`,
    ticket: `IR-SAMPLE-${String(3000 + n)}`,
    type: n % 2 ? "Slip and fall" : "Property damage",
    description: "Sample incident description",
    urgent: n % 4 === 1,
    submitted: n % 3 !== 0,
    status: "In progress",
    pendingWith: "",
    when: sampleIso(n * 3),
    property: sampleProperty(((n - 1) % 6) + 1),
    propertyId: `sample-property-${n}`,
    url: "#",
  }));
  return {
    items,
    total: items.length,
    counts: { urgent: items.filter((i) => i.urgent).length, notSubmitted: items.filter((i) => !i.submitted).length },
  };
}

function sampleVendors() {
  const items = sampleRange(SAMPLE_ROWS).map((n) => {
    const issues =
      n % 3 === 0
        ? [{ code: "packet", label: "Packet incomplete", state: "packet", date: null, days: null }]
        : [
            { code: "GL", label: "General liability", state: n % 2 ? "expired" : "expiring", date: sampleIso(n % 2 ? n * 5 : -n).slice(0, 10), days: n % 2 ? -n * 5 : n },
            { code: "WC", label: "Workers' comp", state: "expiring", date: sampleIso(-n * 2).slice(0, 10), days: n * 2 },
          ];
    return { id: `sample-${n}`, name: `Sample Vendor ${String.fromCharCode(64 + n)}`, url: "#", issues };
  });
  const counts = { expired: 0, expiring: 0, packet: 0 };
  for (const item of items) {
    const states = new Set(item.issues.map((i) => i.state));
    if (states.has("expired")) counts.expired += 1;
    else if (states.has("expiring")) counts.expiring += 1;
    if (states.has("packet")) counts.packet += 1;
  }
  return { items, total: items.length, counts, packetTracked: true, leadDays: 30 };
}

function sampleBudget() {
  const rows = sampleRange(12).map((n) => {
    const planned = 20000 + ((n * 7919) % 9) * 15000;
    return {
      id: `sample-${n}`,
      label: sampleProperty(n),
      url: "",
      planned,
      committed: Math.round(planned * (0.3 + (n % 5) * 0.12)),
      spent: Math.round(planned * (0.1 + (n % 4) * 0.15)),
      count: 2 + (n % 5),
    };
  });
  const totals = { id: "", label: "All properties", url: "", planned: 0, committed: 0, spent: 0, count: 0 };
  for (const row of rows) {
    totals.planned += row.planned;
    totals.committed += row.committed;
    totals.spent += row.spent;
    totals.count += row.count;
  }
  return { year: new Date().getFullYear(), rows, totals, more: 0, propertyCount: rows.length, excluded: 0 };
}

function sampleProperties() {
  const properties = sampleRange(12).map((n) => ({ id: `sample-property-${n}`, name: `Sample Property ${n}`, number: String(100 + n), label: sampleProperty(n) }));
  return { properties, total: properties.length, auditTypes: [{ id: "sample", name: "Sample evaluation" }] };
}

/** The sample answer for a widget request, or undefined to let the request go to the server. */
export function sampleResponse(url: string, endpoints: { homepage: string; projectsSearch: string }): unknown {
  const action = (/[?&]action=([A-Za-z]+)/.exec(url) || [])[1] || "";
  if (url.indexOf(endpoints.homepage) === 0) {
    switch (action) {
      case "listPendingTasks":
        return samplePending();
      case "actionItems":
        return sampleActionItems();
      case "notifications":
        return sampleNotifications();
      case "openIncidents":
        return sampleIncidents();
      case "vendorCompliance":
        return sampleVendors();
      case "budgetSnapshot":
        return sampleBudget();
      case "properties":
        return sampleProperties();
      case "supervisedScope":
        return { total: 0, visible: 0, hidden: 0, hiddenProperties: [] };
      default:
        return undefined;
    }
  }
  // The Reports widget's project lists (not its report list).
  if (url.indexOf(endpoints.projectsSearch) === 0 && !action) return sampleProjects();
  return undefined;
}

// ---------------------------------------------------------------------------
// Templates: shared helpers (classic layout helpers)
// ---------------------------------------------------------------------------

interface ReportOption {
  id: string;
  name: string;
  group: "builtin" | "capex" | "rm" | "misc" | "shared";
}

const REPORT_GROUP_LABELS: Record<ReportOption["group"], string> = {
  builtin: "Built in",
  capex: "CapEx presets",
  rm: "R&M presets",
  misc: "Other presets",
  shared: "Shared reports",
};

const LEGACY_TEMPLATE_ID = "oldHomepage";
/** What a new template starts with: the Default template's widgets and the tiles. */
const NEW_TEMPLATE_WIDGETS: WidgetId[] = ["pendingActions", "notifications", "reports"];

/** A Unit Head title: the Unit Heads entry id assignments key on, and its current name. */
interface TitleRef {
  id: string;
  name: string;
}

/** The endpoint sends { id, name }; an older one sent bare names, keyed by their normalized text. */
function toTitleRef(value: unknown): TitleRef | null {
  if (value && typeof value === "object") {
    const v = value as { id?: unknown; name?: unknown };
    const name = String(v.name == null ? "" : v.name).trim();
    const id = String(v.id == null ? "" : v.id).trim();
    return id && name ? { id, name } : null;
  }
  const name = String(value == null ? "" : value).trim();
  return name ? { id: normalizeTitleKey(name), name } : null;
}

function normalizeTitleKey(value: string): string {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function copyTemplate(t: HomeTemplate): HomeTemplate {
  return {
    id: t.id,
    name: t.name,
    builtin: t.builtin,
    legacy: t.legacy,
    widgets: t.widgets.slice(),
    nav: { enabled: t.nav.enabled, tiles: t.nav.tiles ? t.nav.tiles.slice() : null },
    reports: t.reports ? t.reports.slice() : null,
    quick: { enabled: t.quick.enabled, kinds: t.quick.kinds ? t.quick.kinds.slice() : null },
    widths: { ...(t.widths || {}) },
  };
}

function newTemplate(): HomeTemplate {
  return {
    id: `t-${Date.now().toString(36)}`,
    name: "",
    builtin: false,
    legacy: false,
    widgets: NEW_TEMPLATE_WIDGETS.slice(),
    nav: { enabled: true, tiles: null },
    reports: null,
    quick: { enabled: false, kinds: null },
    widths: {},
  };
}

/** The template a title has now: its assignment, else Old Homepage. */
function currentTemplateFor(config: LayoutConfig, title: TitleRef): HomeTemplate | null {
  const id = config.assignments[title.id] || LEGACY_TEMPLATE_ID;
  return config.templates.find((t) => t.id === id) || config.templates.find((t) => t.id === LEGACY_TEMPLATE_ID) || null;
}

/** Same pairing rule as layout.ts planRows: columns of six for each widget, in order. */
function planCells(widgets: WidgetId[], widths: WidgetWidths, metas: WidgetMeta[]): Array<{ id: WidgetId; cols: number; mate?: WidgetId }> {
  const size = new Map(metas.map((w) => [w.id, widths[w.id] || w.size] as const));
  const half = (id: WidgetId) => ["half", "wide", "narrow"].indexOf(String(size.get(id))) !== -1;
  const cells: Array<{ id: WidgetId; cols: number; mate?: WidgetId }> = [];
  let open: WidgetId | null = null;
  const close = (a: WidgetId, b: WidgetId) => {
    const l = widths[a];
    const r = widths[b];
    let cols: [number, number] = [3, 3];
    if (l === "wide" || r === "narrow") cols = [4, 2];
    else if (l === "narrow" || r === "wide") cols = [2, 4];
    else if (l === "half" || r === "half") cols = [3, 3];
    else if (a === "pendingActions") cols = [4, 2];
    else if (b === "pendingActions") cols = [2, 4];
    cells.push({ id: a, cols: cols[0], mate: b }, { id: b, cols: cols[1] });
  };
  for (const id of widgets) {
    if (half(id)) {
      if (open) {
        close(open, id);
        open = null;
      } else open = id;
      continue;
    }
    if (open) {
      cells.push({ id: open, cols: 6 });
      open = null;
    }
    cells.push({ id, cols: 6 });
  }
  if (open) cells.push({ id: open, cols: 6 });
  return cells;
}

/**
 * Reads the stored templates fresh, applies a change, and saves; another admin's edits in between
 * survive. A version clash on the settings row (409) is retried once from a fresh read.
 */
async function saveLayoutsWith(ctx: WriteContext, change: (stored: LayoutConfig) => void, attempt = 1): Promise<LayoutConfig> {
  const payload = await ctx.fetchJson<{ layouts: LayoutConfig }>(`${ctx.config.endpoints.homepage}?action=layouts`);
  const stored = payload.layouts;
  if (!stored || stored.version !== 2) throw new Error("The template settings could not be read.");
  change(stored);
  const body = new URLSearchParams({ layouts: JSON.stringify(stored) });
  try {
    const saved = await ctx.fetchJson<{ ok: boolean; layouts: LayoutConfig }>(`${ctx.config.endpoints.homepage}?action=saveLayouts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: body.toString(),
    });
    return saved.layouts;
  } catch (err: any) {
    if (attempt > 1 || !/changed while saving/i.test(String(err && err.message))) throw err;
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return saveLayoutsWith(ctx, change, attempt + 1);
  }
}

// ---------------------------------------------------------------------------
// Admin drawer: homepage templates, assigned to Unit Head titles
// ---------------------------------------------------------------------------

const NAV_HELP = "Shortcut buttons across the top of the homepage to the main areas (Properties, CapEx, R&amp;M and so on). Pick which ones this template shows.";
const QUICK_HELP =
  "A bar under the tiles for starting a new CapEx project, R&amp;M request, site evaluation or incident report: pick a property, then a button. Pick which ones this template offers.";

/** The strip's tile colors, so the drawer's chips match the pills they turn on. */
const QUICK_KIND_COLORS: Record<string, string> = {
  capex: "var(--fh2-blue)",
  rm: "var(--fh2-yellow)",
  audit: "var(--fh2-green)",
  incident: "var(--fh2-red)",
};

type DrawerView =
  | { kind: "list"; confirmDelete: string | null }
  | { kind: "edit"; template: HomeTemplate; isNew: boolean }
  | { kind: "assign"; templateId: string; picked: Set<string> };

/** The template drawer (Customize homepage). Works on Homepage 2.0 and on the Old Homepage's admin bar. */
export function initAdminDrawer(ctx: WriteContext, page: ParentNode): void {
  const { config, esc } = ctx;
  const button = page.querySelector<HTMLButtonElement>("#fh2ConfigureBtn");
  const drawer = page.querySelector<HTMLElement>("#fh2Drawer");
  if (!drawer || !config.user.canConfigure) return;

  let stored: LayoutConfig | null = null;
  let titles: TitleRef[] = [];
  let view: DrawerView = { kind: "list", confirmDelete: null };
  let reportOptions: ReportOption[] = [];
  let busy = false;
  const widgets = config.widgets || [];
  const tiles = config.navTiles || [];
  const kinds = config.quickKinds || [];
  const me = config.user.draftKey || config.user.recordId;
  const labelOf = new Map(widgets.map((w) => [w.id, w.label] as const));
  const find = (selector: string) => drawer.querySelector(selector) as HTMLElement | null;

  const reportPickerHtml = (selected: string[] | null, index: number, options: ReportOption[]): string => {
    const picked = new Set(selected === null ? BUILTIN_REPORT_IDS : selected);
    const groups: ReportOption["group"][] = ["builtin", "capex", "rm", "misc", "shared"];
    const chips = groups
      .map((group) => {
        const rows = options.filter((o) => o.group === group);
        if (!rows.length) return "";
        return `<div class="fh2ReportGroup"><span class="fh2ReportGroupLabel">${esc(REPORT_GROUP_LABELS[group])}</span><div class="fh2Chips">${rows
          .map(
            (o) =>
              `<button type="button" class="fh2Chip" data-role="report-pick" data-index="${index}" data-id="${esc(o.id)}" aria-pressed="${
                picked.has(o.id) ? "true" : "false"
              }">${esc(o.name)}</button>`,
          )
          .join("")}</div></div>`;
      })
      .join("");
    return `
    <div class="fh2ReportPick">
      <div class="fh2RoleHint">Reports this template can switch between. Nothing picked means Property projects and Supervised projects.</div>
      ${chips || `<div class="fh2RoleHint">The report list has not loaded.</div>`}
    </div>`;
  };

  const pickerHtml = (on: WidgetId[], index: number, reports: string[] | null, options: ReportOption[]): string => {
    const ordered: WidgetMeta[] = [
      ...on.map((id) => widgets.find((w) => w.id === id)).filter((w): w is WidgetMeta => !!w),
      ...widgets.filter((w) => on.indexOf(w.id) === -1),
    ];
    const rows = ordered.map((meta) => {
      const enabled = on.indexOf(meta.id) !== -1;
      return `
      <div class="fh2WidgetOpt ${enabled ? "is-on" : "is-off"}" data-widget="${meta.id}">
        <label class="fh2WidgetMain">
          <input type="checkbox" data-role="toggle" data-index="${index}" data-widget="${meta.id}" ${enabled ? "checked" : ""}>
          <span><span class="fh2WidgetName">${esc(meta.label)}<span class="fh2Help" tabindex="0" role="note" aria-label="${esc(meta.description)}" data-tip="${esc(meta.description)}">?</span></span></span>
        </label>
        ${meta.id === "reports" && enabled ? reportPickerHtml(reports, index, options) : ""}
      </div>`;
    });
    return `<div class="fh2WidgetPicker">${rows.join("")}</div>`;
  };

  const navPickerHtml = (nav: NavConfig, index: number): string => {
    const selected = nav.tiles === null ? new Set(tiles.map((t) => t.key)) : new Set(nav.tiles);
    return `
    <div class="fh2NavPick">
      <label class="fh2NavToggle"><input type="checkbox" data-role="nav-toggle" data-index="${index}" ${nav.enabled ? "checked" : ""}> Show navigation tiles</label><span class="fh2Help" tabindex="0" role="note" aria-label="${NAV_HELP}" data-tip="${NAV_HELP}">?</span>
      ${
        nav.enabled
          ? tiles.length
            ? `<div class="fh2Chips fh2NavChips">${tiles
                .map(
                  (tile) =>
                    `<button type="button" class="fh2Chip fh2Chip--tile" data-role="nav-tile" data-index="${index}" data-key="${esc(tile.key)}" aria-pressed="${
                      selected.has(tile.key) ? "true" : "false"
                    }" style="--tile:var(--faciliq-${esc(tile.color)}, var(--fh2-brand))"><span class="fh2TileDot" aria-hidden="true"></span>${esc(tile.title)}</button>`,
                )
                .join("")}</div>`
            : `<div class="fh2RoleHint">This org has no tiles yet (Home Page Settings, Tiles).</div>`
          : ""
      }
    </div>`;
  };

  const quickPickerHtml = (quick: QuickConfig, index: number): string => {
    const selected = quick.kinds === null ? new Set(kinds.map((k) => k.id)) : new Set(quick.kinds);
    return `
    <div class="fh2NavPick fh2QuickPick">
      <label class="fh2NavToggle"><input type="checkbox" data-role="quick-toggle" data-index="${index}" ${quick.enabled ? "checked" : ""}> Show quick create</label><span class="fh2Help" tabindex="0" role="note" aria-label="${QUICK_HELP}" data-tip="${QUICK_HELP}">?</span>
      ${
        quick.enabled
          ? `<div class="fh2Chips fh2NavChips">${kinds
              .map(
                (kind) =>
                  `<button type="button" class="fh2Chip fh2Chip--tile" data-role="quick-kind" data-index="${index}" data-key="${esc(kind.id)}" aria-pressed="${
                    selected.has(kind.id) ? "true" : "false"
                  }" style="--tile:${QUICK_KIND_COLORS[kind.id] || "var(--fh2-brand)"}"><span class="fh2TileDot" aria-hidden="true"></span>${esc(kind.label)}</button>`,
              )
              .join("")}</div>`
          : ""
      }
    </div>`;
  };

  const close = () => {
    drawer.hidden = true;
    drawer.innerHTML = "";
    view = { kind: "list", confirmDelete: null };
  };

  const setStatus = (text: string, error = false) => {
    const status = find('[data-role="status"]');
    if (!status) return;
    status.textContent = text;
    status.classList.toggle("is-error", error);
  };

  const titlesFor = (id: string): string[] => {
    if (!stored) return [];
    return titles.filter((title) => (stored!.assignments[title.id] || LEGACY_TEMPLATE_ID) === id).map((title) => title.name);
  };

  const gistOf = (t: HomeTemplate): string => {
    if (t.legacy) return "The homepage your org has today: Welcome, Quick Access and Notifications.";
    const parts = t.widgets.map((id) => labelOf.get(id) || id);
    if (t.quick.enabled) parts.unshift("Quick create");
    if (t.nav.enabled) parts.unshift("Navigation tiles");
    return parts.length ? parts.join(", ") : "Nothing selected";
  };

  const previewPath = (id: string) => homeUrl(ctx.search, { template: id, configure: null, editTemplate: null, asTitle: null });

  const listHtml = (): string => {
    if (!stored) return "";
    const confirming = view.kind === "list" ? view.confirmDelete : null;
    const cards = stored.templates
      .map((t) => {
        const used = titlesFor(t.id);
        const usedText = used.length ? `Used by ${used.map(esc).join(", ")}` : t.legacy ? "Not in use" : "Not assigned yet";
        const legacyNote = t.legacy ? ` <span class="fh2TplNote">Titles without a template get this one.</span>` : "";
        const confirm =
          confirming === t.id
            ? `<div class="fh2ApplyConfirm" role="alertdialog">
                <span>Delete <strong>${esc(t.name)}</strong>?${
                  used.length ? ` ${used.length} title${used.length === 1 ? " goes" : "s go"} back to Old Homepage.` : ""
                }</span>
                <span class="fh2ApplyConfirmBtns">
                  <button type="button" class="fh2Btn fh2Btn--ghost" data-role="delete-cancel">Cancel</button>
                  <button type="button" class="fh2Btn fh2Btn--decline" data-role="delete-confirm" data-id="${esc(t.id)}">Delete</button>
                </span>
              </div>`
            : "";
        const preview = previewPath(t.id);
        return `
          <div class="fh2Tpl${t.builtin ? " is-builtin" : ""}" data-id="${esc(t.id)}">
            <div class="fh2TplHead">
              <span class="fh2TplName">${esc(t.name)}</span>
              ${t.builtin ? `<span class="fh2TplBadge">Built in</span>` : ""}
            </div>
            <div class="fh2TplGist">${esc(gistOf(t))}</div>
            <div class="fh2TplUsed">${usedText}${legacyNote}</div>
            <div class="fh2TplActions">
              <button type="button" class="fh2Btn" data-role="tpl-assign" data-id="${esc(t.id)}">Assign to unit heads</button>
              <a class="fh2Btn fh2Btn--ghost" href="${esc(BASENAME + preview)}" data-spa="${esc(preview)}">Preview</a>
              ${t.builtin ? "" : `<button type="button" class="fh2Btn fh2Btn--ghost" data-role="tpl-edit" data-id="${esc(t.id)}">Edit</button>`}
              ${t.builtin ? "" : `<button type="button" class="fh2LinkBtn fh2LinkBtn--danger" data-role="tpl-delete" data-id="${esc(t.id)}">Delete</button>`}
            </div>
            ${confirm}
          </div>`;
      })
      .join("");
    return `
      ${unmatchedHtml()}
      <div class="fh2TplToolbar">
        <button type="button" class="fh2Btn" data-role="tpl-new">+ New template</button>
      </div>
      <div class="fh2TplList">${cards}</div>`;
  };

  /** Assignments saved under a title name that no longer exists (renamed before titles had ids). */
  const unmatchedHtml = (): string => {
    const unmatched = (stored && stored.unmatched) || {};
    const names = Object.keys(unmatched);
    if (!names.length) return "";
    const nameOf = (id: string) => {
      const t = stored!.templates.find((x) => x.id === id);
      return t ? t.name : id;
    };
    const items = names.map((name) => `<li><strong>${esc(name)}</strong> had ${esc(nameOf(unmatched[name]))}</li>`).join("");
    return `
      <div class="fh2Note" role="status">
        <p>These titles were renamed or removed, so nobody gets their template now. Assign the template to the current title, then dismiss this note.</p>
        <ul>${items}</ul>
        <button type="button" class="fh2LinkBtn" data-role="unmatched-dismiss">Dismiss</button>
      </div>`;
  };

  const editHtml = (t: HomeTemplate): string => `
    <div class="fh2TplEditor">
      <label class="fh2TplField">
        <span>Template name</span>
        <input type="text" data-role="tpl-name" maxlength="60" placeholder="For example: Store managers" value="${esc(t.name)}">
      </label>
      <p class="fh2RoleHint fh2TplStep">Pick what this template shows. Preview opens it as the real homepage, where you drag widgets into place and resize them.</p>
      ${navPickerHtml(t.nav, 0)}
      ${quickPickerHtml(t.quick, 0)}
      ${pickerHtml(t.widgets, 0, t.reports, reportOptions)}
    </div>`;

  const assignHtml = (templateId: string, picked: Set<string>): string => {
    if (!stored) return "";
    const template = stored.templates.find((t) => t.id === templateId);
    if (!template) return `<div class="fh2Empty">That template no longer exists.</div>`;
    const rows = titles
      .map((title) => {
        const key = title.id;
        const current = currentTemplateFor(stored!, title);
        const currentName = current ? current.name : "Old Homepage";
        const isCurrent = !!current && current.id === templateId;
        const checked = picked.has(key);
        const warn = checked && !isCurrent ? `<span class="fh2AssignWarn">Replaces ${esc(currentName)}</span>` : "";
        const leaving = !checked && isCurrent && templateId !== LEGACY_TEMPLATE_ID ? `<span class="fh2AssignWarn">Goes back to Old Homepage</span>` : "";
        return `
          <label class="fh2AssignRow${checked ? " is-on" : ""}">
            <input type="checkbox" data-role="assign-pick" data-key="${esc(key)}" ${checked ? "checked" : ""}>
            <span class="fh2AssignTitle">${esc(title.name)}</span>
            <span class="fh2AssignCurrent">Current: ${esc(currentName)}</span>
            ${warn}${leaving}
          </label>`;
      })
      .join("");
    return `
      <div class="fh2Assign">
        <p class="fh2AssignLead">Pick the Unit Head titles that get <strong>${esc(template.name)}</strong>. A title has one template, so assigning this one replaces the template it has now.</p>
        <div class="fh2AssignTools">
          <button type="button" class="fh2LinkBtn" data-role="assign-all">Select all</button>
          <button type="button" class="fh2LinkBtn" data-role="assign-none">Clear</button>
        </div>
        <div class="fh2AssignList">${rows || `<div class="fh2Empty">No Unit Head titles were found on this org.</div>`}</div>
      </div>`;
  };

  const render = () => {
    if (!stored) return;
    const before = find(".fh2DrawerPanel");
    const scrollTop = before ? before.scrollTop : 0;
    let heading = "Customize homepage";
    let lead = "Build homepage templates and assign them to Unit Head titles. A title without a template sees the Old Homepage.";
    let body = "";
    let foot = "";
    if (view.kind === "list") {
      body = listHtml();
      foot = `<button type="button" class="fh2Btn fh2Btn--ghost" data-role="close">Close</button>`;
    } else if (view.kind === "edit") {
      heading = view.isNew ? "New template" : `Edit ${view.template.name || "template"}`;
      lead = "Name the template and pick what it shows, then preview it to arrange the layout.";
      body = editHtml(view.template);
      foot = `<button type="button" class="fh2Btn fh2Btn--ghost" data-role="to-list">Cancel</button>
        <button type="button" class="fh2Btn" data-role="tpl-preview">Preview and arrange</button>`;
    } else {
      const id = view.templateId;
      const template = stored.templates.find((t) => t.id === id);
      heading = `Assign ${template ? template.name : "template"}`;
      lead = "Each title shows the template it uses today.";
      body = assignHtml(id, view.picked);
      foot = `<button type="button" class="fh2Btn fh2Btn--ghost" data-role="to-list">Back</button>
        <button type="button" class="fh2Btn" data-role="assign-save">Save assignments</button>`;
    }
    drawer.innerHTML = `
      <div class="fh2DrawerPanel" role="dialog" aria-label="${esc(heading)}">
        <div class="fh2DrawerHead">
          <div>
            <h2>${esc(heading)}</h2>
            <p>${esc(lead)}</p>
          </div>
          <button type="button" class="fh2IconBtn" data-role="close" aria-label="Close">&#x2715;</button>
        </div>
        <div class="fh2DrawerBody">${body}</div>
        <div class="fh2DrawerFoot">
          <span class="fh2DrawerStatus" data-role="status"></span>
          <span>${foot}</span>
        </div>
      </div>`;
    drawer.hidden = false;
    const after = find(".fh2DrawerPanel");
    if (after && scrollTop) after.scrollTop = scrollTop;
  };
  const editing = (): HomeTemplate | null => (view.kind === "edit" ? view.template : null);

  const run = async (overlay: string, work: () => Promise<void>) => {
    if (busy) return;
    busy = true;
    drawer.querySelectorAll(".fh2DrawerFoot button, .fh2TplActions button").forEach((b) => ((b as HTMLButtonElement).disabled = true));
    setStatus("Saving…");
    const hide = showPageOverlay(ctx.host, esc, overlay);
    try {
      await work();
      hide();
    } catch (err: any) {
      hide();
      busy = false;
      render();
      setStatus(`Could not save: ${err.message}`, true);
    }
  };

  const assignedKeys = (id: string) =>
    new Set(titles.map((title) => title.id).filter((key) => (stored!.assignments[key] || LEGACY_TEMPLATE_ID) === id));

  // A text selection dragged out of the panel ends with a click on the backdrop; close only when the press started there too.
  let pressedBackdrop = false;
  drawer.addEventListener("mousedown", (event) => {
    pressedBackdrop = event.target === drawer;
  });

  drawer.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    // The "?" sits inside the widget's label: a click on it must not tick the box.
    if (target.closest(".fh2Help")) {
      event.preventDefault();
      return;
    }
    if (target === drawer) {
      if (pressedBackdrop) close();
      return;
    }
    const control = target.closest("[data-role]") as HTMLElement | null;
    if (!control || !stored) return;
    const role = control.dataset.role;
    if (role === "close") {
      close();
      return;
    }
    if (role === "to-list") {
      view = { kind: "list", confirmDelete: null };
      render();
      return;
    }
    if (role === "tpl-new") {
      view = { kind: "edit", template: newTemplate(), isNew: true };
      render();
      return;
    }
    if (role === "tpl-edit") {
      const found = stored.templates.find((t) => t.id === control.dataset.id);
      if (!found || found.builtin) return;
      view = { kind: "edit", template: copyTemplate(found), isNew: false };
      render();
      return;
    }
    if (role === "tpl-delete" || role === "delete-cancel") {
      view = { kind: "list", confirmDelete: role === "tpl-delete" ? control.dataset.id || null : null };
      render();
      return;
    }
    if (role === "delete-confirm") {
      const id = control.dataset.id || "";
      void run("Deleting the template…", async () => {
        await saveLayoutsWith(ctx, (s) => {
          s.templates = s.templates.filter((t) => t.builtin || t.id !== id);
          for (const key of Object.keys(s.assignments)) if (s.assignments[key] === id) delete s.assignments[key];
        });
        goHome(ctx, { configure: "1", template: null, editTemplate: null });
      });
      return;
    }
    if (role === "unmatched-dismiss") {
      void run("Saving…", async () => {
        await saveLayoutsWith(ctx, (s) => {
          s.unmatched = {};
        });
        goHome(ctx, { configure: "1", template: null, editTemplate: null });
      });
      return;
    }
    if (role === "tpl-assign") {
      const id = control.dataset.id || "";
      view = { kind: "assign", templateId: id, picked: assignedKeys(id) };
      render();
      return;
    }
    if (view.kind === "assign" && (role === "assign-all" || role === "assign-none")) {
      view.picked = role === "assign-all" ? new Set(titles.map((title) => title.id)) : new Set();
      render();
      return;
    }
    if (role === "assign-save" && view.kind === "assign") {
      const id = view.templateId;
      const picked = new Set(view.picked);
      const keys = titles.map((title) => title.id);
      void run("Saving assignments…", async () => {
        await saveLayoutsWith(ctx, (s) => {
          for (const key of keys) {
            const current = s.assignments[key] || LEGACY_TEMPLATE_ID;
            if (picked.has(key)) s.assignments[key] = id;
            else if (current === id) delete s.assignments[key];
          }
        });
        goHome(ctx, { configure: "1", template: null, editTemplate: null });
      });
      return;
    }
    if (role === "tpl-preview" && view.kind === "edit") {
      const t = view.template;
      const nameInput = find('[data-role="tpl-name"]') as HTMLInputElement | null;
      t.name = (nameInput ? nameInput.value : t.name).trim().replace(/\s+/g, " ");
      if (!t.name) {
        setStatus("Give the template a name first.", true);
        if (nameInput) nameInput.focus();
        return;
      }
      if (!t.widgets.length && !t.nav.enabled && !t.quick.enabled) {
        setStatus("Pick at least one widget, the tiles, or quick create.", true);
        return;
      }
      const draft = copyTemplate(t);
      void run("Opening the preview…", async () => {
        await saveLayoutsWith(ctx, (s) => {
          s.drafts[me] = draft;
        });
        goHome(ctx, { editTemplate: "draft", configure: null, template: null, asTitle: null });
      });
      return;
    }
    const t = editing();
    if (!t) return;
    if (role === "nav-tile") {
      const key = control.dataset.key || "";
      if (!key) return;
      const all = tiles.map((x) => x.key);
      const current = t.nav.tiles === null ? all.slice() : t.nav.tiles.slice();
      const at = current.indexOf(key);
      if (at === -1) current.push(key);
      else current.splice(at, 1);
      // Every tile selected is stored as "all", so tiles added later show up too.
      t.nav.tiles = all.every((k) => current.indexOf(k) !== -1) ? null : all.filter((k) => current.indexOf(k) !== -1);
      render();
      return;
    }
    if (role === "quick-kind") {
      const key = control.dataset.key || "";
      if (!key) return;
      const all = kinds.map((k) => k.id);
      const current = t.quick.kinds === null ? all.slice() : t.quick.kinds.slice();
      const at = current.indexOf(key);
      if (at === -1) current.push(key);
      else current.splice(at, 1);
      // Every kind selected is stored as "all"; none selected also means all (the strip needs something to offer).
      t.quick.kinds = all.every((k) => current.indexOf(k) !== -1) || !current.length ? null : all.filter((k) => current.indexOf(k) !== -1);
      render();
      return;
    }
    if (role === "report-pick") {
      const id = control.dataset.id || "";
      if (!id) return;
      const current = t.reports === null ? BUILTIN_REPORT_IDS.slice() : t.reports.slice();
      const at = current.indexOf(id);
      if (at === -1) current.push(id);
      else current.splice(at, 1);
      // Keep the catalog's order so the tabs read the same way everywhere.
      const order = reportOptions.map((o) => o.id);
      current.sort((a, b) => order.indexOf(a) - order.indexOf(b));
      t.reports = current.length ? current : null;
      render();
    }
  });

  drawer.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement;
    const t = editing();
    if (t && input.dataset.role === "tpl-name") t.name = input.value;
  });

  drawer.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.tagName !== "INPUT") return;
    if (input.dataset.role === "assign-pick" && view.kind === "assign") {
      const key = input.dataset.key || "";
      if (input.checked) view.picked.add(key);
      else view.picked.delete(key);
      render();
      return;
    }
    const t = editing();
    if (!t) return;
    if (input.dataset.role === "nav-toggle") {
      t.nav.enabled = input.checked;
      if (!t.nav.enabled) t.nav.tiles = null;
      render();
      return;
    }
    if (input.dataset.role === "quick-toggle") {
      t.quick.enabled = input.checked;
      if (!t.quick.enabled) t.quick.kinds = null;
      render();
      return;
    }
    if (input.dataset.role !== "toggle") return;
    const id = input.dataset.widget as WidgetId;
    const position = t.widgets.indexOf(id);
    if (input.checked && position === -1) t.widgets.push(id);
    if (!input.checked && position !== -1) {
      t.widgets.splice(position, 1);
      delete t.widths[id];
    }
    render();
  });

  const loadReportOptions = async (): Promise<ReportOption[]> => {
    const [catalog, shared] = await Promise.all([
      ctx
        .fetchJson<{ reports: { id: string; name: string; group: ReportOption["group"] }[] }>(`${config.endpoints.homepage}?action=reportCatalog`)
        .then((p) => (p.reports || []).map((r) => ({ id: r.id, name: r.name, group: r.group })))
        .catch(() => [] as ReportOption[]),
      ctx.loadSharedReports().then((rows) => rows.map((r) => ({ id: r.id, name: r.name, group: "shared" as const }))),
    ]);
    return [...catalog, ...shared];
  };

  const openDrawer = async (initial: string) => {
    if (button) button.disabled = true;
    try {
      const [payload, options] = await Promise.all([
        ctx.fetchJson<{ layouts: LayoutConfig; titles: unknown[] }>(`${config.endpoints.homepage}?action=layouts`),
        loadReportOptions(),
      ]);
      reportOptions = options;
      stored = payload.layouts;
      if (!stored || stored.version !== 2) throw new Error("the stored templates are in an old format");
      const seen = new Set<string>();
      titles = [];
      for (const value of payload.titles || []) {
        const title = toTitleRef(value);
        if (title && !seen.has(title.id)) {
          seen.add(title.id);
          titles.push(title);
        }
      }
      view = { kind: "list", confirmDelete: null };
      if (initial === "edit" && stored.drafts[me]) {
        const draft = copyTemplate(stored.drafts[me]);
        view = { kind: "edit", template: draft, isNew: !stored.templates.some((t) => t.id === draft.id) };
      } else if (initial.indexOf("assign:") === 0) {
        const id = initial.slice("assign:".length);
        if (stored.templates.some((t) => t.id === id)) view = { kind: "assign", templateId: id, picked: assignedKeys(id) };
      }
      render();
    } catch (err: any) {
      if (err && err.name === "AbortError") return;
      window.alert(`Could not load the homepage templates: ${err.message}`);
    } finally {
      if (button) button.disabled = false;
    }
  };

  if (button) button.addEventListener("click", () => void openDrawer("list"));

  // ?configure=1 opens the list (the Settings menu links here); =edit reopens the template being
  // arranged; =assign:<id> lands on the assign step after a template is saved.
  const wants = new URLSearchParams(ctx.search).get("configure") || "";
  if (wants) void openDrawer(wants);
}

// ---------------------------------------------------------------------------
// Arrange mode (?editTemplate=draft)
// ---------------------------------------------------------------------------

/*
 * The unsaved template drawn as the real page. Widgets move by their header (drop on an edge:
 * left or right puts them side by side, top or bottom gives a row of its own) and a bar between
 * two widgets resizes the pair. Save stores the template and opens the assign step.
 */
export function initArrangeMode(ctx: WriteContext, page: ParentNode): void {
  const { config } = ctx;
  if (!config.layout.editing || !config.user.canConfigure) return;
  const grid = page.querySelector<HTMLElement>("#fh2Grid");
  const bar = page.querySelector<HTMLElement>('[data-role="edit-bar"]');
  const stored = config.layout.config;
  const me = config.user.draftKey || config.user.recordId;
  const base = stored && stored.drafts ? stored.drafts[me] : null;
  if (!grid || !bar || !base) return;
  const draft = copyTemplate(base);
  const metas = config.widgets || [];
  const canShare = (id: WidgetId) => {
    const meta = metas.find((w) => w.id === id);
    return !!meta && (meta.sizes || [meta.size]).indexOf("half") !== -1;
  };
  const sections = () => Array.from(grid.children).filter((el) => el.classList.contains("fh2Widget")) as HTMLElement[];
  const sectionOf = (el: EventTarget | null) => (el ? ((el as HTMLElement).closest(".fh2Widget[data-widget]") as HTMLElement | null) : null);
  const dropClasses = ["is-drop-left", "is-drop-right", "is-drop-above", "is-drop-below"];

  /** Each widget says what it can be: a Half / Full toggle on widgets that can share a row, "Full width only" on the rest. */
  const sizeControl = (section: HTMLElement, id: WidgetId, cols: number) => {
    const head = section.querySelector(".fh2CardHead") as HTMLElement | null;
    if (!head) return;
    const old = head.querySelector(".fh2SizeCtl");
    if (old && old.parentNode) old.parentNode.removeChild(old);
    const ctl = document.createElement("span");
    ctl.className = "fh2SizeCtl";
    if (!canShare(id)) {
      ctl.innerHTML = `<span class="fh2SizeFixed" title="Tables need the whole row">Full width only</span>`;
    } else {
      const full = cols === 6 && draft.widths[id] === "full";
      ctl.innerHTML = `<span class="fh2SizeLabel">Size</span><span class="fh2SizeSeg" role="group" aria-label="Widget size"><button type="button" data-role="size-pick" data-widget="${id}" data-size="half" aria-pressed="${full ? "false" : "true"}" title="Shares a row with the widget next to it">Half</button><button type="button" data-role="size-pick" data-widget="${id}" data-size="full" aria-pressed="${full ? "true" : "false"}" title="Takes the whole row">Full</button></span>`;
    }
    head.insertBefore(ctl, head.querySelector(".fh2CardActions"));
  };

  // Lays the sections out the way the server does and puts a resize bar on the left widget of each pair.
  const layout = () => {
    const byId = new Map(sections().map((s) => [s.dataset.widget as WidgetId, s] as const));
    grid.querySelectorAll(".fh2EditSplit").forEach((el) => el.parentNode && el.parentNode.removeChild(el));
    for (const cell of planCells(draft.widgets, draft.widths, metas)) {
      const section = byId.get(cell.id);
      if (!section) continue;
      grid.appendChild(section);
      section.classList.toggle("fh2Widget--span1", cell.cols !== 6);
      section.classList.toggle("fh2Widget--span2", cell.cols === 6);
      section.classList.toggle("fh2Widget--wide", cell.cols === 4);
      section.classList.toggle("fh2Widget--narrow", cell.cols === 2);
      section.classList.add("is-arrangeable");
      section.dataset.cols = String(cell.cols);
      section.draggable = true;
      sizeControl(section, cell.id, cell.cols);
      if (cell.mate) {
        const handle = document.createElement("span");
        handle.className = "fh2PvSplit fh2EditSplit";
        handle.dataset.role = "edit-split";
        handle.dataset.left = cell.id;
        handle.dataset.right = cell.mate;
        handle.title = "Drag to change how much room each side gets";
        handle.setAttribute("aria-label", "Resize");
        section.appendChild(handle);
      }
    }
  };

  type DropSide = "left" | "right" | "above" | "below";
  let downOnHead = false;
  let dragFrom: WidgetId | null = null;
  let splitting = false;
  const clearMarks = () => sections().forEach((s) => s.classList.remove(...dropClasses, "is-dragging"));
  const dropSide = (section: HTMLElement, event: DragEvent): DropSide => {
    const r = section.getBoundingClientRect();
    const vertical: DropSide = event.clientY - r.top < r.height / 2 ? "above" : "below";
    if (!dragFrom || !canShare(dragFrom) || !canShare(section.dataset.widget as WidgetId)) return vertical;
    const leftDist = event.clientX - r.left;
    const rightDist = r.right - event.clientX;
    const sideDist = Math.min(leftDist, rightDist);
    const topDist = Math.min(event.clientY - r.top, r.bottom - event.clientY);
    if (sideDist > r.width * 0.3) return vertical;
    return sideDist <= topDist ? (leftDist < rightDist ? "left" : "right") : vertical;
  };

  grid.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
    downOnHead = !!target.closest(".fh2CardHead") && !target.closest("a, button, input, select, .fh2SizeCtl");
    const handle = target.closest(".fh2EditSplit") as HTMLElement | null;
    if (!handle) return;
    event.preventDefault();
    event.stopPropagation();
    const left = sectionOf(handle);
    const right = left ? (left.nextElementSibling as HTMLElement | null) : null;
    if (!left || !right) return;
    splitting = true;
    handle.setPointerCapture(event.pointerId);
    handle.classList.add("is-active");
    const startLeft = left.getBoundingClientRect().left;
    const total = right.getBoundingClientRect().right - startLeft;
    let leftCols = Number(left.dataset.cols || "3");
    const show = (cols: number) => {
      left.classList.toggle("fh2Widget--wide", cols === 4);
      left.classList.toggle("fh2Widget--narrow", cols === 2);
      right.classList.toggle("fh2Widget--wide", cols === 2);
      right.classList.toggle("fh2Widget--narrow", cols === 4);
    };
    const move = (e: PointerEvent) => {
      const fraction = (e.clientX - startLeft) / Math.max(1, total);
      const cols = fraction < 5 / 12 ? 2 : fraction > 7 / 12 ? 4 : 3;
      if (cols !== leftCols) {
        leftCols = cols;
        show(cols);
      }
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      splitting = false;
      const leftId = handle.dataset.left as WidgetId;
      const rightId = handle.dataset.right as WidgetId;
      draft.widths[leftId] = leftCols === 4 ? "wide" : leftCols === 2 ? "narrow" : "half";
      draft.widths[rightId] = leftCols === 4 ? "narrow" : leftCols === 2 ? "wide" : "half";
      layout();
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  });
  grid.addEventListener("dragstart", (event) => {
    const section = sectionOf(event.target);
    if (!section || splitting || !downOnHead) {
      event.preventDefault();
      return;
    }
    dragFrom = section.dataset.widget as WidgetId;
    section.classList.add("is-dragging");
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", dragFrom);
    }
  });
  grid.addEventListener("dragover", (event) => {
    const section = sectionOf(event.target);
    if (!section || !dragFrom || section.dataset.widget === dragFrom) return;
    event.preventDefault();
    const side = dropSide(section, event);
    if (section.classList.contains("is-drop-" + side)) return;
    sections().forEach((s) => s.classList.remove(...dropClasses));
    section.classList.add("is-drop-" + side);
  });
  grid.addEventListener("dragend", () => {
    dragFrom = null;
    clearMarks();
  });
  grid.addEventListener("drop", (event) => {
    const section = sectionOf(event.target);
    if (!section || !dragFrom) return;
    event.preventDefault();
    const from = dragFrom;
    const targetId = section.dataset.widget as WidgetId;
    const side = dropSide(section, event);
    dragFrom = null;
    clearMarks();
    if (targetId === from) return;
    const list = draft.widgets;
    const fromAt = list.indexOf(from);
    if (fromAt === -1) return;
    list.splice(fromAt, 1);
    const toAt = list.indexOf(targetId);
    if (toAt === -1) {
      list.splice(fromAt, 0, from);
      return;
    }
    list.splice(side === "right" || side === "below" ? toAt + 1 : toAt, 0, from);
    if (side === "left" || side === "right") {
      // A new pair starts at the default share; the old share was set against another partner.
      if (canShare(from)) delete draft.widths[from];
      if (canShare(targetId)) delete draft.widths[targetId];
    } else if (canShare(from)) {
      draft.widths[from] = "full";
    }
    layout();
  });

  // Links inside the widgets would leave the page mid-arrangement.
  grid.addEventListener(
    "click",
    (event) => {
      const target = event.target as HTMLElement;
      const pick = target.closest('[data-role="size-pick"]') as HTMLElement | null;
      if (pick) {
        event.preventDefault();
        event.stopPropagation();
        const id = pick.dataset.widget as WidgetId;
        if (pick.dataset.size === "full") draft.widths[id] = "full";
        else delete draft.widths[id];
        layout();
        return;
      }
      if (target.closest("a[href], [data-href], button")) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );

  // Edge auto-scroll while dragging: a widget dragged near the top or bottom of the window scrolls
  // the page, faster the closer it gets. Firefox reports 0,0 on drag events, so those are skipped.
  const EDGE = 90;
  let dragY = -1;
  let scrolling = 0;
  const scrollStep = () => {
    if (!dragFrom) {
      scrolling = 0;
      return;
    }
    const h = window.innerHeight;
    let dy = 0;
    if (dragY >= 0 && dragY < EDGE) dy = -Math.ceil(((EDGE - dragY) / EDGE) * 28);
    else if (dragY > h - EDGE) dy = Math.ceil(((dragY - (h - EDGE)) / EDGE) * 28);
    if (dy) window.scrollBy(0, dy);
    scrolling = window.requestAnimationFrame(scrollStep);
  };
  const trackDrag = (event: DragEvent) => {
    if (!dragFrom) return;
    if (event.type === "drag" && event.clientX === 0 && event.clientY === 0) return;
    dragY = event.clientY;
    if (!scrolling) scrolling = window.requestAnimationFrame(scrollStep);
  };
  const endDrag = () => {
    dragY = -1;
    if (scrolling) window.cancelAnimationFrame(scrolling);
    scrolling = 0;
  };
  document.addEventListener("dragover", trackDrag);
  document.addEventListener("drag", trackDrag);
  document.addEventListener("dragend", endDrag);
  ctx.onDispose(() => {
    document.removeEventListener("dragover", trackDrag);
    document.removeEventListener("drag", trackDrag);
    document.removeEventListener("dragend", endDrag);
    endDrag();
  });

  const lockBar = (text: string) => {
    bar.querySelectorAll("button").forEach((b) => ((b as HTMLButtonElement).disabled = true));
    return showPageOverlay(ctx.host, ctx.esc, text);
  };
  const unlockBar = (hide: () => void, err: any) => {
    hide();
    bar.querySelectorAll("button").forEach((b) => ((b as HTMLButtonElement).disabled = false));
    window.alert(`Could not save: ${err.message}`);
  };
  bar.addEventListener("click", (event) => {
    const control = (event.target as HTMLElement).closest("[data-role]") as HTMLElement | null;
    if (!control) return;
    if (control.dataset.role === "edit-back") {
      const hide = lockBar("Back to the settings…");
      saveLayoutsWith(ctx, (s) => {
        s.drafts[me] = copyTemplate(draft);
      })
        .then(() => {
          hide();
          goHome(ctx, { editTemplate: null, configure: "edit" });
        })
        .catch((err) => unlockBar(hide, err));
      return;
    }
    if (control.dataset.role === "edit-save") {
      const hide = lockBar("Saving " + draft.name + "…");
      const saved = copyTemplate(draft);
      saveLayoutsWith(ctx, (s) => {
        const at = s.templates.findIndex((t) => t.id === saved.id);
        if (at === -1) s.templates.push(saved);
        else s.templates[at] = saved;
        delete s.drafts[me];
      })
        .then(() => {
          hide();
          goHome(ctx, { editTemplate: null, configure: "assign:" + saved.id });
        })
        .catch((err) => unlockBar(hide, err));
    }
  });

  layout();
}

/** "Back to my homepage" links in previews (classic boot). */
export function bindBackHome(ctx: WriteContext, page: ParentNode): void {
  const path = homeUrl(ctx.search, { asTitle: null, configure: null, template: null, editTemplate: null });
  page.querySelectorAll<HTMLAnchorElement>('a[data-role="back-home"]').forEach((link) => {
    link.href = BASENAME + path;
    link.dataset.spa = path;
  });
}
