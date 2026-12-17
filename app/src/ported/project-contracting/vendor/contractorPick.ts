// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/contractorPick.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
import { ensurePickerStyles } from "./pickerList";
import {
  browserCalendarDay,
  contactEmailQuery,
  emailSentFlags,
  labelForTexts,
  needsContactEmail,
  readStatusTexts,
  vendorStatusBadge,
  vendorStatusFieldIds,
  pickStatusLabel,
  vendorStatusQuery
} from "./vendorPickStatus";
const PICK_QUERY = "1000019__FID_allActiveContractors";
const PICK_PAGE = 50;
const PICK_ROW_H = 36;
const PICK_POPUP_PX = 480;
const PICK_FORMULA_FRAGMENTS = [
  "RelateTextField",
  "RelateCheckboxField",
  "RelateBooleanField",
  "RelatePlainTextField",
  "RelateEmailAddressField",
  "RelateMemoField",
  "RelateSingleSelectDropDownField",
  "RelatePlainTextMemoField",
  "RelateHtmlMemoField",
  "RelateDateField",
  "RelateRadioButtonField"
].map((type) => `... on ${type} { formulaId }`).join(" ");
const RECORDS_ONLY_PILL = `<span title="This contractor does not log in. Your team maintains their information." style="display:inline-block;background:#F2F1EE;border:1px solid #8A8680;color:#1B2F4E;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:600;white-space:nowrap;margin-left:6px;">Records only</span>`;
let agreementsCache = null;
let agreementsPromise = null;
let pickFieldsPromise = null;
let pickCsrf = null;
function headF(options) {
  return `<div class="relate_header"><div class="sectionHeader sectionRuleB"><div class="sectionTitle"><label>${escapePickText(options.title)}</label>${options.afterHtml ?? ""}</div></div></div>`;
}
function tableF(options) {
  const rows = options.tableRows;
  const headers = Object.keys(rows[0] || {});
  const head = `<thead><tr>${headers.map((key) => `<th class="${escapePickText(key)}">${escapePickText(key)}</th>`).join("")}</tr></thead>`;
  const body = rows.map((row) => {
    const cells = headers.map((key) => `<td class="${escapePickText(key)}">${row[key] ?? ""}</td>`).join("");
    return `<tr>${cells}</tr>`;
  }).join("");
  const idAttr = options.id ? ` id="${escapePickText(options.id)}"` : "";
  return `<table class="${options.className || "table"}"${idAttr}>${head}${body}</table>`;
}
function escapePickText(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function gqlString(value) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\n\r]/g, " ");
}
function pickGql(query) {
  if (!pickCsrf) {
    pickCsrf = fetch("/csrf-token", { credentials: "same-origin" }).then((resp) => resp.text()).then((text) => text.trim());
  }
  return pickCsrf.then((csrf) => fetch("/gql", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "B6P-CSRF-TOKEN": csrf
    },
    body: JSON.stringify({ query })
  })).then((resp) => resp.json()).then((body) => {
    if (!body || body.errors?.length) {
      throw new Error((body?.errors || []).map((err) => err.message).join("; ") || "Request failed");
    }
    return body.data;
  });
}
function formulaIds(fields, want) {
  const out = {};
  for (const field of fields) {
    if (field.formulaId && want.indexOf(field.formulaId) !== -1) out[field.formulaId] = field.topId;
  }
  return out;
}
function loadPickFields() {
  if (!pickFieldsPromise) {
    pickFieldsPromise = pickGql(`{
      vendor: relateForm(id: "1000001__FID_vendorContractorInfo", fieldCount: 400) { form { fields { topId ${PICK_FORMULA_FRAGMENTS} } } }
      contacts: relateForm(id: "1000001__FID_contractorContacts", fieldCount: 50) { form { fields { topId ${PICK_FORMULA_FRAGMENTS} } } }
    }`).then((data) => {
      const vendor = formulaIds(data.vendor.form.fields, [
        "contractor",
        "archived",
        "isactive",
        "activationEmailSent",
        "packetDocsComplete",
        "approverNotified",
        "packetRejected",
        "liabilityExpiration",
        "wcInsurance",
        "recordsOnly"
      ]);
      const contacts = formulaIds(data.contacts.form.fields, ["firstName", "lastName", "email", "title", "location", "emailSent"]);
      if (!vendor.contractor || !vendor.archived || !contacts.email) {
        throw new Error("Contractor fields are missing");
      }
      return {
        name: vendor.contractor,
        archived: vendor.archived,
        active: vendor.isactive || "",
        activationEmailSent: vendor.activationEmailSent || "",
        packetDocsComplete: vendor.packetDocsComplete || "",
        approverNotified: vendor.approverNotified || "",
        packetRejected: vendor.packetRejected || "",
        liabilityExpiration: vendor.liabilityExpiration || "",
        wcInsurance: vendor.wcInsurance || "",
        recordsOnly: vendor.recordsOnly || "",
        emailSent: contacts.emailSent || "",
        firstName: contacts.firstName || "",
        lastName: contacts.lastName || "",
        email: contacts.email,
        title: contacts.title || "",
        location: contacts.location || ""
      };
    }).catch((err) => {
      pickFieldsPromise = null;
      throw err;
    });
  }
  return pickFieldsPromise;
}
function hideInactiveContractors() {
  const node = document.getElementById("contractorPickConfig");
  return !!node && node.getAttribute("data-hide-inactive") === "true";
}
function loadAgreements() {
  if (agreementsCache) return Promise.resolve(agreementsCache);
  if (!agreementsPromise) {
    agreementsPromise = fetch("/b/agreements?action=getTemplateAgreements&scope=agreements").then((resp) => resp.text()).then((text) => {
      const data = JSON.parse(text);
      agreementsCache = data.Agreements || {};
      return agreementsCache;
    }).catch((err) => {
      agreementsPromise = null;
      throw err;
    });
  }
  return agreementsPromise;
}
function pickContactsToNotify(contractorId, contractorName) {
  popupWait("Loading contacts");
  return loadPickFields().then((fields) => contactRows([contractorId], fields, /* @__PURE__ */ new Map([[contractorId, contractorName]]))).then((map) => {
    closeWait();
    const rows = (map[contractorId]?.html || []).filter((r) => /data-email="[^"]+"/.test(String(r.Select)));
    if (!rows.length) return [];
    const html = `<p style="text-align:left;font-size:13px;">${escapePickText(contractorName || "The contractor")} will see this project on their side, agreed outside FacilIQ. Choose who gets the email, or skip it.</p>` + headF({ title: map[contractorId].contractorName || contractorName }) + tableF({ className: "table table-striped table-condensed contacts notifyContacts", id: contractorId, tableRows: rows });
    return Swal.fire({
      title: "Select contacts to email",
      html,
      showCancelButton: true,
      confirmButtonText: "Send",
      cancelButtonText: "Don't notify",
      width: "900px",
      onOpen: () => {
        const confirmButton = document.querySelector(".swal2-confirm");
        const sync = () => {
          if (confirmButton) confirmButton.disabled = !document.querySelector(".notifyContacts tr td.Select input:checked");
        };
        document.querySelectorAll(".notifyContacts tr td.Select input").forEach((input) => {
          input.addEventListener("click", (e) => {
            const target = e.target;
            target.closest("tr")?.classList.toggle("checkedContact", target.checked);
            sync();
          });
        });
        sync();
      },
      preConfirm: () => Array.from(document.querySelectorAll(".notifyContacts tr td.Select input:checked")).map((el) => el.dataset.email || "").filter(Boolean)
    }).then((result) => {
      if (result && result.value) return result.value;
      return result && result.dismiss === "cancel" ? [] : null;
    });
  }).catch(() => {
    closeWait();
    return [];
  });
}
function withAgreements(run) {
  if (agreementsCache) {
    run(agreementsCache);
    return;
  }
  popupWait("Loading agreements");
  loadAgreements().then((agreements) => {
    closeWait();
    run(agreements);
  }).catch(() => {
    closeWait();
    Swal.fire("Error", "Couldn't load agreement templates.", "error");
  });
}
function contactRows(ids, fields, names) {
  const fieldList = [fields.firstName, fields.lastName, fields.email, fields.title, fields.location];
  return Promise.all(ids.map((id) => {
    const known = names.get(id);
    const namePromise = known ? Promise.resolve(known) : pickGql(`{ singleEntryFieldData(field: "${fields.name}", record: "${gqlString(id)}") { valueAsString } }`).then((data) => data.singleEntryFieldData?.valueAsString || "Contractor");
    const rowsPromise = pickGql(`{ formRows(id: "1000001__FID_contractorContacts", recordId: "${gqlString(id)}", limit: 200) { rows { id data(fields: ${JSON.stringify(fieldList)}) { valueAsString } } } }`);
    return Promise.all([namePromise, rowsPromise]).then(([name, data]) => {
      const html = (data.formRows && data.formRows.rows || []).map((row) => {
        const values = row.data || [];
        const contactName = `${values[0]?.valueAsString || ""} ${values[1]?.valueAsString || ""}`.trim();
        const email = values[2]?.valueAsString || "";
        return {
          "Select": `<input type="checkbox" id="${escapePickText(row.id)}" data-email="${escapePickText(email)}" />`,
          "Name": escapePickText(contactName),
          "Title": escapePickText(values[3]?.valueAsString || ""),
          "Phone": "",
          "Email": escapePickText(email),
          "Location": escapePickText(values[4]?.valueAsString || "")
        };
      });
      return [id, { html, contractorName: name }];
    });
  })).then((pairs) => {
    const out = {};
    for (const [id, value] of pairs) out[id] = value;
    return out;
  });
}
function lockPickPopup() {
  const popup = document.querySelector(".swal2-popup.swal2-show");
  if (!popup) return;
  popup.classList.add("pickPopup");
  const px = `${PICK_POPUP_PX}px`;
  popup.style.setProperty("width", px, "important");
  popup.style.setProperty("min-width", px, "important");
  popup.style.setProperty("max-width", px, "important");
}
function selectContractorsAndContacts(options) {
  const { title = "Select contractors", allowMultiple = true, restrictToContractorId, mode = "send", onAddNew, beforeContacts, onComplete } = options;
  const vendorInputType = allowMultiple ? "checkbox" : "radio";
  const vendorInputName = allowMultiple ? "" : ' name="contractorPick"';
  const contractorsHtml = `
    <div id="allContractorsHtml" class="pickSheet">
      <div class="pickBar">
        <input type="search" id="searchContractorInput" placeholder="Search for contractors..." autocomplete="off">
      </div>
      <div id="contractorList" class="pickList"></div>
      ${mode === "record" && onAddNew ? `<div style="text-align:left;margin-top:8px;font-size:13px;">Not listed? <a href="#" id="pickAddNew">Add new record</a></div>` : ""}
      ${mode === "record" && hideInactiveContractors() ? `<div class="pickBlockNote" style="text-align:left;margin-top:8px;font-size:12px;color:#5B6B7C;">Contractors that are not approved are hidden by your organization's setting. Add and approve them from the Contractors list first.</div>` : ""}
    </div>
  `;
  const selected = /* @__PURE__ */ new Map();
  const statusById = /* @__PURE__ */ new Map();
  const recordsOnlyIds = /* @__PURE__ */ new Set();
  let rows = [];
  let queryText = "";
  let total = 0;
  let loading = false;
  let generation = 0;
  let paintedStart = -1;
  let searchTimer;
  const openContacts = (contractorIds) => {
    if (mode === "record") {
      onComplete(contractorIds.map((id) => ({ contractorId: id, contractorName: selected.get(id) || "", status: statusById.get(id), recordsOnly: recordsOnlyIds.has(id), contacts: [] })));
      return;
    }
    if (beforeContacts) {
      const picked = contractorIds.map((id) => ({ contractorId: id, contractorName: selected.get(id) || "" }));
      beforeContacts(picked).then((go) => {
        if (go) loadContacts(contractorIds);
      });
      return;
    }
    loadContacts(contractorIds);
  };
  const loadContacts = (contractorIds) => {
    popupWait("Loading contacts");
    loadPickFields().then((fields) => contactRows(contractorIds, fields, selected)).then((map) => {
      closeWait();
      const missing = contractorIds.filter((id) => !map[id]);
      if (missing.length) {
        Swal.fire("Error", "Contractor not found", "error");
        return;
      }
      proceedToContactSelection(contractorIds, map);
    }).catch(() => {
      closeWait();
      Swal.fire("Error", "Couldn't load that contractor's contacts.", "error");
    });
  };
  const proceedToContactSelection = (contractorIds, contractorContactsObj) => {
    let contractorSwalHtml = '<p style="color: red;">*Must select at least one contact for each contractor.</p>';
    contractorIds.forEach((curId) => {
      const selectedContractor = contractorContactsObj[curId].contractorName;
      const tableRows = contractorContactsObj[curId].html;
      const statusMarkup = vendorStatusBadge(statusById.get(curId));
      const statusSuffix = statusMarkup ? ` ${statusMarkup}` : "";
      if (tableRows.length > 0) {
        contractorSwalHtml += headF({ title: selectedContractor, afterHtml: statusSuffix }) + tableF({ className: "table table-striped table-condensed contacts", id: curId, tableRows });
      } else {
        contractorSwalHtml += `
          <div class="alert alert-warning">
            <strong>${escapePickText(selectedContractor)}</strong>${statusSuffix}: No contacts available
          </div>
        `;
      }
    });
    Swal.fire({
      title: "Select contacts to email",
      html: contractorSwalHtml,
      showCancelButton: true,
      confirmButtonText: "Next",
      cancelButtonText: "Cancel",
      width: "900px",
      onOpen: () => {
        document.querySelectorAll(".table.contacts tr td.Select input").forEach((curInput) => {
          curInput.addEventListener("click", (e) => {
            const target = e.target;
            if (target.checked) {
              target.closest("tr").classList.add("checkedContact");
            } else {
              target.closest("tr").classList.remove("checkedContact");
            }
            checkEnableOk();
          });
        });
        const confirmButton = document.querySelector(".swal2-confirm");
        if (confirmButton) confirmButton.disabled = true;
        function checkEnableOk() {
          let enable = true;
          document.querySelectorAll(".table.contacts").forEach((curTable) => {
            if (!curTable.querySelectorAll(".checkedContact").length) {
              enable = false;
            }
          });
          if (confirmButton) {
            confirmButton.disabled = !enable;
          }
        }
      },
      preConfirm: () => {
        const returnData = [];
        document.querySelectorAll(".table.contacts").forEach((curTable) => {
          const curTableContacts = [];
          curTable.querySelectorAll("tr td.Select input:checked").forEach((curChecked) => {
            curTableContacts.push({
              contactId: curChecked.id,
              contactEmail: curChecked.dataset.email
            });
          });
          const contractorId = curTable.id;
          returnData.push({
            contractorName: contractorContactsObj[contractorId]?.contractorName ?? curTable.previousElementSibling.innerText,
            contractorId,
            status: statusById.get(contractorId),
            contacts: curTableContacts
          });
        });
        return returnData;
      }
    }).then((contactsResp) => {
      if (contactsResp.value) {
        onComplete(contactsResp.value);
      }
    });
  };
  if (restrictToContractorId) {
    openContacts([restrictToContractorId]);
    return;
  }
  const rowWithStatus = (id, name) => ({ id, name, status: statusById.get(id) });
  const visibleRows = () => {
    if (!allowMultiple && selected.size) {
      return [...selected.entries()].map(([id, name]) => rowWithStatus(id, name));
    }
    if (!queryText || !allowMultiple) return rows;
    const pinned = [...selected.entries()].filter(([id]) => !rows.some((row) => row.id === id)).map(([id, name]) => rowWithStatus(id, name));
    return pinned.concat(rows);
  };
  const paint = (force = false) => {
    const list = document.getElementById("contractorList");
    if (!list) return;
    const view = visibleRows();
    const scrollTop = list.scrollTop;
    const viewH = list.clientHeight || 420;
    const start = Math.max(0, Math.floor(scrollTop / PICK_ROW_H) - 6);
    if (!force && start === paintedStart) return;
    paintedStart = start;
    const end = Math.min(view.length, Math.ceil((scrollTop + viewH) / PICK_ROW_H) + 6);
    const top = start * PICK_ROW_H;
    const bottom = Math.max(0, (view.length - end) * PICK_ROW_H);
    const body = view.slice(start, end).map((row) => {
      const checked = selected.has(row.id) ? " checked" : "";
      const safeName = escapePickText(row.name);
      return `<div class="vendor-pick-row pickRow${checked ? " is-selected" : ""}" style="height:${PICK_ROW_H}px;width:100%;overflow:hidden">
        <input class="contractorMain" type="${vendorInputType}"${vendorInputName}${checked} id="${escapePickText(row.id)}" data-name="${safeName}" />
        <label for="${escapePickText(row.id)}" title="${safeName}">${safeName}</label>
        ${recordsOnlyIds.has(row.id) ? RECORDS_ONLY_PILL : ""}
        ${vendorStatusBadge(pickStatusLabel(row.status, recordsOnlyIds.has(row.id)))}
      </div>`;
    }).join("");
    const status = loading && view.length === 0 ? `<div class="pickStatus">Loading contractors\u2026</div>` : !loading && view.length === 0 ? `<div class="pickStatus">No contractors</div>` : "";
    const more = loading && view.length > 0 ? `<div class="pickStatus">Loading more\u2026</div>` : "";
    list.innerHTML = `${status}<div style="height:${top}px"></div>${body}${more}<div style="height:${bottom}px"></div>`;
    if (list.scrollTop !== scrollTop) list.scrollTop = scrollTop;
  };
  const applyStatus = (id, status) => {
    statusById.set(id, status);
    const row = rows.find((item) => item.id === id);
    if (row) row.status = status;
  };
  const contactEmails = (ids, emailSentFieldId) => {
    const chunks = [];
    for (let i = 0; i < ids.length; i += 10) chunks.push(ids.slice(i, i + 10));
    return chunks.reduce(
      (chain, chunk) => chain.then((acc) => pickGql(`{ ${contactEmailQuery(chunk, emailSentFieldId)} }`).then((data) => {
        const flags = chunk.map((_, index) => emailSentFlags(data[`c${index}`]?.rows));
        return acc.concat(flags);
      })),
      Promise.resolve([])
    );
  };
  const fillRecordsOnly = (batch, fields, gen) => {
    if (!fields.recordsOnly || !batch.length) return;
    const query = batch.map((row, index) => `r${index}: singleEntryFieldData(field: "${fields.recordsOnly}", record: "${gqlString(row.id)}") { valueAsString }`).join(" ");
    pickGql(`{ ${query} }`).then((data) => {
      if (gen !== generation) return;
      batch.forEach((row, index) => {
        if (data[`r${index}`]?.valueAsString === "true") recordsOnlyIds.add(row.id);
      });
      paintedStart = -1;
      paint(true);
    }).catch(() => void 0);
  };
  const fillStatus = (batch, fields, gen) => {
    const query = vendorStatusQuery(batch.map((row) => row.id), vendorStatusFieldIds(fields));
    if (!query) return;
    const today = browserCalendarDay();
    pickGql(`{ ${query} }`).then((data) => {
      if (gen !== generation) return;
      const pending = [];
      batch.forEach((row, index) => {
        const texts = readStatusTexts(data, index);
        if (needsContactEmail(texts, today)) pending.push({ id: row.id, texts });
        else applyStatus(row.id, labelForTexts(texts, today));
      });
      paintedStart = -1;
      paint(true);
      if (!pending.length || !fields.emailSent) return;
      return contactEmails(pending.map((item) => item.id), fields.emailSent).then((flags) => {
        if (gen !== generation) return;
        pending.forEach((item, index) => {
          applyStatus(item.id, labelForTexts(item.texts, today, flags[index] || []));
        });
        paintedStart = -1;
        paint(true);
      });
    }).catch(() => void 0);
  };
  const fetchPage = (start, q, gen) => {
    loading = true;
    paintedStart = -1;
    paint(true);
    const hideInactive = hideInactiveContractors();
    loadPickFields().then((fields) => {
      const filters = [`{ fieldId: "${fields.archived}", operation: "!=", value: "true" }`];
      if (mode === "send" && fields.recordsOnly) filters.push(`{ fieldId: "${fields.recordsOnly}", operation: "!=", value: "true" }`);
      if (hideInactive && fields.active) filters.push(`{ fieldId: "${fields.active}", operation: "=", value: "true" }`);
      if (q) filters.push(`{ fieldId: "${fields.name}", operation: "CONTAINS", value: "${gqlString(q)}" }`);
      return pickGql(`{ relateQuery(id: "${PICK_QUERY}", start: ${start}, count: ${PICK_PAGE}, filter: [${filters.join(", ")}], sort: [{ fieldId: "${fields.name}", direction: ASCENDING_NULLS_LAST }]) { totalSize columns { topId } rows { record { id } data { valueAsString } } } }`).then((data) => ({ fields, data }));
    }).then(({ fields, data }) => {
      if (gen !== generation) return;
      const result = data.relateQuery;
      const nameIndex = (result.columns || []).findIndex((column) => column.topId === fields.name);
      if (nameIndex < 0) throw new Error("Contractor name is not on the contractor query");
      const batch = (result.rows || []).map((row) => ({
        id: row.record.id,
        name: row.data?.[nameIndex]?.valueAsString || ""
      }));
      if (start === 0) rows = [];
      const seen = new Set(rows.map((row) => row.id));
      for (const row of batch) if (!seen.has(row.id)) rows.push(row);
      total = result.totalSize || rows.length;
      loading = false;
      paintedStart = -1;
      paint(true);
      fillStatus(batch, fields, gen);
      if (mode === "record") fillRecordsOnly(batch, fields, gen);
    }).catch(() => {
      if (gen !== generation) return;
      loading = false;
      paintedStart = -1;
      paint(true);
      Swal.showValidationMessage("Couldn't load contractors.");
    });
  };
  const maybeMore = () => {
    const list = document.getElementById("contractorList");
    if (!list || loading || !allowMultiple && selected.size > 0) return;
    if (rows.length >= total) return;
    if (list.scrollTop + list.clientHeight < list.scrollHeight - PICK_ROW_H * 8) return;
    fetchPage(rows.length, queryText, generation);
  };
  ensurePickerStyles();
  Swal.fire({
    title,
    html: contractorsHtml,
    width: PICK_POPUP_PX,
    showCancelButton: true,
    confirmButtonText: mode === "record" ? "Select" : "Next",
    cancelButtonText: "Cancel",
    customClass: { popup: "pickPopup" },
    onOpen: () => {
      lockPickPopup();
      document.getElementById("pickAddNew")?.addEventListener("click", (event) => {
        event.preventDefault();
        const typed = (document.getElementById("searchContractorInput")?.value || "").trim();
        Swal.close();
        onAddNew?.(typed);
      });
      const searchInput = document.getElementById("searchContractorInput");
      const contractorList = document.getElementById("contractorList");
      searchInput?.addEventListener("input", () => {
        if (!allowMultiple && selected.size) return;
        if (searchTimer !== void 0) window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(() => {
          queryText = (searchInput.value || "").trim();
          rows = [];
          total = 0;
          generation += 1;
          contractorList.scrollTop = 0;
          fetchPage(0, queryText, generation);
        }, 200);
      });
      contractorList.addEventListener("scroll", () => {
        paint();
        maybeMore();
      });
      contractorList.addEventListener("change", (event) => {
        const input = event.target.closest?.(".contractorMain");
        if (!input) return;
        const id = input.id;
        const name = input.dataset.name || "";
        if (allowMultiple) {
          if (input.checked) selected.set(id, name);
          else selected.delete(id);
          input.closest(".pickRow")?.classList.toggle("is-selected", input.checked);
        } else {
          selected.clear();
          if (input.checked) selected.set(id, name);
          paintedStart = -1;
          paint(true);
        }
      });
      fetchPage(0, "", generation);
    },
    preConfirm: () => [...selected.keys()]
  }).then((resp) => {
    if (resp.value && resp.value.length) {
      openContacts(resp.value);
    } else if (resp.value) {
      Swal.fire("Must select at least one contractor");
    }
  });
}
export {
  pickContactsToNotify,
  selectContractorsAndContacts,
  withAgreements
};
