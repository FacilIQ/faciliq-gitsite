import { CLASSIC_ORIGIN } from "../../../lib/classic";
import { cleanInPlace } from "../../../lib/safeHtml";
import { STATUS_COLORS, statusStyle, type StatusKind } from "../../projects-search/shared/statusBadge";
import type { ChartCall, Metric } from "./charts";

/*
 * Turns the dashboard fragment the Maestro returns (the classic page's own server HTML) into a
 * detached, inert DOM tree, and reads out of its inline scripts what the classic client took from
 * them: the chart calls (CapEx / R&M mountMetricChart, Incidents `new ApexCharts(..., parseOptions(options))`),
 * the Incidents tiles' click targets, and the "My Projects" supervisor name.
 *
 * Nothing the server wrote runs here:
 *   - <script> (and other active elements) are removed after their known call shapes are read
 *   - every on* attribute and javascript: URL is removed; the known calls (showUnit,
 *     toggleBudgetDetails, removeDashFilter, toggleDashboardSection; a tile's selectReport) become
 *     data-dash-* attributes that mountDashboard handles
 * Links: property rows (detailreportpage.jsp?_id=<property>) open the SPA property page, /spa/
 * links open in the router; other classic URLs open on the classic site in a new tab.
 */

export interface PreparedFragment {
  root: HTMLElement;
  charts: ChartCall[];
  /** "Last, First" for the My Projects toggle; null when the server sent none. */
  supervisorName: string | null;
}

const JS_STRING = String.raw`'((?:[^'\\]|\\.)*)'`;
/** A JS string in either quote style: group 1 (single) or group 2 (double). */
const ANY_JS_STRING = String.raw`(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")`;
const JSON_STRING = String.raw`"((?:[^"\\]|\\.)*)"`;

/** The value of a JS single-quoted literal as the server escaped it (\\ \' \x3c). */
function unescapeJs(raw: string): string {
  return raw.replace(/\\x([0-9a-fA-F]{2})|\\(.)/g, (_m, hex: string | undefined, ch: string | undefined) =>
    hex ? String.fromCharCode(parseInt(hex, 16)) : (ch ?? ""),
  );
}

const CHART_CALL = new RegExp(
  String.raw`mountMetricChart\(\s*"([A-Za-z][\w-]*)"\s*,\s*` + JSON_STRING + String.raw`\s*,\s*` + JSON_STRING + String.raw`\s*,\s*"(count|spend)"\s*\)`,
  "g",
);
// Incidents: var options = '<options JSON>'; var chart = new ApexCharts(document.querySelector("#<id>"), parseOptions(options));
const APEX_CALL = new RegExp(
  String.raw`var\s+options\s*=\s*` + JS_STRING + String.raw`\s*;\s*var\s+chart\s*=\s*new\s+ApexCharts\(\s*document\.querySelector\(\s*["']#([A-Za-z][\w-]*)["']\s*\)\s*,\s*parseOptions\(\s*options\s*\)\s*\)`,
  "g",
);
// Incidents tiles: document.getElementById("<id>") ... chartElement.onclick = () => selectReport('<key>');
const TILE_CLICK = new RegExp(
  String.raw`getElementById\(\s*["']([A-Za-z][\w-]*)["']\s*\)[\s\S]*?\.onclick\s*=\s*\(\s*\)\s*=>\s*(?:selectReport|selectIncidentType)\(\s*` +
    ANY_JS_STRING +
    String.raw`\s*\)`,
  "g",
);
const SUPERVISOR = new RegExp(String.raw`window\.currentUserSupervisorName\s*=\s*(?:null|` + JS_STRING + ")");

/** Reads the chart calls, tile clicks and supervisor name from the fragment's script text (as data). */
export function readScripts(html: string): { charts: ChartCall[]; supervisorName: string | null; tileClicks: Array<{ id: string; key: string }> } {
  const charts: ChartCall[] = [];
  const tileClicks: Array<{ id: string; key: string }> = [];
  let supervisorName: string | null = null;
  const scripts = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) ?? [];
  for (const script of scripts) {
    for (const m of script.matchAll(CHART_CALL)) {
      try {
        charts.push({
          id: m[1],
          count: JSON.parse(`"${m[2]}"`) as string,
          spend: JSON.parse(`"${m[3]}"`) as string,
          initial: m[4] as Metric,
        });
      } catch {
        // Not the shape we know: that chart stays empty.
      }
    }
    for (const m of script.matchAll(APEX_CALL)) {
      try {
        const json = unescapeJs(m[1]);
        JSON.parse(json);
        charts.push({ id: m[2], count: json, spend: null, initial: "count" });
      } catch {
        // Not the shape we know: that chart stays empty.
      }
    }
    for (const m of script.matchAll(TILE_CLICK)) {
      tileClicks.push({ id: m[1], key: unescapeJs(m[2] ?? m[3] ?? "") });
    }
    const s = SUPERVISOR.exec(script);
    if (s) supervisorName = s[1] != null ? unescapeJs(s[1]) : null;
  }
  return { charts, supervisorName, tileClicks };
}

const ACTIVE_ELEMENTS = "script, iframe, object, embed, link, meta, base, form[action^='javascript' i]";

/** Known inline calls → data attributes on the element. Anything else is dropped. */
function markCall(el: Element, code: string): void {
  const c = code.trim().replace(/;\s*$/, "").replace(/^javascript:/i, "").trim();
  let m: RegExpExecArray | null;
  if ((m = new RegExp(String.raw`^showUnit\(\s*` + ANY_JS_STRING + String.raw`\s*\)$`).exec(c))) {
    el.setAttribute("data-dash-unit", unescapeJs(m[1] ?? m[2] ?? ""));
  } else if ((m = /^toggleBudgetDetails\(\s*(true|false)\s*\)$/.exec(c))) {
    el.setAttribute("data-dash-budget", m[1] === "true" ? "open" : "close");
  } else if ((m = new RegExp(String.raw`^removeDashFilter\(\s*` + JS_STRING + String.raw`\s*(?:,\s*` + JS_STRING + String.raw`\s*)?\)$`).exec(c))) {
    el.setAttribute("data-dash-remove", unescapeJs(m[1]));
    if (m[2] != null) el.setAttribute("data-dash-remove-value", unescapeJs(m[2]));
  } else if ((m = new RegExp(String.raw`^toggleDashboardSection\(\s*` + JS_STRING + String.raw`\s*\)$`).exec(c))) {
    el.setAttribute("data-dash-section", unescapeJs(m[1]));
  } else if ((m = /^([A-Za-z]+)\(([\s\S]*)\)$/.exec(c)) && PAGE_CALLS.has(m[1])) {
    // A page's own client call (Evaluations drill-downs): its arguments are JSON literals, read as data.
    try {
      const args = JSON.parse(`[${m[2]}]`) as unknown[];
      if (args.every((a) => typeof a === "string" || typeof a === "number")) {
        el.setAttribute("data-dash-call", m[1]);
        el.setAttribute("data-dash-args", JSON.stringify(args));
      }
    } catch {
      // Not plain JSON arguments: dropped like any other inline handler.
    }
  }
}

/** Inline calls a dashboard's own client (spec.client) handles from data-dash-call / data-dash-args. */
const PAGE_CALLS = new Set([
  "showLocationDetail",
  "filterQuestionsDetail",
  "filterQuestionsByDepartment",
  "resetToSectionView",
  "resetToDeptView",
  "exportAuditData",
  "selectAuditType",
]);

function absoluteClassic(path: string): string {
  return CLASSIC_ORIGIN.replace(/\/$/, "") + (path.startsWith("/") ? path : `/${path}`);
}

/** detailreportpage.jsp?...&_id=<property record>... → /properties/<id>; null for anything else. */
export function propertyPath(href: string): string | null {
  if (!/detailreportpage\.jsp/i.test(href)) return null;
  try {
    const id = new URL(href, "https://spa.local").searchParams.get("_id")?.trim() ?? "";
    return id ? `/properties/${encodeURIComponent(id)}` : null;
  } catch {
    return null;
  }
}

function applyStatusBadge(el: HTMLElement): void {
  const marked = el.getAttribute("data-fq-status");
  const kind: StatusKind = marked === "contractor" || marked === "incident" ? marked : "project";
  const style = statusStyle(kind, el.getAttribute("data-fq-value") || el.textContent || "");
  if (!style) return;
  const c = STATUS_COLORS[style.tone];
  const pill = el.ownerDocument.createElement("span");
  pill.className = `fqStatusBadge fqStatusBadge--${style.tone}`;
  pill.textContent = style.label;
  Object.assign(pill.style, {
    display: "inline-block",
    background: c.bg,
    border: `1px solid ${c.border}`,
    color: c.text,
    borderRadius: "999px",
    padding: "2px 10px",
    fontSize: "11px",
    fontWeight: "600",
    lineHeight: "1.4",
    whiteSpace: "nowrap",
  });
  el.replaceChildren(pill);
}

export function prepareFragment(html: string): PreparedFragment {
  const { charts, supervisorName, tileClicks } = readScripts(html);
  // DOMParser builds an inert document: nothing in it runs or loads while we clean it.
  const doc = new DOMParser().parseFromString(`<!doctype html><body><div data-dash-fragment>${html}</div></body>`, "text/html");
  const root = doc.body.firstElementChild as HTMLElement;
  root.querySelectorAll(ACTIVE_ELEMENTS).forEach((el) => el.remove());

  root.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on")) {
        if (name === "onclick") markCall(el, attr.value);
        el.removeAttribute(attr.name);
      } else if ((name === "href" || name === "src" || name === "action" || name === "formaction" || name === "xlink:href") && /^\s*javascript:/i.test(attr.value)) {
        markCall(el, attr.value);
        el.removeAttribute(attr.name);
        if (el.tagName === "A") {
          el.setAttribute("role", "button");
          el.setAttribute("tabindex", "0");
        }
      }
    }
  });

  // Then the shared allow-list cleaner, after the known calls became data-dash-* attributes.
  cleanInPlace(root);

  root.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((a) => {
    const href = a.getAttribute("href") || "";
    const property = propertyPath(href);
    if (property) {
      a.setAttribute("data-spa", property);
      return;
    }
    // Menu links the Maestro answered with an SPA page (e.g. the dashboards' own nav).
    if (/^\/spa\/[^/]/.test(href)) {
      a.setAttribute("data-spa", href.slice(4));
      return;
    }
    if (href.startsWith("/") && !href.startsWith("//") && !href.startsWith("/spa/")) {
      a.href = absoluteClassic(href);
      a.target = "_blank";
      a.rel = "noopener";
    } else if (/^https?:\/\//i.test(href)) {
      a.target = "_blank";
      a.rel = "noopener";
    }
  });
  root.querySelectorAll<HTMLImageElement>('img[src^="/"]').forEach((img) => {
    img.src = absoluteClassic(img.getAttribute("src") || "");
  });
  root.querySelectorAll<HTMLElement>("[data-fq-status]").forEach(applyStatusBadge);
  for (const { id, key } of tileClicks) {
    const el = root.querySelector(`#${CSS.escape(id)}`);
    if (!el || !key) continue;
    el.setAttribute("data-dash-report", key);
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
  }

  return { root, charts, supervisorName };
}
