import { statusStyle } from "../shared/statusBadge";

/** Spec tone (shared/statusBadge.ts) for a stored status label; "other" when unknown. */
export function statusTone(label: string): string {
  return statusStyle("project", label)?.tone ?? "other";
}

/** Spec display text ("RFP requested" -> "RFP sent"); the stored label when unknown. */
export function statusLabel(label: string): string {
  return statusStyle("project", label)?.label ?? label;
}
