// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/contractor-list/scripts/contractorList.ts
// (sortByStatusRank and its rank table only).

type ContractorStatusLabel = "Approved" | "Not Approved" | "Pending" | "";

const STATUS_RANK: Record<ContractorStatusLabel, number> = {
  "Not Approved": 0,
  Pending: 1,
  Approved: 2,
  "": 3,
};

/**
 * Not Approved, Pending, Approved, then blank. Ties keep the incoming order.
 * `desc` reverses those three labels. A blank, or any other label, stays last.
 */
export function sortByStatusRank<T>(
  items: readonly T[],
  statusOf: (item: T) => string,
  direction: "asc" | "desc",
): T[] {
  const sign = direction === "desc" ? -1 : 1;
  const blank = STATUS_RANK[""];
  return items
    .map((item, index) => ({ item, index, rank: statusRank(statusOf(item)) }))
    .sort((a, b) => {
      const aBlank = a.rank === blank;
      const bBlank = b.rank === blank;
      if (aBlank !== bBlank) return aBlank ? 1 : -1;
      if (a.rank !== b.rank) return (a.rank - b.rank) * sign;
      return a.index - b.index;
    })
    .map((entry) => entry.item);
}

function statusRank(label: string): number {
  if (label === "Not Approved" || label === "Pending" || label === "Approved") {
    return STATUS_RANK[label];
  }
  return STATUS_RANK[""];
}
