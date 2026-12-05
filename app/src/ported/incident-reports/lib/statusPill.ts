import { STATUS_COLORS, type StatusTone } from "../../projects-search/shared/statusBadge";

/** Inline pill style, as faciliq-relate-apps vanilla/shared/statusBadge.ts `statusBadgeStyle` (the SPA copy has only the lookup). */
export function statusBadgeStyle(tone: StatusTone): string {
  const c = STATUS_COLORS[tone];
  return `display:inline-block;background:${c.bg};border:1px solid ${c.border};color:${c.text};border-radius:999px;padding:2px 10px;font-size:11px;font-weight:600;line-height:1.4;white-space:nowrap;`;
}
