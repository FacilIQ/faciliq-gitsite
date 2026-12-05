/** @jsxImportSource preact */
const EMPTY_COLLECTION_TEXT = new Set(["[]", "{}", "null", "undefined"]);

/** True when a cell value is real text, not blank or an empty-list leftover. */
export function usableDisplayText(value: string | null | undefined): value is string {
  const text = value?.trim() ?? "";
  return text !== "" && !EMPTY_COLLECTION_TEXT.has(text);
}

export const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/** The reports' blank cell. */
export function EmptyCell() {
  return <span class="ap-table-cell-empty">—</span>;
}

/** One line of text, cut with an ellipsis; the full text is the tooltip. Blank shows a dash. */
export function CellText({
  value,
  className = "",
  style,
}: {
  value: string | null | undefined;
  className?: string;
  style?: string;
}) {
  if (!usableDisplayText(value)) return <EmptyCell />;
  const text = value.trim();
  return (
    <span class={"ap-cell-ellipsis" + (className ? " " + className : "")} style={style} title={text}>
      {text}
    </span>
  );
}

export function MoneyCell({ value }: { value: number | null | undefined }) {
  if (value == null || !isFinite(value)) return <EmptyCell />;
  return <CellText value={currency.format(value)} />;
}

/** Ticket or record number linking to the record, in the reports' link color. */
export function TicketLink({ text, href }: { text: string | null | undefined; href: string | null | undefined }) {
  const url = href?.trim();
  if (!url || !usableDisplayText(text)) return <CellText value={text} className="font-medium" />;
  const label = text.trim();
  return (
    <a
      class="font-medium ap-ticket-link ap-cell-ellipsis"
      href={url}
      title={label}
      onClick={(event) => event.stopPropagation()}
    >
      {label}
    </a>
  );
}
