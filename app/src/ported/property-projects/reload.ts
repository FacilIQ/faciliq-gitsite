// GitSite port of faciliq-relate-apps apps/merge-reports/vanilla/shared/propertyProjects/reload.ts:
// the range loader only. Classic re-requested the page and read its payload; here the tab reads the
// report endpoint (PropertyProjectsTab loadRows).
export type DateRange = { from: string; to: string };

export interface RangeLoaderHandlers<T> {
  /** A request starts. */
  start(): void;
  /** The newest range's data arrived. */
  apply(range: DateRange, data: T): void;
  /** The newest range failed; nothing newer is waiting. */
  fail(error: unknown): void;
  /** No request is running or waiting. */
  idle(): void;
}

/**
 * One request at a time, so the server saves ranges in the order they were picked. While one runs,
 * only the newest waiting range is kept; a response that a newer range has replaced is dropped.
 */
export function createRangeLoader<T>(fetchRange: (range: DateRange) => Promise<T>, handlers: RangeLoaderHandlers<T>): (range: DateRange) => void {
  let inFlight = false;
  let pending: DateRange | null = null;
  const run = (range: DateRange) => {
    inFlight = true;
    handlers.start();
    fetchRange(range)
      .then(
        (data) => {
          if (!pending) handlers.apply(range, data);
        },
        (error) => {
          if (!pending) handlers.fail(error);
        },
      )
      .finally(() => {
        const queued = pending;
        pending = null;
        inFlight = false;
        if (queued) run(queued);
        else handlers.idle();
      });
  };
  return (range) => {
    if (inFlight) pending = range;
    else run(range);
  };
}
