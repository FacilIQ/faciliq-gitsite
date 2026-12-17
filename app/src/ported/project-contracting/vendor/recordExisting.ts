// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/recordExisting.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
import { pickContactsToNotify, selectContractorsAndContacts } from "./contractorPick";
import { recordedDeleteBlocks } from "./recordedDeleteBlock";
import { findDuplicates } from "./contractorDuplicateMatch";
import { contractorHref } from "../../../lib/contractorLinks";
const PATHS = {
  sendContract: { label: "Send contract to contractor", help: "The contractor will review and sign in FacilIQ." },
  assignContractor: { label: "Assign to contractor", help: "The contractor will review and accept in FacilIQ." },
  recordContract: { label: "Record an existing contract", help: "Already agreed outside FacilIQ. Log it here to track it." },
  recordAssignment: { label: "Record an existing assignment", help: "Already agreed outside FacilIQ. Log it here to track it." },
  maintenanceTech: { label: "Assign to maintenance tech", help: "Someone on your team does the work." }
};
const NOT_YET_APPROVED = "Available once funds are approved.";
let nextBidPreset = null;
function setNextBidPreset(preset) {
  nextBidPreset = preset;
}
function presetFileNote(preset) {
  return `<div style="display:block;font-size:13px;color:#1B2F4E;">${escapeText(preset.file.name)}</div>
    <div style="display:block;font-size:12px;color:#5B6B7C;margin-top:3px;">From Documents. It moves here once saved.</div>`;
}
function thenAfterAttached(uploaded, preset) {
  return uploaded.then((ok) => ok && preset ? preset.afterAttached().then(() => ok, () => ok) : ok);
}
function escapeText(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function waitOpen(message) {
  if (typeof popupWait === "function") {
    popupWait(message);
    return;
  }
  Swal.fire({ title: message, allowOutsideClick: false, showConfirmButton: false, onOpen: () => Swal.showLoading() });
}
function waitClose() {
  if (typeof closeWait === "function") {
    closeWait();
    return;
  }
  Swal.close();
}
function choosePath(title, choices, introHtml = "") {
  let picked = null;
  const intro = introHtml ? `<p class="fiqIntro">${introHtml}</p>` : "";
  const html = `${intro}<div class="recordPathList" style="display:flex;flex-direction:column;gap:8px;text-align:left;margin-top:12px;">${choices.map((choice) => {
    const disabled = !!choice.disabledNote;
    return `<button type="button" class="fiqChoice recordPathChoice" data-value="${escapeText(choice.value)}"${disabled ? " disabled" : ""}>
      <strong>${escapeText(choice.label)}</strong>
      <span class="fiqChoiceHelp">${escapeText(disabled ? choice.disabledNote : choice.help)}</span>
    </button>`;
  }).join("")}</div>`;
  return Swal.fire({
    title,
    html,
    showConfirmButton: false,
    showCancelButton: true,
    cancelButtonText: "Cancel",
    onOpen: () => {
      markFiqPopup();
      pinStandardPopup();
      document.querySelectorAll(".recordPathChoice").forEach((button) => {
        button.addEventListener("click", () => {
          if (button.disabled) return;
          picked = button.dataset.value || null;
          Swal.clickConfirm();
        });
      });
    },
    preConfirm: () => picked
  }).then((result) => result && result.value ? result.value : null);
}
const CONTRACT_ACCEPT = ".pdf,.doc,.docx,.png,.jpg,.jpeg";
function uploadContractDocument(rfpId, file, fileType = "Contract", showToContractor = true) {
  const url = `/b/faciliqMaestro?action=staffRfpUpload&curPropertyId=${encodeURIComponent(rfpId)}&documentType=document&fileType=${encodeURIComponent(fileType)}&entryId=${encodeURIComponent(rfpId)}&showInRfp=${showToContractor ? "true" : "false"}`;
  const body = new FormData();
  body.append("file", file, file.name);
  return fetch(url, { method: "POST", credentials: "same-origin", body }).then((res) => res.ok).catch(() => false);
}
function wireUploadContract(onSaved) {
  document.addEventListener("click", (event) => {
    const button = event.target?.closest?.(".uploadContractBtn");
    if (!button) return;
    const rfpId = button.dataset.rfpId || "";
    const fileType = button.dataset.fileType === "Assignment" ? "Assignment" : "Contract";
    const noun = fileType === "Assignment" ? "assignment" : "contract";
    const show = button.dataset.recordsOnly !== "true";
    Swal.fire({
      title: `Upload ${noun}`,
      html: `<div style="text-align:left;"><p style="font-size:13px;margin:0 0 8px 0;">The signed ${noun}. View ${noun} opens it from the table.</p>
        ${fileDropBox("contractFile", `Drop the signed ${noun} here, or click to choose a file`)}</div>`,
      showCancelButton: true,
      confirmButtonText: "Upload",
      cancelButtonText: "Cancel",
      onOpen: () => {
        markFiqPopup();
        setConfirmEnabled(false);
        bindFileDrop("contractFile", (file) => setConfirmEnabled(!!file));
      },
      preConfirm: () => {
        const file = droppedFile("contractFile");
        if (!file) {
          Swal.showValidationMessage("Choose a file");
          return false;
        }
        return { file, show };
      }
    }).then((result) => {
      if (!result || !result.value) return;
      popupWait(`Uploading ${noun}`);
      uploadContractDocument(rfpId, result.value.file, fileType, result.value.show).then((ok) => {
        closeWait();
        if (!ok) {
          Swal.fire("Error", `Could not upload the ${noun}.`, "error");
          return;
        }
        onSaved();
      });
    });
  });
}
function fileDropBox(id, message) {
  return `<div id="${id}Box" class="recFileDrop" tabindex="0" role="button" aria-label="${escapeText(message)}"
      style="display:block;box-sizing:border-box;width:100%;min-height:96px;border:2px dashed #B8C4D0;border-radius:6px;background:#FFFFFF;padding:18px 14px;text-align:center;cursor:pointer;color:#5B6B7C;font-size:13px;">
    <input id="${id}" type="file" accept="${CONTRACT_ACCEPT}" style="display:none;">
    <div class="recFileDropMsg">${escapeText(message)}</div>
    <div class="recFileDropName" style="display:none;color:#1B2F4E;font-weight:600;overflow-wrap:anywhere;"></div>
    <button type="button" class="recFileDropRemove" style="display:none;margin:6px auto 0;border:none;background:none;color:#0664BA;text-decoration:underline;font-size:12px;cursor:pointer;">Remove file</button>
  </div>`;
}
const droppedFiles = {};
function bindFileDrop(id, onChange) {
  const box = document.getElementById(`${id}Box`);
  const input = document.getElementById(id);
  if (!box || !input) return;
  droppedFiles[id] = null;
  const msg = box.querySelector(".recFileDropMsg");
  const name = box.querySelector(".recFileDropName");
  const remove = box.querySelector(".recFileDropRemove");
  const set = (file) => {
    droppedFiles[id] = file;
    msg.style.display = file ? "none" : "block";
    name.style.display = file ? "block" : "none";
    remove.style.display = file ? "block" : "none";
    name.textContent = file ? file.name : "";
    box.style.borderStyle = file ? "solid" : "dashed";
    box.style.borderColor = file ? "#0664BA" : "#B8C4D0";
    if (onChange) onChange(file);
  };
  box.addEventListener("click", (e) => {
    if (e.target.closest(".recFileDropRemove")) return;
    input.click();
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      input.click();
    }
  });
  input.addEventListener("click", (e) => e.stopPropagation());
  input.addEventListener("change", () => set(input.files && input.files[0] ? input.files[0] : null));
  remove.addEventListener("click", (e) => {
    e.stopPropagation();
    input.value = "";
    set(null);
  });
  box.addEventListener("dragover", (e) => {
    e.preventDefault();
    box.style.background = "#F2F7FC";
  });
  box.addEventListener("dragleave", () => {
    box.style.background = "#FFFFFF";
  });
  box.addEventListener("drop", (e) => {
    e.preventDefault();
    box.style.background = "#FFFFFF";
    const dt = e.dataTransfer;
    if (dt && dt.files && dt.files[0]) set(dt.files[0]);
  });
}
function droppedFile(id) {
  return droppedFiles[id] || null;
}
function setConfirmEnabled(enabled, why = "Add the signed file first.") {
  const button = document.querySelector(".swal2-confirm");
  if (!button) return;
  button.disabled = !enabled;
  button.style.opacity = enabled ? "" : "0.6";
  button.style.cursor = enabled ? "" : "not-allowed";
  button.title = enabled ? "" : why;
}
const FIQ_POP_CSS = `
.swal2-popup.fiqPop .swal2-title { color: #1B2F4E !important; } /* beats the host Swal title gray */
.fiqPop .fiqChoice { display: block; width: 100%; text-align: left; white-space: normal; padding: 10px 12px; background: #FFFFFF !important; background-image: none !important; border: 1px solid #E2E7EC; border-radius: 6px; box-shadow: none !important; color: #1B2F4E; cursor: pointer; } /* !important: Bootstrap theme gradient */
.fiqPop .fiqChoice:hover:not([disabled]) { background: #EFF6FE !important; border-color: #0664BA; }
.fiqPop .fiqChoice:focus-visible { outline: 2px solid #0664BA; outline-offset: 2px; }
.fiqPop .fiqChoice[disabled] { opacity: .6; cursor: not-allowed; }
.fiqPop .fiqIntro { text-align: left !important; margin: 4px 0 0 0; font-size: 14px; color: #1B2F4E; }
.fiqPop .fiqChoice .fiqChoiceHelp { display: block; font-size: 12px; color: #5B6B7C; margin-top: 2px; }
`;
function pinStandardPopup() {
  const popup = document.querySelector(".swal2-popup");
  if (!popup) return;
  popup.classList.remove("pickPopup");
  popup.style.setProperty("min-width", "0", "important");
  popup.style.removeProperty("max-width");
  popup.style.setProperty("width", "32em", "important");
}
function markFiqPopup() {
  if (!document.getElementById("fiqPopStyle")) {
    const style = document.createElement("style");
    style.id = "fiqPopStyle";
    style.textContent = FIQ_POP_CSS;
    document.head.appendChild(style);
  }
  const popup = document.querySelector(".swal2-popup");
  if (popup) popup.classList.add("fiqPop");
}
function showToContractorToggle(id) {
  return `<label for="${id}" style="display:flex;align-items:center;gap:6px;font-weight:normal;margin:8px 0 0 0;">
    <input id="${id}" type="checkbox" checked style="margin:0;"> Show to Vendor/Contractor</label>`;
}
function readToggle(id) {
  const box = document.getElementById(id);
  return box ? box.checked : true;
}
function todayIso() {
  const now = /* @__PURE__ */ new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
function recordExisting(options) {
  const { kind, projectID, projectType, resolveRouting, onSaved, preset, outside } = options;
  const noun = kind === "contract" ? "contract" : "assignment";
  const continueWith = (picked) => {
    const contractor = picked[0];
    if (!contractor) return;
    const Noun = kind === "contract" ? "Contract" : "Assignment";
    const askSigned = kind === "contract" && !!contractor.recordsOnly;
    const fileRequired = kind === "contract" && !outside;
    const star = ' <span style="color:#DC2626;">*</span>';
    const signedChoice = () => {
      if (!askSigned) return "yes";
      const box = document.querySelector('input[name="recordSigned"]:checked');
      return box ? box.value : "";
    };
    const field = (id, label, hint, input) => `
        <div style="display:block;margin:0 0 14px 0;">
          <label for="${id}" id="${id}Label" style="display:block;font-weight:600;margin:0 0 4px 0;">${label} <span style="color:#DC2626;">*</span></label>
          ${input}
          ${hint ? `<div style="display:block;font-size:12px;color:#5B6B7C;margin-top:3px;">${hint}</div>` : ""}
        </div>`;
    const inputStyle = "display:block;width:100%;box-sizing:border-box;";
    Swal.fire({
      title: kind === "contract" ? PATHS.recordContract.label : PATHS.recordAssignment.label,
      width: 520,
      html: `<div style="text-align:left;">
          <p style="font-size:13px;color:#1B2F4E;margin:0 0 4px 0;">Contractor: <strong>${escapeText(contractor.contractorName || "Selected contractor")}</strong></p>
          <p style="font-size:12px;color:#5B6B7C;margin:0 0 16px 0;">${contractor.recordsOnly ? "For work already agreed outside FacilIQ. It counts toward this project right away. Nothing is sent to the contractor." : `For work already agreed outside FacilIQ. It counts toward this project right away, and the contractor gets it in FacilIQ as ${kind === "contract" ? "contracted" : "assigned"}.`}</p>
          ${field(
        "recordName",
        `${Noun} name`,
        "",
        `<input id="recordName" class="form-control" maxlength="200" value="${escapeText(outside ? outside.name : "")}" style="${inputStyle}">`
      )}
          ${field(
        "recordAmount",
        `${Noun} amount`,
        "",
        `<div style="display:flex;align-items:center;gap:6px;"><span style="font-weight:600;">$</span><input id="recordAmount" class="form-control" type="number" min="0" step="0.01" placeholder="0.00" value="${outside && outside.amount != null ? escapeText(outside.amount) : ""}" style="${inputStyle}flex:1;"></div>`
      )}
          ${askSigned ? `<div style="display:block;margin:0 0 14px 0;">
            <span style="display:block;font-weight:600;margin:0 0 4px 0;">Is the contract fully signed? <span style="color:#DC2626;">*</span></span>
            <label style="font-weight:normal;margin:0 16px 0 0;"><input type="radio" name="recordSigned" value="yes" style="margin:0 4px 0 0;">Yes, it is signed</label>
            <label style="font-weight:normal;margin:0;"><input type="radio" name="recordSigned" value="no" style="margin:0 4px 0 0;">Not yet</label>
            <div style="display:block;font-size:12px;color:#5B6B7C;margin-top:3px;">Not yet keeps it at Contract sent until you mark it signed in the table.</div>
          </div>` : ""}
          ${field(
        "recordDate",
        "Signed date",
        "",
        `<input id="recordDate" class="form-control" type="date" value="${escapeText(outside && outside.dateAgreed ? outside.dateAgreed : todayIso())}" style="${inputStyle}">`
      )}
          <div style="display:block;margin:0 0 14px 0;">
            <label id="recordFileLabel" style="display:block;font-weight:600;margin:0 0 4px 0;">${fileRequired ? `Signed ${kind}${star}` : `${Noun} document (optional)`}</label>
            ${preset ? presetFileNote(preset) : fileDropBox("recordFile", `Drop the signed ${kind} here, or click to choose a file`)}
          </div>
        </div>`,
      showCancelButton: true,
      confirmButtonText: `Record ${noun}`,
      cancelButtonText: "Cancel",
      onOpen: () => {
        markFiqPopup();
        const ready = () => {
          const name = document.getElementById("recordName")?.value.trim();
          const amountText = document.getElementById("recordAmount")?.value.trim() || "";
          const amount = Number(amountText);
          const date = document.getElementById("recordDate")?.value;
          const file = preset ? preset.file : droppedFile("recordFile");
          const choice = signedChoice();
          const dateLabel = document.getElementById("recordDateLabel");
          if (dateLabel) dateLabel.innerHTML = `${choice === "no" ? "Sent date" : "Signed date"} <span style="color:#DC2626;">*</span>`;
          const fileLabel = document.getElementById("recordFileLabel");
          if (fileLabel) fileLabel.innerHTML = fileRequired ? `${choice === "no" ? Noun : `Signed ${kind}`}${star}` : `${Noun} document (optional)`;
          setConfirmEnabled(!!choice && !!name && amountText !== "" && Number.isFinite(amount) && amount >= 0 && !!date && (!!file || !fileRequired), fileRequired ? "Fill in every field and add the signed file first." : "Fill in every field first.");
        };
        document.querySelectorAll('input[name="recordSigned"]').forEach((box) => box.addEventListener("change", ready));
        ["recordName", "recordAmount", "recordDate"].forEach((id) => {
          const input = document.getElementById(id);
          if (input) {
            input.addEventListener("input", ready);
            input.addEventListener("change", ready);
          }
        });
        if (!preset) bindFileDrop("recordFile", ready);
        ready();
      },
      preConfirm: () => {
        const name = document.getElementById("recordName").value.trim();
        const amountText = document.getElementById("recordAmount").value.trim();
        const dateAgreed = document.getElementById("recordDate").value;
        const amount = Number(amountText);
        if (!name) {
          Swal.showValidationMessage(`Enter a ${noun} name`);
          return false;
        }
        if (!amountText || !Number.isFinite(amount) || amount < 0) {
          Swal.showValidationMessage("Enter an amount of zero or more");
          return false;
        }
        if (!dateAgreed) {
          Swal.showValidationMessage("Enter the date it was agreed");
          return false;
        }
        const file = preset ? preset.file : droppedFile("recordFile");
        if (!file && fileRequired) {
          Swal.showValidationMessage(`Add the signed ${noun}`);
          return false;
        }
        const choice = signedChoice();
        if (!choice) {
          Swal.showValidationMessage("Choose whether the contract is fully signed");
          return false;
        }
        return { name, amount, dateAgreed, file, show: !contractor.recordsOnly, signed: choice === "yes" };
      }
    }).then((result) => {
      if (!result || !result.value) return;
      const { file, show, ...details } = result.value;
      const notify = contractor.recordsOnly ? Promise.resolve([]) : pickContactsToNotify(contractor.contractorId, contractor.contractorName);
      notify.then((contactEmails) => {
        if (contactEmails === null) return;
        resolveRouting(projectID, projectType, [contractor.contractorId]).then((decisions) => {
          if (!decisions) return;
          popupWait(`Recording ${noun}`);
          fetch("/b/agreements?action=recordExisting", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contractorID: contractor.contractorId,
              projectID,
              projectType,
              kind,
              ...details,
              contactEmails: contactEmails.join(", "),
              ...outside ? { outsideRowId: outside.id } : {},
              ...decisions[contractor.contractorId] || {}
            })
          }).then((resp) => resp.json()).then((body) => {
            if (!body || body.success === false) {
              closeWait();
              Swal.fire("Error", body && body.error || `Could not record the ${noun}.`, "error");
              return;
            }
            const uploaded = file && body.rfpEntryId ? thenAfterAttached(uploadContractDocument(body.rfpEntryId, file, kind === "assignment" ? "Assignment" : "Contract", show), preset) : Promise.resolve(true);
            uploaded.then((ok) => {
              closeWait();
              if (body.warning) Swal.fire("Recorded", body.warning, "warning");
              else if (ok && body.linkedOutsideRowId && !outside) Swal.fire("Recorded", `The ${noun} is recorded. It replaces the outside contract with the same contractor and amount, so it counts once.`, "success");
              else if (ok) Swal.fire("Recorded", `The ${noun} is recorded.`, "success");
              else Swal.fire("Recorded", `The ${noun} is recorded, but the file did not upload. Use Upload contract in the table.`, "warning");
              onSaved();
            });
          }).catch(() => {
            closeWait();
            Swal.fire("Error", `Could not record the ${noun}.`, "error");
          });
        });
      });
    });
  };
  selectContractorsAndContacts({
    title: `Contractor for the existing ${noun}`,
    allowMultiple: false,
    mode: "record",
    onAddNew: pageAllowsAddingContractor() ? (typed) => addRecordsOnlyContractor(typed, continueWith) : void 0,
    onComplete: continueWith
  });
}
function pageAllowsAddingContractor() {
  const node = document.getElementById("contractorPickConfig");
  if (!node) return false;
  return node.getAttribute("data-outside-allowed") !== "false" && node.getAttribute("data-hide-inactive") !== "true";
}
function pageAllowsOutsideWork() {
  const node = document.getElementById("contractorPickConfig");
  return !node || node.getAttribute("data-outside-allowed") !== "false";
}
const DUP_CHECK_CSS = `
.fiqPop .dupCheckFq { margin: 12px 0 0; padding: 12px 14px; border: 1px solid #E2E7EC; border-radius: 6px; background: #FFFFFF; box-sizing: border-box; color: #1B2F4E; text-align: left; }
.fiqPop .dupCheckTitle { font-weight: 600; margin: 0 0 4px; }
.fiqPop .dupCheckHelp { font-size: 13px; color: #5B6B7C; margin: 0 0 10px; }
.fiqPop .dupCheckStatus { margin: 10px 0 0; font-size: 13px; }
.fiqPop .dupCheckStatus:empty { display: none; }
.fiqPop .dupCheckSearching { display: flex; align-items: center; gap: 8px; color: #5B6B7C; }
.fiqPop .dupCheckSearching::before { content: ""; width: 12px; height: 12px; border: 2px solid #E2E7EC; border-top-color: #0664BA; border-radius: 50%; animation: fiqDupSpin .8s linear infinite; }
@keyframes fiqDupSpin { to { transform: rotate(360deg); } }
.fiqPop .dupCheckOk { color: #15803D; }
.fiqPop .dupCheckWarn { color: #C2410C; font-weight: 600; }
.fiqPop .dupCheckList { list-style: none; margin: 8px 0 0; padding: 0; max-height: 260px; overflow-y: auto; }
.fiqPop .dupCheckItem { display: flex; align-items: flex-start; gap: 10px; padding: 8px 10px; margin: 0 0 6px; border: 1px solid #E2E7EC; border-left: 4px solid #EAB308; border-radius: 4px; }
.fiqPop .dupCheckItem.dupCheck-strong { border-left-color: #F97316; }
.fiqPop .dupCheckItemBody { flex: 1; min-width: 0; }
.fiqPop .dupCheckItemHead { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fiqPop .dupCheckName { font-weight: 600; color: #0664BA; }
.fiqPop .dupCheckTag { font-size: 11px; padding: 1px 6px; border: 1px solid #F97316; border-radius: 10px; color: #C2410C; }
.fiqPop .dupCheck-possible .dupCheckTag { border-color: #EAB308; color: #A16207; }
.fiqPop .dupCheckTag.dupCheckKind { border-color: #8A97A5; color: #5B6B7C; }
.fiqPop .dupCheckDetails, .fiqPop .dupCheckReasons { font-size: 12px; color: #5B6B7C; margin-top: 2px; }
.fiqPop .dupCheckMore { font-size: 12px; color: #5B6B7C; padding: 2px 10px; }
.fiqPop .dupCheckUse { flex: none; background: #EFF6FE; border: 1px solid #C9E4FD; color: #0664BA; border-radius: 3px; padding: 3px 12px; font-size: 12px; cursor: pointer; }
.fiqPop .dupCheckUse:hover { background: #C9E4FD; color: #033D72; }
.fiqPop .dupCheckUse:focus-visible { outline: 2px solid #0664BA; outline-offset: 2px; }
.fiqPop .dupCheckAck { display: flex; gap: 6px; align-items: flex-start; margin: 10px 0 0; font-size: 13px; font-weight: 600; cursor: pointer; }
.fiqPop .dupCheckAck[hidden] { display: none; }
.fiqPop .dupCheckAck input { margin: 2px 0 0; }
`;
let contractorIndexPromise = null;
function loadContractorIndex() {
  if (!contractorIndexPromise) {
    contractorIndexPromise = fetch("/b/agreements?action=contractorIndex").then((resp) => resp.json()).then((body) => body && body.success && Array.isArray(body.rows) ? body.rows : null).catch(() => null).then((rows) => {
      if (!rows) contractorIndexPromise = null;
      return rows;
    });
  }
  return contractorIndexPromise;
}
function addRecordsOnlyContractor(typed, then, options = {}) {
  let chosen = null;
  Swal.fire({
    title: "Add a Records only contractor",
    width: 600,
    html: `<div style="text-align:left;">
      <p style="font-size:13px;color:#5B6B7C;margin:0 0 16px 0;">A Records only contractor does not log in. Only a name is needed now${options.fromList ? "; the contractor's information form opens next" : ""}.</p>
      <div style="display:flex;align-items:center;gap:12px;margin:0;">
        <label for="newContractorName" style="flex:none;font-weight:600;margin:0;white-space:nowrap;">Company <span style="color:#DC2626;">*</span></label>
        <!-- !important: the host page fixes swal input widths. -->
        <input id="newContractorName" class="form-control" maxlength="200" autocomplete="off" value="${escapeText(typed)}" style="flex:1;min-width:0;width:auto !important;max-width:none;margin:0;box-sizing:border-box;">
      </div>
      <div class="dupCheckFq" id="newContractorDupCheck">
        <div class="dupCheckTitle">Duplicate check</div>
        <div class="dupCheckStatus" id="newContractorDupStatus" role="status"></div>
        <ul class="dupCheckList" id="newContractorDupList"></ul>
        <label class="dupCheckAck" id="newContractorDupAckLabel" hidden><input type="checkbox" id="newContractorDupAck"> Create a new contractor anyway.</label>
      </div>
    </div>`,
    showCancelButton: true,
    confirmButtonText: "Add",
    cancelButtonText: "Cancel",
    onOpen: () => {
      markFiqPopup();
      if (!document.getElementById("fiqDupCheckStyle")) {
        const style = document.createElement("style");
        style.id = "fiqDupCheckStyle";
        style.textContent = DUP_CHECK_CSS;
        document.head.appendChild(style);
      }
      const input = document.getElementById("newContractorName");
      const status = document.getElementById("newContractorDupStatus");
      const list = document.getElementById("newContractorDupList");
      const ackLabel = document.getElementById("newContractorDupAckLabel");
      const ack = document.getElementById("newContractorDupAck");
      let index;
      let checkedName = null;
      let hasMatches = false;
      let timer;
      const cleared = () => {
        const name = input.value.trim();
        if (!name) return false;
        if (index === null) return true;
        return checkedName === name && (!hasMatches || ack.checked);
      };
      const sync = () => setConfirmEnabled(cleared(), input.value.trim() ? "Finish the duplicate check first." : "Enter the company name first.");
      const setStatus = (cls, text) => {
        status.className = `dupCheckStatus ${cls}`;
        status.textContent = text;
      };
      const item = (m) => {
        const row = m.row;
        const li = document.createElement("li");
        li.className = `dupCheckItem dupCheck-${m.strength}`;
        const details = [row.city, row.state].filter(Boolean).join(", ");
        li.innerHTML = `<div class="dupCheckItemBody">
            <div class="dupCheckItemHead">
              ${row.url ? `<a class="dupCheckName" href="${escapeText(contractorHref(row.id))}" target="_blank" rel="noopener">${escapeText(row.name || "(no name)")}</a>` : `<span class="dupCheckName">${escapeText(row.name || "(no name)")}</span>`}
              <span class="dupCheckTag">${m.strength === "strong" ? "Likely duplicate" : "Possible match"}</span>
              <span class="dupCheckTag dupCheckKind">${row.recordsOnly ? "Records only" : "Uses FacilIQ"}</span>
              ${row.archived ? `<span class="dupCheckTag dupCheckKind">Archived</span>` : ""}
            </div>
            ${details ? `<div class="dupCheckDetails">${escapeText(details)}</div>` : ""}
            <div class="dupCheckReasons">${escapeText(m.reasons.join(" \xB7 "))}</div>
          </div>
          ${row.archived ? "" : `<button type="button" class="dupCheckUse">Use this one</button>`}`;
        const use = li.querySelector(".dupCheckUse");
        if (use) use.addEventListener("click", () => {
          chosen = { contractorId: row.id, contractorName: row.name, recordsOnly: !!row.recordsOnly, editUrl: row.url || "", existing: true };
          setConfirmEnabled(true);
          Swal.clickConfirm();
        });
        return li;
      };
      const run = () => {
        const name = input.value.trim();
        list.innerHTML = "";
        ack.checked = false;
        ackLabel.hidden = true;
        hasMatches = false;
        if (!name) {
          checkedName = null;
          setStatus("", "");
          sync();
          return;
        }
        if (index === null) {
          setStatus("dupCheckWarn", "The duplicate check could not load. Search the contractor list before you add.");
          sync();
          return;
        }
        if (index === void 0) {
          setStatus("dupCheckSearching", "Searching existing contractors\u2026");
          sync();
          return;
        }
        const matches = findDuplicates({ name, email: "", phone: "", address: "" }, index);
        checkedName = name;
        hasMatches = matches.length > 0;
        if (!hasMatches) {
          setStatus("dupCheckOk", "No existing contractor looks like this one.");
        } else {
          const strong = matches.filter((m) => m.strength === "strong").length;
          const possible = matches.length - strong;
          const parts = [];
          if (strong) parts.push(`${strong} likely duplicate${strong > 1 ? "s" : ""}`);
          if (possible) parts.push(`${possible} possible match${possible > 1 ? "es" : ""}`);
          setStatus("dupCheckWarn", `Found ${parts.join(" and ")}. Open each one to compare, or use one, before you add.`);
          matches.slice(0, 10).forEach((m) => list.appendChild(item(m)));
          if (matches.length > 10) {
            const more = document.createElement("li");
            more.className = "dupCheckMore";
            more.textContent = `and ${matches.length - 10} more`;
            list.appendChild(more);
          }
          ackLabel.hidden = false;
        }
        sync();
      };
      input.addEventListener("input", () => {
        window.clearTimeout(timer);
        checkedName = null;
        chosen = null;
        if (input.value.trim() && index !== null) {
          setStatus("dupCheckSearching", "Searching existing contractors\u2026");
          list.innerHTML = "";
          ackLabel.hidden = true;
        }
        sync();
        timer = window.setTimeout(run, 400);
      });
      ack.addEventListener("change", sync);
      run();
      loadContractorIndex().then((rows) => {
        index = rows;
        run();
      });
      input.focus();
    },
    preConfirm: () => {
      if (chosen) return chosen;
      const name = document.getElementById("newContractorName").value.trim();
      if (!name) {
        Swal.showValidationMessage("Enter the company name");
        return false;
      }
      return { create: name };
    }
  }).then((result) => {
    const value = result && result.value;
    if (!value) return;
    if (value.contractorId) {
      then([value]);
      return;
    }
    waitOpen("Adding contractor");
    fetch("/b/agreements?action=createRecordsOnlyContractor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: value.create, fromList: !!options.fromList }) }).then((resp) => resp.json()).then((body) => {
      waitClose();
      if (!body || !body.success || !body.contractorId) {
        Swal.fire("Not added", body && body.error || "Could not add the contractor.", "error");
        return;
      }
      then([{ contractorId: body.contractorId, contractorName: body.name || value.create, recordsOnly: true, editUrl: body.editUrl, existing: !!body.existing }]);
    }).catch(() => {
      waitClose();
      Swal.fire("Error", "Could not add the contractor.", "error");
    });
  });
}
function wireCompleteRecordsOnly(onSaved) {
  document.addEventListener("click", (event) => {
    const button = event.target?.closest?.(".completeRecordsOnlyBtn");
    if (!button) return;
    const rfpId = button.dataset.rfpId || "";
    Swal.fire({
      title: "Mark this work complete?",
      html: `<p style="text-align:left;font-size:13px;">This contractor does not use FacilIQ, so you are completing it for them. If your org requires completion photos or notes, add them to this project first.</p>`,
      showCancelButton: true,
      confirmButtonText: "Mark complete",
      onOpen: markFiqPopup,
      cancelButtonText: "Cancel"
    }).then((result) => {
      if (!result || !result.value) return;
      popupWait("Marking complete");
      fetch("/b/agreements?action=completeRecordsOnly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rfpId })
      }).then((resp) => resp.json()).then((body) => {
        closeWait();
        if (!body || body.success === false) {
          Swal.fire("Not completed", body && body.error || "Could not mark this complete.", "error");
          return;
        }
        Swal.fire("Completed", "The work is marked complete.", "success");
        onSaved();
      }).catch(() => {
        closeWait();
        Swal.fire("Error", "Could not mark this complete.", "error");
      });
    });
  });
}
function wireMarkRecordedSigned(onSaved) {
  document.addEventListener("click", (event) => {
    const button = event.target?.closest?.(".markRecordedSignedBtn");
    if (!button) return;
    const rfpId = button.dataset.rfpId || "";
    Swal.fire({
      title: "Mark this contract signed?",
      width: 520,
      html: `<div style="text-align:left;">
        <p style="font-size:13px;color:#5B6B7C;margin:0 0 16px 0;">It moves from Contract sent to Contracted and counts as accepted from the signed date.</p>
        <div style="display:block;margin:0 0 14px 0;">
          <label for="markSignedDate" style="display:block;font-weight:600;margin:0 0 4px 0;">Signed date <span style="color:#DC2626;">*</span></label>
          <input id="markSignedDate" class="form-control" type="date" value="${todayIso()}" style="display:block;width:100%;box-sizing:border-box;">
        </div>
        <div style="display:block;margin:0 0 14px 0;">
          <label style="display:block;font-weight:600;margin:0 0 4px 0;">Signed contract</label>
          ${fileDropBox("markSignedFile", "Drop the signed contract here, or click to choose a file")}
        </div>
      </div>`,
      showCancelButton: true,
      confirmButtonText: "Mark signed",
      cancelButtonText: "Cancel",
      onOpen: () => {
        markFiqPopup();
        bindFileDrop("markSignedFile");
      },
      preConfirm: () => {
        const signedDate = document.getElementById("markSignedDate").value;
        if (!signedDate) {
          Swal.showValidationMessage("Enter the signed date");
          return false;
        }
        return { signedDate, file: droppedFile("markSignedFile") };
      }
    }).then((result) => {
      if (!result || !result.value) return;
      const { signedDate, file } = result.value;
      popupWait("Marking signed");
      fetch("/b/agreements?action=markRecordedSigned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rfpId, signedDate })
      }).then((resp) => resp.json()).then((body) => {
        if (!body || body.success === false) {
          closeWait();
          Swal.fire("Not signed", body && body.error || "Could not mark this signed.", "error");
          return;
        }
        const uploaded = file ? uploadContractDocument(rfpId, file, "Contract", false) : Promise.resolve(true);
        uploaded.then((ok) => {
          closeWait();
          if (ok) Swal.fire("Signed", "The contract is marked signed.", "success");
          else Swal.fire("Signed", "The contract is marked signed, but the file did not upload. Use Upload contract in the table.", "warning");
          onSaved();
        });
      }).catch(() => {
        closeWait();
        Swal.fire("Error", "Could not mark this signed.", "error");
      });
    });
  });
}
function disableDeletesWithInvoices() {
  const buttons = Array.from(document.querySelectorAll(".deleteRecordedBtn"));
  const rfpIds = buttons.map((b) => b.dataset.rfpId || "").filter(Boolean);
  if (!rfpIds.length) return;
  fetch("/b/agreements?action=recordedInvoiceCounts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rfpIds })
  }).then((resp) => resp.json()).then((body) => {
    const blocks = recordedDeleteBlocks(rfpIds, body);
    buttons.forEach((button) => {
      const reason = blocks[button.dataset.rfpId || ""];
      if (!reason) return;
      button.setAttribute("aria-disabled", "true");
      button.style.opacity = "0.6";
      button.style.cursor = "not-allowed";
      button.title = reason;
      button.setAttribute("aria-label", `Delete (unavailable): ${reason}`);
    });
  }).catch(() => {
  });
}
function wireDeleteRecorded(afterDelete) {
  disableDeletesWithInvoices();
  document.addEventListener("click", (event) => {
    const button = event.target?.closest?.(".deleteRecordedBtn");
    if (!button) return;
    if (button.getAttribute("aria-disabled") === "true") {
      Swal.fire("Cannot delete", button.title, "info");
      return;
    }
    const rfpId = button.dataset.rfpId || "";
    Swal.fire({
      title: "Delete this recorded contract or assignment?",
      html: `<p style="text-align:left;font-size:13px;">This permanently removes it from the project and the contracted amount. It cannot be undone. To keep a record of it, cancel it instead.</p>`,
      showCancelButton: true,
      confirmButtonText: "Delete",
      onOpen: markFiqPopup,
      cancelButtonText: "Keep it"
    }).then((result) => {
      if (!result || !result.value) return;
      popupWait("Deleting");
      fetch("/b/agreements?action=deleteRecorded", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rfpId })
      }).then((resp) => resp.json()).then((body) => {
        closeWait();
        if (!body || body.success === false) {
          Swal.fire("Not deleted", body && body.error || "Could not delete it.", "error");
          return;
        }
        afterDelete();
      }).catch(() => {
        closeWait();
        Swal.fire("Error", "Could not delete it.", "error");
      });
    });
  });
}
function wireLogBid(onSaved) {
  const button = document.getElementById("logBidButton");
  if (!button) return;
  button.addEventListener("click", () => {
    const projectID = button.getAttribute("data-project-id") || "";
    const preset = nextBidPreset;
    nextBidPreset = null;
    const continueWith = (picked) => {
      const contractor = picked[0];
      if (!contractor) return;
      if (contractor.recordsOnly && !pageAllowsOutsideWork()) {
        Swal.fire("Not allowed", "Your org does not allow bids to be logged for Records only contractors.", "info");
        return;
      }
      const block = (id, label, required, input, hint = "") => `
        <div style="display:block;margin:0 0 14px 0;">
          <label for="${id}" style="display:block;font-weight:600;margin:0 0 4px 0;">${label}${required ? ` <span style="color:#DC2626;">*</span>` : ""}</label>
          ${input}
          ${hint ? `<div style="display:block;font-size:12px;color:#5B6B7C;margin-top:3px;">${hint}</div>` : ""}
        </div>`;
      const inputStyle = "display:block;width:100%;box-sizing:border-box;";
      Swal.fire({
        title: "Log a bid",
        width: 520,
        html: `<div style="text-align:left;">
          <p style="font-size:13px;color:#1B2F4E;margin:0 0 4px 0;">Contractor: <strong>${escapeText(contractor.contractorName || "Selected contractor")}</strong></p>
          <p style="font-size:12px;color:#5B6B7C;margin:0 0 16px 0;">${contractor.recordsOnly ? "This contractor does not use FacilIQ. The bid is kept for reference; once funds are approved, record the contract." : "The contractor will see this bid on their side as submitted, and you can accept or reject it as usual."}</p>
          ${block("bidAmount", "Bid amount", true, `<div style="display:flex;align-items:center;gap:6px;"><span style="font-weight:600;">$</span><input id="bidAmount" class="form-control" type="number" min="0" step="0.01" placeholder="0.00" style="${inputStyle}flex:1;"></div>`)}
          ${block("bidDate", "Bid date", true, `<input id="bidDate" class="form-control" type="date" value="${todayIso()}" style="${inputStyle}">`, "The day you received the bid.")}
          ${block("bidValidUntil", "Valid until", false, `<input id="bidValidUntil" class="form-control" type="date" style="${inputStyle}">`)}
          ${block("bidFile", "Bid document", false, `${preset ? presetFileNote(preset) : fileDropBox("bidFile", "Drop the bid here, or click to choose a file")}${contractor.recordsOnly ? "" : showToContractorToggle("bidFileShow")}`, "Opens from the bid row.")}
        </div>`,
        showCancelButton: true,
        confirmButtonText: "Log bid",
        cancelButtonText: "Cancel",
        onOpen: () => {
          markFiqPopup();
          if (!preset) bindFileDrop("bidFile");
        },
        preConfirm: () => {
          const amountText = document.getElementById("bidAmount").value.trim();
          const amount = Number(amountText);
          const bidDate = document.getElementById("bidDate").value;
          const validUntil = document.getElementById("bidValidUntil").value;
          if (!amountText || !Number.isFinite(amount) || amount < 0) {
            Swal.showValidationMessage("Enter a bid amount of zero or more");
            return false;
          }
          if (!bidDate) {
            Swal.showValidationMessage("Enter the bid date");
            return false;
          }
          const file = preset ? preset.file : droppedFile("bidFile");
          return { amount, bidDate, validUntil, file, show: contractor.recordsOnly ? false : readToggle("bidFileShow") };
        }
      }).then((result) => {
        if (!result || !result.value) return;
        const { file, show, ...details } = result.value;
        const notify = contractor.recordsOnly ? Promise.resolve([]) : pickContactsToNotify(contractor.contractorId, contractor.contractorName);
        notify.then((contactEmails) => {
          if (contactEmails === null) return;
          const post = (confirmDuplicate) => {
            popupWait("Logging bid");
            fetch("/b/agreements?action=logBid", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ contractorID: contractor.contractorId, projectID, ...details, contactEmails: contactEmails.join(", "), confirmDuplicate })
            }).then((resp) => resp.json()).then((body) => {
              if (body && body.success !== false && !body.duplicate && file && body.rfpEntryId) {
                thenAfterAttached(uploadContractDocument(body.rfpEntryId, file, "RFP", show), preset).then((ok) => {
                  closeWait();
                  if (ok) Swal.fire("Logged", "The bid is logged.", "success");
                  else Swal.fire("Logged", "The bid is logged, but the file did not upload.", "warning");
                  onSaved();
                });
                return;
              }
              closeWait();
              if (body && body.duplicate) {
                Swal.fire({
                  title: "Already has a bid",
                  text: `${contractor.contractorName || "This contractor"} already has a bid on this project. Log another one?`,
                  showCancelButton: true,
                  confirmButtonText: "Log another",
                  onOpen: markFiqPopup,
                  cancelButtonText: "Cancel"
                }).then((r) => {
                  if (r && r.value) post(true);
                });
                return;
              }
              if (!body || body.success === false) {
                Swal.fire("Error", body && body.error || "Could not log the bid.", "error");
                return;
              }
              Swal.fire("Logged", "The bid is logged.", "success");
              onSaved();
            }).catch(() => {
              closeWait();
              Swal.fire("Error", "Could not log the bid.", "error");
            });
          };
          post(false);
        });
      });
    };
    selectContractorsAndContacts({
      title: "Contractor who sent the bid",
      allowMultiple: false,
      mode: "record",
      onAddNew: pageAllowsAddingContractor() ? (typed) => addRecordsOnlyContractor(typed, continueWith) : void 0,
      onComplete: continueWith
    });
  });
}
function wireArchiveBid(onSaved) {
  document.addEventListener("click", (event) => {
    const button = event.target?.closest?.(".archiveBidBtn");
    if (!button) return;
    const rfpId = button.dataset.rfpId || "";
    Swal.fire({
      title: "Archive this logged bid?",
      text: "It leaves the RFPs table. Nothing is sent.",
      showCancelButton: true,
      confirmButtonText: "Archive",
      onOpen: markFiqPopup,
      cancelButtonText: "Cancel"
    }).then((result) => {
      if (!result || !result.value) return;
      popupWait("Archiving");
      fetch("/b/agreements?action=archiveBid", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rfpId }) }).then((resp) => resp.json()).then((body) => {
        closeWait();
        if (!body || body.success === false) {
          Swal.fire("Error", body && body.error || "Could not archive it.", "error");
          return;
        }
        onSaved();
      }).catch(() => {
        closeWait();
        Swal.fire("Error", "Could not archive it.", "error");
      });
    });
  });
}
export {
  FIQ_POP_CSS,
  NOT_YET_APPROVED,
  PATHS,
  addRecordsOnlyContractor,
  choosePath,
  markFiqPopup,
  pageAllowsOutsideWork,
  pinStandardPopup,
  recordExisting,
  setNextBidPreset,
  uploadContractDocument,
  wireArchiveBid,
  wireCompleteRecordsOnly,
  wireDeleteRecorded,
  wireLogBid,
  wireMarkRecordedSigned,
  wireUploadContract
};
