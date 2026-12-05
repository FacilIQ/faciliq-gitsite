/** Add finite numbers. Null, undefined, and NaN do not change the total. */
export function sumDefinedNumbers(values: Iterable<number | null | undefined>): number {
  let total = 0;
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) total += value;
  }
  return total;
}

/** Sum one column, skipping rows that are not loaded and values that are blank. */
export function sumColumn<T>(
  rows: readonly (T | null | undefined)[],
  read: (row: T) => number | null | undefined,
): number {
  return sumDefinedNumbers(
    (function* () {
      for (const row of rows) {
        yield row == null ? null : read(row);
      }
    })(),
  );
}
