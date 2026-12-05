// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/vendorPropertyScope.ts
// (coversProperty only; the server-side field readers are not needed in the browser).

/** True when a vendor covers a property: a national vendor covers all, any other must have it picked. */
export function coversProperty(national: boolean, assigned: readonly string[], property: string): boolean {
  return national || assigned.indexOf(property) >= 0;
}
