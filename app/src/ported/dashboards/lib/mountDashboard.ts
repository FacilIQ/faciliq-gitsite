import Swal from "sweetalert2";
import type { DashboardSpec } from "../spec";
import { mountMetricChart, type ChartCall } from "./charts";
import {
  captureConfig,
  deleteSearch,
  listSearches,
  persistDateRange,
  persistLastSearch,
  removeFilter,
  saveSearch,
  searchFromConfig,
  withAsset,
  withUnit,
  type DashConfig,
  type SavedSearch,
} from "./filters";

/*
 * A dashboard's client, ported from the classic dashboards' static scripts (capex-dashboard,
 * rm-dashboard, ir-dashboard), run against the prepared fragment (fragment.ts) already attached
 * under `root`. Every handler is delegated from `root`; nothing is put on window. Navigation goes
 * through the router: a filter change is a new URL search on this route, which refetches the
 * dashboard.
 */

export interface MountOptions {
  spec: DashboardSpec;
  charts: ChartCall[];
  supervisorName: string | null;
  /** The route's current search params. */
  search: URLSearchParams;
  /** Router navigation to an SPA path (with search), e.g. "/dashboards/capex?qid=..." or "/properties/1". */
  navigate: (path: string) => void;
  /** This route's path, for filter changes. */
  basePath: string;
}

const SUPERVISOR_FIELD = "projectSupervisorText";

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function mountDashboard(root: HTMLElement, opts: MountOptions): () => void {
  const { spec } = opts;
  const disposers: Array<() => void> = [];
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const go = (params: URLSearchParams) => {
    const s = params.toString();
    opts.navigate(opts.basePath + (s ? `?${s}` : ""));
  };

  // ---- charts
  const handlers = {
    selectStatus: (label: string) => {
      const path = spec.barPath?.(label, opts.search);
      if (path) opts.navigate(path);
    },
    selectAsset: (label: string) => go(withAsset(opts.search, label)),
    selectReport: (key: string) => {
      const path = spec.reportPath?.(key);
      if (path) opts.navigate(path);
    },
  };
  for (const call of opts.charts) disposers.push(mountMetricChart(root, call, handlers));

  // ---- budget card
  const toggleBudgetDetails = (show: boolean) => {
    const panel = q("#budgetDetails");
    if (panel) panel.style.display = show ? "block" : "none";
    q(".costBudget")?.classList.toggle("costBudget-detailsOpen", show);
  };
  const fitCostBudgetValues = () => {
    root.querySelectorAll<HTMLElement>(".costBudgetValue").forEach((node) => {
      let size = 34;
      node.style.fontSize = size + "px";
      while (node.scrollWidth > node.clientWidth && size > 12) {
        size -= 1;
        node.style.fontSize = size + "px";
      }
    });
  };
  fitCostBudgetValues();
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fitCostBudgetValues, 100);
  };
  window.addEventListener("resize", onResize);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") toggleBudgetDetails(false);
  };
  document.addEventListener("keydown", onKey);
  disposers.push(() => {
    clearTimeout(resizeTimer);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("keydown", onKey);
  });

  // ---- filter panel
  const toggleFilterPanel = () => {
    const panel = q("#filterPanel");
    if (!panel) return;
    const isOpen = panel.style.display !== "none" && panel.style.display !== "";
    panel.style.display = isOpen ? "none" : "block";
    const arrow = q("#filterToggleBtn .filter-arrow");
    if (arrow) arrow.textContent = isOpen ? "▼" : "▲";
  };

  const searchRows = q("#searchRowsContainer");
  const firstField = q<HTMLSelectElement>("#searchByField");
  const firstValue = q<HTMLInputElement>("#searchByValue");
  const addSearchRow = (fieldVal = "", valueVal = "") => {
    if (!searchRows || !firstField) return;
    const row = document.createElement("div");
    row.className = "filter-search-row search-row";
    const select = document.createElement("select");
    select.className = "form-control input-sm search-field-select";
    firstField.querySelectorAll("option").forEach((opt) => select.appendChild(opt.cloneNode(true)));
    select.value = fieldVal;
    const input = document.createElement("input");
    input.type = "text";
    input.className = "form-control input-sm search-value-input";
    input.placeholder = "Type to search...";
    input.value = valueVal;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-link remove-search-row-btn";
    remove.textContent = "✕";
    remove.setAttribute("aria-label", "Remove search");
    remove.addEventListener("click", () => row.remove());
    row.append(select, input, remove);
    searchRows.appendChild(row);
  };
  {
    const fields = (opts.search.get("searchFields") || "").split("|");
    const values = (opts.search.get("searchValues") || "").split("|");
    if (opts.search.get("searchFields") && opts.search.get("searchValues")) {
      if (fields[0] && firstField) firstField.value = fields[0];
      if (values[0] && firstValue) firstValue.value = values[0];
      for (let i = 1; i < fields.length; i++) addSearchRow(fields[i] || "", values[i] || "");
    }
  }

  const findSupervisorRow = (match?: string): Element | null => {
    for (const row of Array.from(root.querySelectorAll(".search-row"))) {
      const f = (row.querySelector(".search-field-select") as HTMLSelectElement).value;
      const v = (row.querySelector(".search-value-input") as HTMLInputElement).value.trim();
      if (f === SUPERVISOR_FIELD && (match === undefined || v === match)) return row;
    }
    return null;
  };
  const myProjects = q<HTMLInputElement>("#myProjectsToggle");
  const myName = opts.supervisorName;
  if (myProjects && myName) {
    myProjects.checked = !!findSupervisorRow(myName);
    const onChange = () => {
      if (myProjects.checked) {
        if (findSupervisorRow(myName)) return;
        if (firstField && firstValue && !firstField.value && !firstValue.value.trim()) {
          firstField.value = SUPERVISOR_FIELD;
          firstValue.value = myName;
        } else addSearchRow(SUPERVISOR_FIELD, myName);
      } else {
        const row = findSupervisorRow(myName);
        if (!row) return;
        if (row === root.querySelector(".search-row")) {
          (row.querySelector(".search-field-select") as HTMLSelectElement).value = "";
          (row.querySelector(".search-value-input") as HTMLInputElement).value = "";
        } else row.remove();
      }
    };
    myProjects.addEventListener("change", onChange);
    disposers.push(() => myProjects.removeEventListener("change", onChange));
  }

  const clearAll = () => {
    root.querySelectorAll<HTMLInputElement>('input[name="status"], input[name="typeFilter"], input[name="ptypeFilter"]').forEach((cb) => (cb.checked = false));
    const loc = q<HTMLSelectElement>("#locationSelect");
    if (loc) loc.selectedIndex = 0;
    for (const sel of ["#ownershipSelect", "#userSelect", "#prioritySelect", "#evalMonthSelect", "#minDate", "#maxDate"]) {
      const el = q<HTMLInputElement | HTMLSelectElement>(sel);
      if (el) el.value = "";
    }
    root.querySelectorAll(".search-row:not(:first-child)").forEach((r) => r.remove());
    if (firstField) firstField.value = "";
    if (firstValue) firstValue.value = "";
    if (myProjects) myProjects.checked = false;
  };

  /** Apply saves the date range only when both ends are set; Load always saves it, blank included (classic). */
  const applyConfig = (config: DashConfig, alwaysDates = false) => {
    const next = searchFromConfig(spec, config, opts.search, true);
    const nav = () => {
      void persistLastSearch(spec, config).finally(() => go(next));
    };
    if (alwaysDates || (config.minDate && config.maxDate)) persistDateRange(spec, config.minDate || "", config.maxDate || "").then(nav, nav);
    else nav();
  };
  const apply = () => {
    for (const row of Array.from(root.querySelectorAll(".search-row"))) {
      const f = (row.querySelector(".search-field-select") as HTMLSelectElement).value;
      const v = (row.querySelector(".search-value-input") as HTMLInputElement).value.trim();
      if (v && !f) {
        void Swal.fire({ title: "Search Field Required", html: "Please select a field to search by, or clear the search text.", type: "error" });
        return;
      }
    }
    applyConfig(captureConfig(spec, root));
  };

  // ---- saved searches (classic ensureSavedSearchesUI)
  let saved: Record<string, string> = {};
  const savedUi = (() => {
    const panel = q("#filterPanel");
    if (!panel) return null;
    const divider = document.createElement("hr");
    divider.className = "filter-divider";
    const section = document.createElement("div");
    section.id = "savedSearchesSection";
    section.className = "filter-section saved-searches-section";
    const label = document.createElement("div");
    label.className = "filter-section-label";
    label.textContent = "Saved searches";
    const row = document.createElement("div");
    row.className = "saved-searches-row";
    const select = document.createElement("select");
    select.id = "savedSearchesSelect";
    select.className = "form-control input-sm";
    const mkBtn = (id: string, cls: string, text: string, disabled: boolean) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = id;
      b.className = cls;
      b.textContent = text;
      b.disabled = disabled;
      return b;
    };
    const loadBtn = mkBtn("loadSearchBtn", "btn btn-default saved-search-btn", "Load", true);
    const deleteBtn = mkBtn("deleteSearchBtn", "btn btn-link saved-search-delete-btn", "Delete", true);
    const saveBtn = mkBtn("saveSearchBtn", "btn btn-link save-search-btn", "+ Save current search", false);
    row.append(select, loadBtn, deleteBtn, saveBtn);
    section.append(label, row);
    const footer = panel.querySelector(".filter-panel-footer");
    panel.insertBefore(divider, footer);
    panel.insertBefore(section, footer);
    select.addEventListener("change", () => {
      loadBtn.disabled = deleteBtn.disabled = !select.value;
    });
    return { select, loadBtn, deleteBtn, saveBtn };
  })();
  const renderSaved = (list: SavedSearch[]) => {
    if (!savedUi) return;
    saved = {};
    list.forEach((item) => (saved[item.name] = item.config));
    const { select } = savedUi;
    select.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = list.length ? "Select a saved search..." : "No saved searches";
    select.appendChild(placeholder);
    for (const item of list) {
      const opt = document.createElement("option");
      opt.value = item.name;
      opt.textContent = item.name;
      select.appendChild(opt);
    }
    savedUi.loadBtn.disabled = savedUi.deleteBtn.disabled = true;
  };
  if (savedUi) {
    renderSaved([]);
    let alive = true;
    disposers.push(() => (alive = false));
    void listSearches(spec).then((list) => alive && renderSaved(list));
    savedUi.saveBtn.addEventListener("click", () => {
      const name = (window.prompt("Save search as", "") || "").trim();
      if (!name) return;
      saveSearch(spec, name, captureConfig(spec, root)).then(
        (list) => alive && renderSaved(list),
        () => window.alert("Could not save this search. Please try again."),
      );
    });
    savedUi.loadBtn.addEventListener("click", () => {
      const raw = saved[savedUi.select.value];
      if (!raw) return;
      let config: DashConfig;
      try {
        config = JSON.parse(raw) as DashConfig;
      } catch {
        return;
      }
      applyConfig(config, true);
    });
    savedUi.deleteBtn.addEventListener("click", () => {
      const name = savedUi.select.value;
      if (!name || !window.confirm(`Delete the saved search "${name}"?`)) return;
      deleteSearch(spec, name).then((list) => alive && renderSaved(list), () => undefined);
    });
  }

  // ---- one delegated click handler for the fragment's controls and links
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented) return;
    const target = event.target as Element | null;
    if (!target || !root.contains(target)) return;
    const el = target.closest<HTMLElement>(
      "[data-dash-unit], [data-dash-budget], [data-dash-remove], [data-dash-section], [data-dash-report], a[data-spa], #filterToggleBtn, #clearAllFilters, #addSearchRowBtn, #applyFiltersBtn",
    );
    if (!el || !root.contains(el)) return;
    if (el.matches("a[data-spa]")) {
      if (!isPlainClick(event)) return;
      event.preventDefault();
      opts.navigate(el.getAttribute("data-spa") || "/");
      return;
    }
    event.preventDefault();
    if (el.id === "filterToggleBtn") toggleFilterPanel();
    else if (el.id === "clearAllFilters") clearAll();
    else if (el.id === "addSearchRowBtn") addSearchRow();
    else if (el.id === "applyFiltersBtn") apply();
    else if (el.hasAttribute("data-dash-unit")) go(withUnit(opts.search, el.getAttribute("data-dash-unit") || ""));
    else if (el.hasAttribute("data-dash-budget")) toggleBudgetDetails(el.getAttribute("data-dash-budget") === "open");
    else if (el.hasAttribute("data-dash-report")) handlers.selectReport(el.getAttribute("data-dash-report") || "");
    else if (el.hasAttribute("data-dash-remove")) {
      const value = el.getAttribute("data-dash-remove-value");
      go(removeFilter(opts.search, el.getAttribute("data-dash-remove") || "", value == null ? undefined : value));
    } else if (el.hasAttribute("data-dash-section")) {
      const id = el.getAttribute("data-dash-section") || "";
      const content = root.querySelector<HTMLElement>(`#${CSS.escape(id)}-content`);
      const icon = root.querySelector<HTMLImageElement>(`#${CSS.escape(id)}-icon`);
      if (content) {
        const visible = content.style.display !== "none";
        content.style.display = visible ? "none" : "block";
        if (icon) icon.src = icon.src.replace(visible ? "btn_twisty_minus" : "btn_twisty_plus", visible ? "btn_twisty_plus" : "btn_twisty_minus");
      }
    }
  };
  // Keyboard: the javascript: anchors lost their href, so Enter/Space activate them here.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const el = (event.target as Element | null)?.closest<HTMLElement>('[role="button"][data-dash-unit], [role="button"][data-dash-budget], [role="button"][data-dash-report]');
    if (!el || !root.contains(el)) return;
    event.preventDefault();
    el.click();
  };
  root.addEventListener("click", onClick);
  root.addEventListener("keydown", onKeyDown);
  disposers.push(() => {
    root.removeEventListener("click", onClick);
    root.removeEventListener("keydown", onKeyDown);
  });

  return () => {
    for (const d of disposers.splice(0)) {
      try {
        d();
      } catch {
        // keep disposing
      }
    }
  };
}
