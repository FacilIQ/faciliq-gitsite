/**
 * Body scrollTop after the rows change with no cached view: the first row, unless the caller asked
 * to keep the place (a reload of the same list) and the view did not switch.
 */
export function scrollTopAfterRowsChange(keep: boolean, switchedView: boolean, liveScrollTop: number | null): number {
  return keep && !switchedView && liveScrollTop != null ? liveScrollTop : 0;
}
