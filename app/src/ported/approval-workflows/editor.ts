// Vendored from the classic repo: apps/merge-reports/vanilla/approval-workflow-editor/static/script.ts
// (the editor on the classic Approval Workflows edit page). Only the page glue differs: the classic
// page read its meta and memo from the form and wrote the memo back into a hidden field; here the
// caller passes them in and gets the memo through onChange. Re-vendor, do not edit the rest.

import {
  MODULE_LABELS,
  PROJECT_TYPES,
  addFinal,
  addLevel,
  addUnitHead,
  copyTypeFlow,
  duplicateConfig,
  workflowLocks,
  cents,
  coverageWarnings,
  parseConfig,
  removeFinal,
  removeLevel,
  removeUnitHead,
  serializeConfig,
  setBottom,
  setTop,
  topOf,
  warnings,
  emptyTypeFlow,
  type AssetGroupInfo,
  type CoverageData,
  type OtherWorkflow,
  type Ladder,
  type TypeFlow,
  type WorkflowConfig,
  type WorkflowModule,
} from "./model";

type Option = { id: string; name: string; detail?: string };
type Meta = { unitHeads: Option[]; entities: Option[]; canEdit: boolean; coverage?: CoverageData; others?: OtherWorkflow[]; selfId?: string; assetGroups?: AssetGroupInfo[] };

/** Tab key for an asset group; project types use their own key. */
const GROUP_TAB = "ag:";

export interface EditorOptions {
  meta: Meta;
  /** The stored memo ("" for a new workflow). */
  json: string;
  /** Classic URL actions: awDuplicateFrom / awAddUnitHead / awRemoveUnitHead. */
  params: URLSearchParams;
  /** Called with the memo after every edit (the classic page wrote it into the hidden field). */
  onChange: (json: string) => void;
}

export type { Meta };

/** Draws the classic editor into `host`; returns a cleanup. */
export function mountWorkflowEditor(host: HTMLElement, opts: EditorOptions): () => void {
  let meta: Meta = { ...opts.meta };
  let cfg: WorkflowConfig;
  const field = { value: opts.json };
  const root = host;
  let activeType = PROJECT_TYPES[0].key;
  let copyOpen = false;
  let entityFilter = "";
  const expandedEntities = new Set<string>();
  let notice = "";

  function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label: string, cls: string, onClick: () => void, title?: string): HTMLButtonElement {
    const b = el("button", "awBtn " + cls, label);
    b.type = "button";
    if (title) b.title = title;
    b.disabled = !meta.canEdit;
    b.addEventListener("click", onClick);
    return b;
  }

  /** $750 or $749.99: cents shown only when there are some. */
  const money = (n: number | null): string => {
    if (n === null) return "";
    const v = cents(n);
    const whole = Number.isInteger(v);
    return "$" + v.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  };

  function parseMoney(raw: string): number | null {
    const s = raw.replace(/[$,\s]/g, "");
    if (s === "") return null;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? cents(n) : null;
  }

  function moneyInput(value: number | null, onChange: (n: number | null) => void, label: string): HTMLInputElement {
    const input = el("input", "awMoney");
    input.type = "text";
    input.inputMode = "decimal";
    input.value = money(value);
    input.setAttribute("aria-label", label);
    input.disabled = !meta.canEdit;
    input.addEventListener("change", () => onChange(parseMoney(input.value)));
    return input;
  }

  /** A step's "All must approve" / "Any one can approve" setting. */
  function approvalModeSelect(anyOne: boolean | undefined, onChange: (anyOne: boolean) => void, label: string): HTMLSelectElement {
    const pick = el("select", "awPick awMode");
    pick.setAttribute("aria-label", label);
    pick.appendChild(new Option("All must approve", "all"));
    pick.appendChild(new Option("Any one can approve", "any"));
    pick.value = anyOne ? "any" : "all";
    pick.disabled = !meta.canEdit;
    pick.addEventListener("change", () => onChange(pick.value === "any"));
    return pick;
  }

  const nameOf = (list: Option[], id: string, missing = "Missing unit head (deleted?)"): string => list.find((o) => o.id === id)?.name || missing;

  // ---- state ------------------------------------------------------------------------------------

  function write(): void {
    field.value = serializeConfig(cfg);
    opts.onChange(field.value);
  }

  function commit(next: WorkflowConfig): void {
    cfg = next;
    write();
    render();
  }

  function setFlow(key: string, flow: TypeFlow): void {
    if (key.startsWith(GROUP_TAB)) commit({ ...cfg, groups: { ...cfg.groups, [key.slice(GROUP_TAB.length)]: flow } });
    else commit({ ...cfg, types: { ...cfg.types, [key]: flow } });
  }

  const groupsMeta = (): AssetGroupInfo[] => meta.assetGroups || [];

  // ---- pieces -----------------------------------------------------------------------------------

  /** Chips for the chosen unit heads plus a picker for the rest. */
  function unitHeadPicker(selected: string[], onChange: (ids: string[]) => void): HTMLElement {
    const wrap = el("div", "awChips");
    for (const id of selected) {
      const chip = el("span", "awChip", nameOf(meta.unitHeads, id));
      if (meta.canEdit) {
        const x = el("button", "awChipX", "×");
        x.type = "button";
        x.setAttribute("aria-label", "Remove " + nameOf(meta.unitHeads, id));
        x.addEventListener("click", () => onChange(selected.filter((s) => s !== id)));
        chip.appendChild(x);
      }
      wrap.appendChild(chip);
    }
    if (meta.canEdit) {
      const pick = el("select", "awPick");
      pick.setAttribute("aria-label", "Add unit head");
      pick.appendChild(new Option(selected.length ? "+ Add unit head" : "Choose unit head", ""));
      for (const uh of meta.unitHeads) {
        if (!selected.includes(uh.id)) pick.appendChild(new Option(`${uh.name} (${uh.detail})`, uh.id));
      }
      pick.addEventListener("change", () => {
        if (pick.value) onChange([...selected, pick.value]);
      });
      wrap.appendChild(pick);
    } else if (!selected.length) {
      wrap.appendChild(el("span", "awMuted", "No unit head"));
    }
    return wrap;
  }

  function section(title: string, hint?: string): { box: HTMLElement; body: HTMLElement } {
    const box = el("section", "awSection");
    const head = el("div", "awSectionHead");
    head.appendChild(el("h4", "awTitle", title));
    if (hint) head.appendChild(el("p", "awHint", hint));
    const body = el("div", "awSectionBody");
    box.append(head, body);
    return { box, body };
  }

  function radios(name: string, options: [string, string, string?][], value: string, onChange: (v: string) => void): HTMLElement {
    const wrap = el("div", "awRadios");
    for (const [v, label, lockedBy] of options) {
      const lab = el("label", "awRadio" + (lockedBy && v !== value ? " awLocked" : ""));
      const input = el("input");
      input.type = "radio";
      input.setAttribute("data-group", name);
      input.checked = v === value;
      input.disabled = !meta.canEdit || (!!lockedBy && v !== value);
      if (lockedBy) lab.title = lockedBy;
      input.addEventListener("change", () => input.checked && onChange(v));
      lab.append(input, document.createTextNode(" " + label));
      wrap.appendChild(lab);
    }
    return wrap;
  }

  // ---- sections ---------------------------------------------------------------------------------

  function moduleSection(): HTMLElement {
    const { box, body } = section("Applies to");
    body.appendChild(
      radios(
        "module",
        (Object.keys(MODULE_LABELS) as WorkflowModule[]).map((k) => [k, MODULE_LABELS[k]]),
        cfg.module,
        (v) => commit({ ...cfg, module: v as WorkflowModule }),
      ),
    );
    return box;
  }

  /** Entities and the org-wide slot another workflow of this kind already holds (one per entity per kind). */
  function locks(): { entities: Map<string, string>; orgWide: string | null } {
    return workflowLocks(meta.others || [], cfg.module, meta.selfId || "");
  }

  /** Property names per ownership entity, from the same field routing reads (Property Information's Ownership entity). */
  function propertiesByEntity(): Map<string, { id: string; name: string }[]> {
    const map = new Map<string, { id: string; name: string }[]>();
    for (const p of meta.coverage?.properties || []) {
      for (const id of p.entityIds) {
        const list = map.get(id) || [];
        if (!list.some((x) => x.id === p.id)) list.push({ id: p.id, name: p.name });
        map.set(id, list);
      }
    }
    for (const list of map.values()) list.sort((a, b) => a.name.localeCompare(b.name));
    return map;
  }

  function coverSection(): HTMLElement {
    const { box, body } = section(
      "Covers",
      "Replaces the unit-head approvals for each project type and asset group it turns on. Approvers still need a Full Access profile on the unit head that covers the property.",
    );
    body.appendChild(
      radios(
        "scope",
        [
          ["entities", "Selected ownership entities"],
          ["orgWide", locks().orgWide ? `Whole organization (used by ${locks().orgWide})` : "Whole organization", locks().orgWide ? `${locks().orgWide} already covers the whole organization for this kind of workflow.` : undefined],
        ],
        cfg.scope,
        (v) => commit({ ...cfg, scope: v === "orgWide" ? "orgWide" : "entities" }),
      ),
    );
    const byEntity = propertiesByEntity();
    const known = !!meta.coverage;
    if (cfg.scope === "orgWide") {
      if (known) body.appendChild(el("p", "awCoverTotal", `Covers all ${meta.coverage!.properties.length} properties that no other workflow of this kind covers by ownership entity.`));
      if (locks().orgWide) body.appendChild(el("div", "awBanner awWarn", `${locks().orgWide} is also org-wide for this kind of workflow. Only one applies (the first by name); make this one entity-based or turn the other off.`));
      return box;
    }

    // Running total: distinct properties across the selected entities.
    const selected = new Set<string>();
    for (const id of cfg.entityIds) (byEntity.get(id) || []).forEach((p) => selected.add(p.id));
    const total = el("p", "awCoverTotal");
    total.textContent = !cfg.entityIds.length
      ? "No ownership entities selected yet."
      : known
        ? `Covers ${selected.size} propert${selected.size === 1 ? "y" : "ies"} across ${cfg.entityIds.length} ownership entit${cfg.entityIds.length === 1 ? "y" : "ies"}.`
        : `${cfg.entityIds.length} ownership entit${cfg.entityIds.length === 1 ? "y" : "ies"} selected.`;
    body.appendChild(total);

    const picker = el("div", "awEntityPicker");
    let search: HTMLInputElement | null = null;
    if (meta.canEdit) {
      const bar = el("div", "awRow");
      search = el("input", "awSearch");
      search.type = "search";
      search.placeholder = `Search ${meta.entities.length} ownership entities or their properties`;
      search.value = entityFilter;
      search.setAttribute("aria-label", "Search ownership entities");
      bar.append(
        search,
        button("Select all shown", "awLink", () => {
          const ids = new Set(cfg.entityIds);
          const held = locks().entities;
          shownEntities().forEach((e) => {
            if (!held.has(e.id)) ids.add(e.id);
          });
          commit({ ...cfg, entityIds: [...ids] });
        }),
        button("Clear", "awLink", () => commit({ ...cfg, entityIds: [] })),
      );
      picker.appendChild(bar);
    }
    const list = el("div", "awEntityList");
    picker.appendChild(list);

    function shownEntities(): Option[] {
      const q = entityFilter.trim().toLowerCase();
      const pool = meta.canEdit ? meta.entities : meta.entities.filter((e) => cfg.entityIds.includes(e.id));
      if (!q) return pool;
      return pool.filter((e) => e.name.toLowerCase().includes(q) || (byEntity.get(e.id) || []).some((p) => p.name.toLowerCase().includes(q)));
    }

    function row(ent: Option): HTMLElement {
      const props = byEntity.get(ent.id) || [];
      const on = cfg.entityIds.includes(ent.id);
      const heldBy = locks().entities.get(ent.id) || null;
      const wrap = el(meta.canEdit ? "label" : "div", "awEntityRow" + (on ? " awEntityOn" : "") + (heldBy && !on ? " awEntityLocked" : ""));
      if (meta.canEdit) {
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = on;
        cb.disabled = !!heldBy && !on;
        cb.setAttribute("aria-label", ent.name);
        cb.addEventListener("change", () => {
          const ids = cb.checked ? [...cfg.entityIds, ent.id] : cfg.entityIds.filter((e) => e !== ent.id);
          commit({ ...cfg, entityIds: ids });
        });
        wrap.appendChild(cb);
      }
      const main = el("div", "awEntityMain");
      const head = el("div", "awEntityHead");
      head.appendChild(el("span", "awEntityName", ent.name));
      const count = known ? props.length : null;
      head.appendChild(el("span", "awCount" + (count === 0 ? " awCountZero" : ""), count === null ? ent.detail || "" : count === 0 ? "No properties" : `${count} propert${count === 1 ? "y" : "ies"}`));
      if (heldBy) head.appendChild(el("span", on ? "awHeld awHeldConflict" : "awHeld", on ? `Also in ${heldBy}: remove it from one` : `In ${heldBy}`));
      main.appendChild(head);
      if (props.length) {
        const open = expandedEntities.has(ent.id);
        const names = el("div", "awEntityProps");
        const showN = open ? props.length : 4;
        names.appendChild(document.createTextNode(props.slice(0, showN).map((p) => p.name).join(" · ")));
        if (props.length > 4) {
          const more = el("button", "awBtn awLink awMore", open ? "Show less" : `+${props.length - 4} more`);
          more.type = "button";
          more.setAttribute("aria-expanded", String(open));
          more.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (open) expandedEntities.delete(ent.id);
            else expandedEntities.add(ent.id);
            fill();
          });
          names.appendChild(more);
        }
        main.appendChild(names);
      }
      wrap.appendChild(main);
      return wrap;
    }

    function fill(): void {
      list.replaceChildren();
      const shown = shownEntities();
      shown.forEach((e) => list.appendChild(row(e)));
      if (!shown.length) list.appendChild(el("div", "awMuted", meta.canEdit ? "No ownership entities match." : "None selected."));
    }

    search?.addEventListener("input", () => {
      entityFilter = search!.value;
      fill();
    });
    fill();
    body.appendChild(picker);
    return box;
  }

  /** Sets a step's approval mode; "All must approve" is stored as no flag, like every existing step. */
  function withMode<T extends { anyOne?: boolean }>(step: T, anyOne: boolean): T {
    const next = { ...step };
    if (anyOne) next.anyOne = true;
    else delete next.anyOne;
    return next;
  }

  /** The ladder at a glance: one block per level with its range. */
  function bandStrip(ladder: Ladder): HTMLElement {
    const strip = el("div", "awStrip");
    strip.setAttribute("aria-hidden", "true");
    ladder.levels.forEach((lvl, i) => {
      const top = topOf(ladder.levels, i);
      const block = el("div", "awBand awBand" + (i % 5));
      block.appendChild(el("div", "awBandName", lvl.unitHeadIds.map((id) => nameOf(meta.unitHeads, id)).join(" + ") || `Level ${i + 1}`));
      block.appendChild(el("div", "awBandRange", top === null ? `${money(lvl.bottom)} and up` : `${money(lvl.bottom)} – ${money(top)}`));
      strip.appendChild(block);
    });
    return strip;
  }

  /** Levels of one ladder (main or change orders). `amount` names what the ranges measure. */
  function levelsTable(ladder: Ladder, save: (l: Ladder) => void, amount: string): HTMLElement {
    const wrap = el("div", "awTableWrap");
    const table = el("table", "awTable");
    const head = el("tr");
    for (const h of ["Level", "Unit heads", "Approvals", amount, ""]) head.appendChild(el("th", "", h));
    const thead = el("thead");
    thead.appendChild(head);
    const tbody = el("tbody");
    ladder.levels.forEach((lvl, i) => {
      const tr = el("tr");
      tr.appendChild(el("td", "awLevelNo", String(i + 1)));

      const who = el("td");
      who.appendChild(
        unitHeadPicker(lvl.unitHeadIds, (ids) => save({ ...ladder, levels: ladder.levels.map((l, j) => (j === i ? { ...l, unitHeadIds: ids } : l)) })),
      );
      tr.appendChild(who);

      const mode = el("td");
      mode.appendChild(
        approvalModeSelect(lvl.anyOne, (anyOne) => save({ ...ladder, levels: ladder.levels.map((l, j) => (j === i ? withMode(l, anyOne) : l)) }), `Level ${i + 1} approvals`),
      );
      tr.appendChild(mode);

      const range = el("td", "awRange");
      range.appendChild(moneyInput(lvl.bottom, (n) => save(setBottom(ladder, i, n ?? 0)), `Level ${i + 1} from`));
      range.appendChild(el("span", "awDash", "to"));
      const top = topOf(ladder.levels, i);
      if (top === null) range.appendChild(el("span", "awAndUp", "and up"));
      else range.appendChild(moneyInput(top, (n) => save(setTop(ladder, i, n ?? 0)), `Level ${i + 1} up to`));
      if (top !== null) range.appendChild(el("div", "awSub", `Final approver up to ${money(top)}`));
      tr.appendChild(range);

      const actions = el("td", "awActions");
      if (meta.canEdit) actions.appendChild(button("Remove", "awLink awDanger", () => save(removeLevel(ladder, i)), "The level above takes over this range"));
      tr.appendChild(actions);
      tbody.appendChild(tr);
    });
    if (!ladder.levels.length) {
      const tr = el("tr");
      const td = el("td", "awMuted", "No levels yet.");
      td.colSpan = 5;
      tr.appendChild(td);
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function finalsTable(ladder: Ladder, save: (l: Ladder) => void): HTMLElement {
    const wrap = el("div", "awTableWrap");
    const table = el("table", "awTable");
    const head = el("tr");
    for (const h of ["Sort order", "Unit heads", "Approvals", "Minimum amount", ""]) head.appendChild(el("th", "", h));
    const thead = el("thead");
    thead.appendChild(head);
    const tbody = el("tbody");
    ladder.finals.forEach((fin, i) => {
      const tr = el("tr");
      const sort = el("td");
      const sortIn = el("input", "awNum");
      sortIn.type = "number";
      sortIn.min = "1";
      sortIn.value = String(fin.sortOrder);
      sortIn.disabled = !meta.canEdit;
      sortIn.setAttribute("aria-label", "Sort order");
      sortIn.addEventListener("change", () => {
        const n = Math.max(1, Math.round(Number(sortIn.value) || 1));
        const finals = ladder.finals.map((f, j) => (j === i ? { ...f, sortOrder: n } : f)).sort((a, b) => a.sortOrder - b.sortOrder);
        save({ ...ladder, finals });
      });
      sort.appendChild(sortIn);
      tr.appendChild(sort);
      const who = el("td");
      who.appendChild(unitHeadPicker(fin.unitHeadIds, (ids) => save({ ...ladder, finals: ladder.finals.map((f, j) => (j === i ? { ...f, unitHeadIds: ids } : f)) })));
      tr.appendChild(who);
      const mode = el("td");
      mode.appendChild(approvalModeSelect(fin.anyOne, (anyOne) => save({ ...ladder, finals: ladder.finals.map((f, j) => (j === i ? withMode(f, anyOne) : f)) }), "Final approver approvals"));
      tr.appendChild(mode);
      const min = el("td", "awRange");
      min.appendChild(moneyInput(fin.minAmount, (n) => save({ ...ladder, finals: ladder.finals.map((f, j) => (j === i ? { ...f, minAmount: n } : f)) }), "Minimum amount"));
      if (fin.minAmount === null) min.appendChild(el("span", "awMuted", " Every one"));
      tr.appendChild(min);
      const actions = el("td", "awActions");
      if (meta.canEdit) actions.appendChild(button("Remove", "awLink awDanger", () => save(removeFinal(ladder, i))));
      tr.appendChild(actions);
      tbody.appendChild(tr);
    });
    if (!ladder.finals.length) {
      const tr = el("tr");
      const td = el("td", "awMuted", "No final approvers.");
      td.colSpan = 5;
      tr.appendChild(td);
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    wrap.appendChild(table);
    return wrap;
  }

  /** Levels + final approvers editor for one ladder. */
  function ladderEditor(body: HTMLElement, ladder: Ladder, save: (l: Ladder) => void, isCo: boolean): void {
    body.appendChild(el("h5", "awSubTitle", "Levels"));
    body.appendChild(
      el(
        "p",
        "awHint",
        (isCo
          ? "Each level signs when the change order's amount is at or above its starting amount, lowest first. "
          : "Each level signs when the cost is at or above its starting amount, lowest first. ") +
          "Change a level's start or top and the levels around it move with it, so there are never gaps. Everyone with a Full Access profile on the unit head that covers the property is asked. All must approve: each of them signs. Any one can approve: the first approval completes the level and the others' requests are removed.",
      ),
    );
    if (ladder.levels.length) body.appendChild(bandStrip(ladder));
    body.appendChild(levelsTable(ladder, save, isCo ? "Change-order amount" : "Project cost"));
    if (meta.canEdit) {
      const row = el("div", "awRow");
      row.appendChild(button("+ Add level", "awSecondary", () => save(addLevel(ladder))));
      body.appendChild(row);
    }
    body.appendChild(el("h5", "awSubTitle", "Final approvers"));
    body.appendChild(
      el(
        "p",
        "awHint",
        isCo
          ? "Sign after the change-order levels, lowest sort order first. A minimum amount limits them to change orders at or above it."
          : "Sign after the levels, lowest sort order first. A minimum amount limits them to projects at or above it.",
      ),
    );
    body.appendChild(finalsTable(ladder, save));
    if (meta.canEdit) {
      const row = el("div", "awRow");
      row.appendChild(button("+ Add final approver", "awSecondary", () => save(addFinal(ladder))));
      body.appendChild(row);
    }
  }

  function copyPanel(key: string): HTMLElement {
    const panel = el("div", "awCopy");
    panel.appendChild(el("p", "awHint", "Replaces the chosen types' levels and final approvers with this one's, and turns them on."));
    const boxes: HTMLInputElement[] = [];
    const grid = el("div", "awCopyGrid");
    const all = el("label", "awEntity");
    const allCb = el("input");
    allCb.type = "checkbox";
    all.append(allCb, el("strong", "", "All types"));
    grid.appendChild(all);
    for (const t of PROJECT_TYPES) {
      if (t.key === key) continue;
      const lab = el("label", "awEntity");
      const cb = el("input");
      cb.type = "checkbox";
      cb.value = t.key;
      boxes.push(cb);
      lab.append(cb, el("span", "", t.label));
      grid.appendChild(lab);
    }
    allCb.addEventListener("change", () => boxes.forEach((b) => (b.checked = allCb.checked)));
    panel.appendChild(grid);
    const row = el("div", "awRow");
    row.appendChild(
      button("Copy", "awPrimary", () => {
        const to = boxes.filter((b) => b.checked).map((b) => b.value);
        if (!to.length) return;
        copyOpen = false;
        const labels = PROJECT_TYPES.filter((t) => to.includes(t.key)).map((t) => t.label);
        notice = `Copied ${PROJECT_TYPES.find((t) => t.key === key)?.label} to ${labels.join(", ")}. Save to keep it.`;
        commit(copyTypeFlow(cfg, key, to));
      }),
    );
    row.appendChild(
      button("Cancel", "awSecondary", () => {
        copyOpen = false;
        render();
      }),
    );
    panel.appendChild(row);
    return panel;
  }

  function projectsSection(): HTMLElement {
    const { box, body } = section("Approval levels by project type");
    const tabs = el("div", "awTabs");
    tabs.setAttribute("role", "tablist");
    const tabButton = (key: string, label: string, enabled: boolean, extraCls = ""): void => {
      const tab = el("button", "awTab" + extraCls + (key === activeType ? " awTabOn" : ""));
      tab.type = "button";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(key === activeType));
      tab.appendChild(document.createTextNode(label));
      if (enabled) tab.appendChild(el("span", "awDot", "●"));
      tab.addEventListener("click", () => {
        activeType = key;
        copyOpen = false;
        render();
      });
      tabs.appendChild(tab);
    };
    for (const t of PROJECT_TYPES) tabButton(t.key, t.label, !!cfg.types[t.key]?.enabled);
    // Asset groups come after the project types.
    const groupList = groupsMeta();
    if (groupList.length) {
      tabs.appendChild(el("span", "awTabSep", "Asset groups"));
      for (const g of groupList) tabButton(GROUP_TAB + g.id, g.name, !!cfg.groups[g.id]?.enabled, g.active ? " awTabGroup" : " awTabGroup awTabInactive");
    }
    body.appendChild(tabs);

    const key = activeType;
    const isGroup = key.startsWith(GROUP_TAB);
    const group = isGroup ? groupList.find((g) => GROUP_TAB + g.id === key) : undefined;
    if (isGroup && !group) {
      activeType = PROJECT_TYPES[0].key;
      return projectsSection();
    }
    const flow = isGroup ? cfg.groups[group!.id] || emptyTypeFlow() : cfg.types[key];
    const label = group ? group.name : PROJECT_TYPES.find((t) => t.key === key)?.label || key;
    if (group) {
      const applies = group.appliesTo === "capex" ? "CapEx projects" : group.appliesTo === "rm" ? "R&M projects" : "CapEx and R&M projects";
      body.appendChild(
        el(
          "p",
          "awHint",
          `${applies} whose asset is in this group. ` +
            (group.excludeNormalFlow
              ? "This group replaces the project type's approvers: only these levels and final approvers sign."
              : "This group adds to the project type's approvers: these levels and final approvers sign as well.") +
            " Replace or add, and which assets are in the group, are set in Asset Groups." +
            (group.active ? "" : " The group is inactive there, so this has no effect until it is turned back on."),
        ),
      );
    }
    const on = el("label", "awToggle");
    const onCb = el("input");
    onCb.type = "checkbox";
    onCb.checked = flow.enabled;
    onCb.disabled = !meta.canEdit;
    onCb.addEventListener("change", () => setFlow(key, { ...flow, enabled: onCb.checked }));
    on.append(onCb, document.createTextNode(isGroup ? ` Use this workflow for the ${label} asset group` : ` Use this workflow for ${label}`));
    const bar = el("div", "awRow awSpread");
    bar.appendChild(on);
    if (meta.canEdit && flow.enabled && !isGroup) {
      const copyBtn = button("Copy to other types…", "awSecondary", () => {
        copyOpen = !copyOpen;
        render();
      });
      copyBtn.setAttribute("aria-expanded", String(copyOpen));
      bar.appendChild(copyBtn);
    }
    body.appendChild(bar);
    if (copyOpen && flow.enabled) body.appendChild(copyPanel(key));
    if (!flow.enabled) {
      body.appendChild(
        el(
          "p",
          "awMuted",
          isGroup
            ? `Off: the ${label} group adds no approvals to the project types this workflow routes. Types it does not route keep the Unit Heads asset group settings.`
            : `${label} projects are not routed by this workflow; they use the old approval flow.`,
        ),
      );
      return box;
    }

    // Main workflow on the left, change orders on the right, each with levels then final approvers.
    const grid = el("div", "awSplit");
    const main = el("div", "awPane");
    main.appendChild(el("h4", "awPaneTitle", "Main workflow"));
    ladderEditor(main, flow, (l) => setFlow(key, { ...flow, levels: l.levels, finals: l.finals }), false);

    const co = el("div", "awPane");
    co.appendChild(el("h4", "awPaneTitle", "Change orders"));
    const coOn = el("label", "awToggle");
    const coCb = el("input");
    coCb.type = "checkbox";
    coCb.checked = flow.co.enabled;
    coCb.disabled = !meta.canEdit;
    coCb.addEventListener("change", () => setFlow(key, { ...flow, co: { ...flow.co, enabled: coCb.checked } }));
    coOn.append(coCb, document.createTextNode(` Use a change-order workflow for ${label}`));
    co.appendChild(coOn);
    if (!flow.co.enabled) {
      co.appendChild(
        el(
          "p",
          "awMuted",
          isGroup
            ? `Off: the ${label} group adds no approvals to change orders this workflow routes. Turn this on to set who approves them here.`
            : `Change orders on ${label} projects use the old approval flow. Turn this on to set who approves them here; it can be different people from the main workflow.`,
        ),
      );
    } else {
      ladderEditor(co, flow.co, (l) => setFlow(key, { ...flow, co: { ...flow.co, levels: l.levels, finals: l.finals } }), true);
    }
    grid.append(main, co);
    body.appendChild(grid);
    return box;
  }

  function stepsSection(): HTMLElement {
    const what = cfg.module === "invoices" ? "invoice" : "incident report";
    const { box, body } = section(
      "Steps",
      cfg.module === "invoices"
        ? "Every invoice goes through every step, in order. Used when an invoice setting is Follow workflows."
        : "Every incident report goes through every step, in order. People without permission for the incident type (such as workplace violence) are skipped.",
    );
    const list = el("ol", "awSteps");
    cfg.steps.forEach((step, i) => {
      const li = el("li", "awStep");
      li.appendChild(el("span", "awStepNo", String(i + 1)));
      li.appendChild(
        unitHeadPicker(step.unitHeadIds, (ids) => commit({ ...cfg, steps: cfg.steps.map((s, j) => (j === i ? { unitHeadIds: ids } : s)) })),
      );
      if (meta.canEdit) {
        const move = (to: number) => {
          const steps = [...cfg.steps];
          const [s] = steps.splice(i, 1);
          steps.splice(to, 0, s);
          commit({ ...cfg, steps });
        };
        const ctl = el("span", "awStepCtl");
        const up = button("↑", "awIcon", () => move(i - 1), "Move up");
        up.disabled = i === 0;
        const down = button("↓", "awIcon", () => move(i + 1), "Move down");
        down.disabled = i === cfg.steps.length - 1;
        ctl.append(up, down, button("Remove", "awLink awDanger", () => commit({ ...cfg, steps: cfg.steps.filter((_, j) => j !== i) })));
        li.appendChild(ctl);
      }
      list.appendChild(li);
    });
    if (!cfg.steps.length) body.appendChild(el("p", "awMuted", `No steps yet. Add the first unit head who reviews each ${what}.`));
    body.appendChild(list);
    if (meta.canEdit) {
      const row = el("div", "awRow");
      row.appendChild(button("+ Add step", "awSecondary", () => commit({ ...cfg, steps: [...cfg.steps, { unitHeadIds: [] }] })));
      body.appendChild(row);
    }
    return box;
  }

  function warningBox(title: string, items: string[]): HTMLElement {
    const box = el("div", "awBanner awWarn");
    box.appendChild(el("strong", "", title));
    const ul = el("ul");
    items.forEach((w) => ul.appendChild(el("li", "", w)));
    box.appendChild(ul);
    return box;
  }

  // ---- render -----------------------------------------------------------------------------------

  function render(): void {
    const keepScroll = window.scrollY;
    root.replaceChildren();
    if (!meta.canEdit) root.appendChild(el("div", "awBanner awInfo", "Only top-level admins can change approval workflows. You are viewing it read-only."));
    if (notice) root.appendChild(el("div", "awBanner awOk", notice));
    root.appendChild(moduleSection());
    root.appendChild(coverSection());
    root.appendChild(cfg.module === "projects" ? projectsSection() : stepsSection());
    const warn = warnings(cfg, groupsMeta());
    if (warn.length) root.appendChild(warningBox("Check before saving", warn));
    // Levels nobody could sign at some covered properties (no Full Access profile there).
    const gaps = meta.coverage ? coverageWarnings(cfg, meta.coverage, (id) => nameOf(meta.unitHeads, id), groupsMeta()) : [];
    if (gaps.length) root.appendChild(warningBox("Not everyone is covered", gaps));
    window.scrollTo(0, keepScroll);
  }

  function applyUrlAction(): void {
    const params = opts.params;
    const add = params.get("awAddUnitHead");
    const remove = params.get("awRemoveUnitHead");
    const dupFrom = params.get("awDuplicateFrom");
    if (!meta.canEdit) return;
    // Duplicate (from the workflows list): a new entry starts as a copy with no ownership entities.
    if (dupFrom && !(field.value || "").trim()) {
      const src = (meta.others || []).find((o) => o.id === dupFrom);
      if (src) {
        cfg = duplicateConfig(parseConfig(src.json));
        notice = `Copied from ${src.name}. Name this workflow, choose its ownership entities, then Save.`;
        write();
      }
      return;
    }
    const before = serializeConfig(cfg);
    if (add) {
      cfg = addUnitHead(cfg, add);
      const changed = serializeConfig(cfg) !== before;
      notice = changed
        ? `${nameOf(meta.unitHeads, add)} added as the top level. Set its range, then Save.`
        : `${nameOf(meta.unitHeads, add)} is already in this workflow.`;
      if (changed) write();
    } else if (remove) {
      cfg = removeUnitHead(cfg, remove);
      const changed = serializeConfig(cfg) !== before;
      notice = changed
        ? `${nameOf(meta.unitHeads, remove)} removed from this workflow. Save to keep it.`
        : `${nameOf(meta.unitHeads, remove)} is not in this workflow.`;
      if (changed) write();
    }
  }

  root.classList.add("awEd");
  cfg = parseConfig(field.value);
  applyUrlAction();
  render();
  return () => {
    root.replaceChildren();
  };
}

