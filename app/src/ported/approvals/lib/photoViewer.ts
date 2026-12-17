// Photo popup: thumbnails of every photo, and one photo enlarged with Previous / Next. PDFs and other files
// are tiles that open in a new tab. Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/photoViewer.ts.
// GitSite: file addresses point at the classic site (see loadCardPhotos in approvalCards.ts).

export interface ViewerPhoto {
  id: string;
  name: string;
  url: string;
  /** "" to show the full image in the grid. */
  thumbUrl: string;
  /** "PDF", "DOCX"…: a file tile that opens in a new tab. "" for an image. */
  fileType: string;
  /** The contractor's name on a contractor's photo, otherwise the person who added it. */
  by: string;
  contractor: boolean;
  date: string;
}

export interface PhotoViewerOptions {
  title: string;
  load: () => Promise<ViewerPhoto[]>;
}

const STYLE_ID = "photoViewerStyles";

// Above the Feedback button and its hint (z-index 99990), which would otherwise cover Next.
const CSS = `
.pvOverlay { position: fixed; inset: 0; z-index: 99995; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(15, 23, 42, .45); }
.pvDialog { box-sizing: border-box; display: flex; flex-direction: column; width: 100%; max-width: 860px; max-height: calc(100vh - 32px); border-radius: 10px; background: #fff; box-shadow: 0 12px 40px rgba(15, 23, 42, .3); color: #1B2F4E; font-size: 14px; }
.pvHead { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px 20px 12px; border-bottom: 1px solid #E2E7EC; }
.pvTitle { font-size: 17px; font-weight: 700; }
.pvBtn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 7px 13px; border: 1px solid #C9E4FD; border-radius: 6px; background: #EFF6FE; color: #0664BA; font: inherit; font-size: 14px; font-weight: 600; white-space: nowrap; cursor: pointer; }
.pvBtn:hover:not(:disabled) { background: #C9E4FD; color: #033D72; }
.pvBtn:disabled { opacity: .6; cursor: default; }
.pvBtn:focus-visible, .pvTile:focus-visible { outline: 2px solid #0664BA; outline-offset: 2px; }
.pvBody { flex: 1 1 auto; min-height: 120px; overflow: auto; padding: 16px 20px 20px; }
.pvGrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px; }
.pvTile { box-sizing: border-box; display: block; width: 100%; padding: 0; overflow: hidden; border: 1px solid #E2E7EC; border-radius: 8px; background: #fff; color: #1B2F4E; font: inherit; text-align: left; text-decoration: none; cursor: pointer; }
.pvTile:hover { border-color: #0664BA; color: #1B2F4E; text-decoration: none; }
.pvThumb { display: flex; align-items: center; justify-content: center; width: 100%; height: 130px; background: #F2F1EE; }
.pvTile img.pvThumb { display: block; object-fit: cover; }
.pvPdf { padding: 2px 8px; border: 1px solid #C9E4FD; border-radius: 999px; background: #EFF6FE; color: #0664BA; font-size: 12px; font-weight: 700; }
.pvMeta { display: block; padding: 8px 10px; font-size: 12px; }
.pvBy { display: block; overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.pvSub { display: block; overflow: hidden; color: #5B6B7C; text-overflow: ellipsis; white-space: nowrap; }
.pvStage { display: flex; align-items: center; justify-content: center; height: 60vh; border-radius: 8px; background: #F2F1EE; }
.pvStage img { display: block; width: 100%; height: 100%; min-width: 0; object-fit: scale-down; }
.pvBar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-top: 12px; }
.pvInfo { min-width: 0; max-width: 100%; }
.pvNav { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.pvCount { color: #5B6B7C; font-size: 13px; white-space: nowrap; }
.pvNote { padding: 14px 16px; border: 1px dashed #E2E7EC; border-radius: 8px; color: #5B6B7C; font-size: 13px; }
@media (max-width: 767px) { .pvGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .pvStage { height: 45vh; } }
`;

function esc(value: unknown): string {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** "Contractor" follows a contractor's name, so their photos stand apart from the property's. */
export function uploaderText(photo: Pick<ViewerPhoto, "by" | "contractor">): string {
  return photo.contractor ? `${photo.by || "Unknown"} (Contractor)` : photo.by || "Property";
}

export function gridHtml(photos: ViewerPhoto[]): string {
  if (!photos.length) return '<div class="pvNote">No photos on this project.</div>';
  return `<div class="pvGrid">${photos
    .map((p) => {
      const meta = `<span class="pvMeta"><span class="pvBy" title="${esc(uploaderText(p))}">${esc(uploaderText(p))}</span><span class="pvSub">${esc(p.date)}</span><span class="pvSub" title="${esc(p.name)}">${esc(p.name)}</span></span>`;
      return p.fileType
        ? `<a class="pvTile" href="${esc(p.url)}" target="_blank" rel="noopener"><span class="pvThumb"><span class="pvPdf">${esc(p.fileType)}</span></span>${meta}</a>`
        : `<button type="button" class="pvTile" data-photo="${esc(p.id)}"><img class="pvThumb" src="${esc(p.thumbUrl || p.url)}" alt="${esc(p.name)}" loading="lazy">${meta}</button>`;
    })
    .join("")}</div>`;
}

export function openPhotoViewer({ title, load }: PhotoViewerOptions): void {
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  const opener = document.activeElement as HTMLElement | null;
  const root = document.createElement("div");
  root.className = "pvOverlay";
  root.innerHTML = `<div class="pvDialog" role="dialog" aria-modal="true" aria-labelledby="pvTitle">
    <div class="pvHead"><div class="pvTitle" id="pvTitle">Photos: ${esc(title)}</div><button type="button" class="pvBtn pvClose">Close</button></div>
    <div class="pvBody" aria-live="polite"><div class="pvNote">Loading photos…</div></div>
  </div>`;
  document.body.appendChild(root);
  const body = root.querySelector<HTMLElement>(".pvBody")!;

  let photos: ViewerPhoto[] = [];
  /** The photos Previous / Next move through: every image, no file tiles. */
  let images: ViewerPhoto[] = [];
  let at = -1;

  const close = () => {
    document.removeEventListener("keydown", onKey, true);
    root.remove();
    opener?.focus?.({ preventScroll: true });
  };

  const showGrid = () => {
    const from = at >= 0 ? images[at].id : "";
    at = -1;
    body.innerHTML = gridHtml(photos);
    body.querySelectorAll<HTMLButtonElement>("button.pvTile").forEach((tile) => {
      tile.addEventListener("click", () => showImage(images.findIndex((p) => p.id === tile.dataset.photo)));
      if (from && tile.dataset.photo === from) tile.focus();
    });
  };

  const showImage = (index: number, focus = ".pvNext") => {
    if (index < 0 || index >= images.length) return;
    at = index;
    const p = images[at];
    body.innerHTML = `<div class="pvStage"><img src="${esc(p.url)}" alt="${esc(p.name)}"></div>
      <div class="pvBar">
        <div class="pvInfo"><span class="pvBy">${esc(uploaderText(p))}</span><span class="pvSub">${esc([p.date, p.name].filter(Boolean).join(" · "))}</span></div>
        <div class="pvNav">
          <button type="button" class="pvBtn pvAll">All photos</button>
          <button type="button" class="pvBtn pvPrev"${at === 0 ? " disabled" : ""}>Previous</button>
          <span class="pvCount">${at + 1} of ${images.length}</span>
          <button type="button" class="pvBtn pvNext"${at === images.length - 1 ? " disabled" : ""}>Next</button>
        </div>
      </div>`;
    body.querySelector(".pvAll")!.addEventListener("click", showGrid);
    body.querySelector(".pvPrev")!.addEventListener("click", () => showImage(at - 1, ".pvPrev"));
    body.querySelector(".pvNext")!.addEventListener("click", () => showImage(at + 1, ".pvNext"));
    const target = body.querySelector<HTMLButtonElement>(focus);
    (target && !target.disabled ? target : body.querySelector<HTMLButtonElement>(".pvAll"))!.focus();
  };

  function onKey(ev: KeyboardEvent): void {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return; // Alt+Left is the browser's Back
    if (ev.key === "Escape") {
      ev.stopPropagation();
      close();
    } else if (at >= 0 && ev.key === "ArrowLeft") showImage(at - 1, ".pvPrev");
    else if (at >= 0 && ev.key === "ArrowRight") showImage(at + 1, ".pvNext");
    else if (ev.key === "Tab") {
      // Keep the focus in the popup.
      const stops = Array.from(root.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)"));
      const edge = ev.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge || !root.contains(document.activeElement)) {
        ev.preventDefault();
        (ev.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
      }
    }
  }

  document.addEventListener("keydown", onKey, true);
  // A double-click on View photos lands its second click on the backdrop.
  const openedAt = Date.now();
  root.addEventListener("click", (ev) => {
    if (ev.target === root && Date.now() - openedAt > 500) close();
  });
  root.querySelector<HTMLButtonElement>(".pvClose")!.addEventListener("click", close);
  root.querySelector<HTMLButtonElement>(".pvClose")!.focus();

  load()
    .then((loaded) => {
      photos = loaded;
      images = loaded.filter((p) => !p.fileType);
      if (root.isConnected) showGrid();
    })
    .catch((e) => {
      console.log("[photo viewer] load failed", e);
      if (root.isConnected) body.innerHTML = '<div class="pvNote">Could not load the photos. Close this and try again.</div>';
    });
}
