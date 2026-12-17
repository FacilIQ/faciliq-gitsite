import { contractingSwal } from "../../project-contracting/mount";
import { absoluteClassic, spaPathOf } from "./links";

/*
 * Tile chooser (user-homepage-v2/static/script.ts): a Home tile whose URL field names several
 * destinations opens a dialog listing them. The server marks the tile data-role="tile-choose" and
 * lists its links in the page config (tileLinks).
 */

export type TileLinks = Record<string, { label: string; url: string }[]>;

interface SwalLike {
  fire: (params: Record<string, unknown>) => Promise<unknown>;
  close: () => void;
}

const CHOOSER_ARROW =
  '<svg class="fh2ChooseArrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Only http(s) and same-site paths. The server is the gate; this is a second check. */
export function safeTileUrl(url: string): boolean {
  return /^https?:\/\/\S+$/i.test(url) || /^\/(?!\/)\S*$/.test(url);
}

/** A same-site path is a classic page (this host serves none), unless it is already under /spa/. */
function hrefOf(url: string): string {
  return url.startsWith("/") && !spaPathOf(url) ? absoluteClassic(url) : url;
}

export function bindTileChooser(root: HTMLElement, tileLinks: TileLinks | undefined, esc: (v: any) => string): () => void {
  const swal = contractingSwal() as SwalLike;
  const open = (links: { label: string; url: string }[]): boolean => {
    const options = links.filter((link) => safeTileUrl(link.url));
    if (options.length < 2) return false;
    void swal.fire({
      title: "Choose a system to open",
      html: `
    <p class="fh2ChooseHint">Each option opens in a new tab.</p>
    <div class="fh2Choose">${options
      .map(
        (link) =>
          `<a class="fh2ChooseOpt" href="${esc(hrefOf(link.url))}" target="_blank" rel="noopener"><span><span class="fh2ChooseName">${esc(
            link.label,
          )}</span><span class="fh2ChooseSub">Opens ${esc(link.label)} in a new tab</span></span>${CHOOSER_ARROW}</a>`,
      )
      .join("")}</div>`,
      showConfirmButton: false,
      showCancelButton: true,
      cancelButtonText: "Cancel",
      cancelButtonColor: "#5b6b7c",
      onOpen: (popup: HTMLElement) => {
        // A pick opens its own new tab; close the chooser behind it.
        popup.addEventListener("click", (e) => {
          if ((e.target as HTMLElement).closest(".fh2ChooseOpt")) swal.close();
        });
      },
    });
    return true;
  };
  const onClick = (event: MouseEvent) => {
    const tile = (event.target as HTMLElement | null)?.closest<HTMLElement>('a[data-role="tile-choose"]');
    if (!tile || !root.contains(tile)) return;
    // Ctrl/Cmd/Shift/Alt/middle click keeps the browser's own behavior (the first link).
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const links = (tileLinks || {})[tile.dataset.tile || ""];
    if (links && links.length > 1 && open(links)) event.preventDefault();
  };
  // Capture: before the Home link handler, which leaves a prevented click alone.
  root.addEventListener("click", onClick, true);
  return () => root.removeEventListener("click", onClick, true);
}
