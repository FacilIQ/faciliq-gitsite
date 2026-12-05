import { applyProjectFilters, type ProjectFilters } from "./projectFilters";
import type { Project, ProjectTabCounts } from "../types";

/**
 * Tab badges count every source. A Capex or R&M page only has that source's rows,
 * so recounting it would zero the other badges. `census` is the finished All list.
 */
export function projectsForTabCounts(input: {
  /** Rows for the tab on screen. All-source only when `coversEverySource` is true. */
  visible: Project[];
  /** Finished All-tab rows, kept after the user leaves All. */
  census: Project[] | null;
  coversEverySource: boolean;
}): Project[] | null {
  if (input.coversEverySource) return input.visible;
  return input.census;
}

export function countFilteredTabs(projects: Project[], filters: ProjectFilters): ProjectTabCounts {
  const counts: ProjectTabCounts = { all: 0, capex: 0, rm: 0 };
  for (const project of projects) {
    if (!applyProjectFilters([project], filters).length) continue;
    counts.all += 1;
    counts[project.source] += 1;
  }
  return counts;
}
