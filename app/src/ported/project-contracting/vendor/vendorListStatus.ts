// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/contractor-list-status/scripts/vendorListStatus.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
function isTrue(value) {
  return value === true;
}
function pad(value) {
  return String(value).padStart(2, "0");
}
function toCalendarDate(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  const text = String(value).trim();
  if (!text) return null;
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const relate = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (relate) {
    return `${relate[3]}-${pad(Number(relate[1]))}-${pad(Number(relate[2]))}`;
  }
  return null;
}
function isBeforeDay(value, today) {
  const date = toCalendarDate(value);
  if (!date) return false;
  return date < today;
}
function vendorListStatus(input) {
  const today = toCalendarDate(input.today ?? /* @__PURE__ */ new Date());
  if (!today) {
    throw new Error("vendorListStatus today is not a calendar date");
  }
  if (isBeforeDay(input.liabilityExpiration, today) || isBeforeDay(input.wcInsurance, today)) {
    return "Not Approved";
  }
  const active = isTrue(input.isactive);
  if (isTrue(input.archived) || isTrue(input.activationEmailSent) && !active) {
    return "Not Approved";
  }
  if (isTrue(input.packetRejected) && !active) return "Not Approved";
  if (active) return "Approved";
  const packetSubmitted = isTrue(input.packetDocsComplete) || isTrue(input.approverNotified);
  if (packetSubmitted) return "Pending";
  const invited = (input.contactEmailSent ?? []).some((sent) => sent === true);
  if (invited) return "Pending";
  return "";
}
export {
  toCalendarDate,
  vendorListStatus
};
