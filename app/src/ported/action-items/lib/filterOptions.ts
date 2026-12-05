// Every dropdown's choices live here, so a later requirements part changes only this file.
import type { ColumnKey, DateBasis, Filters, GroupBy, RangeKey, StatusFilter } from "../types";

export const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "completed", label: "Completed" },
];

export const DATE_BASIS_OPTIONS: Array<{ value: DateBasis; label: string }> = [
  { value: "created", label: "Date created" },
  { value: "completed", label: "Date completed" },
];

export const RANGE_OPTIONS: Array<{ value: RangeKey; label: string }> = [
  { value: "last7", label: "Last 7 days" },
  { value: "last30", label: "Last 30 days" },
  { value: "thisMonth", label: "This month" },
  { value: "prevMonth", label: "Previous month" },
  { value: "prevQuarter", label: "Previous quarter" },
  { value: "custom", label: "Custom date range" },
];

export const CATEGORY_OPTIONS = ["CapEx", "R & M", "Incident Report", "Site Evaluation"];

export const AGING_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 24, label: "24 hours" },
  { value: 48, label: "48 hours" },
  { value: 72, label: "72 hours" },
  { value: 120, label: "5 days" },
  { value: 168, label: "7 days" },
];

export const GROUP_BY_OPTIONS: Array<{ value: GroupBy; label: string }> = [
  { value: "none", label: "None" },
  { value: "employee", label: "Employee" },
  { value: "property", label: "Property" },
  { value: "category", label: "Category" },
];

export const COLUMNS: Array<{ key: ColumnKey; label: string }> = [
  { key: "ticket", label: "Ticket #" },
  { key: "property", label: "Property" },
  { key: "createdBy", label: "Created by" },
  { key: "assignedTo", label: "Assigned to" },
  { key: "title", label: "Title" },
  { key: "description", label: "Description" },
  { key: "asset", label: "Asset" },
  { key: "category", label: "Category" },
  { key: "notes", label: "Internal Notes" },
  { key: "created", label: "Created date" },
  { key: "status", label: "Status" },
  { key: "completed", label: "Completed date" },
  { key: "completedBy", label: "Completed by" },
  { key: "time", label: "Time open / to resolve" },
];

/** Columns hidden when the report opens, and what the Columns menu's Reset returns to. Category shows by default. */
export const DEFAULT_HIDDEN_COLUMNS: ColumnKey[] = ["completedBy"];

export const DEFAULT_FILTERS: Filters = {
  status: "all",
  dateBasis: "created",
  range: "all",
  customFrom: "",
  customTo: "",
  assignedTo: [],
  createdBy: [],
  property: [],
  category: [],
  agingOn: false,
  agingHours: 72,
  search: "",
};

/** The report opens with no filters; Clear all returns here. */
export const CLEARED_FILTERS: Filters = DEFAULT_FILTERS;

export const DEFAULT_GROUP_BY: GroupBy = "none";
