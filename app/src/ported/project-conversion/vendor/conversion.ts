// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/capex-rm-project-conversion/static/script.ts:
// the conversion window (project type, then status, then a summary with the new ticket number and a
// confirmation box) and the outstanding change order window in front of it. The classic endpoint
// /b/projectConversion decides every option and re-checks every choice, so nothing here is trusted.
//
// Port changes: the page is passed in (no page globals); the new project opens in this site; the styles
// are in ../styles.css under the pcv-swal container; placing the button, the Linked card and the
// ticket number history is done by the form (../Conversion.tsx), not by moving rows.
import SweetAlert from 'sweetalert2'
import 'sweetalert2/dist/sweetalert2.min.css'
import { closeWait, popupWait } from '../../project-contracting/mount'
import { carrySubStatus, SubStatusError } from '../../../lib/subStatus'
import { statusBadgeHtml } from '../../project-contracting/vendor/statusBadge'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Swal: any = SweetAlert

export interface ConversionPage {
  /** The property record. */
  recordId: string
  /** The project or R&M item. */
  entryId: string
  /** Opens the new project from the classic link the endpoint answers with. */
  openProject: (classicUrl: string) => void
}

let page: ConversionPage

/** The project page went away: close its window. */
export function closeConversion(): void {
  if (document.querySelector('.pcv-swal')) Swal.close()
}

const EP = "/b/projectConversion";

interface Opt { value: string; label: string }
interface TypeOpt extends Opt { ticketNumber: string }
interface Options {
  from: "capex" | "rm";
  toLabel: string;
  fromLabel: string;
  ticketNumber: string;
  currentStatus: Opt;
  confirmLine: string;
  resuming: boolean;
  types: TypeOpt[];
  status: { allowed: Opt[]; preselect: string; locked: boolean };
}

interface OutstandingCo { id: string; number: string; description: string; cost: number; status?: string; statusLabel: string; contractorSubmitted: boolean }
/** `options` answers this instead while a change order is outstanding. */
interface Blocked { outstanding: OutstandingCo[]; message: string; canCancelChangeOrders: boolean }

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const qs = (action: string) =>
  `${EP}?${new URLSearchParams({ action, propertyId: page.recordId, entryId: page.entryId }).toString()}`;

async function getJson(url: string, init?: RequestInit): Promise<any> {
  const res = await fetch(url, init);
  const text = await res.text();
  let json: any;
  try { json = JSON.parse(text); } catch (e) { throw new Error(`Unexpected response (${res.status})`); }
  if (!res.ok || json?.success === false) throw new Error(json?.error || `Request failed (${res.status})`);
  return json;
}

const post = (url: string, body: unknown) =>
  getJson(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const head = (title: string, sub: string) =>
  `<div class="pcvHead"><div class="pcvH">${esc(title)}</div><div class="pcvSub">${esc(sub)}</div></div>`;

// Older SweetAlert2 builds (the R&M page loads 8.x) have no `isConfirmed`; a dismissal sets `dismiss`.
const confirmed = (r: any): boolean => !!r && !r.dismiss && (r.isConfirmed === true || (r.isConfirmed === undefined && r.value !== undefined));
/** "back" for the Go back button, "close" for the X / Esc / backdrop. */
const outcome = (r: any): "ok" | "back" | "close" => (confirmed(r) ? "ok" : r?.dismiss === "cancel" ? "back" : "close");

const swalBase = {
  showCancelButton: true,
  showCloseButton: true,
  reverseButtons: true,
  buttonsStyling: false,
  focusConfirm: false,
  width: 460,
  customClass: { container: "pcv-swal", popup: "pcvPopup", actions: "pcvActions", confirmButton: "pcvBtn pcvBtnPrimary", cancelButton: "pcvBtn pcvBtnSecondary" },
};

/** An error, in the same dialog style, with its OK on the right. */
function notice(title: string, sub: string, err: unknown) {
  const text = err instanceof Error ? err.message : String(err);
  return Swal.fire({
    ...swalBase,
    showCancelButton: false,
    html: `${head(title, sub)}<div class="pcvBody"><div class="pcvWarn" role="alert" style="margin-top:0">${esc(text)}</div></div>`,
    confirmButtonText: "OK",
  });
}

/** SweetAlert2 8.x, the version this site bundles. */
const opened = (fn: () => void) => ({ onOpen: fn });
const closed = (fn: () => void) => ({ onAfterClose: fn });

async function askType(o: Options, current: string): Promise<{ step: "ok" | "back" | "close"; value?: string }> {
  const note = o.resuming ? `<div class="pcvNote">A previous conversion of this project did not finish. Converting again finishes it.</div>` : "";
  const r = await Swal.fire({
    ...swalBase,
    html: `${head(`Convert to ${o.toLabel}`, `${o.fromLabel} ${o.ticketNumber}`)}<div class="pcvBody">${note}
      <label class="pcvQ" for="pcvType">What project type would you like to convert to?</label>
      <select id="pcvType"><option value="">Choose a type</option>${o.types
        .map((t) => `<option value="${esc(t.value)}" ${t.value === current || o.resuming ? "selected" : ""}>${esc(t.label)}</option>`).join("")}</select>
      <div class="pcvMeta">Save any changes on this page first: converting opens the new project.</div></div>`,
    confirmButtonText: "Next",
    cancelButtonText: "Cancel",
    preConfirm: () => {
      const v = (document.getElementById("pcvType") as HTMLSelectElement).value;
      if (!v) { Swal.showValidationMessage("Choose a project type."); return false; }
      return v;
    },
  });
  // Cancel on the first step closes the window.
  const step = outcome(r);
  return { step: step === "back" ? "close" : step, value: r?.value };
}

type StatusMode = "carry" | "resubmit" | "specific" | "";
/** The last choice on the Status step, kept when the user goes back to it. */
let statusMode: StatusMode = "";

const badge = (value: string) => statusBadgeHtml("project", value);
const statusChange = (from: string, to: string) =>
  to ? `${badge(from)}<span class="pcvArrow">→</span>${badge(to)}` : `${badge(from)}<span class="pcvArrow">→</span><span class="pcvHint">Choose an option</span>`;

/**
 * Carry over (same status and approvals), open for resubmission (Proposed – not submitted), or a
 * specific earlier status. A Proposed project has nothing to choose and keeps its status.
 */
async function askStatus(o: Options, type: TypeOpt, current: string): Promise<{ step: "ok" | "back" | "close"; value?: string }> {
  const now = o.currentStatus.value;
  const proposed = now === "proposed";
  const c = o.status;
  // A conversion that stopped after its first commit finishes with the status it already gave the new project.
  const fixed = o.resuming ? c.allowed[0]?.value || "" : "";
  const canCarry = c.allowed.some((s) => s.value === now);
  const canResubmit = !c.locked && c.allowed.some((s) => s.value === "proposed");
  const specificOptions = c.allowed.filter((s) => s.value !== "proposed" || !canResubmit);
  const pickValue = statusMode === "specific" && current ? current : (c.preselect || specificOptions[0]?.value || "");
  const choice = (mode: StatusMode, title: string, sub: string) =>
    `<label class="pcvChoice" data-mode="${mode}"><input type="radio" name="pcvMode" value="${mode}" ${statusMode === mode ? "checked" : ""}>
      <div><b>${esc(title)}</b><span>${esc(sub)}</span></div></label>`;
  const choices = fixed
    ? `<div class="pcvCallout" role="note">This finishes an earlier conversion of this project, which already set the new project's status.</div>`
    : proposed
    ? `<div class="pcvCallout" role="note">This project hasn't been submitted yet. Its status will carry over to the converted project.</div>`
    : `${canCarry ? choice("carry", "Carry over existing status and approvals", `Stays ${o.currentStatus.label}. Approvals and approvers stay the same.`) : ""}
       ${canResubmit ? choice("resubmit", "Open for resubmission", "Moves to Proposed – not submitted. Approvals start again when it is resubmitted.") : ""}
       ${c.locked || !specificOptions.length ? "" : `<button type="button" class="pcvSpecific" aria-expanded="${statusMode === "specific"}" aria-controls="pcvPicker"><span class="pcvChev" aria-hidden="true"></span>Set a specific status instead</button>
       <div class="pcvPicker" id="pcvPicker" ${statusMode === "specific" ? "" : "hidden"}>
         <label for="pcvStatus">Move to status</label>
         <select id="pcvStatus">${specificOptions.map((s) => `<option value="${esc(s.value)}" ${s.value === pickValue ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select>
         <div class="pcvHint">Only the current status or an earlier one can be chosen.</div>
       </div>`}
       ${c.locked ? `<div class="pcvMeta">A project at Completed, pending verification or later keeps its status.</div>` : ""}`;
  const chosen = (): string => {
    if (fixed) return fixed;
    if (proposed) return "proposed";
    if (statusMode === "carry") return now;
    if (statusMode === "resubmit") return "proposed";
    if (statusMode === "specific") return (document.getElementById("pcvStatus") as HTMLSelectElement | null)?.value || "";
    return "";
  };
  const r = await Swal.fire({
    ...swalBase,
    html: `${head("Status", "What should happen to the status and approvals?")}<div class="pcvBody">${choices}
      <div class="pcvSumCard">
        <div class="pcvSumRow"><div class="pcvSumLabel">Project</div><div class="pcvSumVal">${esc(o.fromLabel)} ${esc(o.ticketNumber)}<span class="pcvArrow">→</span>${esc(o.toLabel)}: ${esc(type.label)}</div></div>
        <div class="pcvSumRow pcvGap"><div class="pcvSumLabel">Status</div><div class="pcvSumVal" id="pcvStatusAfter"></div></div>
      </div></div>`,
    confirmButtonText: "Next",
    cancelButtonText: "Go back",
    ...opened(() => {
      const button = Swal.getConfirmButton && Swal.getConfirmButton();
      const radios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="pcvMode"]'));
      const toggle = document.querySelector<HTMLButtonElement>(".pcvSpecific");
      const picker = document.getElementById("pcvPicker");
      const render = () => {
        document.querySelectorAll<HTMLElement>(".pcvChoice").forEach((el) => el.classList.toggle("pcvOn", el.dataset.mode === statusMode));
        const to = chosen();
        const after = document.getElementById("pcvStatusAfter");
        if (after) after.innerHTML = statusChange(now, to);
        if (button) button.disabled = !to;
      };
      radios.forEach((radio) => radio.addEventListener("change", () => {
        statusMode = radio.value as StatusMode;
        if (picker) picker.hidden = true;
        toggle?.setAttribute("aria-expanded", "false");
        render();
      }));
      toggle?.addEventListener("click", () => {
        const open = toggle.getAttribute("aria-expanded") !== "true";
        toggle.setAttribute("aria-expanded", String(open));
        if (picker) picker.hidden = !open;
        if (open) { statusMode = "specific"; radios.forEach((radio) => { radio.checked = false; }); }
        else if (statusMode === "specific") statusMode = "";
        render();
      });
      document.getElementById("pcvStatus")?.addEventListener("change", render);
      render();
    }),
    preConfirm: () => {
      const v = chosen();
      if (!v) { Swal.showValidationMessage("Choose what happens to the status."); return false; }
      return v;
    },
  });
  return { step: outcome(r), value: r?.value };
}

async function confirmSummary(o: Options, type: TypeOpt, status: string): Promise<"ok" | "back" | "close"> {
  const row = (label: string, value: string) =>
    `<div class="pcvSumRow"><div class="pcvSumLabel">${label}</div><div class="pcvSumVal">${value}</div></div>`;
  const r = await Swal.fire({
    ...swalBase,
    html: `${head("Review the conversion", "Make sure everything looks right before continuing.")}<div class="pcvBody">
      <div class="pcvSumCard">
        ${row("Project", `${esc(o.fromLabel)} ${esc(o.ticketNumber)}`)}
        ${row("Converts to", `${esc(o.toLabel)}: ${esc(type.label)}<span class="pcvTag">New type</span>`)}
        <div class="pcvSumSep"></div>
        ${row("New number", esc(type.ticketNumber))}
        ${row("Status", statusChange(o.currentStatus.value, status))}
      </div>
      <div class="pcvWarn" role="alert">${esc(o.confirmLine)}</div>
      <label class="pcvCheck"><input type="checkbox" id="pcvUnderstand"> I understand this cannot be undone</label></div>`,
    confirmButtonText: "Convert project",
    cancelButtonText: "Go back",
    // The confirm button stays disabled until the box is ticked: the one deliberate click.
    ...opened(() => {
      const box = document.getElementById("pcvUnderstand") as HTMLInputElement | null;
      const button = Swal.getConfirmButton && Swal.getConfirmButton();
      if (!box || !button) return;
      button.disabled = true;
      box.addEventListener("change", () => { button.disabled = !box.checked; });
    }),
    preConfirm: () => {
      if (!(document.getElementById("pcvUnderstand") as HTMLInputElement | null)?.checked) {
        Swal.showValidationMessage("Tick the box to confirm.");
        return false;
      }
      return true;
    },
  });
  return outcome(r);
}

/**
 * The new project keeps the sub status. The project is already converted, so a failure only says so.
 * A 404 is an organization without sub statuses.
 */
async function carry(projectId: string) {
  try {
    await carrySubStatus(projectId, page.entryId);
  } catch (err) {
    if (err instanceof SubStatusError && err.status === 404) return;
    closeWait();
    await notice("Sub status not copied", "The project was converted. Set the sub status on the new project by hand.", err);
  }
}

async function runConversion(type: TypeOpt, status: string) {
  popupWait("Converting");
  try {
    const done = await post(`${EP}?action=convert`, { propertyId: page.recordId, entryId: page.entryId, destType: type.value, status });
    await carry(String(done.entryId || ""));
    closeWait();
    page.openProject(String(done.url || ""));
  } catch (err) {
    closeWait();
    notice("Conversion not finished", "If the new project was already created, converting again finishes it.", err);
  }
}

const CO_SECTION = ".changeOrderHeader";
function showChangeOrders() {
  // The open change order notice sits just above the heading; land on it when it's there.
  const section = document.querySelector<HTMLElement>(".coGateBanner") ?? document.querySelector<HTMLElement>(CO_SECTION);
  if (!section) return;
  // Clear the top bar and the menu bar, which stay at the top as the page scrolls.
  const barHeight = (sel: string) => document.querySelector<HTMLElement>(sel)?.offsetHeight ?? 0;
  section.style.scrollMarginTop = `${barHeight(".topnav") + barHeight(".mainnav") + 16}px`;
  section.scrollIntoView({ behavior: "smooth", block: "start" });
}
const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** The outstanding change orders. Answers the one to cancel, "view" for View change orders, or null. */
async function askOutstanding(b: Blocked): Promise<OutstandingCo | "view" | null> {
  let pick: OutstandingCo | "view" | null = null;
  const items = b.outstanding
    .map((co, i) => `<li class="pcvCo"><div class="pcvCoInfo">
        <div class="pcvCoTop"><span>${esc(co.number)}</span><span>${esc(money(co.cost))}</span><span class="pcvCoStatus${co.status === "notSubmitted" ? " pcvCoStatus-plain" : ""}">${esc(co.statusLabel)}</span></div>
        <div class="pcvCoDesc">${esc(co.description)}</div></div>
        ${b.canCancelChangeOrders ? `<button type="button" class="pcvBtn pcvBtnStop pcvCoCancel" data-i="${i}" aria-label="Cancel change order ${esc(co.number)}">Cancel change order</button>` : ""}</li>`)
    .join("");
  // The section is missing without change order access, or at a status that hides it.
  const view = document.querySelector(CO_SECTION) ? `<a href="#" class="pcvCoView">View change orders</a>` : "";
  await Swal.fire({
    ...swalBase,
    width: 560,
    showCancelButton: false,
    html: `${head("Outstanding change order", "This project cannot be converted yet.")}<div class="pcvBody">
      <div class="pcvCallout" role="alert">${esc(b.message)}</div><ul class="pcvCoList">${items}</ul>${view}</div>`,
    confirmButtonText: "Close",
    ...opened(() => {
      const choose = (value: OutstandingCo | "view") => { pick = value; Swal.close(); };
      document.querySelectorAll<HTMLButtonElement>(".pcvCoCancel").forEach((button) =>
        button.addEventListener("click", () => choose(b.outstanding[Number(button.dataset.i)])));
      document.querySelector(".pcvCoView")?.addEventListener("click", (ev) => { ev.preventDefault(); choose("view"); });
    }),
    // SweetAlert restores the focus and scroll position when its close animation ends; scroll after that.
    ...closed(() => { if (pick === "view") showChangeOrders(); }),
  });
  return pick;
}

async function confirmCancel(co: OutstandingCo): Promise<boolean> {
  const what = co.contractorSubmitted ? "The contractor's submitted change order will be cancelled." : "This change order will be cancelled.";
  const r = await Swal.fire({
    ...swalBase,
    html: `${head("Cancel change order", `${co.number}, ${money(co.cost)}`)}<div class="pcvBody"><div class="pcvWarn" role="alert" style="margin-top:0">${esc(what)}</div></div>`,
    confirmButtonText: "Cancel change order",
    cancelButtonText: "Go back",
    customClass: { ...swalBase.customClass, confirmButton: "pcvBtn pcvBtnStop" },
  });
  return confirmed(r);
}

/** The window's options, or null once an error has been shown. */
async function loadOptions(): Promise<Options | Blocked | null> {
  popupWait("Loading");
  try {
    const o = await getJson(qs("options"));
    closeWait();
    return o;
  } catch (err) {
    closeWait();
    notice("Cannot convert", "This project cannot be converted right now.", err);
    return null;
  }
}

/**
 * Loads the window's options. While a change order is outstanding it shows those instead; cancelling
 * the last one continues into the window. Null when the user stops or an error was shown.
 */
async function readyToConvert(): Promise<Options | null> {
  let o = await loadOptions();
  while (o && "outstanding" in o) {
    const pick = await askOutstanding(o);
    if (!pick || pick === "view") return null;
    if (!(await confirmCancel(pick))) continue;
    popupWait("Cancelling change order");
    try {
      await post("/b/changeOrders", { action: "cancel", id: pick.id });
      closeWait();
    } catch (err) {
      closeWait();
      await notice("Change order not cancelled", `${pick.number} could not be cancelled.`, err);
    }
    o = await loadOptions();
  }
  return o;
}

/** Opens the conversion window for a project. */
export async function startConversion(target: ConversionPage): Promise<void> {
  page = target;
  const o = await readyToConvert();
  if (!o) return;
  // Go back returns to the previous step with the choice kept.
  statusMode = "";
  let step = 0;
  let typeValue = "";
  let status = "";
  while (step >= 0 && step <= 2) {
    if (step === 0) {
      const r = await askType(o, typeValue);
      if (r.step !== "ok") return;
      if ((r.value || "") !== typeValue) status = "";
      typeValue = r.value || "";
      step = 1;
    } else if (step === 1) {
      const type = o.types.find((t) => t.value === typeValue);
      if (!type) return;
      const r = await askStatus(o, type, status);
      if (r.step === "close") return;
      if (r.step === "back") { step = 0; continue; }
      status = r.value || "";
      step = 2;
    } else {
      const type = o.types.find((t) => t.value === typeValue);
      if (!type) return;
      const r = await confirmSummary(o, type, status);
      if (r === "close") return;
      if (r === "back") { step = 1; continue; }
      await runConversion(type, status);
      return;
    }
  }
}
