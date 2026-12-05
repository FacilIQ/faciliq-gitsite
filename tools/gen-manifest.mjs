#!/usr/bin/env node
// Generate JSON form manifests for the GitSite SPA from a Relate tenant's GraphQL schema.
// READ-ONLY: GraphQL queries only. No mutations, no form posts, no record data.
//
// Usage:
//   BLUESTEP_TOKEN=... node tools/gen-manifest.mjs [tenant] [--only name1,name2]
//   tenant defaults to configfaciliq.bluestep.net
//   FACILIQ_APPS_DIR (default C:/faciliq-relate-apps) locates scripts/lib/relate-session.mjs
//
// Writes app/src/manifest/forms/<name>.json and app/src/manifest/index.ts.
// See docs/manifest-notes.md for how every manifest property is derived.

import { mkdirSync, writeFileSync, readdirSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outDir = join(root, "app", "src", "manifest");
const formsDir = join(outDir, "forms");

const args = process.argv.slice(2);
const onlyIdx = args.indexOf("--only");
const only = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(",")) : null;
const tenant = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--only") || "configfaciliq.bluestep.net";

const token = process.env.BLUESTEP_TOKEN;
if (!token) {
  console.error("BLUESTEP_TOKEN is not set");
  process.exit(2);
}
const appsDir = process.env.FACILIQ_APPS_DIR || "C:/faciliq-relate-apps";
const { establishSession } = await import(pathToFileURL(join(appsDir, "scripts", "lib", "relate-session.mjs")).href);

// name -> source id. 1000001__ ids are forms; 1000019__ ids are multi-entry reports (RelateQuery)
// resolved through primaryForm. expectForm guards against numeric report ids that point at a
// different form on another tenant (numeric ___ ids are Config's).
const FORMS = [
  ["propertyInformation", "1000001__FID_propertyInformation"],
  ["externalAgreements", "1000019___215720", "1000001__FID_externalAgreements"],
  ["assets", "1000019__FID_assetsAll", "1000001__FID_assets"],
  ["buildings", "1000019__FID_buildingsAll", "1000001__FID_buildings"],
  ["projects", "1000019___208499", "1000001__FID_projects"],
  ["propertyInvoices", "1000019___210800", "1000001__FID_contractorInvoices"],
  ["contractorChangeOrders", "1000019___211620", "1000001__FID_contractorChangeOrders"],
  ["maintenanceReq", "1000019___209400", "1000001__FID_maintenanceReq"],
  ["approvalSignatureForm", "1000019___210140", "1000001__FID_approvalSignatureForm"],
  ["globalDocuments", "1000019___208559", "1000001__FID_globalDocuments"],
  ["globalNotes", "1000019___208539", "1000001__FID_globalNotes"],
  ["globalPhotos", "1000019___209300", "1000001__FID_globalPhotos"],
  ["claims", "1000019__FID_claimsAll", "1000001__FID_claims"],
  ["claimNotes", "1000019__FID_claimNotesAll", "1000001__FID_claimNotes"],
  ["claimHistory", "1000019__FID_claimHistoryAll", "1000001__FID_claimHistory"],
  ["claimDocumentation", "1000019__FID_claimDocumentationAll", "1000001__FID_claimDocumentation"],
  ["claimPayments", "1000019__FID_claimPaymentsAll", "1000001__FID_claimPayments"],
  ["incidentReport", "1000019___209920", "1000001__FID_incidentReport"],
  ["individualsInvolved", "1000019___211000", "1000001__FID_individualsInvolved"],
  ["witnesses", "1000019___211040", "1000001__FID_witnesses"],
  ["actionItemsForm", "1000019___214560", "1000001__FID_actionItemsForm"],
  ["deposits", "1000019__FID_depositsTicketList", "1000001__FID_deposits"],
  ["financialSummaries", "1000019__FID_financialSummariesTicketList", "1000001__FID_financialSummaries"],
  ["ticketNumberHistory", "1000019__FID_ticketNumberHistoryAll", "1000001__FID_ticketNumberHistory"],
  ["changeHistory", "1000019___215760", "1000001__FID_changeHistory"],
  ["siteAuditForm", "1000019___210280", "1000001__FID_siteAuditForm"],
  ["vendorContractorInfo", "1000001__FID_vendorContractorInfo"],
  ["contractorContacts", "1000019___210540", "1000001__FID_contractorContacts"],
  ["rfpsAndContracts", "1000019___210440", "1000001__FID_rfpsAndContracts"],
  ["contractorInternalNotes", "1000019__FID_contractorInternalNotesAll", "1000001__FID_contractorInternalNotes"],
  ["vendorCorrespondence", "1000019__FID_vendorCorrespondenceAll", "1000001__FID_vendorCorrespondence"],
  ["personalInfo", "1000001__FID_personalInfo"],
  ["userProfiles", "1000019___209840", "1000001__FID_userProfiles"],
  ["unitHeadsNew", "1000019___209021", "1000001__FID_unitHeadsNew"],
];

// System fields: plain data fields that hold machine data for scripts. No field control hides
// them, so the schema alone would show them on every screen. Emitted as `hidden` + `system`.
const SYSTEM_FIELDS = {
  // JSON of the property's connected users, written by scripts for reports.
  propertyInformation: ["connectedUsersMemoField"],
};

const session = await establishSession({ tenant, token });

/** POST one GraphQL query; returns { data, errors } without throwing on partial errors. */
async function gql(query) {
  const headers = { "Content-Type": "application/json", "B6P-CSRF-TOKEN": session.csrf };
  if (session.cookies) headers.Cookie = session.cookies;
  const res = await fetch(`${session.base}/gql`, { method: "POST", headers, body: JSON.stringify({ query }) });
  const body = await res.json();
  return { data: body.data, errors: body.errors || [] };
}

// Field selection. Never ask for defaultValue/defaultOption (could carry data) or record values.
const FIELD = `
  __typename id topId name label rawLabel columnFieldDataType columnSpan layoutData customLock hiddenFromSupers
  fieldControlType fieldControlValue fieldControlView fieldControlField { topId id }
  wrapper { formulaId listOptions { topId listItems { id topId value displayName sortOrder optionStatus offeredForNewSelection groups { displayName } } } }
  ... on RelateFieldHasRequired { required }
  ... on RelateHasGrouping { grouping }
  ... on RelateSingleSelectFieldInterface { groupingOption adHocGrouping { key { topId id } value { id } } }
  ... on RelateMultiSelectFieldInterface { groupingOption adHocGrouping { key { topId id } value { id } } }
  ... on RelateNumberFieldInterface { suffix }
  ... on RelateMemoFieldInterface { memoFormatType }
  ... on RelateAbstractDateFieldInterface { dateFormatType }
  ... on RelateDocumentLinkFieldInterface { documentFormatType }
  ... on RelateMergeReportField { detailedReport { topId displayName } }
`;

function formQuery(formId) {
  return `{ relateForm(id: ${JSON.stringify(formId)}, fieldCount: 1000) { form {
    topId displayName singleEntry
    summaryColumns { field { topId } }
    summaryFields { topId }
    allFields { ${FIELD} }
    formLayout { kind depth itemId parentFieldId optionIndex
      grouper { topId displayName ... on RelateFieldGrouper { optionName lastGrouper option { id } field { field { topId } } } }
      field { ${FIELD} } }
  } } }`;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function cleanLabel(s) {
  if (s == null) return "";
  return String(s)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
      if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function normType(f) {
  const t = f.__typename || "";
  const dt = f.columnFieldDataType;
  if (t === "RelateMergeReportField" || dt === "MERGE_REPORT") return "mergeReport";
  if (/Signature/.test(t) || dt === "SIGNATURE") return "signature";
  if (dt === "BOOLEAN") return "boolean";
  if (/MultiSelect/.test(t) || dt === "MULTI_OPTION_LIST") return "multiselect";
  if (/SingleSelect|RadioButton|RelateSelectField|SelectedListText/.test(t) || dt === "SINGLE_OPTION_LIST") return "select";
  if (t === "RelateRelationshipField" || t === "RelateForeignKeyField" || dt === "RELATIONSHIP" || dt === "FOREIGN_KEY") return "relationship";
  if (/DocumentLink/.test(t) || dt === "DOCUMENT_LINK") {
    return t === "RelateDocumentLinkThumbnailField" || f.documentFormatType === "THUMBNAIL" ? "photo" : "document";
  }
  if (t === "RelateJsonField" || t === "RelateSerializableField" || dt === "SERIALIZABLE") return "json";
  if (dt === "MEMO" || /Memo/.test(t)) {
    if (f.memoFormatType === "JSON" || f.memoFormatType === "JSONB") return "json";
    return "memo";
  }
  if (dt === "NUMBER" || /Number/.test(t)) {
    if (t === "RelateNumberMoneyField") return "money";
    if (String(f.suffix || "").trim() === "%") return "percent";
    return "number";
  }
  if (dt === "BOOLEAN" || /Boolean|Checkbox/.test(t)) return "boolean";
  if (t === "RelateDateTimeField" || f.dateFormatType === "DATE_TIME") return "datetime";
  if (t === "RelateTimeField" || f.dateFormatType === "TIME") return "time";
  if (dt === "DATE" || dt === "CREATE_DATE" || dt === "MODIFIED_DATE" || /Date/.test(t)) return "date";
  if (dt === "TEXT" || dt === "FULL_NAME" || dt === "PASSWORD") return "text";
  return "other";
}

function buildManifest(name, sourceId, reportId, form) {
  const layout = form.formLayout || [];
  const byTopId = new Map();
  for (const it of layout) if (it.field?.topId) {
    byTopId.set(it.field.topId, it.field);
    if (it.field.id) byTopId.set(it.field.id, it.field);
  }

  // Keys: BsJs formula id (`fields.<key>`); fall back to topId when the field has none.
  const keyOf = new Map();
  const used = new Set();
  const dupes = [];
  for (const it of layout) {
    const f = it.field;
    if (!f || keyOf.has(f.topId)) continue;
    let key = f.wrapper?.formulaId || f.topId;
    if (used.has(key)) {
      dupes.push(key);
      key = `${key}__${f.topId}`;
    }
    used.add(key);
    keyOf.set(f.topId, key);
    if (f.id && f.id !== f.topId) keyOf.set(f.id, key);
  }

  // Ad hoc maps: grouping field topId -> (child topId -> [option topIds]).
  const adhoc = new Map();
  for (const f of byTopId.values()) {
    if (f.groupingOption === "ADHOC" && Array.isArray(f.adHocGrouping)) {
      const m = new Map();
      for (const e of f.adHocGrouping) {
        const ids = (e.value || []).map((o) => o.id);
        m.set(e.key?.topId, ids);
        if (e.key?.id) m.set(e.key.id, ids);
      }
      adhoc.set(f.topId, m);
      if (f.id) adhoc.set(f.id, m);
    }
  }

  const sections = [{ label: "", fields: [] }];
  const allOut = [];
  const pending = new Map(); // parentFieldId -> fields waiting for an option closer
  let current = sections[0];

  for (const it of layout) {
    if (it.kind === "GROUPER") {
      const g = it.grouper || {};
      const parentId = it.parentFieldId || g.field?.field?.topId;
      const optionName = g.optionName ?? null;
      const optionId = g.option?.id ?? null;
      // A closer that names an option (boolean true/false, NORMAL/SPLIT select groups) applies that
      // option to the fields since the previous closer of the same parent.
      if (optionName != null || optionId != null) {
        const parent = byTopId.get(parentId);
        const isBool = parent && normType(parent) === "boolean";
        const when = isBool ? optionName === "true" : optionId || optionName;
        for (const f of pending.get(parentId) || []) {
          if (!f.showWhen) f.showWhen = { field: keyOf.get(parentId) || parentId, equals: [] };
          f.showWhen.equals.push(when);
        }
      }
      pending.set(parentId, []);
      current.fields.push({
        key: `grouper:${g.topId || it.itemId}`,
        label: cleanLabel(g.displayName),
        type: "grouper",
        rawType: "GROUPER",
        required: false,
        columnSpan: null,
        depth: it.depth,
        parent: keyOf.get(parentId) || parentId || null,
        ...(optionName != null ? { optionName } : {}),
        ...(optionId ? { optionId } : {}),
        lastGrouper: !!g.lastGrouper,
      });
      continue;
    }
    const f = it.field;
    if (!f) continue;
    const parentKey = it.parentFieldId ? keyOf.get(it.parentFieldId) || it.parentFieldId : null;

    // A nested header's section ends when its group closes: later shallower fields go to a
    // continuation of the enclosing section (same label, no showWhen).
    if ((current.depth || 0) > it.depth) {
      const outer = [...sections].reverse().find((x) => (x.depth || 0) <= it.depth) || sections[0];
      current = { label: outer.label, continued: true, depth: outer.depth || 0, ...(outer.showWhen ? { showWhen: outer.showWhen } : {}), ...(outer.parent ? { parent: outer.parent } : {}), fields: [] };
      sections.push(current);
    }
    if (f.__typename === "RelateHeaderField" || f.columnFieldDataType === "HEADER") {
      current = { label: cleanLabel(f.label || f.name), headerKey: keyOf.get(f.topId), depth: it.depth, ...(parentKey ? { parent: parentKey } : {}), fields: [] };
      if (it.parentFieldId && adhoc.has(it.parentFieldId)) {
        current.showWhen = { field: parentKey, equals: adhoc.get(it.parentFieldId).get(f.topId) || adhoc.get(it.parentFieldId).get(f.id) || [] };
      } else if (it.parentFieldId) {
        if (!pending.has(it.parentFieldId)) pending.set(it.parentFieldId, []);
        pending.get(it.parentFieldId).push(current);
      }
      sections.push(current);
      continue;
    }

    const type = normType(f);
    const out = {
      key: keyOf.get(f.topId),
      label: cleanLabel(f.label || f.rawLabel || f.name),
      type,
      rawType: `${f.columnFieldDataType || "?"}/${(f.__typename || "").replace(/^Relate/, "")}`,
      required: !!f.required,
      columnSpan: f.columnSpan ?? null,
      depth: it.depth,
    };
    if (!f.wrapper?.formulaId) out.noFormulaId = true;
    if (f.layoutData) out.layoutData = f.layoutData;
    if (f.customLock) out.customLock = f.customLock;
    if (f.hiddenFromSupers) out.hiddenFromSupers = true;
    if (parentKey) out.parent = parentKey;
    if (it.kind === "GROUPING_FIELD" || f.grouping) out.grouping = f.groupingOption || (type === "boolean" ? "BOOLEAN" : type === "mergeReport" ? "MERGE_REPORT" : true);
    const ctl = f.fieldControlType;
    if (ctl && ctl !== "NORMAL") {
      out.control = { type: ctl };
      if (ctl === "CUSTOM") {
        out.control.view = f.fieldControlView;
        out.control.field = f.fieldControlField?.topId ? keyOf.get(f.fieldControlField.topId) || f.fieldControlField.topId : null;
        out.control.value = f.fieldControlValue ?? null;
      }
      if (ctl === "HIDDEN_DEFAULT") out.hidden = true;
      if (ctl === "READONLY_DEFAULT") out.readOnly = true;
    }
    if (SYSTEM_FIELDS[name]?.includes(out.key)) {
      out.hidden = true;
      out.system = true;
    }
    if (type === "mergeReport" && f.detailedReport) out.mergeReport = { id: f.detailedReport.topId, label: cleanLabel(f.detailedReport.displayName) };
    if (type === "percent" || (f.suffix && type === "number")) out.suffix = f.suffix;
    const items = f.wrapper?.listOptions?.listItems;
    if (Array.isArray(items) && (type === "select" || type === "multiselect")) {
      out.optionListId = f.wrapper.listOptions.topId;
      out.options = items
        .slice()
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((o) => {
          const opt = { value: o.id, label: cleanLabel(o.displayName) };
          if (o.topId && o.topId !== o.id) opt.altId = o.topId;
          if (o.value) opt.exportValue = o.value;
          const grp = o.groups?.[0]?.displayName;
          if (grp) opt.group = cleanLabel(grp);
          if (o.optionStatus && o.optionStatus !== "NORMAL") opt.status = o.optionStatus;
          if (o.offeredForNewSelection === false) opt.inactive = true;
          return opt;
        });
    }
    // Ad hoc children: visible only for the linked options of the grouping select.
    if (it.parentFieldId && adhoc.has(it.parentFieldId)) {
      out.showWhen = { field: parentKey, equals: adhoc.get(it.parentFieldId).get(f.topId) || adhoc.get(it.parentFieldId).get(f.id) || [] };
    }
    if (it.parentFieldId) {
      if (!pending.has(it.parentFieldId)) pending.set(it.parentFieldId, []);
      if (!adhoc.has(it.parentFieldId)) pending.get(it.parentFieldId).push(out);
    }
    current.fields.push(out);
    allOut.push(out);
  }

  // Strays: fields the form has but the layout does not place.
  const placed = new Set(byTopId.keys());
  const strayFields = (form.allFields || []).filter((f) => !placed.has(f.topId));
  const strays = strayFields.map((f) => f.topId);
  // System columns (Creation/Modified DateTime) live in allFields but not in the edit layout.
  const unplacedFields = strayFields.map((f) => ({
    key: f.wrapper?.formulaId || f.topId,
    label: cleanLabel(f.label || f.name),
    type: normType(f),
    rawType: `${f.columnFieldDataType || "?"}/${(f.__typename || "").replace(/^Relate/, "")}`,
    ...(f.wrapper?.formulaId ? {} : { noFormulaId: true }),
  }));

  const realSections = sections.filter((s, i) => i > 0 || s.fields.length > 0);

  const summaryIds = (form.summaryColumns?.length ? form.summaryColumns.map((c) => c.field?.topId) : (form.summaryFields || []).map((f) => f.topId)).filter(Boolean);
  const readable = new Set(allOut.filter((f) => !f.noFormulaId).map((f) => f.key));
  const summaryDropped = [];
  let summaryFields = [];
  for (const id of summaryIds) {
    const k = keyOf.get(id);
    if (k && readable.has(k)) summaryFields.push(k);
    else summaryDropped.push(k ? `${k} (no formulaId: ${allOut.find((f) => f.key === k)?.label})` : `${id} (not in layout)`);
  }
  let summarySource = form.summaryColumns?.length ? "summaryColumns" : form.summaryFields?.length ? "summaryFields" : "fallback";
  if (!summaryFields.length) {
    summarySource = "fallback";
    summaryFields = allOut
      .filter((f) => !f.noFormulaId && !f.hidden && !["mergeReport", "grouper", "other", "json", "signature"].includes(f.type))
      .slice(0, 6)
      .map((f) => f.key);
  }

  const manifest = {
    name,
    formId: form.topId,
    ...(reportId ? { reportId } : {}),
    label: cleanLabel(form.displayName),
    singleEntry: !!form.singleEntry,
    summaryFields,
    summarySource,
    sections: realSections,
    unplacedFields,
  };
  // Cross-check: every option-shaped condition value must be one of the referenced field's options.
  const byKey = new Map(allOut.map((f) => [f.key, f]));
  const optionMisses = [];
  const fixOpt = (fieldKey, v, where) => {
    if (typeof v !== "string") return v;
    const ref = byKey.get(fieldKey);
    if (!ref?.options) {
      if (/^1000013_/.test(v)) optionMisses.push(`${where}: ${fieldKey} has no options for ${v}`);
      return v;
    }
    if (ref.options.some((o) => o.value === v)) return v;
    const alt = ref.options.find((o) => o.altId === v);
    if (alt) return alt.value;
    if (/^1000013_/.test(v) || ref.options.length) optionMisses.push(`${where}: ${v} not an option of ${fieldKey}`);
    return v;
  };
  for (const x of [...allOut, ...realSections]) {
    if (x.showWhen) x.showWhen.equals = x.showWhen.equals.map((v) => fixOpt(x.showWhen.field, v, `showWhen ${x.key || x.label}`));
    if (x.control?.value != null && x.control.field) x.control.value = fixOpt(x.control.field, x.control.value, `control ${x.key}`);
  }
  const stats = {
    layoutData: allOut.filter((f) => f.layoutData).length,
    customLock: allOut.filter((f) => f.customLock).length,
    hiddenFromSupers: allOut.filter((f) => f.hiddenFromSupers).length,
    columnSpan: allOut.filter((f) => f.columnSpan != null).length,
    summaryDropped,
    optionMisses,
    fields: allOut.length,
    sections: realSections.length,
    select: allOut.filter((f) => f.options).length,
    noKey: allOut.filter((f) => f.noFormulaId).length,
    strays: strays.length,
    dupes,
  };
  return { manifest, stats, strays };
}

mkdirSync(formsDir, { recursive: true });
const results = [];
const failures = [];
for (const [name, sourceId, expectForm] of FORMS) {
  if (only && !only.has(name)) continue;
  try {
    let formId = sourceId;
    let reportId;
    if (sourceId.startsWith("1000019_")) {
      reportId = sourceId;
      const r = await gql(`{ remoteObject(id: ${JSON.stringify(sourceId)}) { __typename ... on RelateQuery { primaryForm { topId } } } }`);
      formId = r.data?.remoteObject?.primaryForm?.topId;
      if (!formId) throw new Error(`report did not resolve to a form (${r.data?.remoteObject?.__typename || "null"}) ${r.errors.map((e) => e.message).join("; ")}`);
      if (expectForm && formId !== expectForm) throw new Error(`report resolves to ${formId}, expected ${expectForm} (numeric report ids differ per tenant)`);
    }
    const r = await gql(formQuery(formId));
    const form = r.data?.relateForm?.form;
    if (!form) throw new Error(`relateForm empty: ${r.errors.map((e) => e.message).join("; ")}`);
    const errs = r.errors.map((e) => `${(e.path || []).filter((p) => typeof p === "string").join(".")}: ${e.message}`);
    const { manifest, stats, strays } = buildManifest(name, sourceId, reportId, form);
    writeFileSync(join(formsDir, `${name}.json`), JSON.stringify(manifest, null, 2) + "\n");
    results.push({ name, formId, stats, strays, errors: [...new Set(errs)] });
    if (stats.optionMisses.length) console.log("  option misses:", stats.optionMisses);
    if (stats.summaryDropped.length) console.log("  summary dropped:", stats.summaryDropped.join(", "));
    console.log(`ok   ${name.padEnd(26)} ${formId.padEnd(42)} fields=${stats.fields} sections=${stats.sections} selects=${stats.select} noKey=${stats.noKey} strays=${stats.strays}${errs.length ? ` gqlErrors=${errs.length}` : ""}${stats.dupes.length ? ` dupes=${stats.dupes}` : ""}`);
  } catch (e) {
    failures.push({ name, sourceId, error: e.message });
    console.log(`FAIL ${name}: ${e.message}`);
  }
}

// index.ts: every manifest on disk (so a partial --only run keeps the others).
const names = readdirSync(formsDir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
const ident = (n) => n.replace(/[^A-Za-z0-9_$]/g, "_");
const index = `// GENERATED by tools/gen-manifest.mjs from ${tenant}. Do not edit by hand; re-run the generator.
// Schema only: no record values. See docs/manifest-notes.md.

export type FieldType =
  | "text" | "memo" | "number" | "money" | "percent" | "date" | "datetime" | "time" | "boolean"
  | "select" | "multiselect" | "relationship" | "document" | "photo" | "signature" | "json"
  | "mergeReport" | "grouper" | "other";

export interface FieldOption {
  /** Option topId, e.g. "1000013___1039624" = String(option.id()) in BsJs. */
  value: string;
  label: string;
  /** Option FID alt id (topId) when the option has one, e.g. "1000013__FID_obrOli". */
  altId?: string;
  /** Option export value (BsJs option.exportValue()). */
  exportValue?: string;
  group?: string;
  status?: string;
  inactive?: boolean;
}

export interface FieldControl {
  type: "HIDDEN_DEFAULT" | "READONLY_DEFAULT" | "SMART_HIDE" | "READONLY_WHEN_COMPLETED" | "CUSTOM" | string;
  view?: "READONLY" | "HIDDEN" | string | null;
  field?: string | null;
  value?: string | null;
}

export interface ManifestField {
  key: string;
  label: string;
  type: FieldType;
  rawType: string;
  required: boolean;
  columnSpan: number | null;
  depth?: number;
  noFormulaId?: boolean;
  layoutData?: string;
  customLock?: string;
  hiddenFromSupers?: boolean;
  parent?: string | null;
  grouping?: string | boolean;
  showWhen?: { field: string | null; equals: (string | boolean)[] };
  control?: FieldControl;
  hidden?: boolean;
  /** Machine data for scripts (SYSTEM_FIELDS in the generator); always hidden. */
  system?: boolean;
  readOnly?: boolean;
  options?: FieldOption[];
  optionListId?: string;
  mergeReport?: { id: string; label: string };
  suffix?: string;
  optionName?: string;
  optionId?: string;
  lastGrouper?: boolean;
}

export interface ManifestSection {
  label: string;
  /** Continuation of an enclosing section after a nested header's group closed. */
  continued?: boolean;
  showWhen?: { field: string | null; equals: (string | boolean)[] };
  headerKey?: string;
  depth?: number;
  parent?: string;
  fields: ManifestField[];
}

export interface FormManifest {
  name: string;
  formId: string;
  reportId?: string;
  label: string;
  singleEntry: boolean;
  summaryFields: string[];
  summarySource: string;
  sections: ManifestSection[];
  /** Fields in allFields that the edit layout does not place (system Creation/Modified DateTime). */
  unplacedFields: { key: string; label: string; type: FieldType; rawType: string; noFormulaId?: boolean }[];
}

${names.map((n) => `import ${ident(n)} from "./forms/${n}.json";`).join("\n")}

export const manifests = {
${names.map((n) => `  ${JSON.stringify(n)}: ${ident(n)} as unknown as FormManifest,`).join("\n")}
} satisfies Record<string, FormManifest>;

export type FormName = keyof typeof manifests;

export function getManifest(name: FormName): FormManifest {
  return manifests[name];
}
`;
writeFileSync(join(outDir, "index.ts"), index);

const reportPath = join(here, ".gen-manifest-last-run.json");
writeFileSync(reportPath, JSON.stringify({ tenant, ranAt: new Date().toISOString(), results: results.map(({ name, formId, stats, strays, errors }) => ({ name, formId, ...stats, strayTopIds: strays, gqlErrors: errors })), failures }, null, 2) + "\n");
console.log(`\n${results.length} ok, ${failures.length} failed. index.ts lists ${names.length} manifests. Run report: ${reportPath}`);
process.exit(failures.length ? 1 : 0);
