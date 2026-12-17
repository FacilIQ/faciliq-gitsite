import { loadApex } from "../dashboards/lib/charts";
import type { ClientContext } from "../dashboards/spec";

/*
 * The Evaluations Dashboard's own client, ported from the classic page's static script
 * (faciliq-relate-apps apps/merge-reports/vanilla/audits-dashboard/static/script.ts): location
 * drill-down, section and sub-section drill-down, department question detail, the two charts and the
 * Export Data CSV. The filter panel, saved searches and chips are the shared dashboard client's.
 *
 * The page's data comes from the Maestro HTML's data scripts (window.fullQuestionList = [...]; and
 * the chart options), read with JSON.parse only; nothing in them runs. The server markup's inline
 * calls arrive as data-dash-call / data-dash-args (lib/fragment.ts); markup built here uses the
 * same attributes, handled by one delegated listener. Record text is escaped wherever it becomes
 * HTML (the classic script wrote question, section and type text raw).
 */

type Score = { name: string; correct: number; possible: number; percentage: number };
type SubSection = { path: string[]; name: string; correct: number; possible: number; percentage: number; hasChildren: boolean };
type LocationNode = {
  locationId: string;
  locationName: string;
  children: LocationNode[];
  sectionScores: Score[];
  tagScores: Score[];
  subSectionTree: SubSection[];
};
type Question = {
  ownSeq: number | null;
  sectionName: string;
  question: string;
  result: string;
  autoFail: string;
  qType: string;
  qTags: string;
  propSeq: number | null;
  auditSeqnum: number;
};
type Lookup = Record<string, { correct: number; possible: number; percentage: number }>;

interface PageData {
  fullQuestionList: Question[];
  subSectionTree: SubSection[];
  locationTree: LocationNode[];
  auditExportData: Array<{ meta: Record<string, unknown>; questions: Array<Record<string, unknown>> }>;
  sectionScoresLookup: Lookup;
  tagScoresLookup: Lookup;
  mainColor: string;
  charts: Record<string, Record<string, any>>;
}

const FN = "__FUNCTION__:";
const CHART_VARS: Record<string, string> = { _rawSectionOptions: "scoringBySectionChart", _rawTagOptions: "scoringByTagChart" };

/** The page's data scripts, as JSON. Missing pieces read as empty. */
export function readPageData(html: string): PageData {
  const json = (name: string): unknown => {
    const m = new RegExp(String.raw`window\.` + name + String.raw` = (.*?);\s*\n`).exec(html);
    if (!m) return null;
    try {
      return JSON.parse(m[1]);
    } catch {
      return null;
    }
  };
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const obj = <T>(v: unknown): T => (v && typeof v === "object" && !Array.isArray(v) ? (v as T) : ({} as T));
  const color = /window\.mainColor = "(#[0-9a-fA-F]{3,8})"/.exec(html);
  const charts: Record<string, Record<string, any>> = {};
  for (const m of html.matchAll(/var (_raw[A-Za-z]+Options) = ("(?:[^"\\]|\\.)*");/g)) {
    const id = CHART_VARS[m[1]];
    if (!id) continue;
    try {
      charts[id] = JSON.parse(JSON.parse(m[2]) as string) as Record<string, any>;
    } catch {
      // Not the shape we know: that chart stays empty.
    }
  }
  return {
    fullQuestionList: arr<Question>(json("fullQuestionList")),
    subSectionTree: arr<SubSection>(json("subSectionTree")),
    locationTree: arr<LocationNode>(json("locationTree")),
    auditExportData: arr(json("auditExportData")),
    sectionScoresLookup: obj<Lookup>(json("sectionScoresLookup")),
    tagScoresLookup: obj<Lookup>(json("tagScoresLookup")),
    mainColor: color ? color[1] : "#8bc34a",
    charts,
  };
}

function escHtml(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** An element that runs a page call on click: data-dash-call + JSON args (attribute-escaped). */
function call(name: string, ...args: Array<string | number>): string {
  return `data-dash-call="${name}" data-dash-args="${escHtml(JSON.stringify(args))}" role="button" tabindex="0"`;
}

function formatScore(value: unknown): string {
  const numeric = Number(value || 0);
  if (Math.abs(numeric - Math.round(numeric)) < 0.000001) return Math.round(numeric).toString();
  return numeric.toFixed(1);
}

function setElementVisible(el: HTMLElement | null, isVisible: boolean): void {
  if (!el) return;
  el.hidden = !isVisible;
  el.style.setProperty("display", isVisible ? "block" : "none", "important");
}

function propSeqOf(locationId: string): number {
  const raw = String(locationId);
  const seqPart = raw.includes("___") ? raw.split("___")[1] : raw;
  return Number(seqPart.split("_")[0]);
}

/** The server chart options with their callbacks set locally (the "__FUNCTION__:" sources are never run). */
function serverChartOptions(raw: Record<string, any>, onSection: (name: string) => void): Record<string, any> {
  const options = JSON.parse(JSON.stringify(raw)) as Record<string, any>;
  const strip = (node: any) => {
    if (!node || typeof node !== "object") return;
    for (const key of Object.keys(node)) {
      const v = node[key];
      if (typeof v === "string" && v.startsWith(FN)) delete node[key];
      else strip(v);
    }
  };
  const had = {
    select: typeof options.chart?.events?.dataPointSelection === "string",
    label: typeof options.dataLabels?.formatter === "string",
    yaxis: typeof options.yaxis?.labels?.formatter === "string",
  };
  strip(options);
  if (had.label) options.dataLabels = { ...options.dataLabels, formatter: (val: unknown) => val + "%" };
  if (had.yaxis) {
    options.yaxis = {
      ...options.yaxis,
      labels: { ...(options.yaxis?.labels ?? {}), formatter: (val: unknown) => (Number.isFinite(+(val as number)) ? String(Math.round(+(val as number))) : "") },
    };
  }
  if (had.select) {
    options.chart = {
      ...options.chart,
      events: {
        ...(options.chart?.events ?? {}),
        dataPointSelection: (_e: unknown, _ctx: unknown, config: any) => {
          const idx = config?.dataPointIndex;
          const categories: string[] = config?.w?.config?.xaxis?.categories || [];
          if (categories[idx]) onSection(categories[idx]);
        },
      },
    };
  }
  return options;
}

type Chart = { updateOptions(o: Record<string, any>, redraw?: boolean, animate?: boolean): Promise<void>; render(): Promise<void>; destroy(): void };

export function mountEvaluations(root: HTMLElement, ctx: ClientContext): () => void {
  const data = readPageData(ctx.html);
  const byId = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${CSS.escape(id)}`);
  let disposed = false;
  const charts = new Set<Chart>();

  // ---- evaluation type picker (no auditType yet): the classic overlay, shown in the page
  const picker = byId<HTMLSelectElement>("auditTypeSelector");
  if (picker) {
    const overlay = picker.closest<HTMLElement>('div[style*="position: fixed"]');
    if (overlay) {
      overlay.style.position = "static";
      overlay.style.height = "auto";
      overlay.style.background = "transparent";
      overlay.style.padding = "24px 0";
    }
  }

  // ---- state (classic globals)
  let questionWeightChart: Chart | null = null;
  let deptPerformanceChart: Chart | null = null;
  let sectionChart: Chart | null = null;
  let tagChart: Chart | null = null;
  let currentNavPath: string[] = [];
  let sectionNavHistory: string[][] = [];
  let currentLocationId: string | null = null;
  let locationBreadcrumbStack: Array<{ locationId: string; locationName: string }> = [];
  let sectionDrillLocationId: string | null = null;
  let originalBreadcrumbHtml: string | null = null;
  let originalSectionTableHtml: string | null = null;
  let originalDeptTableHtml: string | null = null;

  const newChart = (el: Element | null, options: Record<string, any>, keep: (c: Chart) => void) => {
    if (!el) return;
    void loadApex()
      .then((ApexCharts) => {
        if (disposed) return;
        const c = new ApexCharts(el, options) as unknown as Chart;
        charts.add(c);
        keep(c);
        void c.render();
      })
      .catch((e) => console.error("evaluations dashboard: charts did not load", e));
  };
  const dropChart = (c: Chart | null) => {
    if (!c) return;
    charts.delete(c);
    try {
      c.destroy();
    } catch {
      // already gone
    }
  };

  // ---- location tree
  const findLocationNode = (nodes: LocationNode[], id: string): LocationNode | null => {
    for (const node of nodes) {
      if (node.locationId === id) return node;
      if (node.children && node.children.length > 0) {
        const found = findLocationNode(node.children, id);
        if (found) return found;
      }
    }
    return null;
  };
  const getLocationData = (id: string) => findLocationNode(data.locationTree, id);

  const getActiveSubSectionTree = (): SubSection[] => {
    const drillLocId = sectionDrillLocationId || currentLocationId;
    if (drillLocId) {
      const loc = getLocationData(drillLocId);
      if (loc) return loc.subSectionTree || [];
    }
    return data.subSectionTree;
  };

  const getActiveQuestionList = (): Question[] => {
    const all = data.fullQuestionList;
    if (!currentLocationId) return all;
    const loc = getLocationData(currentLocationId);
    if (!loc) return all;
    if (!loc.children || loc.children.length === 0) {
      const propSeq = propSeqOf(loc.locationId);
      if (Number.isFinite(propSeq)) return all.filter((q) => q.propSeq === propSeq);
    }
    return all;
  };

  const collectLeafPropSeqs = (node: LocationNode | null): number[] => {
    if (!node) return [];
    if (!node.children || node.children.length === 0) {
      const propSeq = propSeqOf(node.locationId);
      return Number.isFinite(propSeq) ? [propSeq] : [];
    }
    const out: number[] = [];
    for (const child of node.children) out.push(...collectLeafPropSeqs(child));
    return out;
  };

  const getQuestionListForLocation = (id: string): Question[] => {
    const all = data.fullQuestionList;
    const loc = getLocationData(id);
    if (!loc) return all;
    const propSeqs = new Set(collectLeafPropSeqs(loc));
    if (propSeqs.size === 0) return all;
    return all.filter((q) => q.propSeq != null && propSeqs.has(q.propSeq));
  };

  const setText = (id: string, text: string) => {
    const el = byId(id);
    if (el) el.textContent = text;
  };
  const setChartHeader = (chartId: string, text: string) => {
    const h2 = byId(chartId)?.closest("section")?.querySelector("h2");
    if (h2) h2.textContent = text;
  };
  const showBtn = (id: string, show: boolean) => {
    const el = byId(id);
    if (el) el.style.display = show ? "" : "none";
  };
  const questionDetailSection = () => byId("deptQuestionDetailsWrapper")?.closest<HTMLElement>("section") ?? null;

  // ---- location switching
  const showLocationDetail = (locationId: string) => {
    const loc = getLocationData(locationId);
    if (!loc) return;
    locationBreadcrumbStack.push({ locationId, locationName: loc.locationName });
    currentLocationId = locationId;
    currentNavPath = [];
    sectionNavHistory = [];
    sectionDrillLocationId = null;
    rebuildBreadcrumb();
    setElementVisible(byId("sectionPerformanceDetailWrapper"), false);
    setElementVisible(byId("sectionPerformanceSummaryWrapper"), true);
    setElementVisible(byId("deptTableDetailWrapper"), false);
    setElementVisible(byId("deptTableSummaryWrapper"), true);
    const qs = questionDetailSection();
    if (qs) qs.style.display = "none";
    setText("sectionTableTitle", `${loc.locationName} — Section Performance`);
    setText("deptTableTitle", `${loc.locationName} — Departmental Scoring`);
    setChartHeader("scoringBySectionChart", `Performance by Section — ${loc.locationName}`);
    setChartHeader("scoringByTagChart", `Performance by Department — ${loc.locationName}`);
    renderLocationBackButtons();
    showBtn("sectionBackBtn", false);
    showBtn("deptBackBtn", false);
    if (loc.children && loc.children.length > 0) renderLocationRows(loc.children);
    else {
      renderSectionTableLocationView(loc);
      renderDeptTableLocationView(loc);
    }
    renderSectionChartForLocation(loc);
    renderTagChartForLocation(loc);
  };

  const renderLocationBackButtons = () => {
    const stack = locationBreadcrumbStack;
    if (stack.length === 0) {
      removeLocationBackButtons();
      return;
    }
    const parentLabel = stack.length >= 2 ? stack[stack.length - 2].locationName : "All Locations";
    const targetIdx = stack.length - 2;
    const btnHtml = `<button type="button" class="location-back-btn" ${call("navigateToStackLevel", targetIdx)} style="margin-bottom:8px;padding:4px 10px;background:#f5f5f5;border:1px solid #ccc;border-radius:4px;cursor:pointer;">← Back to ${escHtml(parentLabel)}</button>`;
    ["sectionPerformanceSummaryWrapper", "deptTableSummaryWrapper"].forEach((wrapperId) => {
      const wrapper = byId(wrapperId);
      const parent = wrapper?.parentElement;
      if (!wrapper || !parent) return;
      const existing = parent.querySelector<HTMLElement>(":scope > .location-back-btn");
      if (!existing) {
        const tmp = document.createElement("div");
        tmp.innerHTML = btnHtml;
        const btn = tmp.firstElementChild;
        if (btn) parent.insertBefore(btn, wrapper);
      } else existing.outerHTML = btnHtml;
    });
  };
  const removeLocationBackButtons = () => root.querySelectorAll(".location-back-btn").forEach((el) => el.remove());

  const navigateToStackLevel = (stackIndex: number) => {
    currentNavPath = [];
    sectionNavHistory = [];
    sectionDrillLocationId = null;
    setElementVisible(byId("sectionPerformanceDetailWrapper"), false);
    setElementVisible(byId("sectionPerformanceSummaryWrapper"), true);
    setElementVisible(byId("deptTableDetailWrapper"), false);
    setElementVisible(byId("deptTableSummaryWrapper"), true);
    setElementVisible(byId("scoringBySectionChart"), true);
    setElementVisible(byId("questionDetailChartContainer"), false);
    setElementVisible(byId("scoringByTagChart"), true);
    setElementVisible(byId("deptQuestionDetailChartContainer"), false);
    const qs = questionDetailSection();
    if (qs) qs.style.display = "none";
    showBtn("sectionBackBtn", false);
    showBtn("deptBackBtn", false);
    if (stackIndex < 0) {
      locationBreadcrumbStack = [];
      currentLocationId = null;
      restoreBreadcrumb();
      restoreSectionTableLocationRows();
      restoreDeptTableLocationRows();
      restoreGlobalCharts();
      removeLocationBackButtons();
      setText("sectionTableTitle", "Section Performance");
      setText("deptTableTitle", "Departmental Scoring");
      setChartHeader("scoringBySectionChart", "Performance by Section");
      setChartHeader("scoringByTagChart", "Performance by Department");
    } else {
      locationBreadcrumbStack = locationBreadcrumbStack.slice(0, stackIndex + 1);
      const target = locationBreadcrumbStack[stackIndex];
      currentLocationId = target.locationId;
      const loc = getLocationData(target.locationId);
      rebuildBreadcrumb();
      if (loc) {
        setText("sectionTableTitle", `${loc.locationName} — Section Performance`);
        setText("deptTableTitle", `${loc.locationName} — Departmental Scoring`);
        setChartHeader("scoringBySectionChart", `Performance by Section — ${loc.locationName}`);
        setChartHeader("scoringByTagChart", `Performance by Department — ${loc.locationName}`);
        renderLocationBackButtons();
        if (loc.children && loc.children.length > 0) renderLocationRows(loc.children);
        else {
          renderSectionTableLocationView(loc);
          renderDeptTableLocationView(loc);
        }
        renderSectionChartForLocation(loc);
        renderTagChartForLocation(loc);
      }
    }
  };

  // ---- breadcrumb
  const breadcrumbEl = () => root.querySelector<HTMLElement>(".breadcrumbNavContainer .breadcrumb");
  const rebuildBreadcrumb = () => {
    const el = breadcrumbEl();
    if (!el) return;
    if (originalBreadcrumbHtml === null) originalBreadcrumbHtml = el.innerHTML;
    el.innerHTML = originalBreadcrumbHtml;
    const items = el.querySelectorAll("li");
    if (items.length > 0 && locationBreadcrumbStack.length > 0) {
      const lastItem = items[items.length - 1];
      const lastText = lastItem.textContent?.trim() || "";
      lastItem.innerHTML = `<a ${call("resetToLocationView")} style="color:inherit;">${escHtml(lastText)}</a>`;
      lastItem.classList.remove("active");
    }
    const navDiv = el.querySelector("#topLevelLocationsNav");
    locationBreadcrumbStack.forEach((entry, idx) => {
      const li = document.createElement("li");
      if (idx === locationBreadcrumbStack.length - 1) {
        li.className = "active";
        li.textContent = entry.locationName;
      } else {
        li.innerHTML = `<a ${call("navigateToStackLevel", idx)} style="color:inherit;">${escHtml(entry.locationName)}</a>`;
      }
      if (navDiv) el.insertBefore(li, navDiv);
      else el.appendChild(li);
    });
  };
  const restoreBreadcrumb = () => {
    if (originalBreadcrumbHtml === null) return;
    const el = breadcrumbEl();
    if (!el) return;
    el.innerHTML = originalBreadcrumbHtml;
    originalBreadcrumbHtml = null;
  };

  // ---- tables
  const headerCells = (first: string) =>
    ["Location", first, "Correct", "Possible", "Percentage"]
      .map(
        (label, i) =>
          `<th class="info-header${i === 0 ? " location separate-right" : ""}" style="background-color:${data.mainColor};color:white;">${label}</th>`,
      )
      .join("");

  const unionNames = (nodes: LocationNode[], pick: (n: LocationNode) => Score[]) => {
    const names: string[] = [];
    const seen = new Set<string>();
    nodes.forEach((n) => {
      (pick(n) || [])
        .slice()
        .sort((a, b) => b.percentage - a.percentage)
        .forEach((s) => {
          if (!seen.has(s.name)) {
            seen.add(s.name);
            names.push(s.name);
          }
        });
    });
    return names;
  };

  const locCellHtml = (node: LocationNode) =>
    node.children && node.children.length > 0
      ? `<span ${call("showLocationDetail", node.locationId)} style='color:#007cba;font-weight:bold;text-decoration:underline;cursor:pointer;'>${escHtml(node.locationName)}</span>`
      : `<span style='color:#333;font-weight:bold;'>${escHtml(node.locationName)}</span>`;

  const renderLocationRows = (nodes: LocationNode[]) => {
    const sectionWrapper = byId("sectionPerformanceSummaryWrapper");
    const deptWrapper = byId("deptTableSummaryWrapper");
    if (originalSectionTableHtml === null && sectionWrapper) originalSectionTableHtml = sectionWrapper.innerHTML;
    if (originalDeptTableHtml === null && deptWrapper) originalDeptTableHtml = deptWrapper.innerHTML;
    const allSectionNames = unionNames(nodes, (n) => n.sectionScores);
    const allTagNames = unionNames(nodes, (n) => n.tagScores);

    if (sectionWrapper) {
      const rowsHtml = nodes
        .map((node) => {
          const sections = allSectionNames.map((name) => {
            const s = (node.sectionScores || []).find((x) => x.name === name);
            return { name, correct: s?.correct ?? 0, possible: s?.possible ?? 0, percentage: s?.percentage ?? 0 };
          });
          const rowCount = sections.length || 1;
          const withSubs = new Set((node.subSectionTree || []).filter((ss) => ss.path && ss.path.length >= 2).map((ss) => ss.path[0]));
          return sections
            .map((sec, idx) => {
              const locTd = idx === 0 ? `<td class="location-cell separate-right"${rowCount > 1 ? ` rowspan="${rowCount}"` : ""}>${locCellHtml(node)}</td>` : "";
              const label = withSubs.has(sec.name)
                ? `<span ${call("filterQuestionsDetail", sec.name, node.locationId)} style='color:#007cba;font-weight:bold;text-decoration:underline;cursor:pointer;'>${escHtml(sec.name)}</span>`
                : `<span style='color:#333;font-weight:bold;'>${escHtml(sec.name)}</span>`;
              return `<tr>${locTd}<td class="label-cell">${label}</td><td>${formatScore(sec.correct)}</td><td>${formatScore(sec.possible)}</td><td>${sec.percentage.toFixed(1)}%</td></tr>`;
            })
            .join("");
        })
        .join("");
      sectionWrapper.innerHTML = `<table class="dashboardTable sectionScores table table-striped" style="width:100%!important;min-width:100%!important;"><thead><tr>${headerCells("Section")}</tr></thead><tbody>${rowsHtml || '<tr><td colspan="5">No data.</td></tr>'}</tbody></table>`;
    }

    if (deptWrapper) {
      const rowsHtml = nodes
        .map((node) => {
          const tags = allTagNames.map((name) => {
            const t = (node.tagScores || []).find((x) => x.name === name);
            return { name, correct: t?.correct ?? 0, possible: t?.possible ?? 0, percentage: t?.percentage ?? 0 };
          });
          const rowCount = tags.length || 1;
          return tags
            .map((tag, idx) => {
              const locTd = idx === 0 ? `<td class="location-cell separate-right"${rowCount > 1 ? ` rowspan="${rowCount}"` : ""}>${locCellHtml(node)}</td>` : "";
              const label = `<span ${call("filterQuestionsByDepartment", tag.name, node.locationId)} style='color:#007cba;font-weight:bold;text-decoration:underline;cursor:pointer;'>${escHtml(tag.name)}</span>`;
              return `<tr>${locTd}<td class="label-cell">${label}</td><td>${formatScore(tag.correct)}</td><td>${formatScore(tag.possible)}</td><td>${tag.percentage.toFixed(1)}%</td></tr>`;
            })
            .join("");
        })
        .join("");
      deptWrapper.innerHTML = `<table class="dashboardTable table table-striped" style="width:100%!important;min-width:100%!important;"><thead><tr>${headerCells("Department")}</tr></thead><tbody>${rowsHtml || '<tr><td colspan="5">No data.</td></tr>'}</tbody></table>`;
    }
  };

  const renderLeafTable = (wrapperId: string, loc: LocationNode, kind: "section" | "dept") => {
    const wrapper = byId(wrapperId);
    if (!wrapper) return;
    if (kind === "section" && originalSectionTableHtml === null) originalSectionTableHtml = wrapper.innerHTML;
    if (kind === "dept" && originalDeptTableHtml === null) originalDeptTableHtml = wrapper.innerHTML;
    const scores = ((kind === "section" ? loc.sectionScores : loc.tagScores) || []).filter((s) => s.possible > 0);
    if (scores.length === 0) {
      wrapper.innerHTML = `<p style="padding:12px;color:#666;">No ${kind === "section" ? "section" : "department"} data for this location.</p>`;
      return;
    }
    const rows = scores
      .slice()
      .sort((a, b) => b.percentage - a.percentage)
      .map((s) => {
        let nameCell: string;
        if (kind === "dept") {
          nameCell = `<span ${call("filterQuestionsByDepartment", s.name, loc.locationId)} style='color: #007cba; font-weight: bold; text-decoration: underline; cursor: pointer;'>${escHtml(s.name)}</span>`;
        } else {
          const hasChildren = (loc.subSectionTree || []).some((ss) => ss.path[0] === s.name);
          nameCell = hasChildren
            ? `<span ${call("filterQuestionsDetail", s.name, loc.locationId)} style='color: #007cba; font-weight: bold; text-decoration: underline; cursor: pointer;'>${escHtml(s.name)}</span>`
            : `<span style='color: #333; font-weight: bold;'>${escHtml(s.name)}</span>`;
        }
        return `<tr><td class="location-cell separate-right"><span style='color:#333;font-weight:bold;'>${escHtml(loc.locationName)}</span></td><td class="label-cell">${nameCell}</td><td>${formatScore(s.correct)}</td><td>${formatScore(s.possible)}</td><td>${s.percentage.toFixed(1)}%</td></tr>`;
      })
      .join("");
    const tableClass = kind === "section" ? "dashboardTable sectionScores table table-striped" : "dashboardTable table table-striped";
    wrapper.innerHTML = `<table class="${tableClass}" style="width:100%!important;min-width:100%!important;"><thead><tr>${headerCells(kind === "section" ? "Section" : "Department")}</tr></thead><tbody>${rows}</tbody></table>`;
  };
  const renderSectionTableLocationView = (loc: LocationNode) => renderLeafTable("sectionPerformanceSummaryWrapper", loc, "section");
  const renderDeptTableLocationView = (loc: LocationNode) => renderLeafTable("deptTableSummaryWrapper", loc, "dept");

  const restoreSectionTableLocationRows = () => {
    if (originalSectionTableHtml === null) return;
    const wrapper = byId("sectionPerformanceSummaryWrapper");
    if (wrapper) wrapper.innerHTML = originalSectionTableHtml;
    originalSectionTableHtml = null;
  };
  const restoreDeptTableLocationRows = () => {
    if (originalDeptTableHtml === null) return;
    const wrapper = byId("deptTableSummaryWrapper");
    if (wrapper) wrapper.innerHTML = originalDeptTableHtml;
    originalDeptTableHtml = null;
  };

  // ---- charts
  const barOptions = (seriesName: string, points: Array<{ x: string; y: number }>, extra: Record<string, any> = {}) => ({
    series: [{ name: seriesName, data: points.map((d) => d.y) }],
    chart: { type: "bar", height: 450, toolbar: { show: false } },
    plotOptions: { bar: { horizontal: false, columnWidth: "75%", dataLabels: { position: "top" } } },
    dataLabels: { enabled: true, offsetY: -20, style: { fontSize: "12px", colors: ["#304758"] }, formatter: (val: unknown) => val + "%" },
    xaxis: { categories: points.map((d) => d.x), labels: { rotate: -25, style: { fontSize: "11px" }, trim: true }, title: { text: undefined } },
    yaxis: { title: { text: undefined }, min: 0, max: 100, tickAmount: 5, labels: { formatter: (val: number) => Math.round(val).toString() } },
    colors: [data.mainColor],
    ...extra,
  });
  const scorePoints = (scores: Score[]) =>
    (scores || [])
      .filter((s) => s.possible > 0)
      .map((s) => ({ x: s.name, y: parseFloat(s.percentage.toFixed(1)) }))
      .sort((a, b) => b.y - a.y);

  const renderSectionChartForLocation = (loc: LocationNode) => {
    const options = barOptions("Score", scorePoints(loc.sectionScores), {
      events: {
        dataPointSelection: (_e: unknown, _c: unknown, config: any) => {
          const cats: string[] = config?.w?.config?.xaxis?.categories || [];
          if (cats[config?.dataPointIndex]) filterQuestionsDetail(cats[config.dataPointIndex]);
        },
      },
    });
    if (sectionChart) void sectionChart.updateOptions(options, true, true);
    else newChart(byId("scoringBySectionChart"), options, (c) => (sectionChart = c));
  };
  const renderTagChartForLocation = (loc: LocationNode) => {
    const options = barOptions("Score", scorePoints(loc.tagScores));
    if (tagChart) void tagChart.updateOptions(options, true, true);
    else newChart(byId("scoringByTagChart"), options, (c) => (tagChart = c));
  };
  const restoreGlobalCharts = () => {
    const points = (lookup: Lookup) =>
      Object.entries(lookup)
        .map(([name, v]) => ({ x: name, y: parseFloat((v.percentage || 0).toFixed(1)) }))
        .filter((d) => d.y > 0)
        .sort((a, b) => b.y - a.y);
    const s = points(data.sectionScoresLookup);
    const t = points(data.tagScoresLookup);
    if (sectionChart) void sectionChart.updateOptions({ series: [{ name: "Score", data: s.map((d) => d.y) }], xaxis: { categories: s.map((d) => d.x) } }, true, true);
    if (tagChart) void tagChart.updateOptions({ series: [{ name: "Score", data: t.map((d) => d.y) }], xaxis: { categories: t.map((d) => d.x) } }, true, true);
  };

  // ---- section drill-down
  const getDirectChildren = (navPath: string[]) =>
    getActiveSubSectionTree().filter((item) => {
      if (item.path.length !== navPath.length + 1) return false;
      for (let i = 0; i < navPath.length; i++) if (item.path[i] !== navPath[i]) return false;
      return true;
    });

  const drillIntoSubSection = (pathJson: string) => {
    sectionNavHistory.push(currentNavPath.slice());
    try {
      const path = JSON.parse(pathJson);
      currentNavPath = Array.isArray(path) ? path.map(String) : [];
    } catch {
      currentNavPath = [];
    }
    renderSectionPerformanceDetailTable(currentNavPath[currentNavPath.length - 1], getDirectChildren(currentNavPath));
  };

  const sectionTitleForLocation = () => {
    if (currentLocationId) {
      const loc = getLocationData(currentLocationId);
      return loc ? `${loc.locationName} — Section Performance` : "Section Performance";
    }
    return "Section Performance";
  };

  const resetSectionPerformanceTable = () => {
    currentNavPath = [];
    sectionNavHistory = [];
    sectionDrillLocationId = null;
    showBtn("sectionBackBtn", false);
    setText("sectionTableTitle", sectionTitleForLocation());
    setElementVisible(byId("sectionPerformanceSummaryWrapper"), true);
    setElementVisible(byId("sectionPerformanceDetailWrapper"), false);
  };

  const getParentSectionTotal = (navPath: string[]) => {
    if (!navPath || navPath.length === 0) return null;
    const drillLocId = sectionDrillLocationId || currentLocationId;
    if (navPath.length === 1) {
      if (drillLocId) {
        const s = (getLocationData(drillLocId)?.sectionScores || []).find((x) => x.name === navPath[0]);
        if (s) return { correct: s.correct, possible: s.possible, percentage: s.percentage };
      } else {
        const v = data.sectionScoresLookup[navPath[0]];
        if (v) return { correct: v.correct, possible: v.possible, percentage: v.percentage };
      }
      return null;
    }
    const match = getActiveSubSectionTree().find((item) => item.path && item.path.length === navPath.length && navPath.every((p, i) => item.path[i] === p));
    return match ? { correct: match.correct, possible: match.possible, percentage: match.percentage } : null;
  };

  const renderSectionPerformanceDetailTable = (sectionName: string, entries: SubSection[]) => {
    const summary = byId("sectionPerformanceSummaryWrapper");
    const detail = byId("sectionPerformanceDetailWrapper");
    const tbody = byId("sectionPerformanceDetailBody");
    if (!summary || !detail || !tbody) return;
    const drillLocId = sectionDrillLocationId || currentLocationId;
    const loc = drillLocId ? getLocationData(drillLocId) : null;
    setText("sectionTableTitle", `${loc ? `${loc.locationName} — ` : ""}${sectionName}`);
    showBtn("sectionBackBtn", true);
    let directRow = "";
    const parent = getParentSectionTotal(currentNavPath);
    if (parent) {
      const childCorrect = entries.reduce((a, it) => a + (it.correct || 0), 0);
      const childPossible = entries.reduce((a, it) => a + (it.possible || 0), 0);
      const directCorrect = parent.correct - childCorrect;
      const directPossible = parent.possible - childPossible;
      if (directPossible > 0.0001) {
        const pct = directPossible > 0 ? (directCorrect / directPossible) * 100 : 0;
        directRow = `<tr><td><em>Direct questions</em></td><td>${formatScore(directCorrect)}</td><td>${formatScore(directPossible)}</td><td>${pct.toFixed(1)}%</td></tr>`;
      }
    }
    const rows = entries
      .map((item) => {
        const name = escHtml(item.name || "Other");
        const nameCell = item.hasChildren
          ? `<a ${call("drillIntoSubSection", JSON.stringify(item.path))} style="color: #007cba; font-weight: bold; text-decoration: underline; cursor: pointer;">${name}</a>`
          : name;
        return `<tr><td>${nameCell}</td><td>${formatScore(item.correct)}</td><td>${formatScore(item.possible)}</td><td>${(item.percentage || 0).toFixed(1)}%</td></tr>`;
      })
      .join("");
    tbody.innerHTML = directRow + rows || '<tr><td colspan="4">No sub-section scores found for this section.</td></tr>';
    setElementVisible(summary, false);
    setElementVisible(detail, true);
  };

  const resetToSectionView = () => {
    if (sectionNavHistory.length > 0) {
      const prev = sectionNavHistory.pop() as string[];
      currentNavPath = prev;
      if (prev.length === 0) {
        sectionDrillLocationId = null;
        setElementVisible(byId("scoringBySectionChart"), true);
        setElementVisible(byId("questionDetailChartContainer"), false);
        setElementVisible(byId("sectionPerformanceSummaryWrapper"), true);
        setElementVisible(byId("sectionPerformanceDetailWrapper"), false);
        showBtn("sectionBackBtn", false);
        setText("sectionTableTitle", sectionTitleForLocation());
      } else {
        renderSectionPerformanceDetailTable(prev[prev.length - 1], getDirectChildren(prev));
      }
    } else {
      setElementVisible(byId("scoringBySectionChart"), true);
      setElementVisible(byId("questionDetailChartContainer"), false);
      resetSectionPerformanceTable();
    }
  };

  // ---- department drill-down
  const resetToDeptView = () => {
    showBtn("deptBackBtn", false);
    setText("deptTableTitle", "Departmental Scoring");
    setElementVisible(byId("scoringByTagChart"), true);
    setElementVisible(byId("deptQuestionDetailChartContainer"), false);
    setElementVisible(byId("deptQuestionDetailsWrapper"), false);
    setElementVisible(byId("deptTableSummaryWrapper"), true);
    setElementVisible(byId("deptTableDetailWrapper"), false);
    const qs = questionDetailSection();
    if (qs) qs.style.display = "none";
  };

  const filterQuestionsDetail = (sectionName: string, locationId?: string) => {
    const mainChart = byId("scoringBySectionChart");
    const detailContainer = byId("questionDetailChartContainer");
    if (!mainChart || !detailContainer) return;
    const effective = locationId || currentLocationId;
    const loc = effective ? getLocationData(effective) : null;
    const prefix = loc ? `${loc.locationName} — ` : "";
    sectionDrillLocationId = effective;
    const h2 = mainChart.closest("section")?.querySelector("h2");
    if (h2) h2.textContent = `Performance History: ${prefix}${sectionName}`;
    setElementVisible(mainChart, false);
    setElementVisible(detailContainer, true);
    showBtn("sectionBackBtn", true);
    sectionNavHistory.push(currentNavPath.slice());
    currentNavPath = [sectionName];
    const entries = getDirectChildren(currentNavPath);
    setText("sectionTableTitle", `${prefix}${sectionName}`);
    renderSectionPerformanceDetailTable(sectionName, entries);
    const points = entries.map((item) => ({ x: item.name || "Other", y: parseFloat((item.percentage || 0).toFixed(1)) }));
    const options = barOptions("Performance %", points, {
      yaxis: { title: { text: undefined }, min: 0, max: 100, tickAmount: 5, labels: { formatter: (val: unknown) => val + "%" } },
    });
    dropChart(questionWeightChart);
    questionWeightChart = null;
    newChart(byId("questionWeightChart"), options, (c) => (questionWeightChart = c));
  };

  const filterQuestionsByDepartment = (deptName: string, locationId?: string) => {
    const wrapper = byId("deptQuestionDetailsWrapper");
    const tbody = byId("deptQuestionTableBody");
    const title = byId("deptDetailTitle");
    const mainDeptChart = byId("scoringByTagChart");
    const detailContainer = byId("deptQuestionDetailChartContainer");
    if (!wrapper || !tbody || !mainDeptChart || !detailContainer) return;
    const effective = locationId || currentLocationId;
    const loc = effective ? getLocationData(effective) : null;
    const prefix = loc ? `${loc.locationName} — ` : "";
    showBtn("deptBackBtn", true);
    setText("deptTableTitle", `${prefix}${deptName}`);
    const h2 = mainDeptChart.closest("section")?.querySelector("h2");
    if (h2) h2.textContent = `Performance History: ${prefix}${deptName}`;
    const qs = questionDetailSection();
    if (qs) qs.style.display = "";
    setElementVisible(mainDeptChart, false);
    setElementVisible(detailContainer, true);
    setElementVisible(byId("deptTableSummaryWrapper"), false);
    setElementVisible(byId("deptTableDetailWrapper"), true);

    const active = locationId ? getQuestionListForLocation(locationId) : getActiveQuestionList();
    const filtered = active.filter((item) => !!item.qTags && item.qTags.toLowerCase().includes(deptName.toLowerCase()));
    if (title) title.textContent = "Question Performance: " + deptName;

    const agg = new Map<string, { question: string; sectionName: string; qType: string; autoFail: string; total: number; passYes: number; naCount: number }>();
    filtered.forEach((q) => {
      const key = q.question.trim();
      if (!agg.has(key)) agg.set(key, { question: q.question, sectionName: q.sectionName, qType: q.qType, autoFail: q.autoFail, total: 0, passYes: 0, naCount: 0 });
      const a = agg.get(key)!;
      a.total++;
      const result = String(q.result || "").toLowerCase().trim();
      if (result === "n/a" || result === "") a.naCount++;
      else if (result === "pass" || result === "yes" || result === "good" || result === "satisfactory") a.passYes++;
    });
    const rowsData = Array.from(agg.values()).sort((a, b) => {
      const da = a.total - a.naCount;
      const db = b.total - b.naCount;
      return (da > 0 ? a.passYes / da : 1) - (db > 0 ? b.passYes / db : 1);
    });

    setElementVisible(wrapper, true);
    if (rowsData.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8">No questions found for this department.</td></tr>';
    } else {
      tbody.innerHTML = rowsData
        .map((item) => {
          const denom = item.total - item.naCount;
          const score = denom > 0 ? (item.passYes / denom) * 100 : null;
          const scoreText = score !== null ? score.toFixed(1) + "%" : "N/A";
          const scoreStyle = score !== null ? (score < 50 ? "color: #c00; font-weight: bold;" : score < 75 ? "color: #c80; font-weight: bold;" : "color: #060;") : "";
          const autoFail = String(item.autoFail || "").toLowerCase() === "true" ? "⚠ Yes" : "No";
          return `<tr><td style="text-align:left; padding-left:8px;">${escHtml(item.question)}</td><td>${escHtml(item.sectionName)}</td><td>${escHtml(item.qType)}</td><td>${item.total}</td><td>${item.passYes}</td><td>${item.naCount}</td><td style="${scoreStyle}">${scoreText}</td><td>${autoFail}</td></tr>`;
        })
        .join("");
    }
    const points = rowsData.map((item) => {
      const denom = item.total - item.naCount;
      return { x: item.question, y: denom > 0 ? parseFloat(((item.passYes / denom) * 100).toFixed(1)) : 0 };
    });
    const options = barOptions("Performance (Pass/Yes %)", points, {
      dataLabels: { enabled: true, formatter: (val: unknown) => val + "%", offsetY: -20, style: { fontSize: "10px", colors: ["#444"] } },
      xaxis: { categories: points.map((d) => d.x), labels: { show: true, rotate: -45, trim: true, style: { fontSize: "10px" } }, title: { text: undefined } },
      yaxis: { title: { text: undefined }, min: 0, max: 100, labels: { formatter: (val: unknown) => val + "%" } },
    });
    dropChart(deptPerformanceChart);
    deptPerformanceChart = null;
    newChart(byId("deptQuestionPerformanceChart"), options, (c) => (deptPerformanceChart = c));
  };

  // ---- Export Data (CSV), as the classic exportAuditData
  const exportAuditData = () => {
    const headers = [
      "The Property", "Property ID", "Auditor", "Site Visit Date", "Quarter", "Audit Completion Date", "Audit Creation Date", "Evaluation Month",
      "Audit #", "Audit ID", "Total Correct", "Total Possible", "Score %", "Pass/Fail", "Passing %", "Max Points Lost",
      "Flagged Questions", "Unanswered Questions", "Departmental Summary", "Section", "Question Dept", "Question Type",
      "Question", "Answer", "Auto-Fail",
    ];
    const esc = (val: unknown) => '"' + String(val == null ? "" : val).replace(/[\r\n]+/g, " ").replace(/\s{2,}/g, " ").trim().replace(/"/g, '""') + '"';
    const lines = [headers.join(",")];
    data.auditExportData.forEach((audit) => {
      const meta: Record<string, any> = audit && audit.meta ? audit.meta : {};
      const correct = meta.totalCorrect != null ? Number(meta.totalCorrect) : null;
      const possible = meta.totalPossible != null ? Number(meta.totalPossible) : null;
      const scorePct = correct != null && possible != null && possible > 0 ? ((correct / possible) * 100).toFixed(1) + "%" : "";
      const auditCols = [
        esc(meta.propertyName), esc(meta.propertyId), esc(meta.auditor), esc(meta.visitDate), esc(meta.quarter),
        esc(meta.completionDate), esc(meta.creationDate), esc(meta.evaluationMonth), esc(meta.auditSeqnum), esc(meta.auditId),
        esc(correct != null ? correct : ""), esc(possible != null ? possible : ""), esc(scorePct), esc(meta.passFail),
        esc(meta.passingPercentage), esc(meta.maxPointsLost), esc(meta.flaggedQuestions), esc(meta.unansweredQuestions), esc(meta.deptSummary),
      ];
      const questions = Array.isArray(audit && audit.questions) ? audit.questions : [];
      if (questions.length > 0) {
        questions.forEach((q: Record<string, any>) => {
          lines.push(
            auditCols
              .concat([esc(q.section), esc(q.dept), esc(q.qType), esc(q.question), esc(q.answer), esc(String(q.autoFail).toLowerCase() === "true" ? "Yes" : "No")])
              .join(","),
          );
        });
      } else {
        lines.push(auditCols.concat(['"N/A"', '"N/A"', '"N/A"', '"No Questions Found"', '"N/A"', '"N/A"']).join(","));
      }
    });
    const blob = new Blob(["﻿", lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Detailed_Site_Audit_Report_" + new Date().toISOString().slice(0, 10) + ".csv";
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const selectAuditType = () => {
    const value = byId<HTMLSelectElement>("auditTypeSelector")?.value || "";
    if (!value) return;
    const p = new URLSearchParams(ctx.search);
    p.set("auditType", value);
    ctx.navigate(`${ctx.basePath}?${p.toString()}`);
  };

  // ---- one delegated handler for every data-dash-call
  const run = (name: string, args: Array<string | number>) => {
    const s = (i: number) => (args[i] == null ? undefined : String(args[i]));
    switch (name) {
      case "showLocationDetail":
        return showLocationDetail(s(0) || "");
      case "navigateToStackLevel":
        return navigateToStackLevel(Number(args[0]));
      case "resetToLocationView":
        return navigateToStackLevel(-1);
      case "filterQuestionsDetail":
        return filterQuestionsDetail(s(0) || "", s(1));
      case "filterQuestionsByDepartment":
        return filterQuestionsByDepartment(s(0) || "", s(1));
      case "drillIntoSubSection":
        return drillIntoSubSection(s(0) || "[]");
      case "resetToSectionView":
        return resetToSectionView();
      case "resetToDeptView":
        return resetToDeptView();
      case "exportAuditData":
        return exportAuditData();
      case "selectAuditType":
        return selectAuditType();
      default:
        return undefined;
    }
  };
  const onClick = (event: MouseEvent) => {
    const el = (event.target as Element | null)?.closest<HTMLElement>("[data-dash-call]");
    if (!el || !root.contains(el)) return;
    event.preventDefault();
    let args: Array<string | number> = [];
    try {
      const parsed = JSON.parse(el.getAttribute("data-dash-args") || "[]");
      if (Array.isArray(parsed)) args = parsed;
    } catch {
      args = [];
    }
    run(el.getAttribute("data-dash-call") || "", args);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const el = (event.target as Element | null)?.closest<HTMLElement>('[role="button"][data-dash-call]');
    if (!el || !root.contains(el) || el.tagName === "BUTTON") return;
    event.preventDefault();
    el.click();
  };
  root.addEventListener("click", onClick);
  root.addEventListener("keydown", onKeyDown);

  // Inline-called spans in the server markup take keyboard focus too.
  root.querySelectorAll<HTMLElement>("[data-dash-call]").forEach((el) => {
    if (el.tagName !== "BUTTON" && !el.hasAttribute("tabindex")) {
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
    }
  });

  // ---- page load (classic _SR_.onLoad + the server's chart scripts)
  resetSectionPerformanceTable();
  const qs = questionDetailSection();
  if (qs) qs.style.display = "none";
  const sectionRaw = data.charts.scoringBySectionChart;
  if (sectionRaw) newChart(byId("scoringBySectionChart"), serverChartOptions(sectionRaw, (name) => filterQuestionsDetail(name)), (c) => (sectionChart = c));
  const tagRaw = data.charts.scoringByTagChart;
  if (tagRaw) newChart(byId("scoringByTagChart"), serverChartOptions(tagRaw, (name) => filterQuestionsDetail(name)), (c) => (tagChart = c));

  return () => {
    disposed = true;
    root.removeEventListener("click", onClick);
    root.removeEventListener("keydown", onKeyDown);
    charts.forEach((c) => {
      try {
        c.destroy();
      } catch {
        // already gone with its element
      }
    });
    charts.clear();
  };
}
