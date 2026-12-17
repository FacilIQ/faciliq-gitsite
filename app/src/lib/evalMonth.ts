// The month a site evaluation is for (siteAuditForm.evaluationMonth, text "yyyy-MM"). Pure helpers,
// copied from faciliq-relate-apps lib/site-eval-month/evalMonth.ts (keep the two the same).

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function isMonth(value: unknown): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value == null ? "" : value).trim());
}

/** "2026-06" as "June 2026"; "" for anything else. */
export function monthLabel(month: unknown): string {
  if (!isMonth(month)) return "";
  const [year, number] = String(month).trim().split("-");
  return `${MONTH_NAMES[Number(number) - 1]} ${year}`;
}

/** The saved month, or the month of the evaluation's Date (creationDate) when none was picked. */
export function effectiveMonth(saved: unknown, creationDateIso: unknown): string {
  if (isMonth(saved)) return String(saved).trim();
  const fromDate = String(creationDateIso == null ? "" : creationDateIso).trim().slice(0, 7);
  return isMonth(fromDate) ? fromDate : "";
}

/**
 * Months the picker offers: every month of last year and this year, oldest first. A saved month
 * outside those two years is kept as a choice, so saving an older evaluation does not lose it.
 */
export function monthChoices(thisYear: number, saved: unknown): string[] {
  const months: string[] = [];
  for (const year of [thisYear - 1, thisYear]) {
    for (let number = 1; number <= 12; number++) months.push(`${year}-${number < 10 ? "0" : ""}${number}`);
  }
  const kept = isMonth(saved) ? String(saved).trim() : "";
  if (kept && months.indexOf(kept) === -1) months.push(kept);
  return months.sort();
}

/** The months in a list of rows, newest first, each once. */
export function monthsNewestFirst(months: readonly string[]): string[] {
  return months.filter((month, i) => isMonth(month) && months.indexOf(month) === i).sort().reverse();
}
