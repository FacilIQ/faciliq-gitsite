// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/statusBadge.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
const STATUS_COLORS = {
  proposed: { bg: "#F1F5F9", border: "#CBD5E1", text: "#64748B" },
  submitted: { bg: "#DBEAFE", border: "#BFDBFE", text: "#1D4ED8" },
  approved: { bg: "#1D4ED8", border: "#1D4ED8", text: "#FFFFFF" },
  engagement: { bg: "#F3E8FF", border: "#E9D5FF", text: "#7E22CE" },
  engaged: { bg: "#7E22CE", border: "#7E22CE", text: "#FFFFFF" },
  verification: { bg: "#DCFCE7", border: "#BBF7D0", text: "#15803D" },
  workComplete: { bg: "#15803D", border: "#15803D", text: "#FFFFFF" },
  invoice: { bg: "#AAC0E2", border: "#628AC9", text: "#1B2F4E" },
  paid: { bg: "#1B2F4E", border: "#1B2F4E", text: "#FFFFFF" },
  rejected: { bg: "#FEE2E2", border: "#FECACA", text: "#DC2626" },
  cancelled: { bg: "#FFEDD5", border: "#FED7AA", text: "#EA580C" },
  converted: { bg: "#FEF9C3", border: "#FEF08A", text: "#CA8A04" }
};
function statusKey(value) {
  return (value || "").toLowerCase().replace(/[^a-z]/g, "");
}
function keyed(entries) {
  const out = {};
  for (const [keys, tone, label] of entries) for (const key of keys) {
    const k = statusKey(key);
    if (out[k] && out[k].label !== label) throw new Error(`status key collision: ${key}`);
    out[k] = { tone, label };
  }
  return out;
}
const PROJECT = keyed([
  [["proposed", "Proposed not submitted", "Proposed \u2013 not submitted"], "proposed", "Proposed \u2013 not submitted"],
  [["scheduled"], "proposed", "Scheduled"],
  [["submitted", "Submitted for approval"], "submitted", "Submitted for approval"],
  [["approved", "Approved not awarded"], "approved", "Approved"],
  [["outToBid", "RFP requested", "RFP sent"], "engagement", "RFP sent"],
  [["contractSent"], "engagement", "Contract sent"],
  [["assignmentSent"], "engagement", "Assignment sent"],
  [["bidAwarded", "Contracted"], "engaged", "Contracted"],
  [["assigned"], "engaged", "Assigned"],
  [["jobDone", "Job Done, awaiting verification", "Completed, awaiting verification", "Completed, pending verification"], "verification", "Completed, pending verification"],
  [["complete", "Completed", "Work complete \u2013 awaiting invoice", "Completed, pending invoice"], "workComplete", "Completed, pending invoice"],
  [["invoiced", "Invoice submitted", "Completed, invoiced"], "invoice", "Completed, invoiced"],
  [["paid", "Paid \u2013 closed out", "Completed, closed"], "paid", "Completed, closed"],
  [["rejected"], "rejected", "Rejected"],
  [["cancelled", "canceled"], "cancelled", "Cancelled"],
  [["converted"], "converted", "Converted"]
]);
const CONTRACTOR = keyed([
  [["rfpRequested", "Submit bid", "RFP requested"], "engagement", "Submit bid"],
  [["bidSubmitted", "RFP submitted"], "engagement", "RFP submitted"],
  [["nteExceeded", "NTE exceeded"], "engagement", "Bid submitted"],
  [["contractAwarded", "Sign contract / accept job", "Sign contract", "Contract awarded"], "engagement", "Sign contract / accept job"],
  [["directlyAssigned", "Accept / reject job", "Directly assigned"], "engagement", "Accept / reject job"],
  [["contractSigned", "Contracted", "Contract signed"], "engaged", "Contracted"],
  [["assigned"], "engaged", "Assigned"],
  [["pendingCompletionVerification"], "verification", "Pending completion verification"],
  [["jobCompleted", "Job complete"], "workComplete", "Job complete"],
  [["invoiceSent"], "invoice", "Invoice sent"],
  [["invoicePaid", "Paid"], "paid", "Paid"],
  [["contractRejected", "Rejected"], "rejected", "Rejected"],
  [["contractLost", "Contract lost"], "rejected", "Contract lost"],
  [["cancelled", "canceled", "Contract cancelled"], "cancelled", "Cancelled"]
]);
const INCIDENT = keyed([
  [["Incomplete"], "proposed", "Incomplete"],
  [["Submitted"], "submitted", "Submitted"],
  [["Completed"], "workComplete", "Completed"],
  [["Rejected"], "rejected", "Rejected"],
  [["Cancelled"], "cancelled", "Cancelled"]
]);
const CLAIM = keyed([
  [["New"], "proposed", "New"],
  [["Documentation Pending"], "engagement", "Documentation Pending"],
  [["Coverage Review"], "submitted", "Coverage Review"],
  [["Release Agreement Pending"], "engagement", "Release Agreement Pending"],
  [["Manager Review"], "submitted", "Manager Review"],
  [["Adjuster Review"], "submitted", "Adjuster Review"],
  [["Approved \u2013 Payment Pending"], "invoice", "Approved \u2013 Payment Pending"],
  [["Legal Review"], "converted", "Legal Review"],
  [["Damage to Company Property"], "cancelled", "Damage to Company Property"],
  [["Reopened"], "converted", "Reopened"],
  [["Paid"], "paid", "Paid"],
  [["Denied"], "rejected", "Denied"],
  [["No Further Action Required", "No Action"], "proposed", "No Further Action Required"],
  [["No Coverage"], "rejected", "No Coverage"],
  [["Duplicate"], "proposed", "Duplicate"]
]);
const DOCUMENTATION = keyed([
  [["Pending"], "converted", "Pending"],
  [["Complete"], "workComplete", "Complete"],
  [["Overdue"], "rejected", "Overdue"]
]);
function statusStyle(kind, value) {
  return { project: PROJECT, contractor: CONTRACTOR, incident: INCIDENT, claim: CLAIM, documentation: DOCUMENTATION }[kind][statusKey(value)] ?? null;
}
function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}
function statusBadgeStyle(tone) {
  const c = STATUS_COLORS[tone];
  return `display:inline-block;background:${c.bg};border:1px solid ${c.border};color:${c.text};border-radius:999px;padding:2px 10px;font-size:11px;font-weight:600;line-height:1.4;white-space:nowrap;`;
}
function statusBadgeHtml(kind, value) {
  const style = statusStyle(kind, value);
  if (!style) return escapeHtml((value || "").trim());
  return `<span class="fqStatusBadge fqStatusBadge--${style.tone}" style="${statusBadgeStyle(style.tone)}">${escapeHtml(style.label)}</span>`;
}
function applyStatusBadges(root = document, extraSelector) {
  const upgrade = (el, kind, value) => {
    if (el.getAttribute("data-fq-badged") === "1") return;
    const style = statusStyle(kind, value);
    if (!style) return;
    el.setAttribute("data-fq-badged", "1");
    el.innerHTML = statusBadgeHtml(kind, value);
  };
  root.querySelectorAll("[data-fq-status]").forEach((el) => {
    const marked = el.getAttribute("data-fq-status");
    const kind = marked === "contractor" || marked === "incident" ? marked : "project";
    upgrade(el, kind, el.getAttribute("data-fq-value") || el.textContent || "");
  });
  if (extraSelector) {
    root.querySelectorAll(extraSelector).forEach((el) => {
      if (el.querySelector("input, select, textarea, a, button")) return;
      upgrade(el, "project", el.textContent || "");
    });
  }
}
function watchStatusBadges(extraSelector) {
  const run = () => applyStatusBadges(document, extraSelector);
  run();
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      run();
    });
  }).observe(document.body, { childList: true, subtree: true });
}
export {
  STATUS_COLORS,
  applyStatusBadges,
  statusBadgeHtml,
  statusBadgeStyle,
  statusKey,
  statusStyle,
  watchStatusBadges
};
