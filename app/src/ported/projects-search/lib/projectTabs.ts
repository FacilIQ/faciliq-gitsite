import type { ProjectTabId } from "../types";

export interface ProjectTab {
  id: ProjectTabId;
  pillLabel: string;
}

export const PROJECT_TABS: ProjectTab[] = [
  { id: "all", pillLabel: "All" },
  { id: "capex", pillLabel: "CapEx" },
  { id: "rm", pillLabel: "R&M" },
];
