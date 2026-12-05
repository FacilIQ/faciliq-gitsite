/** @jsxImportSource preact */
import { agingShort, formatDuration, type Summary } from "../lib/actionItemsView";

function Card({ label, value, note, tone }: { label: string; value: string; note: string; tone?: "danger" }) {
  return (
    <div class="air-card">
      <p class="air-card__label">{label}</p>
      <p class={"air-card__value" + (tone ? ` air-card__value--${tone}` : "")}>{value}</p>
      <p class="air-card__note">{note}</p>
    </div>
  );
}

export function SummaryCards({ summary, agingHours }: { summary: Summary; agingHours: number }) {
  const aging = agingShort(agingHours);
  return (
    <div class="air-cards">
      <Card label="Total action items" value={String(summary.total)} note="In selected range" />
      <Card label="Open" value={String(summary.open)} note="Not yet completed" />
      <Card label="Completed" value={String(summary.completed)} note={`${summary.completionRate}% completion rate`} />
      <Card
        label={`Open longer than ${aging}`}
        value={String(summary.openOverAging)}
        note="Needs attention"
        tone={summary.openOverAging ? "danger" : undefined}
      />
      <Card label="Avg time to resolve" value={formatDuration(summary.avgResolveMs)} note="Completed items only" />
      <Card
        label={`Resolved within ${aging}`}
        value={summary.resolvedWithinPct === null ? "—" : `${summary.resolvedWithinPct}%`}
        note={`${summary.resolvedWithin} of ${summary.resolved} completed`}
      />
    </div>
  );
}
