/** @jsxImportSource preact */
import { MessageSquareText } from "lucide-preact";
import { isPlainClick, spaNavigate, spaProjectPath } from "./spaLinks";
import type { TableColumn } from "../../table-preact";
import type { ProjectTableRow } from "../types";
import { usableDisplayText } from "./displayText";
import { TITLE_COLUMN_PREFIX, type ReportTitle } from "./filterCatalog";
import { HighlightText, NoteMatchDot } from "./searchMatch";
import { statusLabel, statusTone } from "./statusChip";

function displayValue(value: string | null | undefined, className = "") {
  if (!usableDisplayText(value)) {
    return <span class="ap-table-cell-empty">—</span>;
  }
  const text = value.trim();
  return (
    <span class={"ap-cell-ellipsis" + (className ? " " + className : "")} title={text}>
      <HighlightText text={text} />
    </span>
  );
}

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

function displayMoney(value: number | null | undefined) {
  if (value == null || !isFinite(value)) {
    return <span class="ap-table-cell-empty">—</span>;
  }
  return displayValue(currency.format(value));
}

function moneyColumn(key: "budget" | "estimate" | "contractedAmount" | "finalCost") {
  return {
    sum: (row: ProjectTableRow) => row[key],
    formatTotal: (total: number) => currency.format(total),
    render: (row: ProjectTableRow) => displayMoney(row[key]),
  };
}

export const PROJECT_COLUMN_WIDTHS = {
  ticketNumber: "220px",
  createdDate: "140px",
  ownershipEntity: "180px",
  previousOwnership: "180px",
  propertyName: "220px",
  propertyNumber: "120px",
  propertyType: "180px",
  unit: "180px",
  category: "180px",
  supervisor: "180px",
  description: "280px",
  internalNoteCount: "160px",
  status: "200px",
  subStatus: "180px",
  assignedContractor: "220px",
  contractedAmount: "160px",
  expectedDate: "140px",
  budget: "120px",
  estimate: "120px",
  finalCost: "120px",
  remaining: "130px",
  type: "160px",
  completionDate: "150px",
  title: "220px",
  pendingWith: "190px",
  source: "88px",
  priority: "110px",
  asset: "200px",
  createdBy: "160px",
} as const satisfies Partial<Record<keyof ProjectTableRow & string, string>>;

function fixedColumn(
  key: keyof typeof PROJECT_COLUMN_WIDTHS,
  column: Omit<TableColumn<ProjectTableRow>, "key" | "width" | "minWidth">,
): TableColumn<ProjectTableRow> {
  const width = PROJECT_COLUMN_WIDTHS[key];
  return { key, width, minWidth: width, ...column };
}

function sourceLabel(source: ProjectTableRow["source"]): string {
  return source === "rm" ? "R&M" : "Capex";
}

function ticketCell(row: ProjectTableRow) {
  // GitSite port: open the record inside the SPA, not the Relate edit page.
  const url = spaProjectPath(row);
  const text = row.ticketNumber?.trim() ?? "";
  if (!url || !usableDisplayText(row.ticketNumber)) {
    return displayValue(row.ticketNumber, "font-medium");
  }
  return (
    <a
      class="font-medium ap-ticket-link ap-cell-ellipsis"
      href={url}
      title={text}
      onClick={(event) => {
        event.stopPropagation();
        if (!isPlainClick(event)) return;
        event.preventDefault();
        spaNavigate(url);
      }}
    >
      <HighlightText text={text} />
    </a>
  );
}

function notesCell(row: ProjectTableRow, onViewNotes?: (row: ProjectTableRow) => void) {
  const count = row.internalNoteCount ?? 0;
  if (count === 0) {
    return (
      <button
        type="button"
        class="ap-notes-btn"
        onClick={(event) => {
          event.stopPropagation();
          onViewNotes?.(row);
        }}
      >
        No notes
      </button>
    );
  }
  return (
    <button
      type="button"
      class="ap-notes-btn ap-notes-btn--active"
      onClick={(event) => {
        event.stopPropagation();
        onViewNotes?.(row);
      }}
    >
      <MessageSquareText size={14} strokeWidth={2} aria-hidden={true} />
      View Notes ({count})
      <NoteMatchDot row={row} />
    </button>
  );
}

export interface ProjectColumnOptions {
  onViewNotes?: (row: ProjectTableRow) => void;
  /** Unit head titles shown as columns, from the filter catalog. */
  titles?: ReportTitle[];
}

const TITLE_COLUMN_WIDTH = "190px";

function titleColumn(title: ReportTitle): TableColumn<ProjectTableRow> {
  const key = `${TITLE_COLUMN_PREFIX}${title.id}` as const;
  return {
    key,
    label: title.name,
    width: TITLE_COLUMN_WIDTH,
    minWidth: TITLE_COLUMN_WIDTH,
    render: (row) => displayValue(row[key]),
  };
}

export function buildProjectColumns(options: ProjectColumnOptions = {}): TableColumn<ProjectTableRow>[] {
  return [
    fixedColumn("ticketNumber", {
      label: "Ticket #",
      render: (row) => ticketCell(row),
    }),
    fixedColumn("type", {
      label: "Project type",
      render: (row) => displayValue(row.type),
    }),
    fixedColumn("createdDate", {
      label: "Creation Date",
      render: (row) => displayValue(row.createdDate),
    }),
    fixedColumn("createdBy", {
      label: "Created by",
      render: (row) => displayValue(row.createdBy),
    }),
    fixedColumn("propertyName", {
      label: "Property",
      render: (row) => displayValue(row.propertyName),
    }),
    fixedColumn("propertyNumber", {
      label: "Property #",
      render: (row) => displayValue(row.propertyNumber),
    }),
    fixedColumn("propertyType", {
      label: "Property type",
      render: (row) => displayValue(row.propertyType),
    }),
    fixedColumn("ownershipEntity", {
      label: "Ownership Entity",
      render: (row) => displayValue(row.ownershipEntity),
    }),
    fixedColumn("previousOwnership", {
      label: "Previous Ownership",
      render: (row) => displayValue(row.previousOwnership),
    }),
    fixedColumn("category", {
      label: "Category",
      render: (row) => displayValue(row.category),
    }),
    fixedColumn("unit", {
      label: "Unit",
      render: (row) => displayValue(row.unit),
    }),
    ...(options.titles ?? []).map(titleColumn),
    fixedColumn("supervisor", {
      label: "Project Supervisor",
      render: (row) => displayValue(row.supervisor),
    }),
    fixedColumn("title", {
      label: "Title",
      render: (row) => displayValue(row.title),
    }),
    fixedColumn("asset", {
      label: "Asset",
      render: (row) => displayValue(row.asset),
    }),
    fixedColumn("description", {
      label: "Description",
      render: (row) => displayValue(row.description),
    }),
    fixedColumn("priority", {
      label: "Priority",
      render: (row) => displayValue(row.priority),
    }),
    fixedColumn("status", {
      label: "Status",
      render: (row) => {
        if (!usableDisplayText(row.status)) return displayValue(row.status);
        const label = statusLabel(row.status.trim());
        return (
          <span class={"ap-status-chip ap-cell-ellipsis ap-status-chip--" + statusTone(label)} title={label}>
            <HighlightText text={label} />
          </span>
        );
      },
    }),
    fixedColumn("subStatus", {
      label: "Sub status",
      render: (row) => displayValue(row.subStatus),
    }),
    fixedColumn("expectedDate", {
      label: "Expected Date",
      render: (row) => displayValue(row.expectedDate),
    }),
    fixedColumn("internalNoteCount", {
      label: "Internal Notes",
      render: (row) => notesCell(row, options.onViewNotes),
    }),
    fixedColumn("budget", {
      label: "Budget",
      ...moneyColumn("budget"),
    }),
    fixedColumn("estimate", {
      label: "Cost",
      ...moneyColumn("estimate"),
    }),
    fixedColumn("assignedContractor", {
      label: "Assigned/Contracted Contractor",
      render: (row) => displayValue(row.assignedContractor),
    }),
    fixedColumn("contractedAmount", {
      label: "Contracted Amount",
      ...moneyColumn("contractedAmount"),
    }),
    fixedColumn("pendingWith", {
      label: "Pending approval with",
      render: (row) => displayValue(row.pendingWith),
    }),
    fixedColumn("finalCost", {
      label: "Final",
      ...moneyColumn("finalCost"),
    }),
    fixedColumn("remaining", {
      label: "Remaining",
      render: (row) => displayMoney(row.remaining),
    }),
    fixedColumn("completionDate", {
      label: "Completed Date",
      render: (row) => displayValue(row.completionDate),
    }),
    fixedColumn("source", {
      label: "Source",
      render: (row) => (
        <span class={"ap-source-badge ap-source-badge--" + row.source}>{sourceLabel(row.source)}</span>
      ),
    }),
  ];
}
