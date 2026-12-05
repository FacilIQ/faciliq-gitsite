import type { Project, ProjectTabId } from "../types";
import { PROJECT_PAGE_SIZE } from "./projectPageParams";

/** What one tab has fetched so far, kept per tab so revisiting a tab costs nothing. */
export interface TabRows {
  slots: Array<Project | undefined>;
  hasMore: boolean;
  complete: boolean;
  loadedOffsets: Set<number>;
  /** Rows in the whole view, once the server has said. */
  total: number | null;
}

export function emptyTabRows(): TabRows {
  return { slots: [], hasMore: true, complete: false, loadedOffsets: new Set(), total: null };
}

/**
 * Capex and R&M are subsets of All, and every row carries its source, so a finished
 * All tab answers them without a request. The reverse does not hold: a Capex list
 * cannot rebuild All's interleaved order.
 */
export function deriveTabFromAll(all: TabRows | undefined, target: ProjectTabId): TabRows | null {
  if (!all?.complete || target === "all") return null;
  const slots = all.slots.filter((row): row is Project => row != null && row.source === target);
  return {
    slots,
    hasMore: false,
    complete: true,
    loadedOffsets: new Set(),
    total: slots.length,
  };
}

/** Counts above this are a server bug (empty MEF slots), not a list worth sizing to. */
const IMPLAUSIBLE_TOTAL = 20_000;

/**
 * How tall the virtual list should be while paging remotely.
 *
 * Tab counts take seconds to arrive. Sizing to the loaded rows until then leaves
 * the scrollbar claiming the list ends at row 50, so keep one page of runway
 * ahead of what is loaded and switch to the real total once it lands.
 */
export function remoteRowCount(
  loadedSlots: number,
  knownTotal: number | null,
  hasMore: boolean,
): number {
  if (knownTotal != null && knownTotal >= 0 && knownTotal < IMPLAUSIBLE_TOTAL) {
    return Math.max(knownTotal, loadedSlots);
  }
  return hasMore ? loadedSlots + PROJECT_PAGE_SIZE : loadedSlots;
}

export function mergeProjectPage(
  slots: Array<Project | undefined>,
  offset: number,
  projects: Project[],
): Array<Project | undefined> {
  const needed = offset + projects.length;
  const next = slots.slice();
  if (next.length < needed) next.length = needed;
  for (let index = 0; index < projects.length; index++) {
    next[offset + index] = projects[index];
  }
  return next;
}

export function loadedProjects(slots: Array<Project | undefined>): Project[] {
  return slots.filter((row): row is Project => row != null);
}

export function sparseProjectRows(
  slots: Array<Project | undefined>,
  rowCount: number,
): Array<Project | undefined> {
  const count = Math.max(0, rowCount);
  const rows = slots.slice(0, count);
  if (rows.length < count) rows.length = count;
  return rows;
}
