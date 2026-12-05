/** @jsxImportSource preact */
import { ChevronRight } from "lucide-preact";
import { HiddenMatchNote, HighlightText } from "../lib/searchMatch";
import type { ProjectTableRow } from "../types";
import { statusLabel, statusTone } from "../lib/statusChip";

interface ProjectMobileCardProps {
  row: ProjectTableRow;
}

/** What a card shows, for telling whether a match is on screen. */
const CARD_KEYS: ReadonlySet<string> = new Set(["ticketNumber", "propertyName", "status", "description"]);

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function ProjectMobileCard({ row }: ProjectMobileCardProps) {
  const source = row.source === "rm" ? "R&M" : "Capex";
  const amount = row.finalCost ?? row.estimate;

  return (
    <article class="property-mobile-card">
      <div class="property-mobile-card__body">
        <h3 class="property-mobile-card__name">{row.ticketNumber ? <HighlightText text={row.ticketNumber} /> : "Untitled project"}</h3>
        <span class="property-mobile-card__badge">{source}</span>
        {row.propertyName ? (
          <p class="property-mobile-card__meta">
            <span>
              <HighlightText text={row.propertyName} />
            </span>
          </p>
        ) : null}
        {row.status ? (
          <p class="property-mobile-card__meta">
            <span class={"ap-status-chip ap-status-chip--" + statusTone(row.status)}>
              <HighlightText text={statusLabel(row.status)} />
            </span>
          </p>
        ) : null}
        {row.description ? (
          <p class="property-mobile-card__meta">
            <span>
              <HighlightText text={row.description} />
            </span>
          </p>
        ) : null}
        {amount != null ? (
          <p class="property-mobile-card__meta">
            <span>{currency.format(amount)}</span>
          </p>
        ) : null}
        <HiddenMatchNote row={row} visibleKeys={CARD_KEYS} />
      </div>
      <ChevronRight class="property-mobile-card__chevron" size={20} strokeWidth={2} aria-hidden={true} />
    </article>
  );
}
