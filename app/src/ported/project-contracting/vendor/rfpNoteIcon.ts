// GitSite port of faciliq-relate-apps apps/merge-reports/vanilla/shared/rfpNoteIcon.ts.
// RFP-level bids: the note icon beside an RFP bid (bid notes) and beside a
// Rejected / Cancelled pill (the reason). The servers print
//   <button type="button" class="rfpBidNotesBtn" data-notes="…" data-title="…">…svg…</button>
// (contract-project-capex-merge, contract-project-rm-merge, global-rfpagreements,
// contractor-rfp-buttons); this module styles it once and opens the text in a popup.
// Injects its own prefixed <style> once and binds one document listener, so several reports on one
// page can all call it.

declare const Swal: any;

const STYLE_ID = "rfpNoteIconStyle";

const CSS = `
.rfpBidNotesBtn { display: inline-flex; align-items: center; vertical-align: middle; margin-left: 6px; padding: 2px; border: 0; border-radius: 3px; background: transparent; color: #0664BA; cursor: pointer; }
.rfpBidNotesBtn:hover { color: #033D72; background: #EFF6FE; }
.rfpBidNotesBtn:focus-visible { outline: 2px solid #59ADFA; outline-offset: 1px; }
.rfpBidNotesText { text-align: left; color: #1B2F4E; font-size: 14px; white-space: pre-wrap; word-break: break-word; }
.rfpBidNowrap { white-space: nowrap; }
.rfpEarlierHint { margin-left: 4px; color: #5B6B7C; font-size: 11px; font-style: italic; }
/* Active RFP box + Earlier RFPs list (property and contractor sides). */
.rfpGroups .rfpActiveBox { margin: 6px 0 12px; padding: 12px 16px; background: #EFF6FE; border: 1px solid #C9E4FD; border-left: 4px solid #0664BA; border-radius: 10px; }
.rfpGroups .rfpEarlierBox { margin: 0 0 8px; padding: 0 2px; }
.rfpGroups .rfpGroupTitle { margin: 0 0 8px; color: #1B2F4E; font-size: 13px; font-weight: 700; }
.rfpGroups .rfpEarlierBox .rfpGroupTitle { color: #5B6B7C; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
.rfpGroups .rfpGroupBlurb { margin: 0 0 10px; color: #1B2F4E; font-size: 13px; }
.rfpGroups .rfpGroupEmpty { margin: 0; color: #5B6B7C; font-size: 13px; font-style: italic; }
.rfpGroups .rfpActiveBox table.table { margin-bottom: 0; background: #fff; }
.rfpGroups .rfpEarlierBox table.table td { color: #5B6B7C; }
.rfpGroups .rfpEarlierBox table.table td a { color: #0664BA; }
.rfpGroups table.rfpContractorTable th:last-child, .rfpGroups table.rfpContractorTable td:last-child { text-align: right; white-space: nowrap; }
.rfpReplacedPill { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #F2F1EE; color: #5B6B7C; font-size: 11px; font-weight: 600; white-space: nowrap; }
`;

export function bootRfpNoteIcons(): void {
  const w = window as Window & { __rfpNoteIconsBound?: boolean };
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  if (w.__rfpNoteIconsBound) return;
  w.__rfpNoteIconsBound = true;
  document.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement | null)?.closest?.(".rfpBidNotesBtn") as HTMLElement | null;
    if (!btn) return;
    e.preventDefault();
    const box = document.createElement("div");
    box.className = "rfpBidNotesText";
    box.textContent = btn.dataset.notes || "";
    Swal.fire({
      title: btn.dataset.title || "Notes",
      html: box,
      width: 480,
      confirmButtonText: "Close",
      confirmButtonColor: "#0664BA",
    });
  });
}
