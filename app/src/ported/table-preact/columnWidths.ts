import type { TableColumn } from "./types";

/** Resolved minimum width for a column (minWidth, else width). */
export function columnMinWidth<T extends Record<string, unknown>>(
  col: TableColumn<T>,
): string | undefined {
  return col.minWidth ?? col.width;
}

/** Pixel width for the HTML `width` attribute. Table layout honors this over cell content. */
export function columnWidthPx<T extends Record<string, unknown>>(
  col: TableColumn<T>,
): number | undefined {
  const width = col.width ?? col.minWidth;
  if (!width?.endsWith("px")) return undefined;
  const px = Number.parseFloat(width);
  return Number.isFinite(px) ? px : undefined;
}

/** Inline width/min-width for col, th, and td from column metadata. */
export function columnWidthStyle<T extends Record<string, unknown>>(
  col: TableColumn<T>,
  options?: { fillRemaining?: boolean },
): Record<string, string> | undefined {
  const width = col.width;
  const minWidth = columnMinWidth(col);
  if (!width && !minWidth) return undefined;
  const floor = (minWidth ?? width) as string;
  if (options?.fillRemaining) {
    return {
      width: "auto",
      maxWidth: "none",
      minWidth: floor,
      ["--ap-col-width"]: floor,
    };
  }
  const style: Record<string, string> = {};
  if (width) {
    style.width = width;
    style.maxWidth = width;
    style["--ap-col-width"] = width;
  }
  if (minWidth) style.minWidth = minWidth;
  return style;
}

/** Sum of column min widths for `min-width: max(100%, …)` on split header/body tables. */
export function sumColumnMinWidths<T extends Record<string, unknown>>(
  columns: TableColumn<T>[],
): string | undefined {
  const widths = columns.map(columnMinWidth).filter(Boolean) as string[];
  if (widths.length === 0) return undefined;

  if (widths.every((w) => w.endsWith("px"))) {
    const total = widths.reduce((sum, w) => sum + Number.parseFloat(w), 0);
    return `${total}px`;
  }

  if (widths.every((w) => w.endsWith("rem"))) {
    const total = widths.reduce((sum, w) => sum + Number.parseFloat(w), 0);
    return `${total}rem`;
  }

  return `calc(${widths.join(" + ")})`;
}

/** Font of a ticket cell: 14px, medium weight, in the reports' font stack. */
export const TICKET_FONT =
  '500 14px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
/** 16px cell padding on each side, plus a little room so the browser never cuts the last character. */
const TICKET_CELL_EXTRA_PX = 36;
/** Average width of a 14px medium character, used where there is no canvas (tests, server). */
const FALLBACK_CHAR_PX = 9;
export const DESCRIPTION_FLOOR_PX = 160;

let measureContext: CanvasRenderingContext2D | null | undefined;

/** Rendered width of `text` in `font`; a per-character estimate where canvas is not available. */
export function textWidthPx(text: string, font = TICKET_FONT): number {
  if (measureContext === undefined) {
    measureContext = typeof document === "undefined" ? null : (document.createElement("canvas").getContext?.("2d") ?? null);
  }
  if (!measureContext) return text.length * FALLBACK_CHAR_PX;
  measureContext.font = font;
  return measureContext.measureText(text).width;
}

/** Width that shows the longest ticket in full, never below `floorPx` (the column's normal width). */
export function ticketColumnWidthPx(tickets: Iterable<string | null | undefined>, floorPx: number, font = TICKET_FONT): number {
  let widest = 0;
  for (const ticket of tickets) {
    const text = ticket?.trim();
    if (text) widest = Math.max(widest, textWidthPx(text, font));
  }
  return widest ? Math.max(floorPx, Math.ceil(widest) + TICKET_CELL_EXTRA_PX) : floorPx;
}

/**
 * Ticket and Description widths for a table where the ticket must never be cut. The ticket takes
 * what its longest value needs; Description gives up the same pixels, down to `descriptionFloorPx`.
 * Past that floor the table grows and scrolls sideways. `descriptionPx` is omitted for tables
 * with no Description column.
 */
export function fitTicketColumn(
  tickets: Iterable<string | null | undefined>,
  sizes: { ticketPx: number; descriptionPx?: number; descriptionFloorPx?: number },
): { ticket: string; description?: string } {
  const ticket = ticketColumnWidthPx(tickets, sizes.ticketPx);
  if (sizes.descriptionPx == null) return { ticket: `${ticket}px` };
  const floor = Math.min(sizes.descriptionPx, sizes.descriptionFloorPx ?? DESCRIPTION_FLOOR_PX);
  return { ticket: `${ticket}px`, description: `${Math.max(floor, sizes.descriptionPx - (ticket - sizes.ticketPx))}px` };
}

/** `columns` with `width` and `minWidth` replaced for each key in `widths` that has a value. */
export function withColumnWidths<T extends Record<string, unknown>>(
  columns: TableColumn<T>[],
  widths: Partial<Record<string, string>>,
): TableColumn<T>[] {
  return columns.map((column) => {
    const width = widths[column.key as string];
    return width ? { ...column, width, minWidth: width } : column;
  });
}
