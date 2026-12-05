/** @jsxImportSource preact */
import { Search } from "lucide-preact";
import { DEFAULT_PAGE_SIZE_OPTIONS } from "./constants";
import { columnWidthStyle } from "./columnWidths";
import { cellText, type TableColumn } from "./table";
import { useDataTable } from "./useDataTable";

interface DataTableProps<T extends Record<string, unknown>> {
  rows: T[];
  columns: TableColumn<T>[];
  rowId?: keyof T & string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  pageSizeOptions?: readonly number[];
}

export function DataTable<T extends Record<string, unknown>>({
  rows,
  columns,
  rowId = "id" as keyof T & string,
  searchPlaceholder = "Search...",
  emptyMessage = "No rows match your search.",
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
}: DataTableProps<T>) {
  const table = useDataTable(rows, columns);

  return (
    <div class="ap-table w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div class="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full sm:max-w-xs">
          <Search
            class="pointer-events-none absolute left-3 top-2.5 text-slate-400"
            size={20}
            strokeWidth={2}
            aria-hidden={true}
          />
          <input
            type="text"
            placeholder={searchPlaceholder}
            value={table.q}
            onInput={(e) => table.setSearch((e.currentTarget as HTMLInputElement).value)}
            class="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-10 pr-3 text-sm outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>
        <div class="flex items-center gap-2 text-sm" style="color:#64748b;">
          <label for="ap-pagesize">Rows</label>
          <select
            id="ap-pagesize"
            value={table.size}
            onChange={(e) => table.setPageSize(parseInt((e.currentTarget as HTMLSelectElement).value, 10))}
            class="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-indigo-400"
          >
            {pageSizeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div class="ap-table-scroll">
        <table class="border-collapse text-left text-sm">
          <thead class="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              {columns.map((col) =>
                col.sortable === false ? (
                  <th
                    key={col.key}
                    data-col={col.key}
                    style={columnWidthStyle(col)}
                    class="select-none whitespace-nowrap px-5 py-4"
                  >
                    {col.label}
                  </th>
                ) : (
                  <th
                    key={col.key}
                    data-col={col.key}
                    style={columnWidthStyle(col)}
                    class="cursor-pointer select-none whitespace-nowrap px-5 py-4 hover:text-slate-700"
                    onClick={() => table.toggleSort(col.key)}
                  >
                    {col.label}
                    {table.sortKey === col.key ? (table.sortDir > 0 ? " ▲" : " ▼") : ""}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            {table.pageRows.length ? (
              table.pageRows.map((row, i) => {
                const rowIndex = (table.from > 0 ? table.from - 1 : 0) + i;
                return (
                  <tr key={String(row[rowId])} class="hover:bg-indigo-50">
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        data-col={col.key}
                        style={columnWidthStyle(col)}
                        class="whitespace-nowrap px-5 py-4 text-slate-700"
                      >
                        {col.render ? col.render(row, rowIndex) : cellText(row[col.key])}
                      </td>
                    ))}
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={columns.length} class="px-5 py-12 text-center text-slate-400">
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div class="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p class="text-sm text-slate-500">
          Showing {table.from}–{table.to} of {table.total}
        </p>
        <div class="flex items-center gap-1">
          <button
            onClick={() => table.go(table.current - 1)}
            disabled={table.current <= 1}
            class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Prev
          </button>
          {table.pageButtons.map((button, i) =>
            button === "…" ? (
              <span key={`gap-${i}`} class="px-1 text-slate-400">
                …
              </span>
            ) : (
              <button
                key={button}
                onClick={() => table.go(button)}
                style="min-width:32px;"
                class={
                  "rounded-lg px-2.5 py-1.5 text-sm font-medium " +
                  (button === table.current
                    ? "ap-page-active bg-blue-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50")
                }
              >
                {button}
              </button>
            ),
          )}
          <button
            onClick={() => table.go(table.current + 1)}
            disabled={table.current >= table.pages}
            class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
