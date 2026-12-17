export interface UnitRef {
  id: string;
  name: string;
}

export interface UnitTreeNode {
  id: string;
  name: string;
  children: UnitTreeNode[];
}

export interface Property {
  id: string;
  photoThumbnailUrl: string | null;
  photoFullUrl: string | null;
  name: string | null;
  propertyNumber: string | null;
  category: string | null;
  categoryExport: string | null;
  address: string | null;
  city: string | null;
  propertyContact: string | null;
  state: string | null;
  postalCode: string | null;
  yearBuilt: string | null;
  buildingSqft: string | null;
  numUnits: string | null;
  ownershipEntity: string | null;
  /** Ownership text field (what the server filters on). Absent in mock data: falls back to ownershipEntity. */
  ownershipEntityKey?: string | null;
  /** Property Information acquisition date, MM/dd/y. */
  acquisitionDate: string | null;
  /** Property Types name; "" when blank or the org has no field. Absent in older payloads. */
  propertyType?: string;
  /** Names on the property header Management card (unit heads + contacts). */
  managementNames: string[];
  unitPath: UnitRef[];
  levels: Record<string, string | null>;
  viewUrl: string | null;
}

export type PropertyTableRow = Property & Record<string, string | null | string[] | UnitRef[]>;

export interface ApPayload {
  properties: Property[];
  levelLabels: string[];
  unitTree: UnitTreeNode[];
  error: string | null;
  /** When true, the client should fetch full data asynchronously. */
  deferred?: boolean;
}

export type PropertyTabId = "current" | "acquisition" | "disposition" | "deadDeal";

export type PropertyTabCounts = Record<PropertyTabId, number>;

export interface TabCountsPayload {
  tabCounts: PropertyTabCounts;
  error: string | null;
}
