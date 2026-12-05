import type { ProjectTabCounts, ProjectTabId } from "../types";

export interface TabCountDisplay {
  text: string;
  pending: boolean;
}

export function tabCountDisplay(options: {
  tabId: ProjectTabId;
  activeTab: ProjectTabId;
  exact: ProjectTabCounts | null;
  loadedCount: number;
  hasMore: boolean;
}): TabCountDisplay {
  if (options.exact) {
    return { text: options.exact[options.tabId].toLocaleString(), pending: false };
  }

  const canInferFloor = options.tabId === "all" || options.tabId === options.activeTab;
  if (!canInferFloor) return { text: "", pending: true };

  if (options.loadedCount <= 0) return { text: "", pending: true };
  const floor = options.loadedCount.toLocaleString();
  return {
    text: options.hasMore ? `${floor}+` : floor,
    pending: false,
  };
}
