# Form manifests

`tools/gen-manifest.mjs` reads Relate form schema over GraphQL and writes one JSON manifest per form to
`app/src/manifest/forms/<name>.json`, plus a typed `app/src/manifest/index.ts` (`manifests`, `FormName`,
`getManifest`, and the `FormManifest` / `ManifestField` types). The SPA renders forms from these, without
per-form code.

It is read-only. It sends GraphQL queries and nothing else (no mutations, no form posts). It reads no record
values and no default values.

```bash
BLUESTEP_TOKEN=... node tools/gen-manifest.mjs [tenant] [--only projects,claims]
# tenant defaults to configfaciliq.bluestep.net
# FACILIQ_APPS_DIR (default C:/faciliq-relate-apps) locates scripts/lib/relate-session.mjs
```

Each run writes `tools/.gen-manifest-last-run.json`, a run report with field counts, stray fields and any
GraphQL errors. It exits 1 if any form fails. `index.ts` lists every manifest on disk, so an `--only` run
keeps the others.

Generated from Config on 2026-12-04: 34 of 34 forms, with no GraphQL errors.

## Sources

| Manifest | GraphQL source |
| --- | --- |
| `formId` | `relateForm(id).form.topId`. A `1000019_` report id is resolved first through `remoteObject(id) { ... on RelateQuery { primaryForm { topId } } }`. |
| `reportId` | The report id the generator was given (only when it was a `1000019_` report). |
| `label` | `form.displayName`, with HTML removed. |
| `singleEntry` | `form.singleEntry`. |
| `summaryFields` | `form.summaryColumns[].field`, then `form.summaryFields`, then the first 6 visible data fields. `summarySource` records which one was used. Columns that BsJs cannot read (no formulaId, usually a merge report) or that are not in the layout are dropped; the run report lists them as `summaryDropped`. Dropped on Config: the Projects and R&M "Asset", the Change Orders "Status", the Global Documents and Global Notes "Linked item" (all merge reports), the User Profiles "Location and title", and a Financial Summaries column outside the layout. |
| `sections` | `form.formLayout` in order (see below). |
| `unplacedFields` | Entries in `form.allFields` that the layout does not place. On every form these are Creation DateTime (`1000103___<n>`) and Modified DateTime (`1000104___<n>`). |

Each report is checked against the form it should resolve to (`FORMS` in the generator). Numeric
`1000019___N` ids are Config's, and on another tenant the same id can point at a different form. A mismatch
fails that form.

`propertyInvoices` (`1000019___210800`) resolves to **`1000001__FID_contractorInvoices`** ("Invoices"). No
`propertyInvoices` form exists.

## Field properties

| Property | Derivation |
| --- | --- |
| `key` | `field.wrapper.formulaId`, which is the BsJs `fields.<key>` name. When there is no formulaId, `key` falls back to the field `topId` (for example `1000101___3360689`) and `noFormulaId: true` is set. BsJs cannot reach those fields as `fields.<key>`. That covers most merge reports, plus a few data fields: Projects "Phased project", several Incident Report, Witnesses and Individuals Involved address fields, and generated "… Relationship" fields. The run output lists them. Keys are unique per form; a duplicate formulaId would get a `__<topId>` suffix (none occurred). |
| `label` | `field.label`, then `rawLabel`, then `name`. Tags are removed, entities decoded and whitespace collapsed. |
| `type` | Taken from `__typename`, refined by the format type (see the table below). `columnFieldDataType` alone is too coarse, because money, integer and float are all `NUMBER`. |
| `rawType` | `<columnFieldDataType>/<__typename without "Relate">`, for example `NUMBER/NumberMoneyField`. |
| `required` | `... on RelateFieldHasRequired { required }`. This is the form's Required checkbox. Fields that do not implement the interface (merge report, header, spacer, static content) are `false`. |
| `columnSpan` | `field.columnSpan`. It is null on almost every field. |
| `depth`, `parent` | `formLayout[].depth` and `parentFieldId`. `parent` is the key of the grouping field that contains this one. |
| `grouping` | Set on grouping fields: `groupingOption` (`ADHOC`, `NORMAL`, `SPLIT`, `BOOLEAN`, `HEADER`, `MERGE_REPORT`), or `BOOLEAN` / `MERGE_REPORT` when only `grouping: true` is exposed. |
| `showWhen` | `{ field, equals[] }`, explained under Groups. |
| `control` | Set when `fieldControlType` is not `NORMAL`. For `CUSTOM` it also carries `view` (`fieldControlView`: `READONLY` or `HIDDEN`), `field` (the key of `fieldControlField`) and `value` (`fieldControlValue`). |
| `hidden` | `true` when `fieldControlType` is `HIDDEN_DEFAULT`, or for a system field. |
| `system` | `true` for a field in the generator's `SYSTEM_FIELDS`: machine data for scripts that no field control hides (Property Information `connectedUsersMemoField`, a plain memo holding the connected users as JSON). Always `hidden` too. |
| `readOnly` | `true` when `fieldControlType` is `READONLY_DEFAULT`. |
| `options` | `wrapper.listOptions.listItems`, ordered by `sortOrder` (selects only). |
| `optionListId` | `wrapper.listOptions.topId`. |
| `mergeReport` | `detailedReport { topId displayName }` of a merge report field. The SPA shows a placeholder. |
| `suffix` | `RelateNumberFieldInterface.suffix`. No form currently sets one. |

| `type` | Source |
| --- | --- |
| `money` | `RelateNumberMoneyField` |
| `percent` | A number field whose suffix is `%`. No form has one today. |
| `number` | Other number fields |
| `date`, `datetime`, `time` | `RelateDateField`, `RelateDateTimeField`, `RelateTimeField`, or `dateFormatType` |
| `memo` | Memo fields |
| `json` | `RelateJsonField` / Serializable, or a memo whose `memoFormatType` is `JSON` or `JSONB` |
| `boolean` | `columnFieldDataType` `BOOLEAN`, checked before the select rule. This includes `RelateRadioButtonField` (Yes/No radios). |
| `select` / `multiselect` | Single-select or multi-select fields |
| `relationship` | Relationship or foreign key fields |
| `document` / `photo` | `DocumentLink*`. It is `photo` when the field is `RelateDocumentLinkThumbnailField` or `documentFormatType` is `THUMBNAIL`. |
| `signature` | `Signature*` |
| `mergeReport` | `RelateMergeReportField` |
| `grouper` | A `formLayout` item of kind `GROUPER` (a group closer, explained below) |
| `other` | Spacer, static content |

### Not used

`layoutData`, `customLock` and `hiddenFromSupers` are emitted only when set. Across the 34 forms on Config:

| Property | Fields with a value |
| --- | --- |
| `layoutData` | 0 |
| `customLock` | 0 |
| `hiddenFromSupers` | 1 |
| `columnSpan` | 1 |


`userUpdateable` is `false` on all 184 Projects fields for the token session, so it says nothing about the
schema and is not used for `readOnly`. `hiddenFromSupers` and `customLock` are not emitted.

## Option values

GraphQL `RelateListItem.id` is `1000013___<n>`. BsJs `Id.toString()` is documented as "the standard System
ID. That is ClassID___ShortID", so `String(option.id())` returns the same string. The edit page's
`<select>` / checkbox `value`s use this format too. **The manifest's `option.value` is `id`.**

Mismatch to watch for: `topId` is not always the same. Options with an FID alt id return it as `topId`, for
example `1000013__FID_obrOli` for Off Budget Request, whose `id` is `1000013___1178064`. The manifest keeps
it as `altId`. Do not compare BsJs `option.topId()` with `value`. `exportValue` is the list item's `value`
(BsJs `option.exportValue()`), for example `proposed`.

Confidence that `String(option.id())` equals `value`: high (B.d.ts plus edit-page HTML), but not verified
at runtime from a BsJs script.

Other option properties: `group` is the first `groups[].displayName` (native optgroups). `status` is
`optionStatus` when it is not `NORMAL`. `inactive: true` marks `offeredForNewSelection: false`. Inactive
options are kept so that existing values still render.

## Sections

The layout is `form.formLayout` order, which is the edit page's order (not alphabetical).

A new section starts at every `RelateHeaderField`, at any depth. The section label is the header's label.
Fields before the first header go in a leading section with `label: ""`, which is omitted when empty.
Headers also occur inside groups, for example Projects "Invoice & Warranty" at depth 1 under Status. That
section carries `depth`, `parent` and `showWhen`, which is derived in the same way as a field's. Its fields keep
their own `parent` / `showWhen`.

When the layout returns to a shallower depth after a nested header (the group closed), the generator starts
a new section with the enclosing section's label and `continued: true`. On Config there are 5, for example
Projects "Work Status" resumes after "Invoice & Warranty".

## Groups and conditional visibility

A grouping field opens a group. The items that follow, at `depth + 1` and with `parentFieldId` = its topId,
belong to the group. `GROUPER` items close it, and they are emitted as `type: "grouper"` with `parent`,
`optionName`, `optionId` and `lastGrouper`, so the SPA can rebuild the structure.

- **ADHOC select** (for example Projects `typeOfProject`, `status`): a child shows only for the options
  linked to it. `showWhen.equals` = `adHocGrouping[child].value[].id`. A child with no links shows for no
  option (`equals: []`). There are 31 such fields on Config, plus the Projects "Invoice & Warranty" header
  section. Check one in the browser before hiding them.
- **BOOLEAN** (for example `reallocation`): there are two closers, `end true` then `end false`. Fields
  before `end true` get `showWhen.equals: [true]`. Fields between the two closers get `[false]`.
- **Select NORMAL (or select BOOLEAN) groups**: there is one closer per option, and each names its option
  (`grouper.option.id`). The fields since the previous closer get that option's `id`. For example, Unit
  Heads `futureCapexProjectFlowType`: `capexThreshold` gets Org Flow and `futureCapexProjectSortOrder` gets
  Final Approver. User Profiles `userConnectionType` has closers but no fields between them.
- **MERGE_REPORT / HEADER groups**: there is no `showWhen`. **Unverified:** how the platform shows the
  children of a merge-report grouping field (the merge report itself may wrap them or decide).

`showWhen` applies only to the immediate parent. A grandchild is visible only when every ancestor group is,
so the SPA must walk the `parent` chain.

## Field controls

| `control.type` | Meaning |
| --- | --- |
| `HIDDEN_DEFAULT` | Hidden by default (`hidden: true`). |
| `READONLY_DEFAULT` | Read-only by default (`readOnly: true`). |
| `SMART_HIDE` | "Calculated" in the form editor. The platform docs (`fieldControlType`) say the generic layout shows it view-only when it has a value and hides it when empty. Recorded raw; the SPA applies it per entry (`isSmartHide` in `app/src/lib/manifest.ts`): shown read-only when the stored value is not empty, else left out, so a new entry never shows one. 70 fields on Config: 53 on Assets (the system-specific fields), the rest on Projects, R&M, RFPs and Contracts, Incident Report, Action Items and Approval Signatures (for example Final cost, Converted to, Incident report). |
| `READONLY_WHEN_COMPLETED` | Recorded raw, not applied. |
| `CUSTOM` | When `control.field` has `control.value`, apply `control.view` (`READONLY` or `HIDDEN`). |

`fieldControlView` reads `READONLY` even on `NORMAL` fields, so it is emitted only for `CUSTOM`.

Observed `CUSTOM` values:

| Value | Count |
| --- | --- |
| `signed` | 105 |
| `unsigned` | 7 |
| `true` | 22 |
| `false` | 1 |
| an option id (`1000013___N`) | 2 |

The controlling field is usually a signature or a checkbox.

**Unverified:** whether `CUSTOM` applies `view` when the condition holds or when it does not, and how the
`*_DEFAULT` types interact with permissions or scripts that show fields. Check one field in the browser
before relying on it. For example, Projects `rfpRecipent` is `CUSTOM` / `READONLY` when `status` =
`1000013___1093264`.

## Ids

A field or option with an FID alt id reports it as `topId` (`1000101__FID_capexInvoiceCreate`), while `id` is
numeric. `formLayout.parentFieldId`, `fieldControlField` and `adHocGrouping` keys were observed to use
`topId`. The generator maps both `id` and `topId` to the field key, so either form resolves.

## Validation

Each run checks that every option-shaped `showWhen` / `control.value` is an option `value` of the
referenced field. An FID alt id is mapped to its numeric id, and misses are listed in the run report as
`optionMisses`. Config had none.

A run is also checked for: 34 of 34 manifests, no duplicate or empty keys, every option value matching
`1000013___d+`, `tsc --noEmit -p tsconfig.app.json` passing, and no tokens or cookies in the output.

## Unknowns

- Required, hidden and read-only come from Config only. The AGENTS.md rule is that these differ by tenant;
  re-run the generator with the tenant argument for another org.
- Ad hoc links cannot be deleted on the platform, so stale links remain in `showWhen.equals`. They are
  harmless.
- Post-save and client scripts (for example the archive bypass of required fields) are not visible in the
  schema.
- Merge report content is not described, only its id and label.
