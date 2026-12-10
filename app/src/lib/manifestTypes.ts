// Form manifest types. The manifests themselves come from the Maestro (`manifests` action), one set per
// org, generated from that org's form schema: schema only, no record values. See lib/manifest.ts.

export type FieldType =
  | "text" | "memo" | "number" | "money" | "percent" | "date" | "datetime" | "time" | "boolean"
  | "select" | "multiselect" | "relationship" | "document" | "photo" | "signature" | "json"
  | "mergeReport" | "grouper" | "other";

export interface FieldOption {
  /** Option topId = String(option.id()) in BsJs (numeric, differs by org). */
  value: string;
  label: string;
  /** Option FID alt id (topId) when the option has one. */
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
  /** The field's Relate topId (matches the classic edit page's row). */
  topId?: string;
  /** Classic presentation (generator 12-09). */
  help?: string;
  popupHint?: boolean;
  longLabel?: boolean;
  placeholder?: string;
  checkboxLabel?: string;
  boolFormat?: string;
  /** Radio Yes / No option labels and order (classic prints these). */
  trueLabel?: string;
  falseLabel?: string;
  trueFirst?: boolean;
  selectFormat?: string;
  textFormat?: string;
  dateFormat?: string;
  staticContent?: string;
  styleClass?: string;
  size?: number;
}

export interface ManifestSection {
  label: string;
  /** Continuation of an enclosing section after a nested header's group closed. */
  continued?: boolean;
  showWhen?: { field: string | null; equals: (string | boolean)[] };
  headerKey?: string;
  /** The header's field control: HIDDEN_DEFAULT (hidden) or CUSTOM. */
  hidden?: boolean;
  control?: ManifestField["control"];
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
