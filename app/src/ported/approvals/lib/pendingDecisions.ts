// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/pendingDecisions.ts: only
// runFollowUp, which the approvals cards call after a decision. Unchanged.

/** approvals-rm-mr assigns a recurring project's upcoming occurrences right after an approve. */
export async function runFollowUp(followUp: any): Promise<string> {
  if (!followUp || !followUp.url) return "";
  try {
    const res = await fetch(followUp.url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(followUp.json || {}),
    });
    if (!res.ok) return `${followUp.label || "Follow-up"} did not run (${res.status}); the nightly sweep will catch it.`;
    return `${followUp.label || "Follow-up"} done.`;
  } catch (_e) {
    return `${followUp.label || "Follow-up"} did not run; the nightly sweep will catch it.`;
  }
}
