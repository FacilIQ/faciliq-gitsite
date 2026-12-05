const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Convert a record date (MM/DD/YYYY or ISO) to yyyy-mm-dd for range compares. */
export function toIsoDate(value: string | null | undefined): string | null {
  const raw = value?.trim() ?? "";
  if (!raw) return null;

  const us = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) {
    return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  }

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  return null;
}

export function formatShortDate(iso: string): string {
  const [year, month, day] = iso.split("-").map((part) => Number(part));
  if (!year || !month || !day || month < 1 || month > 12) return iso;
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

export function formatDateRangeLabel(from: string, to: string, emptyLabel = "Date"): string {
  if (from && to) return `${formatShortDate(from)} – ${formatShortDate(to)}`;
  if (from) return `From ${formatShortDate(from)}`;
  if (to) return `Through ${formatShortDate(to)}`;
  return emptyLabel;
}

export function calendarYearRange(year: number): { from: string; to: string } {
  return {
    from: `${year}-01-01`,
    to: `${year}-12-31`,
  };
}

export function currentCalendarYear(): number {
  return new Date().getFullYear();
}


export function dateInRange(value: string, from: string, to: string): boolean {
  const iso = toIsoDate(value);
  if (!iso) return false;
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}
