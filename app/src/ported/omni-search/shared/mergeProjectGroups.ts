import type { SearchResultGroup } from "./contract";

/**
 * Join the Capex and R&M project groups into the one group a single request returned.
 * Each part holds at most `limit` rows and a total capped at `limit`, so `total` here
 * is capped the same way and `hasMore` says the list is longer than `limit`.
 */
export function mergeProjectGroups(parts: SearchResultGroup[], limit: number): SearchResultGroup {
  let total = 0;
  let hasMore = false;
  const results: SearchResultGroup["results"] = [];
  for (let i = 0; i < parts.length; i++) {
    total += parts[i].total;
    if (parts[i].hasMore) hasMore = true;
    for (let k = 0; k < parts[i].results.length && results.length < limit; k++) {
      results.push(parts[i].results[k]);
    }
  }
  if (total > limit) hasMore = true;
  return {
    type: "project",
    label: "Projects",
    total: Math.min(total, limit),
    hasMore,
    results,
  };
}
