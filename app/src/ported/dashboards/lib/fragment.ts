import { CLASSIC_ORIGIN } from "../../../lib/classic";
import { STATUS_COLORS, statusStyle, type StatusKind } from "../../projects-search/shared/statusBadge";
import type { ChartCall, Metric } from "./charts";

/*
 * Turns the dashboard fragment the Maestro returns (the classic page's own server HTML) into a
 * detached, inert DOM tree, and reads out of its inline scripts the two things the classic client
 * took from them: the chart calls and the "My Projects" supervisor name.
 *
 * Nothing the server wrote runs here:
 *   - <script> (and other active elements) are removed after their known call shapes are read
 *   - every on* attribute and javascript: URL is removed; the known calls (showUnit,
 *     toggleBudgetDetails, removeDashFilter, toggleDashboardSection) become data-dash-* attributes
 *     that mountDashboard handles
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
const SUPERVISOR = new RegExp(String.raw`window\.currentUserSupervisorName\s*=\s*(?:null|` + JS_STRING + ")");

/** Reads the chart calls and supervisor name from the fragment's script text (as data). */
export function readScripts(html: string): { charts: ChartCall[]; supervisorName: string | null } {
  const charts: ChartCall[] = [];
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
    const s = SUPERVISOR.exec(script);
    if (s) supervisorName = s[1] != null ? unescapeJs(s[1]) : null;
  }
  return { charts, supervisorName };
}

const ACTIVE_ELEMENTS = "script, iframe, object, embed, link, meta, base, form[action^='javascript' i]";

/** Known inline calls → data attributes on the element. Anything else is dropped. */
function markCall(el: Element, code: string): void {
  const c = code.trim().replace(/;\s*$/, "").replace(/^javascript:/i, "").trim();
  let m: RegExpExecArray | null;
  if ((m = new RegExp(String.raw`^showUnit\(\s*` + JS_STRING + String.raw`\s*\)$`).exec(c))) {
    el.setAttribute("data-dash-unit", unescapeJs(m[1]));
  } else if ((m = /^toggleBudgetDetails\(\s*(true|false)\s*\)$/.exec(c))) {
    el.setAttribute("data-dash-budget", m[1] === "true" ? "open" : "close");
  } else if ((m = new RegExp(String.raw`^removeDashFilter\(\s*` + JS_STRING + String.raw`\s*(?:,\s*` + JS_STRING + String.raw`\s*)?\)$`).exec(c))) {
    el.setAttribute("data-dash-remove", unescapeJs(m[1]));
    if (m[2] != null) el.setAttribute("data-dash-remove-value", unescapeJs(m[2]));
  } else if ((m = new RegExp(String.raw`^toggleDashboardSection\(\s*` + JS_STRING + String.raw`\s*\)$`).exec(c))) {
    el.setAttribute("data-dash-section", unescapeJs(m[1]));
  }
}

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
  const { charts, supervisorName } = readScripts(html);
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

  return { root, charts, supervisorName };
}
