/** @jsxImportSource preact */
// Columns and Export buttons, styled like projects-search-preact ColumnVisibilityMenu / ExportMenu.
import type { ComponentChildren } from "preact";
import { useRef, useState } from "preact/hooks";
import { ChevronDown, Columns2, Download } from "lucide-preact";
import type { ColumnKey } from "../types";
import { COLUMNS } from "../lib/filterOptions";
import { useDismiss } from "../lib/useDismiss";

function MenuButton({
  button,
  panelClass = "",
  children,
}: {
  button: ComponentChildren;
  panelClass?: string;
  children: (close: () => void) => ComponentChildren;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useDismiss(open, rootRef, close);
  return (
    <div class="air-menu" ref={rootRef}>
      <button type="button" class="air-btn" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        {button}
      </button>
      {open ? <div class={"air-dd__panel air-menu__panel " + panelClass}>{children(close)}</div> : null}
    </div>
  );
}

export function ColumnsMenu({
  hidden,
  onChange,
  onReset,
}: {
  hidden: ColumnKey[];
  onChange: (hidden: ColumnKey[]) => void;
  /** Back to the default columns, and forget this user's saved layout. */
  onReset: () => void;
}) {
  return (
    <MenuButton
      panelClass="air-columns"
      button={
        <>
          <Columns2 size={16} strokeWidth={2} aria-hidden={true} />
          Columns
          <ChevronDown size={16} strokeWidth={2} aria-hidden={true} />
        </>
      }
    >
      {(close) => (
        <>
          <div class="air-columns__head">
            <span class="air-columns__title">Show columns</span>
            <button type="button" class="air-columns__link" onClick={() => onChange([])}>
              Show all
            </button>
          </div>
          <div class="air-columns__list">
            {COLUMNS.map((column) =>
              column.key === "ticket" ? (
                <label key={column.key} class="air-dd__option air-columns__locked">
                  <input type="checkbox" checked disabled />
                  <span>Ticket # (always shown)</span>
                </label>
              ) : (
                <label key={column.key} class="air-dd__option">
                  <input
                    type="checkbox"
                    checked={!hidden.includes(column.key)}
                    onChange={() =>
                      onChange(
                        hidden.includes(column.key) ? hidden.filter((k) => k !== column.key) : [...hidden, column.key],
                      )
                    }
                  />
                  <span>{column.label}</span>
                </label>
              ),
            )}
          </div>
          <div class="air-columns__foot">
            <button type="button" class="air-btn" onClick={onReset}>
              Reset
            </button>
            <button type="button" class="air-btn air-btn--primary" onClick={close}>
              Done
            </button>
          </div>
        </>
      )}
    </MenuButton>
  );
}

export type ExportFormat = "csv" | "xlsx" | "pdf";

export function ExportMenu({ rowCount, onExport }: { rowCount: number; onExport: (format: ExportFormat, includeLink: boolean) => void }) {
  const [includeLink, setIncludeLink] = useState(false);
  return (
    <MenuButton
      panelClass="air-export"
      button={
        <>
          <Download size={16} strokeWidth={2} aria-hidden={true} />
          Export
        </>
      }
    >
      {(close) => {
        const run = (format: ExportFormat) => {
          onExport(format, includeLink);
          close();
        };
        return (
          <>
            <p class="air-export__summary">
              {rowCount} {rowCount === 1 ? "item" : "items"}, with the current filters, grouping, sort and columns.
            </p>
            <label class="air-dd__option">
              <input type="checkbox" checked={includeLink} onChange={(event) => setIncludeLink((event.currentTarget as HTMLInputElement).checked)} />
              <span>Add item links as the first column</span>
            </label>
            <div class="air-export__actions">
              <button type="button" class="air-dd__option air-dd__option--single" disabled={!rowCount} onClick={() => run("csv")}>
                Download CSV
              </button>
              <button type="button" class="air-dd__option air-dd__option--single" disabled={!rowCount} onClick={() => run("xlsx")}>
                Download Excel (.xlsx)
              </button>
              <button type="button" class="air-dd__option air-dd__option--single" disabled={!rowCount} onClick={() => run("pdf")}>
                Save as PDF…
              </button>
            </div>
            <p class="air-hint air-menu__note">PDF opens the print dialog; choose "Save as PDF" as the printer.</p>
          </>
        );
      }}
    </MenuButton>
  );
}
