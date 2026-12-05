/*
 * The dashboards' charts. CapEx and R&M (Projects bar, Assets pie) write each one as
 *   mountMetricChart("<id>", "<count options JSON>", "<spend options JSON>", "count"|"spend")
 * and Incidents (status tiles, Incident Types bar and pie) as
 *   var options = '<options JSON>'; new ApexCharts(document.querySelector("#<id>"), parseOptions(options))
 * inside a <script>. The SPA never runs that script: fragment.ts reads the call's arguments as data
 * and this file builds the ApexCharts options from the JSON.
 *
 * The JSON carries callbacks as "__FUNCTION__:<source>" strings, which the classic page eval()s.
 * Here every such string is dropped, and the formatters and click handlers are set locally by
 * where they sit in the options (and, for formatters whose source differs between count and
 * spend, by whether that source formats dollars). The source text is only inspected, never run.
 */

export type Metric = "count" | "spend";

export interface ChartCall {
  id: string;
  count: string;
  /** null: a single chart with no Count/Spend toggle (Incidents). */
  spend: string | null;
  initial: Metric;
}

export interface ChartHandlers {
  /** A bar of the Projects chart: "Approved" | "Contracted" | "Completed" | "Remaining". */
  selectStatus: (label: string) => void;
  /** A slice or legend item of the Assets chart (never "Other"). */
  selectAsset: (label: string) => void;
  /** A status tile or category the classic page sent to selectReport / selectIncidentType. */
  selectReport: (key: string) => void;
}

const FN = "__FUNCTION__:";

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

type Path = string;
type Fn = (...args: any[]) => unknown;

const roundCount = (val: unknown) => {
  const n = Number(val);
  return Number.isFinite(n) ? String(Math.round(n)) : "";
};
const moneyFull = (val: unknown) => {
  const n = Number(val);
  return Number.isFinite(n) ? "$" + Math.round(n).toLocaleString("en-US") : "";
};
const moneyShort = (val: unknown) => {
  const n = Number(val);
  if (!Number.isFinite(n)) return "";
  const abs = Math.abs(n);
  if (abs >= 1000000) return "$" + (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
  if (abs >= 1000) return "$" + (n / 1000).toFixed(0) + "K";
  return "$" + Math.round(n);
};

/** The local stand-in for a callback found at `path`; null drops it. */
function localFunction(path: Path, source: string, handlers: ChartHandlers): Fn | null {
  const money = source.includes('"$"');
  switch (path) {
    case "chart.events.dataPointSelection":
      if (source.includes("selectAsset")) {
        // Pie slices carry their label in labels[]; bar points (the bar form of the Assets chart) as x.
        return (_e: unknown, _ctx: unknown, config: any) => {
          const idx = config?.dataPointIndex;
          const label = config?.w?.config?.labels?.[idx] ?? config?.w?.config?.series?.[0]?.data?.[idx]?.x;
          if (label && label !== "Other") handlers.selectAsset(String(label));
        };
      }
      return (_e: unknown, _ctx: unknown, config: any) => {
        const pt = config?.w?.config?.series?.[0]?.data?.[config.dataPointIndex];
        const label = pt && pt.x;
        if (label) handlers.selectStatus(String(label));
      };
    case "chart.events.legendClick":
      if (source.includes("selectIncidentType")) {
        // Incidents pie: the classic page opens the incident list for that type.
        return (_ctx: unknown, seriesIndex: number, opts: any) => {
          const label = opts?.globals?.labels?.[seriesIndex];
          if (label) handlers.selectReport(String(label));
        };
      }
      return (_ctx: unknown, seriesIndex: number, opts: any) => {
        const label = opts?.globals?.labels?.[seriesIndex];
        if (label && label !== "Other") handlers.selectAsset(String(label));
      };
    case "dataLabels.formatter":
      if (source.includes("pt.z")) {
        // Bar: the share of the total, carried on each point as z.
        return (val: unknown, opts: any) => {
          const pt = opts?.w?.config?.series?.[0]?.data?.[opts.dataPointIndex];
          return pt && pt.z != null ? Math.round(pt.z) + "%" : val;
        };
      }
      if (source.includes("Math.round")) return (val: unknown) => Math.round(Number(val)) + "%";
      // Shared charting.ts bar: `val + " %"` with showPercentajeSign, else the value as is.
      if (source.includes("%")) return (val: unknown) => val + " %";
      return (val: unknown) => val;
    case "xaxis.labels.formatter":
      return money ? moneyShort : roundCount;
    case "yaxis.labels.formatter":
      return (val: unknown) => {
        const s = String(val == null ? "" : val);
        return s.length > 18 ? s.slice(0, 16) + "…" : s;
      };
    case "tooltip.y.formatter":
      return money ? moneyFull : roundCount;
    case "tooltip.z.formatter":
      return (val: unknown) => (val == null ? "" : Math.round(Number(val)) + "%");
    case "legend.formatter":
      if (source.includes("legendText")) {
        // Shared charting.ts pie (Incidents): "<label>: <pct> %" in a legendText span.
        return (val: unknown, opts: any) => {
          const series: unknown[] = opts?.w?.globals?.series ?? [];
          const total = series.reduce((sum: number, cur) => sum + Number(cur), 0);
          const name = escapeHtml(String(val == null ? "" : val));
          if (!(total > 0)) return name;
          const pct = (Number(series[Number(opts?.seriesIndex)]) / total) * 100;
          return `<span class="legendText">${name}: ${pct.toFixed(0)} %</span>`;
        };
      }
      return (val: unknown, opts: any) => {
        const series: unknown[] = opts?.w?.globals?.series ?? [];
        const total = series.reduce((sum: number, cur) => sum + Number(cur), 0);
        const current = Number(series[Number(opts?.seriesIndex)]);
        const pct = total > 0 ? Math.round((current / total) * 100) : 0;
        let name = String(val == null ? "" : val);
        if (name.length > 25) name = name.slice(0, 25) + "…";
        // ApexCharts writes legend text as HTML: the label is escaped (it is record data).
        return escapeHtml(name) + ": " + pct + "%";
      };
    default:
      return null;
  }
}

/** Parses one options JSON; every "__FUNCTION__:" value is replaced by its local stand-in or removed. */
export function parseChartOptions(json: string, handlers: ChartHandlers): Record<string, any> {
  const parsed = JSON.parse(json) as Record<string, any>;
  // Paths name object keys only (array indexes are skipped): "chart.events.dataPointSelection".
  const walk = (node: any, path: string[]) => {
    if (!node || typeof node !== "object") return;
    const isArray = Array.isArray(node);
    const keys = Object.keys(node);
    for (const key of keys) {
      const value = node[key];
      const here = isArray ? path : [...path, key];
      if (typeof value === "string" && value.startsWith(FN)) {
        const fn = localFunction(here.join("."), value.slice(FN.length), handlers);
        if (fn) node[key] = fn;
        else if (isArray) (node as unknown[])[Number(key)] = null;
        else delete node[key];
      } else if (value && typeof value === "object") {
        walk(value, here);
      }
    }
  };
  walk(parsed, []);
  return parsed;
}

type ApexChartsCtor = new (el: Element, options: Record<string, any>) => {
  render(): Promise<void>;
  updateOptions(options: Record<string, any>, redraw?: boolean, animate?: boolean): Promise<void>;
  destroy(): void;
};

let apex: Promise<ApexChartsCtor> | null = null;
/** The bundled ApexCharts, loaded on first use. */
export function loadApex(): Promise<ApexChartsCtor> {
  if (!apex) apex = import("apexcharts").then((m) => (m as any).default as ApexChartsCtor);
  return apex;
}

/**
 * Mounts one chart under `root` (#<id>) with its Count/Spend toggle ([data-chart-toggle="<id>"]).
 * Returns a disposer. A chart whose options do not parse is skipped (its card stays empty).
 */
export function mountMetricChart(root: HTMLElement, call: ChartCall, handlers: ChartHandlers): () => void {
  let disposed = false;
  let chart: InstanceType<ApexChartsCtor> | null = null;
  let offToggle = () => undefined as void;
  let options: Record<Metric, Record<string, any> | null>;
  try {
    options = { count: parseChartOptions(call.count, handlers), spend: call.spend == null ? null : parseChartOptions(call.spend, handlers) };
  } catch (e) {
    console.error("dashboard: chart options did not parse", call.id, e);
    return () => undefined;
  }
  const el = root.querySelector<HTMLElement>("#" + CSS.escape(call.id));
  if (!el) return () => undefined;
  let current: Metric = call.initial;

  loadApex()
    .then((ApexCharts) => {
      if (disposed) return;
      const first = options[current] ?? options.count;
      if (!first) return;
      chart = new ApexCharts(el, first);
      void chart.render();
      const toggle = root.querySelector<HTMLElement>(`[data-chart-toggle="${CSS.escape(call.id)}"]`);
      if (!toggle) return;
      const onClick = (e: Event) => {
        const btn = (e.target as Element | null)?.closest<HTMLElement>("[data-metric]");
        if (!btn || !toggle.contains(btn)) return;
        const metric = btn.getAttribute("data-metric") as Metric | null;
        const next = metric ? options[metric] : null;
        if (!metric || metric === current || !next) return;
        current = metric;
        toggle.querySelectorAll("[data-metric]").forEach((node) => node.classList.toggle("is-active", node === btn));
        void chart?.updateOptions(next, true, false);
      };
      toggle.addEventListener("click", onClick);
      offToggle = () => toggle.removeEventListener("click", onClick);
    })
    .catch((e) => console.error("dashboard: charts did not load", e));

  return () => {
    disposed = true;
    offToggle();
    try {
      chart?.destroy();
    } catch {
      // already gone with its element
    }
  };
}
