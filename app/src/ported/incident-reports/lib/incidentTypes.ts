/** Type of incident options, as the IR search header listed them. */
export const INCIDENT_TYPES = [
  { value: "injury", label: "Injury" },
  { value: "workplaceViolence", label: "Workplace Violence" },
  { value: "theft", label: "Theft" },
  { value: "vehicleDamage", label: "Vehicle Damage" },
  { value: "company", label: "Company" },
  { value: "customer", label: "Customer (Trailer, RV, RV components)" },
  { value: "rental", label: "Rental" },
  { value: "facilityDamage", label: "Facility Damage" },
  { value: "customerPropertyDamage", label: "Customer Property Damage" },
  { value: "pestControl", label: "Pest Control" },
  { value: "wrongfulSale", label: "Wrongful Sale" },
  { value: "environmental", label: "Environmental (Spill, Leak, Hazard, etc.)" },
  { value: "mediaExposure", label: "Media Exposure" },
  { value: "other", label: "Other" },
] as const;

/** Incident Status options, as the IR search header listed them. */
export const INCIDENT_STATUSES = ["Submitted", "Incomplete", "Completed", "Rejected", "Cancelled"] as const;
