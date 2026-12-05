/**
 * The whole tab (every project, one remote read each) is loaded only when something asks for it.
 * Opening a report shows the server's first page and nothing more.
 */
export function fullSetEnabled(options: { initialComplete: boolean; requested: boolean; searchWaits: boolean }): boolean {
  if (options.initialComplete) return false;
  return options.requested || options.searchWaits;
}
