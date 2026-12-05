export const PROPERTY_TABS = [
  { id: "current", label: "Active Properties", pillLabel: "Active" },
  { id: "acquisition", label: "Acquisition Properties", pillLabel: "Acquisition" },
  { id: "disposition", label: "Disposition Properties", pillLabel: "Disposition" },
  { id: "deadDeal", label: "Dead Deal Properties", pillLabel: "Dead Deal" },
] as const;

export type PropertyTabId = (typeof PROPERTY_TABS)[number]["id"];
