// Field rules shared by the server (row reader) and the tests. No platform calls.

/** The Tenant Property Incident option's export value (labelled "Customer Property Damage" on older forms). */
export const TENANT_PROPERTY_INCIDENT = "customerPropertyDamage";

/** An option label as the list shows it: the form's trailing "*" (required-detail marker) dropped. */
export function typeLabel(name: string): string {
  return name.replace(/\s*\*+\s*$/, "").trim();
}

/** Tenant name shows only on a Tenant Property Incident; the field can keep text after the type is unticked. */
export function tenantNameFor(typeValues: readonly string[], tenantName: string): string {
  return typeValues.includes(TENANT_PROPERTY_INCIDENT) ? tenantName.trim() : "";
}

/** yyyy-mm-dd (or a longer ISO stamp) as MM/DD/YYYY; anything else stays as it is. */
export function usDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : iso;
}

/** Memo text without tags or entities, on one line. */
export function plain(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}
