// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/contractor-change-orders/static/script.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
const __spa = { reload: () => {}, isDirty: () => false, discardGate: () => Promise.resolve({ value: true }), classicUrl: (u) => u };
import { bindAssetPicker } from "./assetPicker";
const ENDPOINT = "/b/changeOrders";
const OWNER_TERMS = "Owner's Acknowledgment: The Owner acknowledges and agrees that this Change Order is subject to, and governed by, all terms and conditions of the original contract for this project. All terms and conditions of the original contract shall remain in full force and effect unless expressly modified in writing by this Change Order.";
const CONTRACTOR_TERMS = "Contract Terms and Conditions: The Contractor acknowledges and agrees that this Change Order is subject to, and governed by, all terms and conditions of the original contract for this project. All terms and conditions of the original contract shall remain in full force and effect unless expressly modified in writing by this Change Order.";
function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function money(n) {
  const v = Number(n || 0);
  return `$${v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}
function showBusy(message) {
  let overlay = document.getElementById("coStatusOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "coStatusOverlay";
    overlay.className = "co-status-overlay";
    overlay.innerHTML = `<div class="co-status-box" role="alertdialog" aria-live="assertive">
      <div class="co-status-spinner"></div>
      <div class="co-status-message"></div>
    </div>`;
    document.body.appendChild(overlay);
  }
  overlay.querySelector(".co-status-message").textContent = message;
}
function hideBusy() {
  document.getElementById("coStatusOverlay")?.remove();
}
const BUSY_MESSAGE = {
  cancelPreview: "Loading change order\u2026",
  view: "Loading change order\u2026",
  acknowledge: "Acknowledging change order\u2026",
  accept: "Accepting change order\u2026",
  reject: "Rejecting change order\u2026",
  rejectByProperty: "Rejecting change order\u2026",
  cancel: "Cancelling change order\u2026",
  deleteDraft: "Deleting change order\u2026",
  create: "Submitting change order\u2026",
  attachDocuments: "Attaching documents\u2026",
  createDraft: "Creating change order\u2026",
  updateDraft: "Saving change order\u2026",
  submit: "Submitting change order\u2026",
  decide: "Recording your decision\u2026"
};
async function post(action, data) {
  const busy = BUSY_MESSAGE[action];
  if (busy) showBusy(busy);
  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...data })
    });
  } catch (e) {
    hideBusy();
    throw e;
  }
  let body = {};
  try {
    body = await res.json();
  } catch {
    body = {};
  }
  if (!res.ok || !body.ok) {
    hideBusy();
    throw new Error(body.error || `${action} failed (${res.status})`);
  }
  if (action === "view" || action === "cancelPreview" || action === "createDraft" || action === "updateDraft") hideBusy();
  return body;
}
function fail(e) {
  hideBusy();
  Swal.fire({ type: "error", icon: "error", title: "Change order", text: e instanceof Error ? e.message : String(e), ...SIZE });
}
function termsBlock(text, id, label) {
  return `
    <div class="coTerms">${esc(text)}</div>
    <label class="coTermsAccept"><input type="checkbox" id="${id}"> ${esc(label)}</label>`;
}
function requireChecked(id, msg) {
  const el = document.getElementById(id);
  if (!el || !el.checked) {
    Swal.showValidationMessage(msg);
    return false;
  }
  return true;
}
const DIALOG_WIDTH = "520px";
const DIALOG_CLASS = { popup: "coSwal" };
function pinWidth(popup) {
  const el = popup || (typeof Swal !== "undefined" && Swal.getPopup ? Swal.getPopup() : null);
  if (!el || !el.style) return;
  el.style.setProperty("width", DIALOG_WIDTH, "important");
  el.style.setProperty("max-width", "calc(100vw - 32px)", "important");
  el.style.setProperty("min-width", "0", "important");
}
const SIZE = { width: DIALOG_WIDTH, customClass: DIALOG_CLASS, onBeforeOpen: pinWidth, willOpen: pinWidth };
function confirmed(r) {
  return !!r && !r.dismiss && r.value !== void 0 && r.value !== false;
}
function opened(fn) {
  let ran = false;
  const once = () => {
    if (ran) return;
    ran = true;
    fn();
  };
  return { onOpen: once, didOpen: once };
}
function sideButton(id, label, cls = /reject/i.test(label) ? "coBtn-stop" : "coBtn-plain") {
  return `<div class="coSideAction"><button type="button" id="${id}" class="coBtn ${cls}">${esc(label)}</button></div>`;
}
function wireSideButton(id, onChoose) {
  document.getElementById(id)?.addEventListener("click", () => {
    onChoose();
    Swal.close();
  });
}
function detailRow(label, value) {
  return `<div class="coRow"><div class="coLabel">${esc(label)}</div><div class="coValue">${value}</div></div>`;
}
function docsList(docs) {
  if (!docs.length) return "";
  const links = docs.map((d) => `<li><a href="#" class="coDocLink" data-url="${esc(d.url)}" data-name="${esc(d.filename || "document")}">${esc(d.filename || "document")}</a></li>`).join("");
  return `<ul class="coDocList">${links}</ul>`;
}
function docsBlock(docs) {
  return docs.length ? detailRow("Documents", docsList(docs)) : "";
}
function wireDocs(pick, beforeClose) {
  document.querySelectorAll(".swal2-container .coDocLink").forEach((a) => {
    a.addEventListener("click", (ev) => {
      ev.preventDefault();
      pick.doc = { url: a.dataset.url || "", filename: a.dataset.name || "document" };
      if (beforeClose) beforeClose();
      Swal.close();
    });
  });
}
async function showDocument(doc) {
  const url = doc.url;
  const name = doc.filename || "document";
  const lower = name.toLowerCase();
  const download = `${url}${url.indexOf("?") !== -1 ? "&" : "?"}download=1`;
  const body = /\.(png|jpe?g|gif|webp|bmp)$/.test(lower) ? `<img class="coDocImage" src="${esc(url)}" alt="${esc(name)}">` : /\.pdf$/.test(lower) ? `<iframe class="coDocFrame" src="${esc(url)}" title="${esc(name)}"></iframe>` : `<div class="coDocNoPreview">This file type can't be shown here. Download it to open it.</div>`;
  const r = await Swal.fire({
    titleText: name,
    html: `${body}<div class="coDocDownload"><a href="${esc(download)}">Download</a></div>`,
    width: "90%",
    heightAuto: false,
    showCloseButton: true,
    confirmButtonText: "Back to change order",
    customClass: { popup: "coDocSwal" }
  });
  return confirmed(r);
}
async function propertyAcknowledge(row) {
  const id = row.dataset.coId || "";
  let docs = [];
  let record = "";
  try {
    const v = await post("view", { id });
    docs = v.changeOrder?.documents || [];
    record = termsRecord(v.changeOrder || {});
  } catch {
  }
  let rejectChosen = false;
  const pick = {};
  const r = await Swal.fire({
    title: "Review change order",
    ...SIZE,
    html: `<div class="coDetail">${detailRow("Description", esc(row.dataset.coDescription))}${detailRow("Additional cost", money(row.dataset.coCost))}${docsBlock(docs)}${record}</div>` + termsBlock(OWNER_TERMS, "coOwnerAck", "I acknowledge these terms") + sideButton("coRejectChange", "Reject this change order"),
    showCancelButton: true,
    confirmButtonText: "Accept",
    cancelButtonText: "Close",
    customClass: { ...DIALOG_CLASS, confirmButton: "coConfirmGo" },
    preConfirm: () => requireChecked("coOwnerAck", "Please acknowledge the terms to accept the change order"),
    ...opened(() => {
      wireDocs(pick);
      wireSideButton("coRejectChange", () => rejectChosen = true);
    })
  });
  if (pick.doc) {
    if (await showDocument(pick.doc)) return propertyAcknowledge(row);
    return;
  }
  if (rejectChosen) {
    const reason = await withReason("Reject change order", "Reject");
    if (!reason) return;
    try {
      await post("rejectByProperty", { id, reason });
      await done("Change order rejected", "The contractor has been told why.");
    } catch (e) {
      fail(e);
    }
    return;
  }
  if (!confirmed(r)) return;
  try {
    const after = await post("acknowledge", { id });
    const approved = after?.changeOrder?.status === "approved";
    await done("Change order accepted", approved ? "It is approved and the amounts are updated." : "It now goes to the approvers.");
  } catch (e) {
    fail(e);
  }
}
async function withReason(title, confirm) {
  const r = await Swal.fire({
    title,
    ...SIZE,
    input: "textarea",
    inputPlaceholder: "Reason",
    showCancelButton: true,
    confirmButtonText: confirm,
    customClass: { ...DIALOG_CLASS, confirmButton: "coConfirmStop" },
    inputValidator: (v) => v && v.trim() ? void 0 : "Please give a reason"
  });
  return confirmed(r) ? String(r.value).trim() : null;
}
const CO_DOCUMENT_TYPE = "Change order document";
const ADDITIONAL_COST_HELP = "Enter the difference, not the new total. Use a minus sign for a credit.";
function pickerHtml(targets) {
  const byContractor = /* @__PURE__ */ new Map();
  targets.forEach((t) => {
    const list = byContractor.get(t.contractorId) || [];
    list.push(t);
    byContractor.set(t.contractorId, list);
  });
  let folds = "";
  byContractor.forEach((list) => {
    const rows = list.map((t) => {
      const amount = t.amount != null ? ` \xB7 ${money(t.amount)}` : "";
      const sent = t.sentDate ? `<br><small class="coTargetSent">Sent to the contractor ${esc(t.sentDate)}</small>` : "";
      return `<label class="rmAsset coTargetRow" data-rfp="${esc(t.rfpEntryId)}" data-contractor="${esc(t.contractorId)}" data-contractor-name="${esc(t.contractorName)}">
          <input type="radio" name="assetPick" />
          <span>${esc(t.kind)} \xB7 ${esc(t.statusLabel)}${amount}${sent}</span>
        </label>`;
    }).join("");
    folds += `<div class="assetFold">
      <button type="button" class="assetFoldHead" aria-expanded="true">
        <span class="assetFoldChevron" aria-hidden="true"></span>
        <span class="assetFoldName">${esc(list[0].contractorName)}</span>
        <span class="assetFoldCount">${list.length}</span>
      </button>
      <div class="assetFoldBody">${rows}</div>
    </div>`;
  });
  return `<div class="assetPicker coTargetPicker">
    <div class="assetPickerBar">
      <input id="assetSearch" type="search" placeholder="Search contractors" autocomplete="off" />
      <button type="button" class="assetPickerExpand">Collapse all</button>
    </div>
    <div class="assetPickerSelected hide">Selected: <strong></strong></div>
    <div class="assetList" role="radiogroup" aria-label="Contracts and assignments">${folds}</div>
  </div>`;
}
function bindTargetPicker() {
  const popup = Swal.getPopup();
  if (!popup) return;
  bindAssetPicker(popup, Swal.getConfirmButton());
  const list = popup.querySelector(".assetList");
  const selected = popup.querySelector(".assetPickerSelected strong");
  list?.addEventListener("change", (ev) => {
    const row = ev.target?.closest(".coTargetRow");
    if (!row || !selected) return;
    const what = row.querySelector("span")?.childNodes[0]?.textContent || "";
    selected.textContent = `${row.dataset.contractorName || ""}: ${what.trim()}`;
  });
}
async function pickTarget(targets) {
  const r = await Swal.fire({
    title: "Which contract/assignment is this change order for?",
    ...SIZE,
    html: pickerHtml(targets),
    showCancelButton: true,
    confirmButtonText: "Confirm",
    preConfirm: () => {
      const input = Swal.getPopup()?.querySelector('.coTargetRow input[name="assetPick"]:checked');
      const chosen = input ? input.closest(".coTargetRow") : null;
      if (!chosen) {
        Swal.showValidationMessage("Select a contract or assignment");
        return false;
      }
      return chosen.dataset.rfp || "";
    },
    ...opened(bindTargetPicker)
  });
  return confirmed(r) ? String(r.value) : null;
}
function detailsHtml(description, cost, docs) {
  return `
    <div class="coForm">
      <label for="coDesc"><strong>Description of additional work <span class="coRequired">*</span></strong></label>
      <textarea id="coDesc" class="swal2-textarea" rows="4">${esc(description)}</textarea>
      <label for="coCost"><strong>Additional cost <span class="coRequired">*</span></strong></label>
      <input id="coCost" class="swal2-input" type="text" value="${esc(cost)}" placeholder="$0.00">
      <div class="coHelp">${esc(ADDITIONAL_COST_HELP)}</div>
      ${docs.length ? `<label><strong>Attached documents</strong></label>${docsList(docs)}` : ""}
      <label><strong>${docs.length ? "Add more documents" : "Documents"}</strong> <span class="coOptional">(optional)</span></label>
      <div id="coDropzone" class="dropzone coDropzone"><div class="dz-message">Drop documents here or click to add them</div></div>
      <div class="coHelp coDropHelp">Added files upload when you submit the change order.</div>
    </div>`;
}
function parseCost(raw) {
  let s = raw.replace(/[$,\s]/g, "");
  const paren = /^\((.*)\)$/.exec(s);
  if (paren) s = "-" + paren[1];
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}
function readDetails() {
  const description = document.getElementById("coDesc")?.value.trim() || "";
  const raw = document.getElementById("coCost")?.value || "";
  const cost = parseCost(raw);
  if (!description) {
    Swal.showValidationMessage("Describe the additional work");
    return false;
  }
  if (isNaN(cost)) {
    Swal.showValidationMessage("Enter the additional cost (use a minus sign for a credit)");
    return false;
  }
  return { description, cost };
}
async function detailsDialog(title, confirmText, description = "", cost = "", docs = []) {
  let dz = null;
  const pick = {};
  const typed = { description, cost };
  const r = await Swal.fire({
    title,
    ...SIZE,
    html: detailsHtml(description, cost, docs),
    showCancelButton: true,
    confirmButtonText: confirmText,
    preConfirm: () => {
      const d = readDetails();
      if (!d) return false;
      let files = [];
      if (dz) files = dz.getAcceptedFiles ? dz.getAcceptedFiles() : dz.files || [];
      else {
        const input = document.getElementById("coFiles");
        files = input && input.files ? Array.from(input.files) : [];
      }
      return { description: d.description, cost: d.cost, files };
    },
    ...opened(() => {
      wireDocs(pick, () => {
        typed.description = document.getElementById("coDesc")?.value || "";
        typed.cost = document.getElementById("coCost")?.value || "";
      });
      const zone = document.getElementById("coDropzone");
      if (!zone) return;
      if (typeof Dropzone === "undefined") {
        zone.classList.remove("dropzone");
        zone.innerHTML = `<input id="coFiles" type="file" multiple>`;
        return;
      }
      try {
        dz = new Dropzone(zone, { url: "", autoProcessQueue: false, addRemoveLinks: true, dictRemoveFile: "Remove", hiddenInputContainer: zone });
      } catch (e) {
        console.warn("change-order dropzone failed", e);
        zone.classList.remove("dropzone");
        zone.innerHTML = `<input id="coFiles" type="file" multiple>`;
      }
    })
  });
  if (pick.doc) {
    if (await showDocument(pick.doc)) return detailsDialog(title, confirmText, typed.description, typed.cost, docs);
    return null;
  }
  return confirmed(r) ? r.value : null;
}
async function termsDialog(side, confirmText, onBehalf = null) {
  const property = side === "property";
  const who = onBehalf ? onBehalf.contractorName || "The contractor" : "";
  const r = await Swal.fire({
    title: property ? "Owner's Acknowledgment" : "Contract Terms and Conditions",
    ...SIZE,
    html: property ? onBehalf ? `<div class="coTerms"><strong>${esc(who)} does not use FacilIQ (Records only).</strong> By acknowledging, you also record ${esc(who)}'s acceptance of the Contract Terms below, as of now. Nothing is sent to ${esc(who)}.</div><div class="coTerms">${esc(CONTRACTOR_TERMS)}</div>` + termsBlock(OWNER_TERMS, "coOwnerAck", `I acknowledge these terms, and record that ${who} accepted the Contract Terms`) : termsBlock(OWNER_TERMS, "coOwnerAck", "I acknowledge these terms") : termsBlock(CONTRACTOR_TERMS, "coContractorAck", "I accept these terms"),
    showCancelButton: true,
    confirmButtonText: confirmText,
    preConfirm: () => property ? requireChecked("coOwnerAck", "Please acknowledge the terms to continue") : requireChecked("coContractorAck", "Please accept the terms to submit")
  });
  return confirmed(r);
}
async function uploadDocuments(propertyId, rowId, files) {
  if (!files.length) return 0;
  showBusy(files.length === 1 ? "Uploading document\u2026" : `Uploading ${files.length} documents\u2026`);
  let failed = 0;
  const url = `/b/faciliqMaestro?action=staffCoUpload&curPropertyId=${encodeURIComponent(propertyId)}&documentType=document&fileType=${encodeURIComponent(CO_DOCUMENT_TYPE)}&entryId=${encodeURIComponent(rowId)}`;
  for (const file of files) {
    try {
      const body = new FormData();
      body.append("file", file, file.name);
      const res = await fetch(url, { method: "POST", credentials: "same-origin", body });
      if (!res.ok) failed++;
    } catch {
      failed++;
    }
  }
  await post("attachDocuments", { id: rowId });
  return failed;
}
async function done(title, text) {
  hideBusy();
  await Swal.fire({ type: "success", icon: "success", title, text, ...SIZE });
  showBusy("Refreshing\u2026");
  __spa.reload();
}
function uploadNote(failedUploads) {
  if (!failedUploads) return "";
  const what = failedUploads === 1 ? "One document" : `${failedUploads} documents`;
  return ` ${what} did not upload. Add ${failedUploads === 1 ? "it" : "them"} from the project's documents.`;
}
function submittedText(side, failedUploads) {
  const next = side === "property" ? "The contractor has been asked to accept it." : "The property has been asked to acknowledge it.";
  return next + uploadNote(failedUploads);
}
async function recordAcceptanceAndFinish(id, onBehalf, failedUploads) {
  const who = onBehalf.contractorName || "The contractor";
  let statusLabel = "";
  try {
    statusLabel = (await post("accept", { id })).changeOrder.statusLabel || "";
  } catch (e) {
    hideBusy();
    await Swal.fire({
      type: "warning",
      icon: "warning",
      title: "Change order submitted",
      text: `Your acknowledgment was saved, but ${who}'s acceptance was not recorded (${e instanceof Error ? e.message : String(e)}). Use Record response on the change order.` + uploadNote(failedUploads),
      ...SIZE
    });
    showBusy("Refreshing\u2026");
    __spa.reload();
    return;
  }
  await done(
    "Change order recorded",
    `Your acknowledgment and ${who}'s acceptance were both recorded. ${who} does not use FacilIQ, so nothing was sent to them: no acknowledgment, signature request or email.` + (statusLabel ? ` Status: ${statusLabel}.` : "") + uploadNote(failedUploads)
  );
}
async function addChangeOrder(side, rfpEntryId, onBehalf = null) {
  const details = await detailsDialog("New change order", "Next");
  if (!details) return;
  if (!await termsDialog(side, "Submit change order", onBehalf)) return;
  try {
    const created = (await post("create", { rfpEntryId, side, description: details.description, cost: details.cost })).changeOrder;
    const failed = await uploadDocuments(created.propertyId, created.id, details.files);
    if (onBehalf) return recordAcceptanceAndFinish(created.id, onBehalf, failed);
    await done("Change order submitted", submittedText(side, failed));
  } catch (e) {
    fail(e);
  }
}
async function propertyAdd(button) {
  let targets = [];
  try {
    targets = JSON.parse(button.dataset.coTargets || "[]");
  } catch {
    targets = [];
  }
  if (targets.length === 0) {
    await Swal.fire({ type: "info", icon: "info", title: "No active assignments or contracts", text: "You can't create a change order as there are no active assignments or contracts.", ...SIZE });
    return;
  }
  const rfpEntryId = await pickTarget(targets);
  if (!rfpEntryId) return;
  const target = targets.find((t) => t.rfpEntryId === rfpEntryId);
  await addChangeOrder("property", rfpEntryId, target && target.recordsOnly ? { contractorName: target.contractorName } : null);
}
async function contractorAdd(button) {
  if (button.dataset.coRfpActive !== "true") {
    await Swal.fire({ type: "info", icon: "info", title: "Change orders", text: "A change order can only be raised on an accepted assignment or contract.", ...SIZE });
    return;
  }
  await addChangeOrder("contractor", button.dataset.coAnchor || "");
}
async function editDraft(row) {
  const id = row.dataset.coId || "";
  const side = row.dataset.coCreatedContractor === "true" ? "contractor" : "property";
  let view;
  try {
    view = (await post("view", { id })).changeOrder;
  } catch (e) {
    fail(e);
    return;
  }
  const details = await detailsDialog("Change order", "Next", view.description, String(view.cost), view.documents || []);
  if (!details) return;
  const onBehalf = side === "property" && row.dataset.coRecordsOnly === "true" ? { contractorName: row.dataset.coContractorName || "" } : null;
  if (!await termsDialog(side, "Submit change order", onBehalf)) return;
  try {
    await post("updateDraft", { id, description: details.description, cost: details.cost });
    const failed = await uploadDocuments(view.propertyId, id, details.files);
    await post("submit", { id });
    if (onBehalf) return recordAcceptanceAndFinish(id, onBehalf, failed);
    await done("Change order submitted", submittedText(side, failed));
  } catch (e) {
    fail(e);
  }
}
function termsRecord(view) {
  const signed = (by) => by ? `Signed by ${esc(by)}` : `<span class="coMuted">Not signed yet</span>`;
  return `<div class="coTermsRecord">${detailRow("Owner's Acknowledgment", signed(view.ownerTermsSignedBy))}${detailRow("Contract Terms", signed(view.contractorTermsSignedBy))}</div>`;
}
async function contractorReview(row, onBehalf = false) {
  const id = row.dataset.coId || "";
  const who = row.dataset.coContractorName || "The contractor";
  let view;
  try {
    view = (await post("view", { id })).changeOrder;
  } catch (e) {
    fail(e);
    return;
  }
  const docs = view.documents || [];
  let rejectChosen = false;
  const pick = {};
  const r = await Swal.fire({
    title: onBehalf ? "Record the contractor's response" : "Review change order",
    ...SIZE,
    html: (onBehalf ? `<div class="coTerms">${esc(who)} does not use FacilIQ. Record the answer they gave you to this change order.</div>` : "") + `<div class="coDetail">${detailRow("Project", esc(view.masterTicket))}${detailRow("Description", esc(view.description))}${detailRow("Additional cost", money(view.cost))}` + docsBlock(docs) + termsRecord(view) + `</div>` + termsBlock(CONTRACTOR_TERMS, "coContractorAck", onBehalf ? `${who} accepted these terms` : "I accept these terms") + sideButton("coRejectChange", onBehalf ? `${who} rejected this change order` : "Reject this change order"),
    showCancelButton: true,
    confirmButtonText: onBehalf ? "Record acceptance" : "Accept",
    cancelButtonText: "Close",
    customClass: { ...DIALOG_CLASS, confirmButton: "coConfirmGo" },
    preConfirm: () => requireChecked("coContractorAck", onBehalf ? "Confirm the contractor accepted the terms" : "Please accept the terms to accept the change order"),
    ...opened(() => {
      wireDocs(pick);
      wireSideButton("coRejectChange", () => rejectChosen = true);
    })
  });
  if (pick.doc) {
    if (await showDocument(pick.doc)) return contractorReview(row, onBehalf);
    return;
  }
  if (rejectChosen) {
    const reason = await withReason(onBehalf ? "Record the contractor's rejection" : "Reject change order", onBehalf ? "Record rejection" : "Reject");
    if (!reason) return;
    try {
      await post("reject", { id, reason });
      await done(
        onBehalf ? "Rejection recorded" : "Change order rejected",
        onBehalf ? "The change order is marked rejected by the contractor." : "The property has been told why."
      );
    } catch (e) {
      fail(e);
    }
    return;
  }
  if (!confirmed(r)) return;
  try {
    const after = await post("accept", { id });
    hideBusy();
    await Swal.fire({ type: "success", icon: "success", title: onBehalf ? "Acceptance recorded" : "Change order accepted", text: `Status: ${after.changeOrder.statusLabel}`, ...SIZE });
    showBusy("Refreshing\u2026");
    __spa.reload();
  } catch (e) {
    fail(e);
  }
}
function showHistory(rows) {
  const columns = Object.keys(rows[0]);
  const cell = (v) => esc(v).replace(/\n/g, "<br>");
  return Swal.fire({
    title: "Change History",
    html: `<table class="table table-striped table-condensed changeHistoryTable"><thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${columns.map((c) => `<td>${cell(r[c])}</td>`).join("")}</tr>`).join("")}</tbody></table>`,
    width: "800px",
    showCloseButton: true,
    showConfirmButton: true,
    confirmButtonText: "Close",
    customClass: DIALOG_CLASS
  });
}
async function viewOnly(row) {
  const id = row.dataset.coId || "";
  try {
    const view = (await post("view", { id })).changeOrder;
    const docs = view.documents || [];
    const history = view.history || [];
    let historyChosen = false;
    const pick = {};
    await Swal.fire({
      title: "Change order",
      ...SIZE,
      html: `<div class="coDetail">${detailRow("Project", esc(view.masterTicket))}${detailRow("Status", esc(view.statusLabel))}` + (view.rejectionReason ? detailRow("Reason", esc(view.rejectionReason)) : "") + detailRow("Description", esc(view.description)) + detailRow("Additional cost", money(view.cost)) + docsBlock(docs) + termsRecord(view) + `</div>` + (history.length ? sideButton("coViewHistory", "View change history", "coBtn-secondary") : ""),
      confirmButtonText: "Close",
      ...opened(() => {
        wireDocs(pick);
        wireSideButton("coViewHistory", () => historyChosen = true);
      })
    });
    if (historyChosen) {
      await showHistory(history);
      return;
    }
    if (pick.doc && await showDocument(pick.doc)) return viewOnly(row);
  } catch (e) {
    fail(e);
  }
}
function signedMoney(n) {
  const v = Number(n || 0);
  return v < 0 ? `-${money(-v)}` : money(v);
}
async function cancelApproved(row) {
  const id = row.dataset.coId || "";
  let p = null;
  try {
    p = (await post("cancelPreview", { id })).preview;
  } catch (e) {
    fail(e);
    return;
  }
  if (!p || !p.approved) {
    fail(new Error("This change order is no longer approved. Reload the page."));
    return;
  }
  const credit = Number(p.amount) < 0;
  const lines = [
    credit ? `<p class="coCancelLead">The change order stays on the project, marked Cancelled. Its ${esc(money(-Number(p.amount)))} credit is added back to the project's cost estimate${p.hasContract ? " and the contractor's contract amount" : ""}.</p>` : `<p class="coCancelLead">The change order stays on the project, marked Cancelled. Its ${esc(money(p.amount))} comes back off the project's cost estimate${p.hasContract ? " and the contractor's contract amount" : ""}.</p>`
  ];
  if (p.hasContract) {
    lines.push(
      `<div class="coDetail">${detailRow("Contract amount now", esc(money(p.contractBefore)))}${detailRow("After cancelling", esc(signedMoney(p.contractAfter)))}${detailRow("Approved invoices", esc(money(p.invoicedApproved)))}</div>`
    );
  }
  if (p.belowInvoiced) {
    lines.push(
      `<div class="coCancelWarn" role="alert">The contract amount would drop below the ${esc(money(p.invoicedApproved))} already approved for payment on this contract. You can still cancel; check the invoices afterwards.</div>`
    );
  }
  const r = await Swal.fire({
    title: "Cancel this approved change order?",
    ...SIZE,
    html: lines.join(""),
    input: "textarea",
    inputPlaceholder: "Reason for cancelling (required)",
    inputAttributes: { "aria-label": "Reason for cancelling" },
    showCancelButton: true,
    confirmButtonText: "Cancel change order",
    cancelButtonText: "Keep it",
    cancelButtonColor: "#5B6B7C",
    customClass: { ...DIALOG_CLASS, confirmButton: "coConfirmStop" },
    inputValidator: (v) => v && v.trim() ? void 0 : "Please give a reason"
  });
  if (!confirmed(r)) return;
  try {
    await post("cancel", { id, reason: String(r.value).trim() });
    await done("Change order cancelled", credit ? "Its credit was added back to the project cost and the contract." : "Its amount came back off the project cost and the contract.");
  } catch (e) {
    fail(e);
  }
}
async function onAction(button) {
  const row = button.closest(".coActions");
  if (!row) return;
  const id = row.dataset.coId || "";
  switch (button.dataset.coAction) {
    case "acknowledge":
      return propertyAcknowledge(row);
    case "rejectProperty": {
      const reason = await withReason("Reject change order", "Reject");
      if (!reason) return;
      try {
        await post("rejectByProperty", { id, reason });
        await done("Change order rejected", "The contractor has been told why.");
      } catch (e) {
        fail(e);
      }
      return;
    }
    case "cancel": {
      const r = await Swal.fire({ title: "Cancel this change order?", ...SIZE, showCancelButton: true, confirmButtonText: "Cancel change order", cancelButtonText: "Keep it", customClass: { ...DIALOG_CLASS, confirmButton: "coConfirmStop" } });
      if (!r.value) return;
      try {
        await post("cancel", { id });
        await done("Change order cancelled", "Nothing on the project changed.");
      } catch (e) {
        fail(e);
      }
      return;
    }
    case "cancelApproved":
      return cancelApproved(row);
    case "editDraft":
      return editDraft(row);
    case "deleteDraft": {
      const r = await Swal.fire({ title: "Delete this change order draft?", ...SIZE, showCancelButton: true, confirmButtonText: "Delete", customClass: { ...DIALOG_CLASS, confirmButton: "coConfirmStop" } });
      if (!r.value) return;
      try {
        await post("deleteDraft", { id });
        await done("Change order deleted", "It was never submitted.");
      } catch (e) {
        fail(e);
      }
      return;
    }
    case "review":
      return contractorReview(row);
    case "recordResponse":
      return contractorReview(row, true);
    case "view":
      return viewOnly(row);
    default:
      return;
  }
}
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`failed to load ${src}`));
    document.head.appendChild(s);
  });
}
async function ensureLibs(needDropzone) {
}
const PROPERTY_BLOCKING = ["awaitingContractorAcceptance", "awaitingPropertyAcknowledgment", "pendingApproval"];
function blockControl(el, reason) {
  if (el.dataset.coBlocked) return;
  el.dataset.coBlocked = "1";
  el.setAttribute("title", reason);
  el.classList.add("coBlockedControl");
  if (el instanceof HTMLInputElement || el instanceof HTMLButtonElement) el.disabled = true;
  el.setAttribute("aria-disabled", "true");
}
function applyCompletionGate() {
  const add = document.querySelector(".addChangeOrderButton");
  const table = document.querySelector(".coTable") || add;
  const anchor = document.querySelector(".changeOrderHeader") || table;
  const rows = Array.from(document.querySelectorAll(".coActions"));
  const caller = document.querySelector(".coCaller");
  const side = caller?.dataset.coSide || add?.dataset.coSide || (document.querySelector('[data-co-action="review"], [data-co-action="editDraft"]') ? "contractor" : "property");
  const statuses = rows.map((r) => r.dataset.coStatus || "");
  let reason = "";
  let selectors = [];
  if (side === "contractor" && statuses.indexOf("awaitingContractorAcceptance") !== -1) {
    reason = caller?.dataset.coContractor === "false" ? "A change order on this project is waiting for the contractor to accept or reject it." : "A change order on this project is waiting for your review. Accept or reject it before marking the job complete or adding an invoice.";
    selectors = ['[data-fid="jobComplete"]', ".addInvoiceButton"];
  } else if (side === "property" && statuses.some((s) => PROPERTY_BLOCKING.indexOf(s) !== -1)) {
    reason = "A change order on this project is still open. It must be approved, rejected or cancelled before the project can be completed.";
    selectors = ['[data-fid="markCompleteSig"]', "#completeProjectButton"];
  }
  if (!reason) return;
  const controls = [];
  selectors.forEach((sel) => document.querySelectorAll(sel).forEach((el) => controls.push(el)));
  controls.forEach((el) => blockControl(el, reason));
  document.addEventListener(
    "click",
    (ev) => {
      const target = ev.target;
      const hit = target && controls.find((c) => c === target || c.contains(target));
      if (!hit) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (hit instanceof HTMLInputElement && hit.type === "checkbox") hit.checked = false;
      ensureLibs(false).then(() => Swal.fire({ type: "info", icon: "info", title: "Change order open", text: reason, ...SIZE })).catch(() => alert(reason));
    },
    true
  );
  if (anchor && !document.querySelector(".coGateBanner")) {
    const banner = document.createElement("div");
    banner.className = "coGateBanner alert alert-warning";
    banner.setAttribute("role", "status");
    banner.textContent = reason;
    anchor.parentElement?.insertBefore(banner, anchor);
  }
}
function purgeStaleEmptyDrafts() {
  const el = document.querySelector(".coStaleEmpty");
  const ids = (el?.dataset.ids || "").split(",").filter(Boolean);
  if (!ids.length) return;
  post("purgeEmpty", { ids: ids.join(",") }).catch((e) => console.warn("change-order cleanup skipped", e));
}
function coaPanelFor(strip) {
  const id = strip.getAttribute("data-co-id") || "";
  return strip.parentElement?.querySelector(`tr.coaPanelRow[data-co-id="${CSS.escape(id)}"]`) || null;
}
function clearChangeOrderBadgeCache() {
  try {
    const cache = JSON.parse(sessionStorage.getItem("bs_notif_cache") || "{}");
    if (cache.pendingApprovals) delete cache.pendingApprovals.changeOrderApproval;
    sessionStorage.setItem("bs_notif_cache", JSON.stringify(cache));
  } catch {
  }
}
function openCoDecision(coId, sigId, approved) {
  const verb = approved ? "approve" : "reject";
  const sync = () => {
    const confirm = Swal.getConfirmButton?.();
    const note = document.getElementById("coaDialogNote");
    const sign = document.getElementById("coaDialogSign");
    if (confirm) confirm.disabled = !sign?.checked || !approved && !(note?.value || "").trim();
  };
  const onOpen = () => {
    const note = document.getElementById("coaDialogNote");
    const sign = document.getElementById("coaDialogSign");
    note?.addEventListener("input", sync);
    note?.addEventListener("keydown", (ev) => ev.stopPropagation());
    sign?.addEventListener("change", sync);
    sync();
    note?.focus();
  };
  Swal.fire({
    title: approved ? "Approve change order" : "Reject change order",
    html: `<div class="coaDialog"><p class="coaDialogSub">${approved ? "Approving passes the change order to the next approver, or approves it at the last step." : "Rejecting ends this change order. Your note is sent with the rejection."}</p><label class="coaDialogLabel" for="coaDialogNote">Note <span>${approved ? "(optional)" : "(required)"}</span></label><textarea id="coaDialogNote" class="coaDialogNote" rows="3"></textarea><label class="coaDialogSign"><input type="checkbox" id="coaDialogSign"> Sign</label></div>`,
    showCancelButton: true,
    confirmButtonText: `Sign and ${verb}`,
    cancelButtonText: "Cancel",
    confirmButtonColor: approved ? "#16A34A" : "#DC2626",
    cancelButtonColor: "#5B6B7C",
    customClass: { popup: `coaSwal ${approved ? "coaSwal-approve" : "coaSwal-reject"}` },
    focusConfirm: false,
    onOpen,
    didOpen: onOpen,
    preConfirm: () => {
      const note = document.getElementById("coaDialogNote")?.value.trim() || "";
      const signed = !!document.getElementById("coaDialogSign")?.checked;
      if (!signed) {
        Swal.showValidationMessage("Sign to record your decision.");
        return false;
      }
      if (!approved && !note) {
        Swal.showValidationMessage("Add a note explaining the rejection.");
        return false;
      }
      return note;
    }
  }).then((result) => {
    if (!result || result.dismiss || result.value === void 0 || result.value === false) return;
    post("decide", { id: coId, signatureId: sigId, approve: approved ? "true" : "false", notes: String(result.value) }).then(() => {
      clearChangeOrderBadgeCache();
      return done(approved ? "Approved" : "Rejected", approved ? "Your sign-off has been recorded." : "The change order has been rejected.");
    }).catch(fail);
  });
}
function initApprovalPanels() {
  document.querySelectorAll("tr.coaStrip").forEach((strip) => {
    const toggle = strip.querySelector("button.coaStripToggle");
    toggle?.addEventListener("click", () => {
      const panel = coaPanelFor(strip);
      if (!panel) return;
      const open = toggle.getAttribute("aria-expanded") !== "true";
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
  document.querySelectorAll("tr.coaPanelRow").forEach((panel) => {
    panel.addEventListener("click", (e) => {
      const btn = e.target.closest(".coaApprove, .coaReject");
      const row = btn?.closest("tr.coaRow-active");
      if (!btn || !row) return;
      const coId = panel.getAttribute("data-co-id") || "";
      const sigId = row.getAttribute("data-sig-id") || "";
      ensureLibs(false).then(() => openCoDecision(coId, sigId, btn.getAttribute("data-decision") === "true")).catch(fail);
    });
  });
}
export function initChangeOrders(opts) {
  Object.assign(__spa, opts);
  try {
    initApprovalPanels();
  } catch (e) {
    console.warn("change-order approval panels failed", e);
  }
  try {
    purgeStaleEmptyDrafts();
  } catch (e) {
    console.warn("change-order cleanup failed", e);
  }
  try {
    applyCompletionGate();
  } catch (e) {
    console.warn("change-order completion gate failed", e);
  }
  const add = document.querySelector(".addChangeOrderButton");
  if (add) {
    add.addEventListener("click", (ev) => {
      ev.preventDefault();
      const contractorSide = add.dataset.coSide !== "property";
      ensureLibs(true).then(() => contractorSide ? contractorAdd(add) : propertyAdd(add)).catch(fail);
    });
  }
  document.querySelectorAll(".coAction").forEach(
    (b) => b.addEventListener("click", () => {
      ensureLibs(b.dataset.coAction === "editDraft").then(() => onAction(b)).catch(fail);
    })
  );
}
