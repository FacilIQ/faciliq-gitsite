// Vendored verbatim from the classic repo: apps/merge-reports/vanilla/shared/approvalWorkflows.ts
// (the same model the classic editor and the Maestro save check use). Re-vendor, do not edit.

// Approval workflows (docs/approval-workflows/README.md): the JSON stored in an Approval Workflows
// entry's hidden `awConfigJson` memo, and the pure edits the workflow editor makes to it.
// No platform calls here, so the editor (client bundle), the Unit Heads panel and, later, the
// approval routing read one shape. Unit tested in approvalWorkflows.unit.test.ts.
//
// Bands store only each level's bottom. A level's top is the next level's bottom, and the last
// level has no top ("and up"), so a gap between levels cannot be stored. Editing a top edits the
// next level's bottom. The top is display only: routing uses bottoms, as the old flow does.

export type WorkflowModule = "projects" | "invoices" | "incidents";
export type WorkflowScope = "entities" | "orgWide";

/** Project types, keyed like approval-sig-post-save/scripts/model.ts TYPE_CONFIG. */
export const PROJECT_TYPES: { key: string; label: string; domain: "capex" | "rm" }[] = [
  { key: "futureCapexProject", label: "Budgeted Capex", domain: "capex" },
  { key: "offBudgetRequest", label: "Off Budget Request", domain: "capex" },
  { key: "insurance", label: "Insurance", domain: "capex" },
  { key: "solar", label: "Solar", domain: "capex" },
  { key: "pca", label: "PCA", domain: "capex" },
  { key: "lenderReq", label: "Lender Requirements", domain: "capex" },
  { key: "revenueAdd", label: "Value Add", domain: "capex" },
  { key: "breakFix", label: "Break/Fix", domain: "rm" },
  { key: "preventMaint", label: "Preventive Maintenance", domain: "rm" },
];

export const MODULE_LABELS: Record<WorkflowModule, string> = {
  projects: "Capex and R&M projects",
  invoices: "Invoices",
  incidents: "Incident reports",
};

/**
 * How a step with several eligible people completes false / absent =
 * All must approve: every eligible person signs (today's behavior, and every existing step's
 * default). true = Any one can approve: the first approval completes the step and the others'
 * pending approvals are removed. A rejection by anyone rejects, either way.
 */
export interface StepApproval {
  anyOne?: boolean;
}

/** One level of the regular (org-flow) ladder. Every eligible person on every listed unit head signs, unless anyOne. */
export interface Level extends StepApproval {
  unitHeadIds: string[];
  /** Applies at or above this amount (project cost, or the change-order amount on the CO ladder). */
  bottom: number;
}

/** A final approver, signed after the regular levels, lowest sort order first (as today). */
export interface FinalApprover extends StepApproval {
  unitHeadIds: string[];
  sortOrder: number;
  /** Applies only to projects at or above this amount; null = every project. */
  minAmount: number | null;
}

/** Levels plus final approvers: the main workflow of a project type, or its change-order workflow. */
export interface Ladder {
  levels: Level[];
  finals: FinalApprover[];
}

/** Optional change-order workflow of a project type. Off = this workflow does not route that type's change orders. */
export interface ChangeOrderFlow extends Ladder {
  enabled: boolean;
}

export interface TypeFlow extends Ladder {
  enabled: boolean;
  co: ChangeOrderFlow;
}

/** Invoices and incident reports: ordered unit heads, no amounts. */
export interface Step {
  unitHeadIds: string[];
}

export interface WorkflowConfig {
  v: 1;
  module: WorkflowModule;
  scope: WorkflowScope;
  entityIds: string[];
  types: Record<string, TypeFlow>;
  /**
   * Asset-group workflows, keyed by Asset Groups entry id. Same shape as a
   * project type. The group's own "exclude normal flow" setting decides whether its ladder
   * replaces the project type's approvers or is added to them (see approvalRouting.ts).
   */
  groups: Record<string, TypeFlow>;
  steps: Step[];
}

/** An Asset Groups entry as the editor shows it. */
export interface AssetGroupInfo {
  id: string;
  name: string;
  active: boolean;
  /** true = replaces the project type's approvers; false = added to them. */
  excludeNormalFlow: boolean;
  appliesTo: "capex" | "rm" | "both";
}

// ---- reading ------------------------------------------------------------------------------------

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function ids(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const v of value) {
    const s = String(v ?? "").trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

export function emptyTypeFlow(): TypeFlow {
  return { enabled: false, levels: [], finals: [], co: { enabled: false, levels: [], finals: [] } };
}

export function emptyConfig(): WorkflowConfig {
  const types: Record<string, TypeFlow> = {};
  for (const t of PROJECT_TYPES) types[t.key] = emptyTypeFlow();
  return { v: 1, module: "projects", scope: "entities", entityIds: [], types, groups: {}, steps: [] };
}

function readLevels(raw: unknown): Level[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((l: any) => ({
    unitHeadIds: ids(l?.unitHeadIds),
    bottom: Math.max(0, num(l?.bottom) ?? 0),
    ...(l?.anyOne === true ? { anyOne: true } : {}),
  }));
}

function readFinals(raw: unknown): FinalApprover[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((f: any, i: number) => ({
    unitHeadIds: ids(f?.unitHeadIds),
    sortOrder: num(f?.sortOrder) ?? i + 1,
    minAmount: num(f?.minAmount),
    ...(f?.anyOne === true ? { anyOne: true } : {}),
  }));
}

function readTypeFlow(tf: any): TypeFlow | null {
  if (!tf || typeof tf !== "object") return null;
  const co = tf.co && typeof tf.co === "object" ? tf.co : {};
  return normalizeLevels({
    enabled: tf.enabled === true,
    levels: readLevels(tf.levels),
    finals: readFinals(tf.finals),
    co: { enabled: co.enabled === true, levels: readLevels(co.levels), finals: readFinals(co.finals) },
  });
}

/** Parses the memo. Anything unreadable becomes an empty workflow, never a throw. */
export function parseConfig(raw: string | null | undefined): WorkflowConfig {
  const cfg = emptyConfig();
  let doc: any;
  try {
    doc = raw ? JSON.parse(raw) : null;
  } catch (e) {
    return cfg;
  }
  if (!doc || typeof doc !== "object") return cfg;
  if (doc.module === "invoices" || doc.module === "incidents") cfg.module = doc.module;
  if (doc.scope === "orgWide") cfg.scope = "orgWide";
  cfg.entityIds = ids(doc.entityIds);
  const types = doc.types && typeof doc.types === "object" ? doc.types : {};
  for (const t of PROJECT_TYPES) {
    const tf = readTypeFlow(types[t.key]);
    if (tf) cfg.types[t.key] = tf;
  }
  const groups = doc.groups && typeof doc.groups === "object" && !Array.isArray(doc.groups) ? doc.groups : {};
  for (const [id, raw] of Object.entries(groups)) {
    const key = String(id).trim();
    const gf = readTypeFlow(raw);
    if (key && gf) cfg.groups[key] = gf;
  }
  cfg.steps = Array.isArray(doc.steps) ? doc.steps.map((s: any) => ({ unitHeadIds: ids(s?.unitHeadIds) })) : [];
  return cfg;
}

export function serializeConfig(cfg: WorkflowConfig): string {
  return JSON.stringify(cfg);
}

// ---- bands --------------------------------------------------------------------------------------

/** One cent: a level's top is the next level's start minus a cent, so ranges never overlap. */
export const CENT = 0.01;

/** Rounds to whole cents (amounts are money). */
export function cents(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Keeps levels in ascending start order, each at least a cent above the one before it, in cents.
 * The first level keeps its own start: above 0 means smaller jobs need no one here.
 */
export function normalizeLadder<T extends Ladder>(ladder: T): T {
  const levels = ladder.levels.map((l) => ({ ...l, bottom: cents(Math.max(0, l.bottom)), unitHeadIds: [...l.unitHeadIds] }));
  for (let i = 1; i < levels.length; i++) {
    const min = cents(levels[i - 1].bottom + CENT);
    if (levels[i].bottom < min) levels[i].bottom = min;
  }
  const finals = ladder.finals
    .map((f) => ({ ...f, unitHeadIds: [...f.unitHeadIds] }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return { ...ladder, levels, finals };
}

/** Normalizes a type's main and change-order ladders. */
export function normalizeLevels(flow: TypeFlow): TypeFlow {
  const co = flow.co || { enabled: false, levels: [], finals: [] };
  return { ...normalizeLadder(flow), co: normalizeLadder(co) };
}

/** The level's top: a cent below the next level's start, or null for the last level ("and up"). */
export function topOf(levels: Level[], index: number): number | null {
  return index + 1 < levels.length ? cents(levels[index + 1].bottom - CENT) : null;
}

/**
 * Moves one start amount and pushes its neighbours out of the way, so a level can always be
 * edited: each level after it stays at least a cent above the one before, each level before it
 * at least a cent below the one after (never under $0). Order never changes, no gaps, no overlap.
 */
function cascade(values: number[], index: number, value: number): number[] {
  const out = values.map(cents);
  out[index] = cents(Math.max(0, value));
  for (let i = index + 1; i < out.length; i++) {
    const min = cents(out[i - 1] + CENT);
    if (out[i] < min) out[i] = min;
  }
  for (let i = index - 1; i >= 0; i--) {
    const max = cents(out[i + 1] - CENT);
    if (out[i] > max) out[i] = Math.max(0, max);
  }
  return out;
}

/** Sets a level's top; the next level then starts a cent above it, pushing later levels up as needed. */
export function setTop<T extends Ladder>(flow: T, index: number, top: number): T {
  if (index < 0 || index + 1 >= flow.levels.length) return flow;
  return setBottom(flow, index + 1, cents(Math.max(top, flow.levels[index].bottom) + CENT));
}

/** Sets a level's start; later levels move up to it and earlier ones down to it when they would cross. */
export function setBottom<T extends Ladder>(flow: T, index: number, bottom: number): T {
  if (index < 0 || index >= flow.levels.length) return flow;
  const starts = cascade(flow.levels.map((l) => l.bottom), index, bottom);
  return { ...flow, levels: flow.levels.map((l, i) => ({ ...l, bottom: starts[i] })) };
}

/** The start a new top level gets: above the current top, so the level below keeps a real range. */
function nextStart(prev: number): number {
  return prev <= 0 ? 1000 : Math.max(prev * 2, prev + 1000);
}

/**
 * Adds a level on top. It starts above the current top level (twice its start, at least $1,000
 * more) so the old top keeps a real range; the user moves the line from there.
 */
export function addLevel<T extends Ladder>(flow: T, unitHeadIds: string[] = []): T {
  const last = flow.levels[flow.levels.length - 1];
  const bottom = last ? nextStart(last.bottom) : 0;
  return { ...flow, levels: [...flow.levels, { unitHeadIds: [...unitHeadIds], bottom }] };
}

/**
 * Removes a level. The level above takes over its range by taking the removed bottom. Removing
 * the top level makes the one below it "and up".
 */
export function removeLevel<T extends Ladder>(flow: T, index: number): T {
  if (index < 0 || index >= flow.levels.length) return flow;
  const removed = flow.levels[index];
  const levels = flow.levels.filter((_, i) => i !== index).map((l) => ({ ...l }));
  const above = levels[index];
  if (above) above.bottom = removed.bottom;
  return { ...flow, levels };
}

export function addFinal<T extends Ladder>(flow: T, unitHeadIds: string[] = []): T {
  const next = flow.finals.reduce((m, f) => Math.max(m, f.sortOrder), 0) + 1;
  return { ...flow, finals: [...flow.finals, { unitHeadIds: [...unitHeadIds], sortOrder: next, minAmount: null }] };
}

export function removeFinal<T extends Ladder>(flow: T, index: number): T {
  return { ...flow, finals: flow.finals.filter((_, i) => i !== index) };
}

// ---- copying between types ----------------------------------------------------------------------

function cloneFlow(flow: TypeFlow): TypeFlow {
  return normalizeLevels(JSON.parse(JSON.stringify(flow)) as TypeFlow);
}

/** Copies one type's main and change-order workflows over the listed types (replacing theirs). */
export function copyTypeFlow(cfg: WorkflowConfig, fromKey: string, toKeys: string[]): WorkflowConfig {
  const from = cfg.types[fromKey];
  if (!from) return cfg;
  const types = { ...cfg.types };
  for (const key of toKeys) {
    if (key === fromKey || !types[key]) continue;
    types[key] = { ...cloneFlow(from), enabled: true };
  }
  return { ...cfg, types };
}

// ---- unit heads ---------------------------------------------------------------------------------

/** Every unit head id the workflow uses, in any type, level, final approver or step. */
export function unitHeadIdsIn(cfg: WorkflowConfig): string[] {
  const out = new Set<string>();
  const add = (list: string[]) => list.forEach((id) => out.add(id));
  if (cfg.module === "projects") {
    for (const tf of [...PROJECT_TYPES.map((t) => cfg.types[t.key]), ...Object.values(cfg.groups)]) {
      if (!tf || !tf.enabled) continue;
      tf.levels.forEach((l) => add(l.unitHeadIds));
      tf.finals.forEach((f) => add(f.unitHeadIds));
      if (tf.co.enabled) {
        tf.co.levels.forEach((l) => add(l.unitHeadIds));
        tf.co.finals.forEach((f) => add(f.unitHeadIds));
      }
    }
  } else {
    cfg.steps.forEach((s) => add(s.unitHeadIds));
  }
  return [...out];
}

/**
 * Adds a unit head as a new top level / last step (the Unit Heads panel's "Add to workflow").
 * Projects: in every enabled type, or in Budgeted Capex when none is enabled yet.
 * No-op where it is already present.
 */
export function addUnitHead(cfg: WorkflowConfig, unitHeadId: string): WorkflowConfig {
  if (cfg.module !== "projects") {
    if (cfg.steps.some((s) => s.unitHeadIds.includes(unitHeadId))) return cfg;
    return { ...cfg, steps: [...cfg.steps, { unitHeadIds: [unitHeadId] }] };
  }
  const types = { ...cfg.types };
  let keys = PROJECT_TYPES.map((t) => t.key).filter((k) => types[k]?.enabled);
  if (!keys.length) keys = [PROJECT_TYPES[0].key];
  for (const key of keys) {
    const tf = types[key] || emptyTypeFlow();
    const present = tf.levels.some((l) => l.unitHeadIds.includes(unitHeadId)) || tf.finals.some((f) => f.unitHeadIds.includes(unitHeadId));
    types[key] = present ? tf : { ...addLevel(tf, [unitHeadId]), enabled: true };
  }
  return { ...cfg, types };
}

/** Removes a unit head everywhere; levels, finals or steps left with no unit head are dropped. */
export function removeUnitHead(cfg: WorkflowConfig, unitHeadId: string): WorkflowConfig {
  const types: Record<string, TypeFlow> = {};
  const strip = <T extends Ladder>(ladder: T): T => {
    let out: T = {
      ...ladder,
      levels: ladder.levels.map((l) => ({ ...l, unitHeadIds: l.unitHeadIds.filter((id) => id !== unitHeadId) })),
      finals: ladder.finals
        .map((f) => ({ ...f, unitHeadIds: f.unitHeadIds.filter((id) => id !== unitHeadId) }))
        .filter((f) => f.unitHeadIds.length),
    };
    for (let i = out.levels.length - 1; i >= 0; i--) {
      if (!out.levels[i].unitHeadIds.length) out = removeLevel(out, i);
    }
    return out;
  };
  for (const [key, tf] of Object.entries(cfg.types)) types[key] = { ...strip(tf), co: strip(tf.co) };
  const groups: Record<string, TypeFlow> = {};
  for (const [key, gf] of Object.entries(cfg.groups)) groups[key] = { ...strip(gf), co: strip(gf.co) };
  const steps = cfg.steps
    .map((s) => ({ unitHeadIds: s.unitHeadIds.filter((id) => id !== unitHeadId) }))
    .filter((s) => s.unitHeadIds.length);
  return { ...cfg, types, groups, steps };
}

// ---- routing (phase 2) --------------------------------------------------------------------------

/**
 * Project type key for a TYPE_CONFIG entry, by its Unit Heads approve field. The approval
 * resolver gets the type's config, not its key; every type has its own approve field.
 */
export const TYPE_KEY_BY_APPROVE_FID: Record<string, string> = {
  canApproveCapex: "futureCapexProject",
  offBudgetRequestApproval: "offBudgetRequest",
  insuranceApproval: "insurance",
  solarApproval: "solar",
  pcaApproval: "pca",
  lenderReqApproval: "lenderReq",
  revenueAddApproval: "revenueAdd",
  canApproveRM: "breakFix",
  preventMaintApproval: "preventMaint",
};

/** Shaped like approvalRouting.ts RoleSettings, so the resolver can use it as a role as-is. */
export interface WorkflowRoleSettings {
  approve: true;
  flowType: "orgFlow" | "finalApprover";
  threshold: number | null;
  coThreshold: number | null;
  sortOrder: number | null;
  finalMinAmount: number | null;
  /** The step's "Any one can approve" setting (StepApproval). */
  anyOne: boolean;
}

/** One workflow role: a unit head with the settings of the level or final approver it sits in. */
export interface WorkflowRole {
  workflowId: string;
  workflowName: string;
  unitHeadId: string;
  settings: WorkflowRoleSettings;
}

export interface StoredWorkflow {
  id: string;
  name: string;
  active: boolean;
  json: string;
}

/** Whether a workflow covers a property owned by these ownership entities (record ids). */
export function workflowCovers(cfg: WorkflowConfig, propertyEntityIds: string[]): boolean {
  if (cfg.scope === "orgWide") return true;
  return cfg.entityIds.some((id) => propertyEntityIds.includes(id));
}

/**
 * The ladder a workflow uses for a project type: main for projects, the CO workflow for change
 * orders. A ladder with no levels and no final approvers counts as not set up (null), so ticking
 * "Use this workflow" and saving, or removing a type's last unit head, falls back to the old flow
 * instead of auto-approving every item of that type (senior review, 2026-11-20).
 */
function flowLadder(flow: TypeFlow | undefined, isChangeOrder: boolean): Ladder | null {
  if (!flow || !flow.enabled) return null;
  const ladder = isChangeOrder ? (flow.co.enabled ? flow.co : null) : flow;
  return ladder && ladder.levels.length + ladder.finals.length > 0 ? ladder : null;
}

function ladderFor(cfg: WorkflowConfig, typeKey: string, isChangeOrder: boolean): Ladder | null {
  return flowLadder(cfg.types[typeKey], isChangeOrder);
}

/**
 * Active Capex/R&M workflows that cover the property, in the order they apply: ownership-entity
 * workflows first, then org-wide; by name within each.
 */
function coveringWorkflows(workflows: StoredWorkflow[], propertyEntityIds: string[]): { wf: StoredWorkflow; cfg: WorkflowConfig }[] {
  const candidates = workflows
    .filter((wf) => wf.active)
    .map((wf) => ({ wf, cfg: parseConfig(wf.json) }))
    .filter(({ cfg }) => cfg.module === "projects" && workflowCovers(cfg, propertyEntityIds))
    .sort((a, b) => a.wf.name.localeCompare(b.wf.name));
  return [...candidates.filter(({ cfg }) => cfg.scope === "entities"), ...candidates.filter(({ cfg }) => cfg.scope === "orgWide")];
}

/** Levels become org-flow roles, final approvers final-approver roles; one role per unit head. */
function ladderRoles(wf: StoredWorkflow, flow: Ladder, isChangeOrder: boolean): WorkflowRole[] {
  const roles: WorkflowRole[] = [];
  const push = (unitHeadId: string, settings: WorkflowRoleSettings) =>
    roles.push({ workflowId: wf.id, workflowName: wf.name, unitHeadId, settings });
  for (const level of flow.levels) {
    for (const uh of level.unitHeadIds) {
      push(uh, { approve: true, flowType: "orgFlow", threshold: level.bottom, coThreshold: isChangeOrder ? level.bottom : null, sortOrder: null, finalMinAmount: null, anyOne: level.anyOne === true });
    }
  }
  for (const fin of flow.finals) {
    for (const uh of fin.unitHeadIds) {
      push(uh, { approve: true, flowType: "finalApprover", threshold: null, coThreshold: null, sortOrder: fin.sortOrder, finalMinAmount: fin.minAmount, anyOne: fin.anyOne === true });
    }
  }
  return roles;
}

/**
 * The roles an asset group gets from the workflows covering this property, or null when no
 * covering workflow has that group turned on with a set-up ladder. Null means off where a workflow
 * routes the project type, and the Unit Heads asset-group settings where the Unit Heads flow does
 * (see groupsThatApply in approvalRouting.ts). Same precedence as project
 * types: entity workflow first, then org-wide. A change order uses the group's change-order
 * ladder; without one, null.
 */
export function workflowGroupRoles(
  workflows: StoredWorkflow[],
  groupId: string,
  propertyEntityIds: string[],
  isChangeOrder = false,
): WorkflowRole[] | null {
  for (const { wf, cfg } of coveringWorkflows(workflows, propertyEntityIds)) {
    const ladder = flowLadder(cfg.groups[groupId], isChangeOrder);
    if (ladder) return ladderRoles(wf, ladder, isChangeOrder);
  }
  return null;
}

/**
 * The one workflow that routes this project type at this property, or null (owner decision, 2026-11-20).
 * Approval workflows take precedence over the old flow: when one applies, it alone routes the
 * item; when none does, the old property / unit-head flow runs. A workflow applies when it is
 * active, Capex/R&M, covers the property and has this project type (and, for a change order, a
 * change-order workflow for it). A workflow on the property's ownership entity wins over the
 * org-wide one; within each, the first by name wins (the editor allows only one per entity).
 */
export function selectWorkflow(
  workflows: StoredWorkflow[],
  typeKey: string,
  propertyEntityIds: string[],
  isChangeOrder = false,
): { workflow: StoredWorkflow; ladder: Ladder } | null {
  for (const { wf, cfg } of coveringWorkflows(workflows, propertyEntityIds)) {
    const ladder = ladderFor(cfg, typeKey, isChangeOrder);
    if (ladder) return { workflow: wf, ladder };
  }
  return null;
}

/**
 * The roles of the workflow that routes this item (see selectWorkflow), or null when no workflow
 * applies and the old flow should run. An applying workflow with no roles at this amount returns
 * [] (no approvers). Levels become org-flow roles (start = threshold, and the change-order
 * threshold on the CO ladder); final approvers become final-approver roles (sort order, minimum).
 * Several unit heads on one level = one role each.
 */
export function workflowRoles(
  workflows: StoredWorkflow[],
  typeKey: string,
  propertyEntityIds: string[],
  isChangeOrder = false,
): WorkflowRole[] | null {
  const picked = selectWorkflow(workflows, typeKey, propertyEntityIds, isChangeOrder);
  if (!picked) return null;
  return ladderRoles(picked.workflow, picked.ladder, isChangeOrder);
}

// ---- one workflow per entity per kind (editor) ----------------------------------------------------

/** Another saved workflow, as the editor needs it to lock entities. */
export interface OtherWorkflow {
  id: string;
  name: string;
  json: string;
}

/**
 * Entities another workflow of this kind (Capex/R&M, invoices, incident reports) already covers,
 * with that workflow's name, and the org-wide workflow of this kind if another one is org-wide.
 * An entity gets one workflow per kind (owner decision, 2026-11-20).
 */
export function workflowLocks(others: OtherWorkflow[], module: WorkflowModule, selfId: string): { entities: Map<string, string>; orgWide: string | null } {
  const entities = new Map<string, string>();
  let orgWide: string | null = null;
  for (const o of [...others].sort((a, b) => a.name.localeCompare(b.name))) {
    if (o.id === selfId) continue;
    const cfg = parseConfig(o.json);
    if (cfg.module !== module) continue;
    const name = o.name || "another workflow";
    if (cfg.scope === "orgWide") {
      if (!orgWide) orgWide = name;
      continue;
    }
    for (const id of cfg.entityIds) if (!entities.has(id)) entities.set(id, name);
  }
  return { entities, orgWide };
}

/** A copy for "Duplicate": every setting kept, no ownership entities (and not org-wide). */
export function duplicateConfig(cfg: WorkflowConfig): WorkflowConfig {
  const copy = parseConfig(serializeConfig(cfg));
  return { ...copy, scope: "entities", entityIds: [] };
}

// ---- coverage (editor warning) ------------------------------------------------------------------

/** A property as the editor sees it: Property Information entry id, its unit, owning entities. */
export interface CoverageProperty {
  id: string;
  name: string;
  unitId: string;
  /** Ownership entity ids (entry and record ids, as routing matches them). */
  entityIds: string[];
}

/**
 * A User Profile on a unit head that already passes the parts of the approver gate that do not
 * depend on the property: not archived, connected to a user. `capex` / `rm` = Full Access.
 * A property-linked profile lists its properties; a unit-linked one names its unit.
 */
export interface CoverageProfile {
  capex: boolean;
  rm: boolean;
  propertyIds: string[] | null;
  unitId: string | null;
}

export interface CoverageData {
  properties: CoverageProperty[];
  /** unit id -> parent unit id (null at the top). */
  unitParents: Record<string, string | null>;
  profilesByUnitHead: Record<string, CoverageProfile[]>;
}

/** The properties a workflow covers: every property, or those owned by its entities. */
export function coveredProperties(cfg: WorkflowConfig, data: CoverageData): CoverageProperty[] {
  if (cfg.scope === "orgWide") return data.properties;
  return data.properties.filter((p) => p.entityIds.some((id) => cfg.entityIds.includes(id)));
}

function unitWithin(unitId: string, ancestorId: string, parents: Record<string, string | null>): boolean {
  let cur: string | null | undefined = unitId;
  for (let guard = 0; cur && guard < 100; guard++) {
    if (cur === ancestorId) return true;
    cur = parents[cur];
  }
  return false;
}

/** Same location rule as approverResolution.ts eligibilityCheck. */
export function profileCovers(profile: CoverageProfile, property: CoverageProperty, parents: Record<string, string | null>): boolean {
  if (profile.propertyIds) return profile.propertyIds.includes(property.id);
  return !!profile.unitId && unitWithin(property.unitId, profile.unitId, parents);
}

function listNames(names: string[]): string {
  const shown = names.slice(0, 3).join(", ");
  return names.length > 3 ? `${shown} and ${names.length - 3} more` : shown;
}

/**
 * One warning per level / final approver / step whose unit heads leave some covered properties
 * with nobody who could sign there (no Full Access profile for the domain that covers the
 * property). Routing skips such a role at those properties. Invoices and incident reports are
 * checked against their own Full Access rule later; for now only Capex/R&M levels are checked.
 */
export function coverageWarnings(cfg: WorkflowConfig, data: CoverageData, unitHeadName: (id: string) => string, groups: AssetGroupInfo[] = []): string[] {
  if (cfg.module !== "projects") return [];
  const props = coveredProperties(cfg, data);
  if (!props.length) return [];
  const out: string[] = [];
  const check = (label: string, unitHeadIds: string[], domain: "capex" | "rm") => {
    if (!unitHeadIds.length) return;
    const profiles = unitHeadIds.flatMap((id) => data.profilesByUnitHead[id] || []).filter((p) => p[domain]);
    const missing = props.filter((prop) => !profiles.some((p) => profileCovers(p, prop, data.unitParents)));
    if (!missing.length) return;
    const who = unitHeadIds.map(unitHeadName).join(" + ");
    const access = domain === "capex" ? "CapEx" : "R&M";
    out.push(
      missing.length === props.length
        ? `${label} (${who}): nobody with ${access} Full Access covers any of this workflow's ${props.length} properties, so it is skipped everywhere.`
        : `${label} (${who}): nobody with ${access} Full Access covers ${missing.length} of ${props.length} properties (${listNames(missing.map((m) => m.name))}). It is skipped there.`,
    );
  };
  const checkFlow = (label: string, tf: TypeFlow | undefined, domains: ("capex" | "rm")[]) => {
    if (!tf?.enabled) return;
    for (const domain of domains) {
      const suffix = domains.length > 1 ? (domain === "capex" ? " (CapEx)" : " (R&M)") : "";
      tf.levels.forEach((l, i) => check(`${label} level ${i + 1}${suffix}`, l.unitHeadIds, domain));
      tf.finals.forEach((f, i) => check(`${label} final approver ${i + 1}${suffix}`, f.unitHeadIds, domain));
      if (tf.co.enabled) {
        tf.co.levels.forEach((l, i) => check(`${label} change orders level ${i + 1}${suffix}`, l.unitHeadIds, domain));
        tf.co.finals.forEach((f, i) => check(`${label} change orders final approver ${i + 1}${suffix}`, f.unitHeadIds, domain));
      }
    }
  };
  for (const t of PROJECT_TYPES) checkFlow(t.label, cfg.types[t.key], [t.domain]);
  for (const g of groups) {
    checkFlow(`Asset group ${g.name}`, cfg.groups[g.id], g.appliesTo === "both" ? ["capex", "rm"] : [g.appliesTo]);
  }
  return out;
}

/** Asset groups this workflow has turned on, in the order the editor lists them. */
export function enabledGroups(cfg: WorkflowConfig, groups: AssetGroupInfo[]): AssetGroupInfo[] {
  return groups.filter((g) => cfg.groups[g.id]?.enabled);
}

// ---- summary + checks ---------------------------------------------------------------------------

/** One line for lists: "Capex and R&M projects · 3 types · 9 entities". */
export function summarize(cfg: WorkflowConfig): string {
  const parts: string[] = [MODULE_LABELS[cfg.module]];
  if (cfg.module === "projects") {
    const n = PROJECT_TYPES.filter((t) => cfg.types[t.key]?.enabled).length;
    parts.push(`${n} project type${n === 1 ? "" : "s"}`);
    const g = Object.values(cfg.groups).filter((gf) => gf.enabled).length;
    if (g) parts.push(`${g} asset group${g === 1 ? "" : "s"}`);
  } else {
    parts.push(`${cfg.steps.length} step${cfg.steps.length === 1 ? "" : "s"}`);
  }
  parts.push(cfg.scope === "orgWide" ? "whole organization" : `${cfg.entityIds.length} ownership entit${cfg.entityIds.length === 1 ? "y" : "ies"}`);
  return parts.join(" · ");
}

/** Problems that make a workflow do nothing or do something surprising. Shown, never blocking. */
export function warnings(cfg: WorkflowConfig, groups: AssetGroupInfo[] = []): string[] {
  const out: string[] = [];
  if (cfg.scope === "entities" && !cfg.entityIds.length) out.push("No ownership entities selected, so this workflow applies to nothing.");
  if (cfg.module === "projects") {
    const enabled = PROJECT_TYPES.filter((t) => cfg.types[t.key]?.enabled);
    const onGroups = enabledGroups(cfg, groups);
    if (!enabled.length && !onGroups.length) out.push("No project types turned on.");
    // oldFlow null = an asset group: an empty ladder is off there (adds no approvals).
    const checkFlow = (label: string, tf: TypeFlow, oldFlow: string | null) => {
      if (!tf.levels.length && !tf.finals.length) out.push(`${label}: no levels or final approvers, so it ${oldFlow ? `uses ${oldFlow}` : "adds no approvals"}.`);
      tf.levels.forEach((l, i) => {
        if (!l.unitHeadIds.length) out.push(`${label}: level ${i + 1} has no unit head.`);
      });
      tf.finals.forEach((f, i) => {
        if (!f.unitHeadIds.length) out.push(`${label}: final approver ${i + 1} has no unit head.`);
      });
      if (tf.co.enabled) {
        if (!tf.co.levels.length && !tf.co.finals.length) out.push(`${label}: the change-order workflow has no levels or final approvers, so ${oldFlow ? `change orders use ${oldFlow}` : "it adds no approvals to change orders"}.`);
        tf.co.levels.forEach((l, i) => {
          if (!l.unitHeadIds.length) out.push(`${label}: change-order level ${i + 1} has no unit head.`);
        });
        tf.co.finals.forEach((f, i) => {
          if (!f.unitHeadIds.length) out.push(`${label}: change-order final approver ${i + 1} has no unit head.`);
        });
      }
    };
    for (const t of enabled) checkFlow(t.label, cfg.types[t.key], "the old approval flow");
    for (const g of onGroups) {
      const label = `Asset group ${g.name}`;
      if (!g.active) out.push(`${label} is inactive in Asset Groups, so this has no effect until it is turned back on there.`);
      checkFlow(label, cfg.groups[g.id], null);
    }
  } else {
    if (!cfg.steps.length) out.push("No steps.");
    cfg.steps.forEach((s, i) => {
      if (!s.unitHeadIds.length) out.push(`Step ${i + 1} has no unit head.`);
    });
  }
  return out;
}
