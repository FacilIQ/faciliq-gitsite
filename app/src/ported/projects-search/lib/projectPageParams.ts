import type { ProjectTabId } from "../types";

export const PROJECT_PAGE_SIZE = 50;
export const PROJECT_PAGE_LIMIT_MAX = 200;

export interface ProjectPageParams {
  offset: number;
  limit: number | null;
  source: ProjectTabId;
  /** Read each record's invoices so rows carry paid/pending flags. Off unless asked: the read adds a blank invoice entry to every record that has none. */
  invoices: boolean;
}

function parseNonNegativeInt(value: string | null | undefined, fallback: number): number {
  if (value == null || value === "") return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return parsed;
}

export function parseProjectPageParams(input: {
  offset?: string | null;
  limit?: string | null;
  source?: string | null;
  invoices?: string | null;
}): ProjectPageParams {
  const offset = parseNonNegativeInt(input.offset, 0);
  const rawLimit = input.limit;
  let limit: number | null = null;
  if (rawLimit != null && rawLimit !== "") {
    const parsed = Number.parseInt(rawLimit, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      limit = Math.min(parsed, PROJECT_PAGE_LIMIT_MAX);
    }
  }
  const source = input.source === "capex" || input.source === "rm" ? input.source : "all";
  const invoices = input.invoices === "1" || input.invoices === "true";
  return { offset, limit, source, invoices };
}

export function pageOffsetsForRange(start: number, end: number, pageSize = PROJECT_PAGE_SIZE): number[] {
  if (pageSize <= 0) return [0];
  const first = Math.floor(Math.max(0, start) / pageSize);
  const last = Math.floor(Math.max(0, end) / pageSize);
  const offsets: number[] = [];
  for (let page = first; page <= last; page++) {
    offsets.push(page * pageSize);
  }
  return offsets;
}

