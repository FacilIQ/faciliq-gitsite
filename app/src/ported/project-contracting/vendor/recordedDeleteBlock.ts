// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/recordedDeleteBlock.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
function recordedDeleteBlockReason(count) {
  const n = typeof count === "number" && Number.isFinite(count) ? Math.floor(count) : 0;
  if (n <= 0) return null;
  return `${n} invoice${n === 1 ? " is" : "s are"} tied to this, so it cannot be deleted. Cancel it instead.`;
}
function recordedDeleteBlocks(rfpIds, body) {
  const counts = body && typeof body === "object" ? body.counts : void 0;
  const out = {};
  if (!counts || typeof counts !== "object") return out;
  for (const id of rfpIds) {
    const reason = recordedDeleteBlockReason(counts[id]);
    if (reason) out[id] = reason;
  }
  return out;
}
export {
  recordedDeleteBlockReason,
  recordedDeleteBlocks
};
