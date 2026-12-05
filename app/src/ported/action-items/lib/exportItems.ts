// Export of the report as the table shows it: the filtered rows, in group and sort order, with the
// visible columns. CSV follows projects-search-preact's exportProjects.ts; Excel is a real .xlsx
// built here (zip.ts), so the bundle needs no spreadsheet library.
import type { ActionItem, ColumnKey, GroupBy } from "../types";
import { formatDateTime, itemTime, type RowGroup } from "./actionItemsView";
import { COLUMNS, GROUP_BY_OPTIONS, STATUS_OPTIONS } from "./filterOptions";
import { zipStore } from "./zip";

export interface ExportTable {
  header: string[];
  rows: string[][];
}

export interface ExportInput {
  groups: RowGroup[];
  groupBy: GroupBy;
  hidden: ColumnKey[];
  /** Adds an absolute link to each item as the first column. */
  includeLink: boolean;
  /** Page origin, such as `https://example.bluestep.net`; item links are relative. */
  origin: string;
  agingHours: number;
  now: Date;
}

export const ITEM_LINK_HEADER = "Item link";

/** One cell as plain text, matching what the table shows. */
export function cellText(item: ActionItem, key: ColumnKey, agingHours: number, now: Date): string {
  switch (key) {
    case "notes":
      return item.notes.map((note) => `${note.author || "Unknown"} (${formatDateTime(note.createdAt)}): ${note.text}`).join("\n");
    case "created":
      return formatDateTime(item.createdAt);
    case "completed":
      return item.completedAt ? formatDateTime(item.completedAt) : "";
    case "status":
      return STATUS_OPTIONS.find((option) => option.value === item.status)?.label ?? item.status;
    case "time": {
      const time = itemTime(item, agingHours, now);
      return time.flag ? `${time.label} (${time.flag})` : time.label;
    }
    default:
      return String(item[key] ?? "");
  }
}

export function absoluteLink(url: string, origin: string): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return origin.replace(/\/$/, "") + (url.startsWith("/") ? url : `/${url}`);
}

export function buildExportTable(input: ExportInput): ExportTable {
  const columns = COLUMNS.filter((column) => !input.hidden.includes(column.key));
  const groupLabel = input.groupBy === "none" ? null : GROUP_BY_OPTIONS.find((o) => o.value === input.groupBy)?.label ?? "Group";
  const header = [
    ...(input.includeLink ? [ITEM_LINK_HEADER] : []),
    ...(groupLabel ? [groupLabel] : []),
    ...columns.map((column) => column.label),
  ];
  const rows: string[][] = [];
  for (const group of input.groups) {
    for (const item of group.items) {
      rows.push([
        ...(input.includeLink ? [absoluteLink(item.url, input.origin)] : []),
        ...(groupLabel ? [group.label] : []),
        ...columns.map((column) => cellText(item, column.key, input.agingHours, input.now)),
      ]);
    }
  }
  return { header, rows };
}

/**
 * One CSV field. Text a spreadsheet would run as a formula (=, +, -, @, tab, CR) gets a leading
 * apostrophe, so an exported title cannot execute in Excel (CSV injection).
 */
export function csvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(table: ExportTable): string {
  return [table.header, ...table.rows].map((row) => row.map(csvField).join(",")).join("\r\n");
}

/** XML text: escaped, with characters XML 1.0 forbids removed, and capped at Excel's 32,767 per cell. */
function xmlText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .slice(0, 32767)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** "A", "B", … "Z", "AA" … for a 0-based column. */
export function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

function sheetXml(table: ExportTable): string {
  const widths = table.header.map((head, col) => {
    const longest = Math.max(head.length, ...table.rows.map((row) => Math.max(...(row[col] ?? "").split("\n").map((l) => l.length))));
    return Math.min(60, Math.max(10, longest + 2));
  });
  const row = (cells: string[], r: number, style: number) =>
    `<row r="${r}">${cells
      .map((value, c) => `<c r="${columnName(c)}${r}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`)
      .join("")}</row>`;
  const lastCell = `${columnName(Math.max(0, table.header.length - 1))}${table.rows.length + 1}`;
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` +
    `<sheetData>${row(table.header, 1, 1)}${table.rows.map((cells, i) => row(cells, i + 2, 2)).join("")}</sheetData>` +
    `<autoFilter ref="A1:${lastCell}"/>` +
    "</worksheet>"
  );
}

/** A one-sheet .xlsx: bold header row, frozen and filterable, with wrapped text cells. */
export function toXlsx(table: ExportTable, sheetName = "Action items"): Uint8Array {
  const encode = (text: string) => new TextEncoder().encode(text);
  const name = xmlText(sheetName.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Sheet1");
  return zipStore([
    {
      name: "[Content_Types].xml",
      data: encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
          "</Types>",
      ),
    },
    {
      name: "_rels/.rels",
      data: encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
          "</Relationships>",
      ),
    },
    {
      name: "xl/workbook.xml",
      data: encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          `<sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets>` +
          `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${name.replace(/'/g, "''")}'!$A$1:$${columnName(Math.max(0, table.header.length - 1))}$${table.rows.length + 1}</definedName></definedNames>` +
          "</workbook>",
      ),
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
          '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
          "</Relationships>",
      ),
    },
    {
      name: "xl/styles.xml",
      data: encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
          '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
          '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
          '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
          '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
          '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>' +
          '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
          "</styleSheet>",
      ),
    },
    { name: "xl/worksheets/sheet1.xml", data: encode(sheetXml(table)) },
  ]);
}

/** "open-longer-than-72-hours-2026-10-19.csv" */
export function exportFilename(title: string, extension: string, now: Date): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return `${slug || "action-items"}-${date}.${extension}`;
}

export function download(filename: string, data: string | Uint8Array, type: string): void {
  // zipStore's bytes sit on a plain ArrayBuffer; the cast only satisfies the DOM typing.
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Let the browser start the download before the URL is released.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
