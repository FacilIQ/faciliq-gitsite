// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/vendorPickStatus.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
import {
  vendorListStatus
} from "./vendorListStatus";
const VENDOR_STATUS_FIELDS = [
  "isactive",
  "archived",
  "activationEmailSent",
  "packetDocsComplete",
  "approverNotified",
  "packetRejected",
  "liabilityExpiration",
  "wcInsurance"
];
function gqlString(value) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\n\r]/g, " ");
}
function flagFromText(value) {
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}
function emptyStatusTexts() {
  return {
    isactive: null,
    archived: null,
    activationEmailSent: null,
    packetDocsComplete: null,
    approverNotified: null,
    packetRejected: null,
    liabilityExpiration: null,
    wcInsurance: null
  };
}
function vendorStatusFieldIds(f) {
  return {
    isactive: f.active,
    archived: f.archived,
    activationEmailSent: f.activationEmailSent,
    packetDocsComplete: f.packetDocsComplete,
    approverNotified: f.approverNotified,
    packetRejected: f.packetRejected,
    liabilityExpiration: f.liabilityExpiration,
    wcInsurance: f.wcInsurance
  };
}
function vendorStatusQuery(ids, fieldIds) {
  const parts = [];
  ids.forEach((id, index) => {
    for (const key of VENDOR_STATUS_FIELDS) {
      const fieldId = fieldIds[key];
      if (!fieldId) continue;
      parts.push(
        `r${index}_${key}: singleEntryFieldData(field: "${gqlString(fieldId)}", record: "${gqlString(id)}") { valueAsString }`
      );
    }
  });
  return parts.join("\n");
}
function contactEmailQuery(ids, emailSentFieldId) {
  const fields = JSON.stringify([emailSentFieldId]);
  return ids.map(
    (id, index) => `c${index}: formRows(id: "1000001__FID_contractorContacts", recordId: "${gqlString(id)}", limit: 200) { rows { data(fields: ${fields}) { valueAsString } } }`
  ).join("\n");
}
function readStatusTexts(data, index) {
  const texts = emptyStatusTexts();
  for (const key of VENDOR_STATUS_FIELDS) {
    texts[key] = data[`r${index}_${key}`]?.valueAsString ?? null;
  }
  return texts;
}
function emailSentFlags(rows) {
  return (rows ?? []).map((row) => flagFromText(row.data?.[0]?.valueAsString) === true);
}
function labelForTexts(texts, today, contactEmailSent) {
  return vendorListStatus({
    isactive: flagFromText(texts.isactive),
    archived: flagFromText(texts.archived),
    activationEmailSent: flagFromText(texts.activationEmailSent),
    packetDocsComplete: flagFromText(texts.packetDocsComplete),
    approverNotified: flagFromText(texts.approverNotified),
    packetRejected: flagFromText(texts.packetRejected),
    liabilityExpiration: texts.liabilityExpiration,
    wcInsurance: texts.wcInsurance,
    contactEmailSent,
    today
  });
}
function needsContactEmail(texts, today) {
  return labelForTexts(texts, today) === "";
}
function pickStatusLabel(status, recordsOnly) {
  return recordsOnly && status === "" ? "Not Approved" : status;
}
function vendorStatusBadge(status) {
  if (status !== "Approved" && status !== "Pending" && status !== "Not Approved") return "";
  const kind = status === "Not Approved" ? "not-approved" : status.toLowerCase();
  return `<span class="vendor-status vendor-status-${kind}">${status}</span>`;
}
function browserCalendarDay(now = /* @__PURE__ */ new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
export {
  VENDOR_STATUS_FIELDS,
  browserCalendarDay,
  contactEmailQuery,
  emailSentFlags,
  emptyStatusTexts,
  flagFromText,
  labelForTexts,
  needsContactEmail,
  pickStatusLabel,
  readStatusTexts,
  vendorStatusBadge,
  vendorStatusFieldIds,
  vendorStatusQuery
};
