// Contractor Notes, ported from faciliq-relate-apps apps/merge-reports/vanilla/contractor-notes-merge
// (static/script.ts; shared/contractorNotesClient.ts and contractorNotesModel.ts copied beside it).
// Its server code runs in the Maestro (contractorEntryLists) and returns the same JSON block the
// classic page embeds. Port changes: mount() is exported and takes the data; the page does not start
// itself; the window timers and the visibilitychange listener are cleared by the returned stop().
// Contractor Notes, client (docs/contractor-notes.md). Draws the sections from the JSON the server
// wrote, and opens the shared compose dialog on "+ Note". New notes are prepended without a reload.
import {
  EYE_SVG,
  LOCK_SVG,
  bannerHtml,
  ensureNotesStyles,
  esc,
  formatNoteTime,
  openNoteComposer,
  type NoteJson,
} from "./contractorNotesClient";

type Side = "org" | "contractor";
type Audience = "internal" | "vendor";

export interface PageData {
  viewer: { side: Side; name: string };
  contractorId: string;
  contractorName: string;
  orgName: string;
  internal: NoteJson[] | null;
  vendor: NoteJson[];
  endpoint: string;
}

function rowHtml(n: NoteJson, data: PageData): string {
  const side =
    n.authorSide === "contractor" ? data.contractorName || "Contractor" : data.orgName || "Org";
  const pill = `<span class="cnSidePill cnSidePill${n.authorSide === "contractor" ? "Contractor" : "Org"}">${esc(side)}</span>`;
  const decision = n.decision
    ? `<div><span class="cnDecision cnDecision${n.decision === "Approved" ? "Approved" : "NotApproved"}">${esc(n.decision)}</span></div>`
    : "";
  return `
  <tr data-note="${esc(n.id)}">
    <td class="cnWhen">${esc(formatNoteTime(n.createdAt))}</td>
    <td class="cnFrom">${esc(n.author)}${pill}</td>
    <td class="cnNotified">${n.notified ? esc(n.notified) : "<span>—</span>"}</td>
    <td class="cnNote">${decision}${esc(n.text)}</td>
    <td class="cnReplyCell"><a href="#" class="cnReply" data-note="${esc(n.id)}">Reply</a></td>
  </tr>`;
}

function tableHtml(notes: NoteJson[], data: PageData): string {
  if (!notes.length) return `<div class="cnNone">No notes yet.</div>`;
  return `
  <div class="cnTableWrap">
    <table class="table table-striped table-condensed notesTable">
      <thead><tr><th>Date/Time</th><th>Created By</th><th>Recipients</th><th>Note</th><th><span class="sr-only">Reply</span></th></tr></thead>
      <tbody>${notes.map((n) => rowHtml(n, data)).join("")}</tbody>
    </table>
  </div>`;
}

function sectionHtml(
  audience: Audience,
  title: string,
  notes: NoteJson[],
  data: PageData,
  anchor: string,
): string {
  const icon = audience === "internal" ? LOCK_SVG : data.viewer.side === "org" ? EYE_SVG : "";
  const banner = data.viewer.side === "org" ? bannerHtml(audience) : "";
  const hint =
    data.viewer.side === "contractor"
      ? `<div class="hint">Messages between ${esc(data.contractorName || "you")} and ${esc(data.orgName || "the organization")}. Everyone at your company with access can read them; only the people you pick are notified.</div>`
      : "";
  return `
  <div class="cnSection cn${audience === "internal" ? "Internal" : "Vendor"}" id="${anchor}" data-audience="${audience}">
    <div class="relate_header">
      <div class="sectionHeader sectionRuleB">
        <div class="sectionTitle cnToggle"><span class="cnTwisty">&#9660;</span>${icon}<label>${esc(title)}</label></div>
        <div class="sectionBtn"><a class="btn btn-default cnAdd" href="#" role="button"><span class="boldPlus">+</span> Note</a></div>
      </div>
    </div>
    <div class="cnBody">
      ${banner}${hint}
      <div class="cnTable">${tableHtml(notes, data)}</div>
    </div>
  </div>`;
}

function readData(): PageData | null {
  const el = document.getElementById("contractorNotesData");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "") as PageData;
  } catch (e) {
    return null;
  }
}

export function mount(root: HTMLElement, data: PageData): () => void {
  ensureNotesStyles();
  const sections: string[] = [];
  if (data.viewer.side === "org") {
    if (data.internal) {
      sections.push(
        sectionHtml("internal", "Internal Notes", data.internal, data, "internalNotes"),
      );
    } else {
      sections.push(
        `<div class="cnSection cnInternalUnavailable"><div class="cnBanner cnBannerInternal">Internal Notes could not be loaded for your account.</div></div>`,
      );
    }
    sections.push(
      sectionHtml("vendor", "Vendor Correspondence", data.vendor, data, "vendorCorrespondence"),
    );
  } else {
    sections.push(sectionHtml("vendor", "Notes", data.vendor, data, "vendorCorrespondence"));
  }
  root.innerHTML = sections.join("");
  const lists: Record<Audience, NoteJson[]> = {
    internal: data.internal || [],
    vendor: data.vendor,
  };

  root.querySelectorAll<HTMLElement>(".cnSection").forEach((section) => {
    const audience = section.dataset.audience as Audience;
    const body = section.querySelector<HTMLElement>(".cnBody")!;
    const twisty = section.querySelector<HTMLElement>(".cnTwisty")!;
    section.querySelector(".cnToggle")!.addEventListener("click", () => {
      body.hidden = !body.hidden;
      twisty.innerHTML = body.hidden ? "&#9654;" : "&#9660;";
    });
    const compose = (replyTo?: { author: string }) =>
      openNoteComposer({
        contractorId: data.contractorId,
        audience,
        contractorName: data.contractorName,
        viewerSide: data.viewer.side,
        orgName: data.orgName,
        endpoint: data.endpoint,
        replyTo,
        onSent: (note) => {
          lists[audience] = [note, ...lists[audience]];
          section.querySelector(".cnTable")!.innerHTML = tableHtml(lists[audience], data);
          section
            .querySelector<HTMLElement>(`tr[data-note="${CSS.escape(note.id)}"]`)
            ?.classList.add("cnNew");
          body.hidden = false;
        },
      });
    section.querySelector(".cnAdd")!.addEventListener("click", (ev) => {
      ev.preventDefault();
      compose();
    });
    // Reply on a row: the composer, titled and addressed to that note's author.
    // Delegated, because the table is redrawn on every re-read.
    section.addEventListener("click", (ev) => {
      const link = (ev.target as HTMLElement).closest<HTMLElement>(".cnReply");
      if (!link) return;
      ev.preventDefault();
      const note = lists[audience].find((n) => n.id === link.dataset.note);
      compose(note ? { author: note.author } : undefined);
    });
  });

  // The server render can lag a note another session just wrote; the endpoint reads fresh.
  const refresh = (audience: Audience) => {
    const section = root.querySelector<HTMLElement>(`.cnSection[data-audience="${audience}"]`);
    if (!section) return;
    fetch(
      `${data.endpoint}?action=list&contractorId=${encodeURIComponent(data.contractorId)}&audience=${audience}`,
      { credentials: "same-origin" },
    )
      .then((res) => res.json())
      .then((body) => {
        if (!body || !body.ok || !Array.isArray(body.notes)) return;
        // Merge, never replace: a read that lags behind this page's own post must not erase it.
        const fresh = body.notes as NoteJson[];
        const seen = new Set(fresh.map((n) => n.id));
        const merged = fresh.concat(lists[audience].filter((n) => !seen.has(n.id)));
        merged.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        lists[audience] = merged;
        section.querySelector(".cnTable")!.innerHTML = tableHtml(lists[audience], data);
      })
      .catch(() => undefined);
  };
  const refreshAll = () =>
    (Object.keys(lists) as Audience[]).forEach((a) => {
      if (a === "internal" && !data.internal) return;
      refresh(a);
    });
  // The first read right after a page load can still miss a note another session wrote seconds
  // earlier (Config, 2026-10-30; once seen past 8 s in a run of the e2e spec, never in a direct
  // two-session probe), so read again a few times, and whenever the tab comes back.
  refreshAll();
  const timers = [2500, 8000, 15000].map((ms) => window.setTimeout(refreshAll, ms));
  const onVisible = () => {
    if (document.visibilityState === "visible") refreshAll();
  };
  document.addEventListener("visibilitychange", onVisible);

  // A notification link ends in #internalNotes or #vendorCorrespondence: scroll there once drawn.
  const target =
    location.hash === "#internalNotes" || location.hash === "#vendorCorrespondence"
      ? document.getElementById(location.hash.slice(1))
      : null;
  if (target) window.setTimeout(() => target.scrollIntoView({ block: "start" }), 50);
  return () => {
    timers.forEach((t) => window.clearTimeout(t));
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export { readData };
