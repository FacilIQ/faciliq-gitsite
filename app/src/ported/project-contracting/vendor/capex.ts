// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/contract-project-capex-merge/static/script.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
const __spa = { reload: () => {} };
import { cleanHtml } from "../../../lib/safeHtml";
import { applyStatusBadges } from "./statusBadge";
import { bootRfpNoteIcons } from "./rfpNoteIcon";
import { selectContractorsAndContacts, withAgreements } from "./contractorPick";
import { vendorStatusBadge } from "./vendorPickStatus";
import { initCompletionPanels, initViewContractPopups } from "./completionPanel";
import { choosePath, markFiqPopup, pinStandardPopup, NOT_YET_APPROVED, PATHS, pageAllowsOutsideWork, recordExisting, wireArchiveBid, wireCompleteRecordsOnly, wireDeleteRecorded, wireMarkRecordedSigned, wireLogBid, wireUploadContract, setNextBidPreset } from "./recordExisting";

/** Text for an HTML template (names come from records). */
function escVendorText(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c] as string);
}
function throwIfRefused(body) {
  if (body && body.success === false) throw Object.assign(new Error(String(body.error || "The request was refused.")), { refused: true });
}
function refusalText(err, fallback) {
  return err && err.refused ? err.message : fallback;
}
function parseAgreementJson(json) {
  if (json && typeof json === "object") return json;
  const parsed = JSON.parse(String(json || ""));
  if (typeof parsed === "string") return JSON.parse(parsed);
  return parsed;
}
const USDollar = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2
});
const headF = ({ title, button, hint, className, isCollapsable, content, isOpen }) => {
  const headBtn = button ? `<div class="sectionBtn">${button}</div>` : "";
  const headHint = hint ? `<div class="hint">${hint}</div>` : "";
  const collapseId = "header_" + Math.round(Math.random() * 1e6);
  const twisty = isCollapsable ? `<img id="${collapseId}" src="/images/buttons/btn_twisty_minus.gif" alt="Toggle" style="margin:4px;">` : "";
  const collapseContent = isCollapsable ? `<div class="groupedRow ${collapseId}">${content || ""}</div>` : "";
  const collapseOnclick = isCollapsable ? ` onclick="groups.clickHeader('${collapseId}')"` : "";
  let collapseScript = "";
  const scriptText = `
    groups.addHeader("${collapseId}", ${isOpen != null ? isOpen : true});
    groups.init();
  `;
  const scriptSource = "/jslib/groupingfields.js";
  if (isCollapsable) {
    if (typeof document != "undefined") {
      const script = document.createElement("script");
      script.type = "text/javascript";
      script.src = scriptSource;
      script.onload = () => {
        Function(scriptText)();
      };
      document.body.appendChild(script);
    } else {
      collapseScript += `<script type="text/javascript" src="${scriptSource}"><\/script>`;
      collapseScript += `
        <script type="text/javascript">
          window.addEventListener("load", () => {
            ${scriptText}
          })
        <\/script>
      `;
    }
  }
  return `
    <div class="${className || "relate_header"}">
      <div class="sectionHeader sectionRuleB" style="display: flex;cursor: pointer;">
        <div class="sectionTitle" style="flex: 1"${collapseOnclick}>
          ${twisty}
          <label>${title}</label>
        </div>
        ${headBtn}
      </div>
      ${headHint}
    </div>
    ${collapseContent}
    ${collapseScript}
  `;
};
const tableF = ({ className, id, showHeaders, tableRows }) => {
  const tableTagF = (item, tag, className2) => {
    return `<${tag}${className2 ? ` class="${className2}"` : ""}>${item}</${tag}>`;
  };
  const getRow = (row) => {
    return tableTagF(Object.entries(row).map(([key, value]) => tableTagF(value, "td", key)).join(""), "tr");
  };
  const getColNum = (row) => {
    return Object.entries(row).length;
  };
  const attributes = new Array();
  attributes.push(`class="${className || "table"}"`);
  if (id)
    attributes.push(`id="${id}"`);
  let hasRowGroups = false;
  const finalRows = tableRows.map((rowInfo) => {
    if (rowInfo.rowGroup) {
      hasRowGroups = true;
      return `
        <tbody${rowInfo.className ? ` class="${rowInfo.className}"` : ""}>
          ${rowInfo.rowGroupHeader ? `
            <tr class="rowGroupHeader">
              <td colspan="${getColNum(rowInfo.rowGroup[0])}">${rowInfo.rowGroupHeader}</td>
            </tr>
          ` : ""}
          ${rowInfo.rowGroup.map((row) => getRow(row)).join("")}
        </tbody>`;
    } else {
      return getRow(rowInfo);
    }
  }).join("");
  const headerFrom = hasRowGroups ? tableRows[0].rowGroup[0] : tableRows[0];
  const finalHeaders = tableTagF(tableTagF(Object.keys(headerFrom || {}).map((item) => tableTagF(item, "th", item)).join(""), "tr"), "thead");
  return `
    <table ${attributes.join(" ")}>
      ${showHeaders !== false ? finalHeaders : ""}
      ${finalRows}
    </table>
  `;
};
Object.assign(window, { headF, tableF });
function generateFieldInputInline(rawField, rawValue = "") {
  // GitSite: labels, options and ids from the template are plain text, escaped before they go into markup.
  const field = {
    ...rawField,
    fieldId: escVendorText(rawField.fieldId),
    mergeTag: escVendorText(rawField.mergeTag),
    fieldLabel: escVendorText(rawField.fieldLabel),
    fieldType: escVendorText(rawField.fieldType),
    signatureType: rawField.signatureType == null ? rawField.signatureType : escVendorText(rawField.signatureType),
    options: Array.isArray(rawField.options) ? rawField.options.map(escVendorText) : []
  };
  const value = Array.isArray(rawValue) ? rawValue.map(escVendorText) : typeof rawValue === "boolean" ? rawValue : escVendorText(rawValue);
  const fieldId = `field_${field.fieldId}`;
  const requiredAttr = field.required ? "required" : "";
  const requiredMark = field.required ? '<span style="color: red; font-weight: bold; font-size: 1.2em; margin-left: 2px;">*</span>' : "";
  const showLabel = field.showLabel !== false;
  const labelHtml = showLabel ? `<strong>${field.fieldLabel}${requiredMark}:</strong> ` : "";
  const labelHtmlBlock = showLabel ? `<strong>${field.fieldLabel}${requiredMark}:</strong><br>` : "";
  const inlineRequiredMark = !showLabel && field.required ? requiredMark : "";
  switch (field.fieldType) {
    case "text":
      return `<span class="inline-field">${labelHtml}<input type="text" id="${fieldId}" class="form-control agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" value="${value}" ${requiredAttr} style="display: inline-block; width: auto; min-width: 200px;" />${inlineRequiredMark}</span>`;
    case "memo":
      return `<div class="inline-field" style="margin: 10px 0; padding: 10px; background: #f9f9f9; border: 1px solid #ddd;">${labelHtmlBlock || requiredMark}<textarea id="${fieldId}" class="form-control agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" rows="4" ${requiredAttr} style="width: 100%; margin-top: 5px;">${value}</textarea></div>`;
    case "date":
      return `<span class="inline-field">${labelHtml}<input type="date" id="${fieldId}" class="form-control agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" value="${value}" ${requiredAttr} style="display: inline-block; width: auto;" />${inlineRequiredMark}</span>`;
    case "boolean":
      if (field.displayAs === "checkbox") {
        const requiredData2 = field.required ? 'data-required="true"' : "";
        return `<span class="inline-field"><label><input type="checkbox" id="${fieldId}" class="agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" ${requiredData2} ${value ? "checked" : ""} />${showLabel ? ` <strong>${field.fieldLabel}${requiredMark}</strong>` : `${requiredMark}`}</label></span>`;
      } else {
        return `<span class="inline-field">${labelHtml}<select id="${fieldId}" class="form-control agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" ${requiredAttr} style="display: inline-block; width: auto;"><option value="yes" ${value === "yes" ? "selected" : ""}>Yes</option><option value="no" ${value === "no" ? "selected" : ""}>No</option></select>${inlineRequiredMark}</span>`;
      }
    case "number":
      const formatType = field.format === "currency" ? 'number" step="0.01' : "number";
      const prefix = field.format === "currency" ? "$" : "";
      const contractAmountNote = field.role === "contractAmount" ? ' <small class="text-muted" title="This value becomes the contract amount on the contractor project when the contract is sent.">(sets contract amount)</small>' : "";
      return `<span class="inline-field">${labelHtml}${prefix}<input type="${formatType}" id="${fieldId}" class="form-control agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" value="${value}" ${requiredAttr} style="display: inline-block; width: auto; min-width: 100px;" />${inlineRequiredMark}${contractAmountNote}</span>`;
    case "single-select":
      const options = field.options || [];
      return `<span class="inline-field">${labelHtml}<select id="${fieldId}" class="form-control agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" ${requiredAttr} style="display: inline-block; width: auto; min-width: 150px;"><option value="">-- Select --</option>${options.map((opt) => `<option value="${opt}" ${value === opt ? "selected" : ""}>${opt}</option>`).join("")}</select>${inlineRequiredMark}</span>`;
    case "multi-select":
      const multiOptions = field.options || [];
      const selectedValues = Array.isArray(value) ? value : [];
      return `<div class="inline-field" style="margin: 10px 0; padding: 10px; background: #f9f9f9; border: 1px solid #ddd;">${labelHtmlBlock || requiredMark}<select id="${fieldId}" class="form-control agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" multiple ${requiredAttr} style="width: 100%; margin-top: 5px;">${multiOptions.map((opt) => `<option value="${opt}" ${selectedValues.includes(opt) ? "selected" : ""}>${opt}</option>`).join("")}</select><br><small class="form-text text-muted">Hold Ctrl/Cmd to select multiple</small></div>`;
    case "image":
      return `<div class="inline-field" style="margin: 10px 0; padding: 10px; background: #f9f9f9; border: 1px solid #ddd;">${labelHtmlBlock || requiredMark}<input type="file" id="${fieldId}" class="form-control agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" accept="image/*" ${requiredAttr} style="margin-top: 5px;" /></div>`;
    case "signature":
      const sigType = field.signatureType || "staff";
      const requiredData = field.required ? 'data-required="true"' : "";
      if (sigType === "staff") {
        const labelText = showLabel ? field.fieldLabel : "Staff Signature";
        return `<div class="inline-field" style="margin: 10px 0;">${showLabel ? `<div style="font-weight: 600; margin-bottom: 10px;">${field.fieldLabel} ${requiredMark}</div>` : `${requiredMark}`}<label class="relateSig btn btn-default" title="Sign as: Staff Member"><input type="checkbox" id="${fieldId}" class="agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" data-signature-type="${sigType}" ${requiredData} value="signed" />${labelText} ${requiredMark}</label></div>`;
      } else {
        return `<div class="inline-field" style="margin: 10px 0; padding: 10px; background: #fffacd; border: 1px dashed #ccc;">${labelHtmlBlock}<div class="signature-placeholder" style="border: 1px dashed #999; padding: 10px; text-align: center; margin-top: 5px;"><em>Contractor signature will be collected</em></div><input type="hidden" id="${fieldId}" class="agreement-field" data-field-id="${field.fieldId}" data-merge-tag="${field.mergeTag}" data-signature-type="${sigType}" ${requiredData} /></div>`;
      }
    default:
      return `<span class="inline-field" style="color: red;"><em>Unsupported field type: ${field.fieldType}</em></span>`;
  }
}
function validateRequiredFields() {
  let allValid = true;
  document.querySelectorAll(".agreement-field").forEach((input) => {
    const inputElement = input;
    const sigType = inputElement.dataset.signatureType;
    if (sigType === "contractor") {
      return;
    }
    const isRequired = inputElement.hasAttribute("required") || inputElement.dataset.required === "true";
    if (isRequired) {
      if (inputElement.type === "checkbox") {
        if (!inputElement.checked) {
          allValid = false;
        }
      } else if (inputElement.tagName === "SELECT" && inputElement.hasAttribute("multiple")) {
        const selectElement = inputElement;
        if (selectElement.selectedOptions.length === 0) {
          allValid = false;
        }
      } else if (inputElement.type === "file") {
        if (!inputElement.files || inputElement.files.length === 0) {
          allValid = false;
        }
      } else {
        if (!inputElement.value || inputElement.value.trim() === "") {
          allValid = false;
        }
      }
    }
  });
  return allValid;
}
function contractAmountFieldValue(template, fieldValues) {
  const field = (template.fields || []).find((f) => f.role === "contractAmount");
  if (!field) return null;
  const amount = parseFloat(String(fieldValues[field.fieldId] ?? "").replace(/[$,\s]/g, ""));
  return isNaN(amount) ? null : amount;
}
function confirmContractAmountChange(template, fieldValues, projectID, projectType, contractors) {
  const amount = contractAmountFieldValue(template, fieldValues);
  if (amount === null) return Promise.resolve(true);
  return fetch("/b/agreements?action=getContractAmountCheck", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      projectID,
      projectType,
      contractors: contractors.map((c) => ({ contractorId: c.contractorId, targetRfpEntryId: c.targetRfpEntryId, forceNew: c.forceNew }))
    })
  }).then((resp) => resp.json()).then((res) => {
    if (!res.success) throw new Error(res.error || "check failed");
    const names = new Map(contractors.map((c) => [c.contractorId, c.contractorName]));
    const bidLines = [];
    const nteLines = [];
    (res.results || []).forEach((r) => {
      const rawName = names.get(r.contractorId) || "Contractor";
      const safeName = rawName.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const who = contractors.length > 1 ? `<strong>${safeName}:</strong> ` : "";
      if (r.contractAmount != null && Math.round(r.contractAmount * 100) !== Math.round(amount * 100)) {
        bidLines.push(`${who}The contract amount is currently ${USDollar.format(r.contractAmount)}. Are you sure you want to overwrite it with ${USDollar.format(amount)}?`);
      }
      if (r.nteAmount != null && r.nteAmount > 0 && amount > r.nteAmount) {
        nteLines.push(`${who}${USDollar.format(amount)} is over the NTE of ${USDollar.format(r.nteAmount)}. When the contractor accepts the job, it will go to NTE exceeded for supervisor review.`);
      }
    });
    if (!bidLines.length && !nteLines.length) return true;
    return Swal.fire({
      title: bidLines.length ? "Overwrite contract amount?" : "Contract amount is over the NTE",
      html: bidLines.concat(nteLines).map((line) => `<p style="text-align: left;">${line}</p>`).join(""),
      type: "warning",
      showCancelButton: true,
      confirmButtonText: bidLines.length ? "Yes, overwrite" : "Send anyway",
      cancelButtonText: "Cancel"
    }).then((result) => !!result.value);
  }).catch((err) => {
    console.error("getContractAmountCheck failed", err);
    return Swal.fire("Error", "Could not check the current contract amount. Nothing was sent.", "error").then(() => false);
  });
}
function renderContentWithFields(template) {
  // GitSite: the template body is cleaned before and after its fields are put in (the dialog sets it as HTML).
  let contentHtml = cleanHtml(String(template.content ?? ""));
  const fieldMap = /* @__PURE__ */ new Map();
  template.fields.forEach((field) => {
    if (field.editable) {
      fieldMap.set(field.mergeTag, field);
    }
  });
  contentHtml = contentHtml.replace(/\{\{([A-Z_]+)\}\}/g, (match, mergeTag) => {
    const field = fieldMap.get(mergeTag);
    if (field) {
      return generateFieldInputInline(field);
    } else {
      return match;
    }
  });
  return cleanHtml(`<div style="max-height: 60vh; overflow-y: auto; text-align: left; padding: 15px; border: 1px solid #ddd; background: #fff;">${contentHtml}</div>`);
}
const initContractProjectPage = () => {
  document.querySelectorAll("#rfpsTable tbody td[class='Bid documents'] a, .viewRecordedDoc[data-docvalue]").forEach((curDoc) => {
    const rawHref = curDoc.getAttribute("data-docvalue") || curDoc.getAttribute("href") || "";
    if (/editdatarecord\.jsp/i.test(rawHref)) return;
    curDoc.removeAttribute("target");
    curDoc.removeAttribute("onclick");
    if (!curDoc.classList.contains("viewRecordedDoc")) curDoc.setAttribute("style", "cursor: pointer;");
    curDoc.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      const hrefValue = curDoc.getAttribute("data-docvalue") || curDoc.getAttribute("href");
      if (!hrefValue) return;
      const docPath = hrefValue.toLowerCase();
      let html = "";
      if (docPath.includes(".docx") || docPath.includes(".doc")) {
        Swal.fire({
          title: "Document Viewer",
          html: `<div style="text-align:center;padding:20px;"><div style="font-size:48px;margin-bottom:20px;">\u{1F4C4}</div><p>This file is not in a readily viewable state.</p><p style="color:#666;font-size:.9em;">Would you like to convert it or download the original?</p></div>`,
          showCancelButton: true,
          confirmButtonText: "Convert & View",
          cancelButtonText: "Download File",
          confirmButtonColor: "#007bff",
          cancelButtonColor: "#6c757d"
        }).then((result) => {
          if (result.value === true) {
            Swal.fire({ html: `<div style="text-align:center;padding:20px;"><p>Converting...</p></div>`, showConfirmButton: false, width: "90%", heightAuto: false });
            setTimeout(() => {
              Swal.close();
              Swal.fire({ html: `<iframe class="pdfView" style="width:100%;padding-bottom:2rem;height:70rem;resize:vertical;" src="/b/inlinepdf${hrefValue}"></iframe>`, showCloseButton: true, showConfirmButton: false, width: "90%", heightAuto: false, customClass: { container: "document-viewer-modal" } });
            }, 1500);
          } else if (result.dismiss === Swal.DismissReason.cancel || result.value === false) {
            const link = document.createElement("a");
            link.href = hrefValue;
            link.download = "";
            link.target = "_blank";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }
        });
      } else if (docPath.includes(".pdf")) {
        html = `<iframe class="pdfView" style="width:100%;padding-bottom:2rem;height:70rem;resize:vertical;" src="/b/inlinepdf${hrefValue}"></iframe>`;
        Swal.fire({ html, showCloseButton: true, showConfirmButton: false, width: "90%", heightAuto: false, customClass: { container: "document-viewer-modal" } });
        document.querySelector(".swal2-popup.swal2-modal.swal2-show")?.classList.add("docSwal");
      } else if (docPath.includes(".jpg") || docPath.includes(".jpeg") || docPath.includes(".png") || docPath.includes(".gif") || docPath.includes(".bmp") || docPath.includes(".webp")) {
        html = `<img class="swalImg" src="${hrefValue}"><br><a href="${hrefValue}">Download Image</a>`;
        Swal.fire({ html, showCloseButton: true, showConfirmButton: false, width: "90%", heightAuto: false, customClass: { container: "document-viewer-modal" } });
      } else {
        Swal.fire({
          title: "File Viewer",
          html: `<div style="text-align:center;padding:20px;"><div style="font-size:48px;margin-bottom:20px;">\u{1F4C1}</div><p>This file type cannot be previewed inline.</p><p style="color:#666;font-size:.9em;">Would you like to try to convert it or download it?</p></div>`,
          showCancelButton: true,
          confirmButtonText: "Try to Convert",
          cancelButtonText: "Download File",
          confirmButtonColor: "#007bff",
          cancelButtonColor: "#6c757d"
        }).then((result) => {
          if (result.value === true) {
            Swal.fire({ html: `<div style="text-align:center;padding:20px;"><p>Converting...</p></div>`, showConfirmButton: false, width: "90%", heightAuto: false });
            setTimeout(() => {
              Swal.close();
              Swal.fire({ html: `<iframe class="pdfView" style="width:100%;padding-bottom:2rem;height:70rem;resize:vertical;" src="/b/inlinepdf${hrefValue}"></iframe>`, showCloseButton: true, showConfirmButton: false, width: "90%", heightAuto: false, customClass: { container: "document-viewer-modal" } });
            }, 1500);
          } else if (result.dismiss === Swal.DismissReason.cancel || result.value === false) {
            const link = document.createElement("a");
            link.href = hrefValue;
            link.download = "";
            link.target = "_blank";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }
        });
      }
    });
  });
  document.querySelector("#generateRfpButton")?.addEventListener("click", () => {
    let rfpDecisions = {};
    selectContractorsAndContacts({
      title: "Select contractors for RFP",
      allowMultiple: true,
      beforeContacts: (picked) => resolveContractorRouting(String(document.querySelector("#generateRfpButton")?.dataset.projectId || ""), "Capex", picked.map((c) => c.contractorId), "rfp").then((decisions) => {
        if (!decisions) return false;
        rfpDecisions = decisions;
        return true;
      }),
      onComplete: (selectedData) => {
        withAgreements((agreements) => {
          const dataObject = { Agreements: agreements, Contractors: {} };
          console.log("RFP - Selected contractors and contacts:", selectedData);
          const rfpAgreements = Object.entries(dataObject.Agreements).filter(([key, agreement]) => agreement.Type === "rfp");
          if (rfpAgreements.length === 0) {
            Swal.fire("No RFP Templates", "No RFP templates are available.", "warning");
            return;
          }
          let html = `<select id="agreementSelect" class="form-control">`;
          rfpAgreements.forEach(([key, agreementItem]) => {
            html += `<option value="${escVendorText(agreementItem.ID)}">${escVendorText(agreementItem.Name)}</option>`;
          });
          html += `</select>`;
          Swal.fire({
            title: "Select an RFP template",
            html,
            showCancelButton: true,
            confirmButtonText: "Next",
            cancelButtonText: "Cancel",
            preConfirm: () => {
              return document.querySelector("#agreementSelect").value;
            }
          }).then((result) => {
            if (result.value) {
              const selectedAgreement = dataObject.Agreements[result.value];
              const template = parseAgreementJson(selectedAgreement.Json);
              const fieldsHtml = renderContentWithFields(template);
              Swal.fire({
                title: `Edit RFP: ${escVendorText(template.templateName)}`,
                html: fieldsHtml,
                showCancelButton: true,
                confirmButtonText: "Create RFP",
                cancelButtonText: "Cancel",
                width: "800px",
                onOpen: () => {
                  const confirmButton = document.querySelector(".swal2-confirm");
                  if (confirmButton) {
                    confirmButton.disabled = !validateRequiredFields();
                  }
                  document.querySelectorAll(".agreement-field").forEach((field) => {
                    field.addEventListener("input", () => {
                      if (confirmButton) {
                        confirmButton.disabled = !validateRequiredFields();
                      }
                    });
                    field.addEventListener("change", () => {
                      if (confirmButton) {
                        confirmButton.disabled = !validateRequiredFields();
                      }
                    });
                  });
                },
                preConfirm: () => {
                  const fieldValues = {};
                  document.querySelectorAll(".agreement-field").forEach((input) => {
                    const fieldId = input.dataset.fieldId;
                    const inputElement = input;
                    if (inputElement.type === "checkbox") {
                      fieldValues[fieldId] = inputElement.checked;
                    } else if (inputElement.tagName === "SELECT" && inputElement.hasAttribute("multiple")) {
                      const selectElement = inputElement;
                      fieldValues[fieldId] = Array.from(selectElement.selectedOptions).map((opt) => opt.value);
                    } else {
                      fieldValues[fieldId] = inputElement.value;
                    }
                  });
                  return fieldValues;
                }
              }).then((fieldResult) => {
                if (fieldResult.value) {
                  let contractorListHtml = '<table class="table table-striped table-responsive__table"><tbody>';
                  selectedData.forEach((contractor) => {
                    contractorListHtml += `<tr><td>${escVendorText(contractor.contractorName)}</td></tr>`;
                  });
                  contractorListHtml += "</tbody></table>";
                  Swal.fire({
                    title: "Review and Send RFP",
                    html: `
                        <div>Send <em>${escVendorText(template.templateName)}</em> to contractor${selectedData.length > 1 ? "s" : ""} selected below:</div>
                        <br>
                        ${contractorListHtml}
                      `,
                    showCancelButton: true,
                    confirmButtonText: "Send RFP",
                    cancelButtonText: "Cancel"
                  }).then((reviewResult) => {
                    if (reviewResult.value) {
                      const projectID = document.querySelector("#generateRfpButton").dataset.projectId;
                      const contractorIDs = selectedData.map((c) => c.contractorId).join(",");
                      const rfpData = {
                        agreementID: result.value,
                        agreementName: template.templateName,
                        projectID,
                        contractors: selectedData,
                        fieldValues: fieldResult.value,
                        projectType: "Capex",
                        agreementType: "RFP"
                      };
                      confirmDiscardIfDirty().then((okToDiscard) => {
                        if (!okToDiscard) return;
                        Promise.resolve(rfpDecisions).then((decisions) => {
                          if (!decisions) return;
                          rfpData.contractors = selectedData.map((c) => ({ ...c, ...decisions[c.contractorId] || {} }));
                          popupWait();
                          fetch("/b/agreements?action=createContract", {
                            method: "POST",
                            headers: {
                              "Content-Type": "application/json"
                            },
                            body: JSON.stringify(rfpData)
                          }).then((resp) => {
                            return resp.json().then((body) => {
                              throwIfRefused(body);
                              closeWait();
                              if (body && body.success === false) {
                                Swal.fire("Error", body.error || "Failed to create the RFP. Please try again.", "error");
                                return;
                              }
                              Swal.fire("Success!", "RFP created successfully", "success");
                              reloadRecordPage();
                            });
                          }).catch((err) => {
                            closeWait();
                            Swal.fire("Error", refusalText(err, "Failed to create the RFP. Please try again."), "error");
                          });
                        });
                      });
                    }
                  });
                }
              });
            }
          });
        });
      }
    });
  });
  document.querySelector("#generateAssignButton")?.addEventListener("click", () => {
    const assignButtonEl = document.querySelector("#generateAssignButton");
    const isPreApprovalClick = assignButtonEl.dataset.preApproval === "true";
    const choices = [
      { value: "contractor", ...PATHS.assignContractor },
      ...pageAllowsOutsideWork() ? [{ value: "record", ...PATHS.recordAssignment, disabledNote: isPreApprovalClick ? NOT_YET_APPROVED : void 0 }] : [],
      ...isPreApprovalClick ? [] : [{ value: "internal", ...PATHS.maintenanceTech }]
    ];
    choosePath(isPreApprovalClick ? "Pre-assign" : "Assign", choices).then((choice) => {
      if (choice === "contractor") {
        handleContractorAssignment();
      } else if (choice === "internal") {
        handleInternalAssignment();
      } else if (choice === "record") {
        recordExisting({
          kind: "assignment",
          projectID: assignButtonEl.dataset.projectId || "",
          projectType: "Capex",
          resolveRouting: resolveContractorRouting,
          onSaved: reloadRecordPage
        });
      }
    });
  });
  const toCents = (n) => Math.round(n * 100);
  const budgetForWorkingTotal = (workingTotal) => {
    const el = document.querySelector("[data-reallocated-net]");
    const net = parseFloat(el && el.dataset.reallocatedNet || "0") || 0;
    return Math.max(0, (toCents(workingTotal) - toCents(net)) / 100);
  };
  const ceilToCents = (n) => {
    const cents = n * 100;
    const nearest = Math.round(cents);
    return (Math.abs(cents - nearest) < 1e-6 ? nearest : Math.ceil(cents)) / 100;
  };
  const nteFloorEl = () => document.getElementById("nteFloorData");
  const liveBidFor = (contractorId) => {
    if (!contractorId) return 0;
    try {
      const raw = nteFloorEl()?.dataset.liveBids;
      if (!raw) return 0;
      const map = JSON.parse(raw);
      const bid = Number(map[contractorId]);
      return Number.isFinite(bid) && bid > 0 ? bid : 0;
    } catch (err) {
      console.error("liveBidFor: could not read data-live-bids, continuing with no NTE floor", err);
      return 0;
    }
  };
  const highestLiveBid = (selectedData) => {
    let bid = 0;
    let contractorName = "This contractor";
    (selectedData || []).forEach((s) => {
      const b = liveBidFor(s?.contractorId);
      if (b > bid) {
        bid = b;
        contractorName = s?.contractorName || contractorName;
      }
    });
    return { bid, contractorName };
  };
  const refuseIfBidOverEstimate = (bid, costEstimate, who = "This contractor") => {
    if (bid <= 0 || costEstimate <= 0 || toCents(bid) <= toCents(costEstimate)) return true;
    Swal.fire(
      "Bid Exceeds Cost Estimate",
      `${who} has submitted ${USDollar.format(bid)}, which is more than the project's cost estimate of ${USDollar.format(costEstimate)}. The cost estimate can no longer be changed at this stage, so this bid cannot be accepted as it stands. Reject the bid, then either re-issue an RFP or assign at an amount within the estimate.`,
      "warning"
    );
    return false;
  };
  function resolveContractorRouting(projectID, projectType, contractorIds, kind = "award", presets = {}) {
    return fetch("/b/agreements?action=getContractorProjectRouting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectID, projectType, contractorIds, forRfp: kind === "rfp" })
    }).then((r) => r.json()).then((payload) => {
      const results = payload && payload.results || [];
      const decisions = {};
      const step = (i) => {
        if (i >= results.length) return Promise.resolve(decisions);
        const r = results[i];
        const who = r.contractorName ? `<strong>${escVendorText(r.contractorName)}</strong>` : "This contractor";
        const reuseVoided = () => {
          const eligible = r.eligibleProjects || [];
          if (eligible.length === 0) {
            decisions[r.contractorId] = { forceNew: true };
            return step(i + 1);
          }
          if (eligible.length === 1) {
            decisions[r.contractorId] = { targetRfpEntryId: eligible[0].rfpEntryId };
            return step(i + 1);
          }
          const opts = {};
          eligible.forEach((p) => {
            const amt = p.bidAmount ? ` \u2014 $${Number(p.bidAmount).toLocaleString()}` : "";
            opts[p.rfpEntryId] = escVendorText(`${p.label}${amt} (${p.status || "no status"})`);
          });
          return Swal.fire({
            title: "Which project?",
            input: "select",
            inputOptions: opts,
            inputPlaceholder: "Select a contractor project",
            inputValidator: (v) => v ? null : "Select a contractor project",
            showCancelButton: true,
            confirmButtonText: "Use this project"
          }).then((sel) => {
            if (!sel.value) return null;
            decisions[r.contractorId] = { targetRfpEntryId: sel.value };
            return step(i + 1);
          });
        };
        if (r.error) {
          return Swal.fire("Error", `Could not check ${r.contractorName || "this contractor"}: ${r.error}`, "error").then(() => null);
        }
        if (presets[r.contractorId]) {
          decisions[r.contractorId] = presets[r.contractorId];
          return step(i + 1);
        }
        if (r.route === "new") return step(i + 1);
        if (r.route === "attachSilent") {
          if (kind !== "rfp") return step(i + 1);
          return choosePath("Active RFP already sent", [
            { value: "void", label: "Void it and send this one", help: "The earlier RFP is cancelled and kept as history, with any bid on it. This one becomes the one they bid on." }
          ], `${who} already has an active RFP on this project.`).then((picked) => {
            if (picked !== "void") return null;
            const open = r.eligibleProjects || [];
            decisions[r.contractorId] = { voidOpenRfp: true, ...open.length ? { targetRfpEntryId: open[0].rfpEntryId } : {} };
            return step(i + 1);
          });
        }
        if (r.route === "conflictActive" && kind === "rfp") {
          return Swal.fire({
            title: "Already working on this project",
            html: `<p class="fiqIntro">${who} already has an active contract or assignment on this project. Use a change order for new scope instead of an RFP.</p>`,
            confirmButtonText: "OK",
            confirmButtonColor: "#0664BA",
            onOpen: () => {
              markFiqPopup();
              pinStandardPopup();
            }
          }).then(() => null);
        }
        if (r.route === "conflictActive") {
          return Swal.fire({
            title: "Existing active project",
            html: `<div style="text-align:left;"><p>${who} already has an active contract or assignment on this project.</p><p>Adding another will create a <strong>separate contractor project</strong>, with its own invoices and its own completion flow.</p></div>`,
            type: "warning",
            showCancelButton: true,
            confirmButtonText: "Create a new project",
            cancelButtonText: "Cancel"
          }).then((res) => {
            if (!res.value) return null;
            decisions[r.contractorId] = { forceNew: true };
            return step(i + 1);
          });
        }
        if (kind === "rfp") {
          const closed = r.eligibleProjects || [];
          if (closed.length) decisions[r.contractorId] = { targetRfpEntryId: closed[closed.length - 1].rfpEntryId };
          return step(i + 1);
        }
        return Swal.fire({
          title: "Previously cancelled project",
          html: `<div style="text-align:left;"><p>${who} has a cancelled contract or assignment on this project.</p><p>Add this to that existing contractor project, or start a new one?</p></div>`,
          type: "question",
          showCancelButton: true,
          confirmButtonText: "Use existing project",
          cancelButtonText: "Create a new project"
        }).then((res) => {
          if (res.value) return reuseVoided();
          if (res.dismiss === "cancel") {
            decisions[r.contractorId] = { forceNew: true };
            return step(i + 1);
          }
          return null;
        });
      };
      return step(0);
    }).catch(() => {
      Swal.fire("Error", "Could not check this contractor\u2019s existing projects. Nothing was created.", "error");
      return null;
    });
  }
  function runAssignFlow(selectedData, ctx) {
    console.log("Assign - Selected contractor and contacts:", selectedData);
    const { projectID, costEstimate, requireNte, isPreApproval, typeOfProject, runningTotalBase } = ctx;
    const liveBid = ceilToCents(liveBidFor(selectedData[0]?.contractorId));
    if (!isPreApproval && !refuseIfBidOverEstimate(liveBid, costEstimate, selectedData[0]?.contractorName)) return;
    Swal.fire({
      title: "NTE Amount",
      html: `
                <div style="margin-bottom: 8px; color: #555;">
                  Assigning to: <strong>${selectedData[0].contractorName}</strong> ${vendorStatusBadge(selectedData[0].status)}
                </div>
                <div id="nteAmountGroup" style="margin-bottom: 15px;">
                  <label style="display: block; font-weight: bold; margin-bottom: 5px; text-align: left;">NTE Amount:</label>
                  <div style="display: flex; align-items: center; justify-content: center;">
                    <span style="margin-right: 5px; font-size: 1.1em;">$</span>
                    <input type="number" id="nteAmountInput" class="form-control" step="0.01" min="${liveBid > 0 ? liveBid : 0}"
                      value="${(liveBid > 0 ? liveBid : costEstimate).toFixed(2)}" style="width: 160px; display: inline-block;" />
                  </div>
                  ${liveBid > 0 ? `<div style="margin-top:6px;font-size:13px;color:#47566c;text-align:left;">
                    This contractor has submitted a bid of <strong>${USDollar.format(liveBid)}</strong>. The NTE cannot be lower than that.
                  </div>` : ""}
                </div>
                <div style="margin-bottom: 10px; text-align: left;">
                  <label style="cursor: pointer;">
                    <input type="checkbox" id="showNteCheckbox" checked style="margin-right: 6px;" />
                    Show to Contractor
                  </label>
                </div>
                ${!requireNte ? `
                <div style="text-align: left;">
                  <label style="cursor: pointer;">
                    <input type="checkbox" id="bypassNteCheckbox" style="margin-right: 6px;" />
                    Bypass NTE
                  </label>
                </div>` : ""}
              `,
      showCancelButton: true,
      confirmButtonText: "Submit",
      cancelButtonText: "Cancel",
      onOpen: () => {
        const confirmBtn = document.querySelector(".swal2-confirm");
        const nteInput = document.getElementById("nteAmountInput");
        const showNteCheckbox = document.getElementById("showNteCheckbox");
        const bypassCheckbox = document.getElementById("bypassNteCheckbox");
        function updateConfirmState() {
          const bypassed = !requireNte && !!bypassCheckbox?.checked;
          if (bypassed) {
            confirmBtn.disabled = false;
            return;
          }
          const raw = parseFloat(nteInput.value);
          if (isNaN(raw) || raw <= 0) {
            confirmBtn.disabled = true;
            return;
          }
          if (liveBid > 0 && raw < liveBid) {
            confirmBtn.disabled = true;
            return;
          }
          if (!isPreApproval && costEstimate > 0 && toCents(raw) > toCents(costEstimate)) {
            confirmBtn.disabled = true;
            return;
          }
          confirmBtn.disabled = false;
        }
        updateConfirmState();
        nteInput.addEventListener("input", updateConfirmState);
        if (bypassCheckbox) {
          bypassCheckbox.addEventListener("change", () => {
            const bypass = bypassCheckbox.checked;
            nteInput.disabled = bypass;
            showNteCheckbox.disabled = bypass;
            nteInput.style.opacity = bypass ? "0.4" : "1";
            showNteCheckbox.closest("label").style.opacity = bypass ? "0.4" : "1";
            updateConfirmState();
          });
        }
      },
      preConfirm: () => {
        const bypassed = !requireNte && !!document.getElementById("bypassNteCheckbox")?.checked;
        const rawAmount = parseFloat(document.getElementById("nteAmountInput").value);
        const showNte = document.getElementById("showNteCheckbox").checked;
        if (!bypassed) {
          if (isNaN(rawAmount) || rawAmount <= 0) {
            Swal.showValidationMessage("Please enter a valid NTE amount.");
            return false;
          }
          if (liveBid > 0 && rawAmount < liveBid) {
            Swal.showValidationMessage(
              `NTE must be at least the submitted bid of ${USDollar.format(liveBid)}.`
            );
            return false;
          }
          if (!isPreApproval && costEstimate > 0 && toCents(rawAmount) > toCents(costEstimate)) {
            Swal.showValidationMessage(`Amount exceeds the cost estimate of ${USDollar.format(costEstimate)}.`);
            return false;
          }
        }
        return {
          nteAmount: bypassed ? null : rawAmount,
          showNteToContractor: bypassed ? false : showNte
        };
      }
    }).then((nteResult) => {
      if (!nteResult.value) return;
      const { nteAmount, showNteToContractor } = nteResult.value;
      const contractorID = selectedData[0].contractorId;
      const contactEmails = selectedData[0].contacts.map((c) => c.contactEmail).join(" ");
      const assignmentData = {
        contractorID,
        contactEmails,
        projectID,
        projectType: "Capex",
        nteAmount,
        showNteToContractor
      };
      const postAssign = (routing) => {
        popupWait(isPreApproval ? "Staging Pre-Assignment" : "Assigning Project");
        fetch(`/b/agreements?action=${isPreApproval ? "preAssign" : "assignProject"}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(isPreApproval ? { ...assignmentData, persist: true, ...ctx.targetRfpEntryId ? { targetRfpEntryId: ctx.targetRfpEntryId } : {} } : { ...assignmentData, ...routing })
        }).then((resp) => {
          return resp.json().then((body) => {
            throwIfRefused(body);
            closeWait();
            Swal.fire(
              isPreApproval ? "Pre-Assigned!" : "Assigned!",
              isPreApproval ? "Pre-assignment staged; it will be applied on approval" : "Project assigned successfully",
              "success"
            );
            reloadRecordPage();
          });
        }).catch((err) => {
          closeWait();
          Swal.fire("Error", refusalText(err, isPreApproval ? "Failed to stage pre-assignment" : "Failed to assign project"), "error");
        });
      };
      const proceedWithAssign = () => {
        if (isPreApproval) {
          postAssign({});
          return;
        }
        resolveContractorRouting(projectID, "Capex", [contractorID], "award", ctx.targetRfpEntryId ? { [contractorID]: { targetRfpEntryId: ctx.targetRfpEntryId } } : {}).then((decisions) => {
          if (!decisions) return;
          postAssign(decisions[contractorID] || {});
        });
      };
      const exceedsEstimate = isPreApproval && costEstimate > 0 && nteAmount != null && toCents(runningTotalBase) + toCents(nteAmount) > toCents(costEstimate);
      confirmDiscardIfDirty().then((okToDiscard) => {
        if (!okToDiscard) return;
        if (exceedsEstimate) {
          const newTotal = (toCents(runningTotalBase) + toCents(nteAmount)) / 100;
          Swal.fire({
            title: "Cost Estimate Exceeded",
            text: `This exceeds the cost estimate of ${USDollar.format(costEstimate)}. Raise the cost estimate to ${USDollar.format(newTotal)}?`,
            type: "warning",
            showCancelButton: true,
            confirmButtonText: "Raise Estimate",
            cancelButtonText: "Cancel"
          }).then((raiseResult) => {
            if (!raiseResult.value) return;
            popupWait("Raising Cost Estimate");
            fetch("/b/agreements?action=raiseCostEstimate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ projectID, projectType: "Capex", typeOfProject, newAmount: budgetForWorkingTotal(newTotal), persist: true })
            }).then((resp) => resp.json()).then(() => {
              closeWait();
              proceedWithAssign();
            }).catch(() => {
              closeWait();
              Swal.fire("Error", "Failed to raise the cost estimate", "error");
            });
          });
        } else {
          proceedWithAssign();
        }
      });
    });
  }
  function handleContractorAssignment() {
    const assignButton = document.querySelector("#generateAssignButton");
    const ctx = {
      projectID: assignButton.dataset.projectId,
      costEstimate: parseFloat(assignButton.dataset.costEstimate || "0") || 0,
      requireNte: assignButton.dataset.requireNte === "true",
      isPreApproval: assignButton.dataset.preApproval === "true",
      typeOfProject: assignButton.dataset.typeOfProject || "",
      runningTotalBase: parseFloat(assignButton.dataset.runningTotalBase || "0") || 0
    };
    selectContractorsAndContacts({
      title: "Select contractor to assign",
      allowMultiple: false,
      onComplete: (selectedData) => runAssignFlow(selectedData, ctx)
    });
  }
  function handleInternalAssignment() {
    const assignButton = document.querySelector("#generateAssignButton");
    const projectID = assignButton.dataset.projectId;
    const propertyID = assignButton.dataset.propertyId;
    const linkedItemEntryId = assignButton.dataset.linkedItemEntryId;
    const projectDescription = assignButton.dataset.projectDescription || "";
    const groups = JSON.parse(assignButton.dataset.groups || "[]");
    popupWait();
    fetch(`/b/notifications?action=getEmails&linkedItemEntryId=${linkedItemEntryId}&propertyId=${propertyID}`).then((resp) => resp.json()).then((users) => {
      closeWait();
      let userOptionsHtml = '<option value="">-- Select a user --</option>';
      if (users && users.length > 0) {
        users.forEach((user) => {
          userOptionsHtml += `<option value="${escVendorText(user.userId)}" data-name="${escVendorText(user.fullName)}" data-email="${escVendorText(user.email)}">${escVendorText(user.fullName)}</option>`;
        });
      }
      let groupOptionsHtml = '<option value="">-- Select a group --</option>';
      groups.forEach((g) => {
        groupOptionsHtml += `<option value="${escVendorText(g.value)}">${escVendorText(g.label)}</option>`;
      });
      const groupHtml = groups.length > 0 ? `
          <br>
          <label style="display: block; text-align: left; margin-bottom: 5px; font-weight: bold;">Action Item Group (Optional):</label>
          <div id="selectedGroupsContainer" style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; min-height: 20px;"></div>
          <select id="actionItemGroupSelect" class="form-control no-form-control" style="width: 100%;">
            ${groupOptionsHtml}
          </select>` : "";
      const html = `
          <div style="margin-bottom: 15px;">
            <textarea id="actionItemDesc" class="form-control no-form-control" rows="4" placeholder="Description (Optional)" style="width: 100%;">${escVendorText(projectDescription)}</textarea>
          </div>
          <div style="margin-bottom: 15px;">
            <label style="display: block; text-align: left; margin-bottom: 5px; font-weight: bold;">Assign to (Optional):</label>
            <div id="selectedUsersContainer" style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; min-height: 20px;"></div>
            <select id="assignToUsers" class="form-control no-form-control" style="width: 100%;">
              ${userOptionsHtml}
            </select>
          </div>
          ${groupHtml}
        `;
      Swal.fire({
        title: "Assign to maintenance tech",
        html,
        showCancelButton: true,
        confirmButtonText: "Assign",
        cancelButtonText: "Cancel",
        width: "500px",
        onOpen: () => {
          const selectedUsersMap = /* @__PURE__ */ new Map();
          const selectElement = document.querySelector("#assignToUsers");
          const container = document.querySelector("#selectedUsersContainer");
          selectElement.addEventListener("change", (e) => {
            const target = e.target;
            const selectedOption = target.options[target.selectedIndex];
            const userId = selectedOption.value;
            if (!userId || selectedUsersMap.has(userId)) {
              target.value = "";
              return;
            }
            const userName = selectedOption.dataset.name;
            const userEmail = selectedOption.dataset.email;
            selectedUsersMap.set(userId, { userId, fullName: userName, email: userEmail });
            const chip = document.createElement("div");
            chip.style.cssText = "display: inline-flex; align-items: center; background-color: #e3f2fd; border: 1px solid #90caf9; border-radius: 16px; padding: 4px 8px 4px 12px; font-size: 14px;";
            chip.innerHTML = `
                <span style="margin-right: 6px;">${escVendorText(userName)}</span>
                <button type="button" data-user-id="${escVendorText(userId)}" style="background: none; border: none; color: #1976d2; cursor: pointer; font-size: 18px; line-height: 1; padding: 0; margin: 0; font-weight: bold;">&times;</button>
              `;
            chip.querySelector("button").addEventListener("click", () => {
              selectedUsersMap.delete(userId);
              chip.remove();
            });
            container.appendChild(chip);
            target.value = "";
          });
          selectElement.selectedUsersMap = selectedUsersMap;
          if (groups.length > 0) {
            const selectedGroupsMap = /* @__PURE__ */ new Map();
            const groupSelect = document.querySelector("#actionItemGroupSelect");
            const groupContainer = document.querySelector("#selectedGroupsContainer");
            groupSelect.addEventListener("change", (e) => {
              const target = e.target;
              const selectedOption = target.options[target.selectedIndex];
              const groupValue = selectedOption.value;
              if (!groupValue || selectedGroupsMap.has(groupValue)) {
                target.value = "";
                return;
              }
              const groupLabel = selectedOption.text;
              selectedGroupsMap.set(groupValue, groupLabel);
              const chip = document.createElement("div");
              chip.style.cssText = "display: inline-flex; align-items: center; background-color: #e8f5e9; border: 1px solid #a5d6a7; border-radius: 16px; padding: 4px 8px 4px 12px; font-size: 14px;";
              chip.innerHTML = `<span style="margin-right: 6px;">${escVendorText(groupLabel)}</span><button type="button" style="background: none; border: none; color: #388e3c; cursor: pointer; font-size: 18px; line-height: 1; padding: 0; margin: 0; font-weight: bold;">&times;</button>`;
              chip.querySelector("button").addEventListener("click", () => {
                selectedGroupsMap.delete(groupValue);
                chip.remove();
              });
              groupContainer.appendChild(chip);
              target.value = "";
            });
            groupSelect.selectedGroupsMap = selectedGroupsMap;
          }
        },
        preConfirm: () => {
          const actionItemDesc = document.getElementById("actionItemDesc").value.trim();
          const selectElement = document.querySelector("#assignToUsers");
          const selectedUsers = Array.from(selectElement.selectedUsersMap.values());
          const groupSelectEl = document.querySelector("#actionItemGroupSelect");
          const selectedGroupValues = groupSelectEl?.selectedGroupsMap ? Array.from(groupSelectEl.selectedGroupsMap.keys()) : [];
          return { actionItemDesc, selectedUsers, actionItemGroups: selectedGroupValues };
        }
      }).then((result) => {
        if (result.value) {
          const { actionItemDesc, selectedUsers, actionItemGroups } = result.value;
          const internalData = {
            actionItemDesc,
            projectID,
            projectType: "Capex",
            agreementType: "actionItem",
            assignedUsers: selectedUsers,
            actionItemGroups
          };
          confirmDiscardIfDirty().then((okToDiscard) => {
            if (!okToDiscard) return;
            popupWait();
            fetch("/b/agreements?action=assignInternal", {
              method: "POST",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify(internalData)
            }).then((resp) => {
              return resp.json().then((body) => {
                throwIfRefused(body);
                closeWait();
                Swal.fire("Created!", "Assigned to your maintenance tech", "success");
                reloadRecordPage();
              });
            }).catch((err) => {
              closeWait();
              console.error("Internal assignment error:", err);
              Swal.fire("Error", refusalText(err, "Failed to create internal action item"), "error");
            });
          });
        }
      });
    }).catch((err) => {
      console.error("Error fetching users:", err);
      Swal.fire("Error", "Failed to fetch user list", "error");
    });
  }
  document.addEventListener("click", (e) => {
    const target = e.target;
    const approveBtn = target.closest(".nteApproveBtn");
    const rejectBtn = target.closest(".nteRejectBtn");
    if (approveBtn) {
      const rfpId = approveBtn.dataset.rfpId;
      Swal.fire({
        title: "Approve NTE Exception",
        text: "Are you sure you want to approve this contract for an amount exceeding the NTE?",
        type: "warning",
        showCancelButton: true,
        confirmButtonText: "Yes, Approve",
        cancelButtonText: "Cancel"
      }).then((result) => {
        if (!result.value) return;
        confirmDiscardIfDirty().then((okToDiscard) => {
          if (!okToDiscard) return;
          popupWait("Approving...");
          fetch("/b/agreements?action=approveNte", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ rfpId })
          }).then((resp) => resp.json()).then(() => {
            closeWait();
            Swal.fire("Approved!", "The contract has been approved.", "success");
            reloadRecordPage();
          }).catch(() => {
            closeWait();
            Swal.fire("Error", "Failed to approve. Please try again.", "error");
          });
        });
      });
    }
    if (rejectBtn) {
      const rfpId = rejectBtn.dataset.rfpId;
      Swal.fire({
        title: "Cancel Assignment",
        text: "Are you sure you want to cancel this contractor assignment?",
        type: "warning",
        showCancelButton: true,
        confirmButtonText: "Yes, Cancel Assignment",
        cancelButtonText: "Back"
      }).then((result) => {
        if (!result.value) return;
        confirmDiscardIfDirty().then((okToDiscard) => {
          if (!okToDiscard) return;
          popupWait("Cancelling...");
          fetch("/b/agreements?action=rejectNte", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ rfpId })
          }).then((resp) => resp.json()).then(() => {
            closeWait();
            Swal.fire("Cancelled", "The contractor assignment has been cancelled.", "success");
            reloadRecordPage();
          }).catch(() => {
            closeWait();
            Swal.fire("Error", "Failed to cancel. Please try again.", "error");
          });
        });
      });
    }
  });
  document.addEventListener("click", (e) => {
    const target = e.target;
    const cancelPreBtn = target.closest(".cancelPreAssignmentBtn");
    if (!cancelPreBtn) return;
    const preIndex = cancelPreBtn.dataset.preIndex;
    const projectID = cancelPreBtn.dataset.projectId;
    Swal.fire({
      title: "Cancel Pre-Assignment",
      text: "Are you sure you want to cancel this pending pre-assignment/pre-contract?",
      type: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, Cancel",
      cancelButtonText: "Back"
    }).then((result) => {
      if (!result.value) return;
      confirmDiscardIfDirty().then((okToDiscard) => {
        if (!okToDiscard) return;
        popupWait("Cancelling...");
        fetch("/b/agreements?action=cancelPreAssignment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectID, projectType: "Capex", index: parseInt(preIndex || "-1", 10), persist: true })
        }).then((resp) => resp.json()).then(() => {
          closeWait();
          Swal.fire("Cancelled", "The pending pre-assignment has been cancelled.", "success");
          reloadRecordPage();
        }).catch(() => {
          closeWait();
          Swal.fire("Error", "Failed to cancel. Please try again.", "error");
        });
      });
    });
  });
  const LIST_REPORT_FID = "530024__FID_currentYearProjects";
  const canonicalRecordUrl = () => {
    const f = document.forms.namedItem("Relate");
    const val = (n) => {
      const e = f ? f.elements[n] : null;
      return e && e.value ? String(e.value) : "";
    };
    let recordId = val("_postId");
    let entryId = val("_postId2");
    if (!recordId || !entryId) {
      const b = document.querySelector("#generateAssignButton");
      recordId = recordId || b && b.dataset.propertyId || "";
      entryId = entryId || b && b.dataset.projectId || "";
    }
    if (!recordId || !entryId) return null;
    const dest = "/shared/relate/detailreportpage.jsp?_event=view&_id=" + encodeURIComponent(recordId) + "&_id2=" + LIST_REPORT_FID;
    return "/shared/relate/editdatarecord.jsp?_event=view&_id=" + encodeURIComponent(recordId) + "&_id2=" + encodeURIComponent(entryId) + "&_dest=" + encodeURIComponent(dest);
  };
  const reloadRecordPage = () => {
    __spa.reload();
  };
  let formDirty = false;
  (() => {
    const f = document.forms.namedItem("Relate") || document.querySelector('form[name="Relate"]');
    if (!f) return;
    let armed = document.readyState === "complete";
    if (!armed) window.addEventListener("load", () => {
      window.setTimeout(() => {
        armed = true;
      }, 0);
    }, { once: true });
    const onEdit = (e) => {
      if (formDirty || !armed || !e.isTrusted) return;
      const t = e.target;
      if (!t || !t.tagName) return;
      const g = t.tagName.toUpperCase();
      if (g !== "INPUT" && g !== "TEXTAREA" && g !== "SELECT") return;
      formDirty = true;
    };
    f.addEventListener("input", onEdit, true);
    f.addEventListener("change", onEdit, true);
  })();
  const confirmDiscardIfDirty = () => {
    if (!formDirty) return Promise.resolve(true);
    return Swal.fire({
      html: `<div style="display:flex;align-items:flex-start;gap:20px;text-align:left;padding:6px 4px 0;"><div style="flex:0 0 auto;width:66px;height:66px;border-radius:50%;background:#dce8fb;display:flex;align-items:center;justify-content:center;"><svg width="33" height="33" viewBox="0 0 24 24" fill="none" stroke="#2b6cf0" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg></div><div style="flex:1;min-width:0;"><div style="font-size:25px;font-weight:800;color:#16233c;line-height:1.15;margin:1px 0 13px;">Unsaved changes</div><div style="font-size:16px;color:#47566c;line-height:1.55;">This project has changes that haven't been saved. Continuing will discard them.</div><div style="font-size:16px;color:#47566c;line-height:1.55;margin-top:15px;">Cancel to go back and save first.</div></div></div>`,
      width: 560,
      showCancelButton: true,
      confirmButtonText: "Continue anyway",
      cancelButtonText: "Cancel"
    }).then((result) => !!result.value);
  };
  const rederiveAndSelfSave = () => {
    const flag = document.querySelector('[data-fid="rederiveVendorStatus"]');
    if (flag) {
      if (flag.type === "checkbox") {
        flag.checked = true;
      } else {
        flag.value = "true";
      }
      flag.dispatchEvent(new Event("input", { bubbles: true }));
      flag.dispatchEvent(new Event("change", { bubbles: true }));
    }
    try {
      if (typeof window.disableValidation === "function") window.disableValidation();
    } catch (err) {
    }
    const saveBtn = document.querySelector(".saveRefreshBtn");
    if (saveBtn) saveBtn.click();
  };
  initCompletionPanels({ afterDecision: rederiveAndSelfSave });
  initViewContractPopups();
  document.addEventListener("click", (e) => {
    const target = e.target;
    const cancelVendorBtn = target.closest(".cancelVendorButton");
    if (!cancelVendorBtn) return;
    const rfpId = cancelVendorBtn.dataset.rfpId;
    const projectID = cancelVendorBtn.dataset.projectId;
    const agreementId = cancelVendorBtn.dataset.agreementId || void 0;
    const defaultReason = cancelVendorBtn.dataset.defaultReason || "";
    const mode = cancelVendorBtn.dataset.mode === "reject" ? "reject" : "cancel";
    const isReject = mode === "reject";
    Swal.fire({
      title: isReject ? "Reject Bid" : agreementId ? "Cancel Contract" : "Cancel Vendor",
      html: `
        <div style="text-align:left;">
          <p>${isReject ? "This will reject this contractor's bid and notify the contractor by email." : agreementId ? "This will cancel this contract and notify the contractor by email. Their other active contracts on this project are not affected." : "This will cancel this vendor's assignment/contract and notify the contractor by email."}</p>
          <label for="cancelVendorReason">${isReject ? "Reason for rejection" : "Reason for cancellation"} <span style="color:red;">*</span></label>
          <textarea id="cancelVendorReason" class="form-control" rows="4" style="width:100%;margin-top:5px;" placeholder="Enter a reason...">${defaultReason}</textarea>
        </div>
      `,
      type: "warning",
      showCancelButton: true,
      confirmButtonText: isReject ? "Yes, Reject Bid" : agreementId ? "Yes, Cancel Contract" : "Yes, Cancel Vendor",
      cancelButtonText: "Back",
      preConfirm: () => {
        const reason = document.getElementById("cancelVendorReason").value.trim();
        if (!reason) {
          Swal.showValidationMessage(isReject ? "Please enter a reason for rejecting." : "Please enter a reason for cancelling.");
          return false;
        }
        return reason;
      }
    }).then((result) => {
      if (result.value) {
        const reason = result.value;
        popupWait(isReject ? "Rejecting..." : "Cancelling...");
        fetch("/b/agreements?action=cancelVendor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rfpId, projectID, projectType: "Capex", reason, mode, agreementId })
        }).then((resp) => resp.json()).then((data) => {
          closeWait();
          if (data && data.success) {
            Swal.fire(isReject ? "Rejected" : "Cancelled", isReject ? "The bid has been rejected." : agreementId ? "The contract has been cancelled." : "The vendor has been cancelled.", "success");
            rederiveAndSelfSave();
          } else {
            Swal.fire("Error", data && data.error || (isReject ? "Failed to reject bid. Please try again." : "Failed to cancel vendor. Please try again."), "error");
          }
        }).catch(() => {
          closeWait();
          Swal.fire("Error", isReject ? "Failed to reject bid. Please try again." : "Failed to cancel vendor. Please try again.", "error");
        });
      }
    });
  });
  bootRfpNoteIcons();
  document.addEventListener("click", (e) => {
    const target = e.target;
    const acceptBtn = target.closest(".acceptBidButton");
    if (!acceptBtn) return;
    const contractorId = acceptBtn.dataset.contractorId;
    const ctx = {
      projectID: acceptBtn.dataset.projectId,
      costEstimate: parseFloat(acceptBtn.dataset.costEstimate || "0") || 0,
      requireNte: acceptBtn.dataset.requireNte === "true",
      isPreApproval: acceptBtn.dataset.preApproval === "true",
      typeOfProject: acceptBtn.dataset.typeOfProject || "",
      runningTotalBase: parseFloat(acceptBtn.dataset.runningTotalBase || "0") || 0,
      targetRfpEntryId: acceptBtn.dataset.rfpEntryId || void 0
    };
    if (!contractorId) {
      Swal.fire("Error", "Missing contractor information for this bid.", "error");
      return;
    }
    Swal.fire({
      title: "Accept Bid",
      html: `
        <div style="margin-top: 20px;">
          <label for="acceptBidChoiceSelect" style="display: block; margin-bottom: 10px; font-weight: bold;">
            Contract or assign this contractor? <span style="color: red;">*</span>
          </label>
          <select id="acceptBidChoiceSelect" class="form-control">
            <option value="" class="placeholderOption">-- Select --</option>
            <option value="contract">Contract</option>
            <option value="assign">Assign</option>
          </select>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: "Next",
      cancelButtonText: "Cancel",
      preConfirm: () => {
        const choice = document.getElementById("acceptBidChoiceSelect").value;
        if (!choice) {
          Swal.showValidationMessage("Please select Contract or Assign");
          return false;
        }
        return choice;
      }
    }).then((choiceResult) => {
      if (!choiceResult.value) return;
      const choice = choiceResult.value;
      selectContractorsAndContacts({
        title: "Select contacts",
        allowMultiple: false,
        restrictToContractorId: contractorId,
        onComplete: (selectedData) => withAgreements((agreements) => {
          const dataObject = { Agreements: agreements, Contractors: {} };
          if (choice === "assign") {
            runAssignFlow(selectedData, ctx);
          } else {
            runContractFlow(selectedData, ctx, dataObject);
          }
        })
      });
    });
  });
  wireCompleteRecordsOnly(reloadRecordPage);
  wireMarkRecordedSigned(reloadRecordPage);
  wireDeleteRecorded(() => rederiveAndSelfSave());
  wireLogBid(reloadRecordPage);
  wireArchiveBid(reloadRecordPage);
  wireUploadContract(reloadRecordPage);
  const recordState = (kind) => {
    const btn = document.querySelector(kind === "contract" ? "#generateContractButton" : "#generateAssignButton");
    if (!btn || !btn.dataset.projectId) return "missing";
    if (!pageAllowsOutsideWork()) return "off";
    return btn.dataset.preApproval === "true" ? "preApproval" : "ok";
  };
  document.addEventListener("click", (e) => {
    const target = e.target;
    const btn = target && target.closest ? target.closest(".recordOutsideButton") : null;
    if (!btn) return;
    e.preventDefault();
    const state = recordState("contract");
    if (state === "preApproval") {
      Swal.fire("Not yet", NOT_YET_APPROVED, "info");
      return;
    }
    if (state !== "ok") {
      Swal.fire("Not available", "Recording work agreed outside FacilIQ is not available on this project.", "info");
      return;
    }
    const projectBtn = document.querySelector("#generateContractButton");
    const mdY = String(btn.dataset.date || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    const amount = btn.dataset.amount === "" || btn.dataset.amount == null ? null : Number(btn.dataset.amount);
    recordExisting({
      kind: "contract",
      projectID: projectBtn && projectBtn.dataset.projectId || "",
      projectType: "Capex",
      resolveRouting: resolveContractorRouting,
      onSaved: reloadRecordPage,
      outside: {
        id: btn.dataset.outsideId || "",
        name: btn.dataset.name || "",
        amount: amount != null && Number.isFinite(amount) ? amount : null,
        dateAgreed: mdY ? `${mdY[3]}-${mdY[1].padStart(2, "0")}-${mdY[2].padStart(2, "0")}` : ""
      }
    });
  });
  Object.assign(window, {
    faciliqDocTypes: {
      recordState,
      record(kind, preset) {
        const btn = document.querySelector(kind === "contract" ? "#generateContractButton" : "#generateAssignButton");
        if (recordState(kind) !== "ok" || !btn) return false;
        recordExisting({ kind, projectID: btn.dataset.projectId || "", projectType: "Capex", resolveRouting: resolveContractorRouting, onSaved: reloadRecordPage, preset });
        return true;
      },
      logBid(preset) {
        const btn = document.getElementById("logBidButton");
        if (!btn) return false;
        setNextBidPreset(preset || null);
        btn.click();
        return true;
      },
      isTopLevelAdmin() {
        const node = document.getElementById("contractorPickConfig");
        return !!node && node.getAttribute("data-top-level-admin") === "true";
      }
    }
  });
  document.querySelector("#generateContractButton")?.addEventListener("click", () => {
    const contractButtonEl = document.querySelector("#generateContractButton");
    const contractCtx = {
      projectID: contractButtonEl.dataset.projectId,
      isPreApproval: contractButtonEl.dataset.preApproval === "true",
      typeOfProject: contractButtonEl.dataset.typeOfProject || "",
      costEstimate: parseFloat(contractButtonEl.dataset.costEstimate || "0") || 0,
      runningTotalBase: parseFloat(contractButtonEl.dataset.runningTotalBase || "0") || 0
    };
    choosePath(contractCtx.isPreApproval ? "Pre-contract" : "Contract", [
      { value: "send", ...PATHS.sendContract },
      ...pageAllowsOutsideWork() ? [{ value: "record", ...PATHS.recordContract, disabledNote: contractCtx.isPreApproval ? NOT_YET_APPROVED : void 0 }] : []
    ]).then((choice) => {
      if (choice === "record") {
        recordExisting({
          kind: "contract",
          projectID: contractCtx.projectID || "",
          projectType: "Capex",
          resolveRouting: resolveContractorRouting,
          onSaved: reloadRecordPage
        });
        return;
      }
      if (choice !== "send") return;
      selectContractorsAndContacts({
        title: "Select contractor for contract",
        allowMultiple: false,
        onComplete: (selectedData) => withAgreements((agreements) => {
          runContractFlow(selectedData, contractCtx, { Agreements: agreements, Contractors: {} });
        })
      });
    });
  });
  function runContractFlow(selectedData, ctx, dataObject) {
    const { projectID, isPreApproval, typeOfProject, costEstimate, runningTotalBase } = ctx;
    console.log("Contract - Selected contractors and contacts:", selectedData);
    const contractBid = highestLiveBid(selectedData);
    if (!isPreApproval && !refuseIfBidOverEstimate(contractBid.bid, costEstimate, contractBid.contractorName)) return;
    const contractAgreements = Object.entries(dataObject.Agreements).filter(([key, agreement]) => agreement.Type === "contract");
    if (contractAgreements.length === 0) {
      Swal.fire("No Contract Templates", "No contract templates are available.", "warning");
      return;
    }
    let html = `<select id="agreementSelect" class="form-control">`;
    contractAgreements.forEach(([key, agreementItem]) => {
      html += `<option value="${escVendorText(agreementItem.ID)}">${escVendorText(agreementItem.Name)}</option>`;
    });
    html += `</select>`;
    Swal.fire({
      title: "Select a contract template",
      html,
      showCancelButton: true,
      confirmButtonText: "Next",
      cancelButtonText: "Cancel",
      preConfirm: () => {
        return document.querySelector("#agreementSelect").value;
      }
    }).then((result) => {
      if (result.value) {
        const selectedAgreement = dataObject.Agreements[result.value];
        const template = parseAgreementJson(selectedAgreement.Json);
        const fieldsHtml = renderContentWithFields(template);
        Swal.fire({
          title: `Edit Contract: ${escVendorText(template.templateName)}`,
          html: fieldsHtml,
          showCancelButton: true,
          confirmButtonText: "Create Contract",
          cancelButtonText: "Cancel",
          width: "800px",
          onOpen: () => {
            const confirmButton = document.querySelector(".swal2-confirm");
            if (confirmButton) {
              confirmButton.disabled = !validateRequiredFields();
            }
            document.querySelectorAll(".agreement-field").forEach((field) => {
              field.addEventListener("input", () => {
                if (confirmButton) {
                  confirmButton.disabled = !validateRequiredFields();
                }
              });
              field.addEventListener("change", () => {
                if (confirmButton) {
                  confirmButton.disabled = !validateRequiredFields();
                }
              });
            });
          },
          preConfirm: () => {
            const fieldValues = {};
            document.querySelectorAll(".agreement-field").forEach((input) => {
              const fieldId = input.dataset.fieldId;
              const inputElement = input;
              if (inputElement.type === "checkbox") {
                fieldValues[fieldId] = inputElement.checked;
              } else if (inputElement.tagName === "SELECT" && inputElement.hasAttribute("multiple")) {
                const selectElement = inputElement;
                fieldValues[fieldId] = Array.from(selectElement.selectedOptions).map((opt) => opt.value);
              } else {
                fieldValues[fieldId] = inputElement.value;
              }
            });
            return fieldValues;
          }
        }).then((fieldResult) => {
          if (fieldResult.value) {
            let contractorListHtml = '<table class="table table-striped table-responsive__table"><tbody>';
            selectedData.forEach((contractor) => {
              contractorListHtml += `<tr><td>${escVendorText(contractor.contractorName)}</td></tr>`;
            });
            contractorListHtml += "</tbody></table>";
            if (isPreApproval) {
              Swal.fire({
                title: "Review and Stage Pre-Contract",
                html: `
                          <div>Stage <em>${escVendorText(template.templateName)}</em> for contractor${selectedData.length > 1 ? "s" : ""} selected below (applied automatically on approval):</div>
                          <br>
                          ${contractorListHtml}
                          <div style="margin-top: 15px; text-align: left;">
                            <label style="display: block; font-weight: bold; margin-bottom: 5px;">Contract Amount:</label>
                            <div style="display: flex; align-items: center;">
                              <span style="margin-right: 5px; font-size: 1.1em;">$</span>
                              <input type="number" id="preContractAmountInput" class="form-control" step="0.01" min="0"
                                value="${(contractAmountFieldValue(template, fieldResult.value) ?? (costEstimate > 0 ? costEstimate : null))?.toFixed(2) ?? ""}" style="width: 160px; display: inline-block;" />
                            </div>
                          </div>
                        `,
                showCancelButton: true,
                confirmButtonText: "Stage Pre-Contract",
                cancelButtonText: "Cancel",
                onOpen: () => {
                  const confirmBtn = document.querySelector(".swal2-confirm");
                  const amountInput = document.getElementById("preContractAmountInput");
                  function updateConfirmState() {
                    const raw = parseFloat(amountInput.value);
                    confirmBtn.disabled = isNaN(raw) || raw <= 0;
                  }
                  updateConfirmState();
                  amountInput.addEventListener("input", updateConfirmState);
                },
                preConfirm: () => {
                  const raw = parseFloat(document.getElementById("preContractAmountInput").value);
                  if (isNaN(raw) || raw <= 0) {
                    Swal.showValidationMessage("Please enter a valid contract amount.");
                    return false;
                  }
                  return raw;
                }
              }).then((reviewResult) => {
                if (!reviewResult.value) return;
                const amount = reviewResult.value;
                const caField = (template.fields || []).find((f) => f.role === "contractAmount");
                if (caField) fieldResult.value[caField.fieldId] = String(amount);
                const preContractData = {
                  agreementID: result.value,
                  agreementName: template.templateName,
                  projectID,
                  contractors: selectedData,
                  fieldValues: fieldResult.value,
                  projectType: "Capex",
                  agreementType: "contract",
                  amount
                };
                const proceedWithPreContract = () => {
                  popupWait("Staging Pre-Contract");
                  fetch("/b/agreements?action=preContract", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ ...preContractData, contractors: ctx.targetRfpEntryId && selectedData.length === 1 ? selectedData.map((c) => ({ ...c, targetRfpEntryId: ctx.targetRfpEntryId })) : selectedData, persist: true })
                  }).then((resp) => {
                    return resp.json().then((body) => {
                      throwIfRefused(body);
                      closeWait();
                      Swal.fire("Success!", "Contract staged; it will be applied on approval", "success");
                      reloadRecordPage();
                    });
                  }).catch((err) => {
                    closeWait();
                    Swal.fire("Error", refusalText(err, "Failed to stage pre-contract"), "error");
                  });
                };
                const newTotal = (toCents(runningTotalBase) + toCents(amount) * selectedData.length) / 100;
                confirmDiscardIfDirty().then(
                  (okToDiscard) => okToDiscard && confirmContractAmountChange(template, fieldResult.value, projectID, "Capex", selectedData)
                ).then((okToDiscard) => {
                  if (!okToDiscard) return;
                  if (costEstimate > 0 && toCents(newTotal) > toCents(costEstimate)) {
                    Swal.fire({
                      title: "Cost Estimate Exceeded",
                      text: `This exceeds the cost estimate of ${USDollar.format(costEstimate)}. Raise the cost estimate to ${USDollar.format(newTotal)}?`,
                      type: "warning",
                      showCancelButton: true,
                      confirmButtonText: "Raise Estimate",
                      cancelButtonText: "Cancel"
                    }).then((raiseResult) => {
                      if (!raiseResult.value) return;
                      popupWait("Raising Cost Estimate");
                      fetch("/b/agreements?action=raiseCostEstimate", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ projectID, projectType: "Capex", typeOfProject, newAmount: budgetForWorkingTotal(newTotal), persist: true })
                      }).then((resp) => resp.json()).then(() => {
                        closeWait();
                        proceedWithPreContract();
                      }).catch(() => {
                        closeWait();
                        Swal.fire("Error", "Failed to raise the cost estimate", "error");
                      });
                    });
                  } else {
                    proceedWithPreContract();
                  }
                });
              });
            } else {
              Swal.fire({
                title: "Review and Send Contract",
                html: `
                          <div>Send <em>${escVendorText(template.templateName)}</em> to contractor${selectedData.length > 1 ? "s" : ""} selected below:</div>
                          <br>
                          ${contractorListHtml}
                        `,
                showCancelButton: true,
                confirmButtonText: "Send Contract",
                cancelButtonText: "Cancel"
              }).then((reviewResult) => {
                if (reviewResult.value) {
                  const contractorIDs = selectedData.map((c) => c.contractorId).join(",");
                  const contractData = {
                    agreementID: result.value,
                    agreementName: template.templateName,
                    projectID,
                    contractors: selectedData,
                    fieldValues: fieldResult.value,
                    projectType: "Capex",
                    agreementType: "contract"
                  };
                  confirmDiscardIfDirty().then((okToDiscard) => {
                    if (!okToDiscard) return;
                    resolveContractorRouting(
                      projectID,
                      "Capex",
                      selectedData.map((c) => c.contractorId),
                      "award",
                      ctx.targetRfpEntryId && selectedData.length === 1 ? { [selectedData[0].contractorId]: { targetRfpEntryId: ctx.targetRfpEntryId } } : {}
                    ).then(
                      (decisions) => decisions && confirmContractAmountChange(
                        template,
                        fieldResult.value,
                        projectID,
                        "Capex",
                        selectedData.map((c) => ({ ...c, ...decisions[c.contractorId] || {} }))
                      ).then((ok) => ok ? decisions : null)
                    ).then((decisions) => {
                      if (!decisions) return;
                      contractData.contractors = selectedData.map((c) => ({
                        ...c,
                        ...decisions[c.contractorId] || {}
                      }));
                      popupWait();
                      fetch("/b/agreements?action=createContract", {
                        method: "POST",
                        headers: {
                          "Content-Type": "application/json"
                        },
                        body: JSON.stringify(contractData)
                      }).then((resp) => {
                        return resp.json().then((body) => {
                          throwIfRefused(body);
                          closeWait();
                          Swal.fire("Success!", "Contract created successfully", "success");
                          reloadRecordPage();
                        });
                      }).catch((err) => {
                        closeWait();
                        Swal.fire("Error", refusalText(err, "Failed to create the contract. Please try again."), "error");
                      });
                    });
                  });
                }
              });
            }
          }
        });
      }
    });
  }
};
export function initContracting(opts) {
  __spa.reload = opts.reload;
  applyStatusBadges(opts.root);
  initContractProjectPage();
}
