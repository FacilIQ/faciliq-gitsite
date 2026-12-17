// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/global-invoices/static/script.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again. Hand edit (12-09): selfSaveProject calls __spa.resave (re-apply after vendoring).
const __spa = { reload: () => {}, resave: null, isDirty: () => false, discardGate: () => Promise.resolve({ value: true }), classicUrl: (u) => u, openChild: (u) => window.open(u, "_blank") };
const initInvoicesPage = () => {
  document.querySelectorAll(".giApprStatusOpts").forEach((wrap) => {
    if (wrap.querySelector(".giApprStatusInner")) return;
    const radios = Array.from(wrap.querySelectorAll('input[type="radio"]'));
    if (radios.length < 2) return;
    const pickControl = (radio) => {
      const next = radio.nextElementSibling;
      if (next && (next.matches("label, .btn, [class*='btn'], span, a") || next.tagName === "LABEL")) {
        return next;
      }
      if (radio.id) {
        const byFor = wrap.querySelector(`label[for="${CSS.escape(radio.id)}"]`);
        if (byFor) return byFor;
      }
      const td = radio.closest("td");
      if (td) {
        const inTd = td.querySelector("label, .btn, [class*='btn']");
        if (inTd) return inTd;
      }
      return next;
    };
    const inner = document.createElement("div");
    inner.className = "giApprStatusInner";
    radios.forEach((radio) => {
      const control = pickControl(radio);
      const pair = document.createElement("span");
      pair.className = "giApprStatusOpt";
      pair.appendChild(radio);
      if (control) pair.appendChild(control);
      inner.appendChild(pair);
    });
    wrap.replaceChildren(inner);
    inner.querySelectorAll(".btn, label, [class*='btn']").forEach((el) => {
      el.classList.add("btn-sm");
      el.style.setProperty("width", "100px", "important");
      el.style.setProperty("max-width", "100px", "important");
      el.style.setProperty("min-width", "100px", "important");
      el.style.setProperty("padding", "2px 8px", "important");
      el.style.setProperty("font-size", "12px", "important");
      el.style.setProperty("height", "auto", "important");
      el.style.setProperty("box-sizing", "border-box", "important");
      el.style.setProperty("text-align", "center", "important");
      el.style.setProperty("display", "inline-block", "important");
    });
  });
  document.querySelectorAll(".giApprStack--edit .relateSig.btn").forEach((el) => {
    el.classList.add("btn-sm");
  });
    const addInvoiceBtn = document.querySelector(".addInvoiceButton");
  const usesSelfSaveFlow = true;
  const dirtyForceEdit = () => {
  };
  const selfSaveProject = () => {
    if (__spa.resave) __spa.resave();
    else __spa.reload();
  };
  const openChildThenSelfSave = (href) => {
    dirtyForceEdit();
    // Hand edit (12-09): __spa.openChild opens + Invoice's new invoice in the SPA.
    const w = __spa.openChild(href);
    if (!w) return;
    try {
      w.opener = null;
    } catch (err) {
    }
    const timer = setInterval(() => {
      if (w.closed) {
        clearInterval(timer);
        selfSaveProject();
      }
    }, 400);
  };
  const withRefreshCloseDest = (href) => {
    const dest = "_dest=" + encodeURIComponent("/shared/admin/refreshandclose.jsp");
    return /[?&]_dest=/i.test(href) ? href.replace(/([?&])_dest=[^&]*/i, "$1" + dest) : href + (href.indexOf("?") >= 0 ? "&" : "?") + dest;
  };
  const showSaveGate = (noun) => Swal.fire({
    html: '<div style="display:flex;align-items:flex-start;gap:20px;text-align:left;padding:6px 4px 0;"><div style="flex:0 0 auto;width:66px;height:66px;border-radius:50%;background:#dce8fb;display:flex;align-items:center;justify-content:center;"><svg width="33" height="33" viewBox="0 0 24 24" fill="none" stroke="#2b6cf0" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h6"/><path d="M13 2v5h5"/><path d="M8 10h4"/><path d="M8 13.5h5"/><path d="M8 17h3"/><circle cx="17.5" cy="16.5" r="4.3"/><path d="M15.7 16.6l1.2 1.2 2.1-2.2"/></svg></div><div style="flex:1;min-width:0;"><div style="font-size:25px;font-weight:800;color:#16233c;line-height:1.15;margin:1px 0 13px;">Save project first</div><div style="font-size:16px;color:#47566c;line-height:1.55;">Your project changes need to be saved before you add ' + noun + '.</div><div style="font-size:16px;color:#47566c;line-height:1.55;margin-top:15px;">Cancel to keep editing.</div></div></div>',
    width: 560,
    showCancelButton: true,
    confirmButtonText: '<span style="display:inline-flex;align-items:center;gap:10px;"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/></svg>Save &amp; Continue</span>',
    cancelButtonText: "Cancel"
  });
  let invoiceTargetChosen = false;
  addInvoiceBtn?.addEventListener("click", (e) => {
    const raw = addInvoiceBtn.getAttribute("data-invoice-targets");
    if (raw === null || invoiceTargetChosen) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    let targets = [];
    try {
      targets = JSON.parse(raw);
    } catch (err) {
      targets = [];
    }
    const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    const go = (value) => {
      const base = addInvoiceBtn.href.replace(/&(rfpEntryId|historical|noContract)=[^&]*/g, "");
      addInvoiceBtn.href = base + (value === "noContract" ? "&noContract=true" : `&rfpEntryId=${encodeURIComponent(value)}`);
      invoiceTargetChosen = true;
      addInvoiceBtn.click();
      invoiceTargetChosen = false;
    };
    const confirmNoContract = (hasTargets) => Swal.fire({
      icon: "warning",
      title: "This invoice is not attached to anything",
      html: '<div style="text-align:left;">' + (hasTargets ? "You chose no contract or assignment." : "This project has no contract or assignment.") + " The invoice will be filed under <b>Other invoices</b>. It will not count toward a contract or change the project status. You can attach a contract to it later.</div>",
      showCancelButton: true,
      confirmButtonText: "Add invoice anyway",
      cancelButtonText: "Cancel",
      focusCancel: true
    }).then((res) => {
      if (res && res.value) go("noContract");
    });
    if (!targets.length) {
      confirmNoContract(false);
      return;
    }
    const options = targets.map((t, i) => `<label style="display:flex;gap:8px;align-items:center;margin:4px 0;font-weight:normal;"><input type="radio" name="invoiceTarget" value="${esc(t.rfpEntryId)}"${i === 0 ? " checked" : ""}>${esc(t.label)}</label>`).join("") + `<label style="display:flex;gap:8px;align-items:center;margin:8px 0 0 0;font-weight:normal;"><input type="radio" name="invoiceTarget" value="noContract">Other (no contract)</label>`;
    Swal.fire({
      title: "Which contract is this invoice for?",
      html: `<div style="text-align:left;">${options}</div>`,
      showCancelButton: true,
      confirmButtonText: "Next",
      cancelButtonText: "Cancel",
      preConfirm: () => document.querySelector('input[name="invoiceTarget"]:checked')?.value || false
    }).then((res) => {
      if (!res || !res.value) return;
      if (res.value === "noContract") confirmNoContract(true);
      else go(res.value);
    });
  }, true);
  document.addEventListener("click", (e) => {
    const link = e.target?.closest?.(".giAttachContract");
    if (!link) return;
    e.preventDefault();
    const invoiceId = link.getAttribute("data-invoice-id") || "";
    const isFinal = link.getAttribute("data-final") === "1";
    let targets = [];
    try {
      targets = JSON.parse(document.querySelector(".giInvoiceTargets")?.getAttribute("data-targets") || "[]");
    } catch (err) {
      targets = [];
    }
    if (isFinal) targets = targets.filter((t) => t.complete);
    if (!targets.length) {
      Swal.fire("No contract to attach", isFinal ? "A final invoice can be attached to a contract or assignment once it is marked complete." : "This project has no contract or assignment to attach.", "info");
      return;
    }
    const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    const options = targets.map((t, i) => `<label style="display:flex;gap:8px;align-items:center;margin:4px 0;font-weight:normal;"><input type="radio" name="attachTarget" value="${esc(t.rfpEntryId)}"${i === 0 ? " checked" : ""}>${esc(t.label)}</label>`).join("");
    Swal.fire({
      title: "Attach a contract to this invoice",
      html: `<div style="text-align:left;">${options}<p style="font-size:13px;margin:10px 0 0 0;">From now on this invoice counts toward that contract and follows its normal rules.</p></div>`,
      showCancelButton: true,
      confirmButtonText: "Attach",
      cancelButtonText: "Cancel",
      showLoaderOnConfirm: true,
      preConfirm: () => {
        const rfp = document.querySelector('input[name="attachTarget"]:checked')?.value || "";
        if (!rfp) return false;
        return fetch(`/b/invoice?action=attachContract&invoiceId=${encodeURIComponent(invoiceId)}&rfpEntryId=${encodeURIComponent(rfp)}`, { method: "POST", credentials: "same-origin" }).then((r) => r.json().catch(() => ({ ok: false, error: "Unexpected response (" + r.status + ")." }))).then((body) => {
          if (!body || !body.ok) {
            Swal.showValidationMessage(body && body.error || "The contract could not be attached.");
            return false;
          }
          return true;
        }).catch(() => {
          Swal.showValidationMessage("The contract could not be attached.");
          return false;
        });
      }
    }).then((res) => {
      if (res && res.value === true) {
        __spa.reload();
      }
    });
  });
  document.querySelectorAll(".addInvoiceBlocked").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      Swal.fire({
        title: "Invoicing not available yet",
        text: btn.getAttribute("data-invoice-blocked") || "",
        icon: "warning",
        confirmButtonText: "OK",
        confirmButtonColor: "#0664BA"
      });
    });
  });
  addInvoiceBtn?.addEventListener("click", (e) => {
    const remainingAttr = addInvoiceBtn.getAttribute("data-allowance-remaining");
    const hasAllowance = remainingAttr !== null && remainingAttr !== "";
    const continueAdd = (skipDirtyGate) => {
      if (usesSelfSaveFlow) {
        if (__spa.isDirty() && !skipDirtyGate) {
          __spa.discardGate().then((r) => {
            if (r.value) openChildThenSelfSave(addInvoiceBtn.href);
          });
        } else {
          openChildThenSelfSave(addInvoiceBtn.href);
        }
        return;
      }
      if (!__spa.isDirty() || skipDirtyGate) {
        window.open(addInvoiceBtn.href, "_blank");
        return;
      }
      Swal.fire({
        title: "Unsaved changes",
        text: "Any unsaved changes on this page will be lost. Do you want to proceed?",
        showCancelButton: true,
        confirmButtonText: "Proceed",
        cancelButtonText: "Cancel"
      }).then((r) => {
        if (r.value) window.open(addInvoiceBtn.href, "_blank");
      });
    };
    if (!hasAllowance) {
      if (!usesSelfSaveFlow && !__spa.isDirty()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      continueAdd(false);
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    const remaining = Number(remainingAttr);
    const capAmt = Number(addInvoiceBtn.getAttribute("data-allowance-cap"));
    const invoicedAmt = Number(addInvoiceBtn.getAttribute("data-allowance-invoiced"));
    const capPercent = addInvoiceBtn.getAttribute("data-allowance-percent");
    const asMoney = (n) => (isNaN(n) ? 0 : n).toLocaleString("en-US", { style: "currency", currency: "USD" });
    if (remaining <= 0) {
      if (capAmt <= 0) {
        Swal.fire({
          title: "Invoicing not available yet",
          html: "This organization does not allow deposits or progress payments before the work is complete.<br><br>A final invoice can be added after you submit this contract as complete.",
          icon: "warning",
          confirmButtonText: "OK"
        });
        return;
      }
      Swal.fire({
        title: "Invoice limit reached",
        html: `Deposits and progress payments on this contract have reached ${asMoney(invoicedAmt)} of the ${asMoney(capAmt)} allowed (${capPercent}%) before completion.<br><br>A final invoice can be added after you submit this contract as complete.`,
        icon: "warning",
        confirmButtonText: "OK"
      });
      return;
    }
    Swal.fire({
      title: "Invoice limit on this contract",
      html: `This contract allows up to <strong>${asMoney(capAmt)}</strong> (${capPercent}% of the contract value) to be submitted as a material contract value.<div style="margin-top:16px;padding:12px 16px;background:#e8f1fc;border:1px solid #c5daf5;border-radius:4px;text-align:left;color:#1f3a5f;">To invoice the full amount, complete the work and <strong><em>submit the project as complete.</em></strong></div>` + (__spa.isDirty() ? "<br><br>Any unsaved changes on this page will be lost." : ""),
      showCancelButton: true,
      confirmButtonText: "Proceed",
      cancelButtonText: "Cancel"
    }).then((r) => {
      if (r.value) continueAdd(true);
    });
  }, true);
  if (usesSelfSaveFlow) {
    document.addEventListener("click", (e) => {
      const a = e.target?.closest?.(".documentsTable td.Edit a.linkCol");
      if (!a) return;
      const table = a.closest(".documentsTable");
      if (!table || !table.querySelector("th.Invoice.amount")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      openChildThenSelfSave(withRefreshCloseDest(a.getAttribute("href") || ""));
    }, true);
  }
  [].forEach((el) => {
    const sig = el;
    try {
      const label = (sig.id ? document.querySelector(`label[for="${sig.id}"]`) : null) || sig.closest("label");
      if (label && !label.dataset.giRelabeled) {
        label.dataset.giRelabeled = "1";
        const hint = document.createElement("div");
        hint.className = "giCompleteHint";
        hint.setAttribute("style", "font-size:12px;color:#777;margin-top:4px;");
        hint.textContent = "Final invoicing will be available after completion is approved";
        label.insertAdjacentElement("afterend", hint);
      }
    } catch (err) {
    }
    sig.addEventListener("click", () => {
      if (!sig.checked) return;
      const gateEl = document.querySelector(".completionGate");
      const need = (a) => gateEl?.getAttribute(a) === "true";
      const readyToComplete = () => Swal.fire({
        title: "Ready to mark complete?",
        text: "This tells the property manager your work is finished. If completion verification is set up for this organization, it will be reviewed before the job counts as complete.",
        showCancelButton: true,
        cancelButtonText: "Cancel",
        confirmButtonText: "Confirm"
      }).then((resp) => {
        if (resp.value) {
          sig.checked = true;
          document.querySelector(".saveRefreshBtn")?.click();
        } else {
          sig.checked = false;
        }
      });
      if (!gateEl || !need("data-completion-photos-required") && !need("data-completion-notes-required")) {
        readyToComplete();
        return;
      }
      if (sig.dataset.completionCheckInFlight === "1") return;
      sig.dataset.completionCheckInFlight = "1";
      sig.checked = false;
      Swal.fire({
        title: "Checking\u2026",
        text: "Making sure this project has everything it needs.",
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
      });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8e3);
      const entryId = gateEl.getAttribute("data-completion-entry-id") || "";
      fetch("", {
        credentials: "include",
        signal: controller.signal
      }).then((r) => r.ok ? r.json() : Promise.reject(new Error(`completion check HTTP ${r.status}`))).then((verdict) => {
        if (verdict && verdict.ok === false && (verdict.missing || []).length) {
          const boxBase = "display:inline-block;width:1.05em;height:1.05em;border-radius:3px;line-height:1.05em;text-align:center;font-size:.95em;flex:none;";
          const rows = [
            { label: "After photo", attr: "data-completion-photos-required", match: /photo/i },
            { label: "Notes", attr: "data-completion-notes-required", match: /note/i }
          ].filter((r) => need(r.attr)).map((r) => {
            const met = !(verdict.missing || []).some((m) => r.match.test(m));
            const box = met ? `<span style="${boxBase}border:2px solid #16a34a;background:#16a34a;color:#fff;">&#10003;</span>` : `<span style="${boxBase}border:2px solid #9ca3af;"></span>`;
            const label = met ? `<span style="color:#6b7280;">${r.label}</span>` : `<span style="font-weight:600;">${r.label}</span>`;
            return `<div class="completionReq" data-label="${r.label}" data-met="${met}" style="display:flex;align-items:center;gap:.55em;padding:.3em 0;">${box}${label}</div>`;
          }).join("");
          Swal.fire({
            title: "Required prior to completion",
            html: `<div style="display:inline-block;text-align:left;margin-top:.25em;">${rows}</div>`,
            icon: "warning",
            showConfirmButton: false,
            showCancelButton: true,
            cancelButtonText: "OK"
          });
          return;
        }
        Swal.close();
        readyToComplete();
      }).catch((err) => {
        console.log("[globalInvoices] completion check unavailable; deferring to the pre-save", err);
        Swal.close();
        readyToComplete();
      }).then(() => {
        clearTimeout(timeout);
        delete sig.dataset.completionCheckInFlight;
      });
    });
  });
  document.querySelector(`[data-fid="markCompleteSig"]`)?.addEventListener("click", (e) => {
    const checked = e.target.checked;
    if (checked) {
      if (document.querySelector(".noInvoiceEntries.hint")) {
        Swal.fire("You must upload an invoice before you can mark this project as complete.");
        e.target.checked = false;
      }
    }
  });
  document.querySelectorAll(".documentsTable tbody td[class='Invoice'] a").forEach((curDoc) => {
    let hrefValue = curDoc.getAttribute("data-docvalue") || curDoc.getAttribute("href");
    curDoc.setAttribute("style", "cursor: pointer;");
    curDoc.addEventListener("click", (e) => {
      e.preventDefault();
      let html = "";
      if (hrefValue.includes(".docx") || hrefValue.includes(".doc")) {
        Swal.fire({
          title: "Document Viewer",
          html: `
            <div style="text-align: center; padding: 20px;">
              <div style="font-size: 48px; margin-bottom: 20px;">\u{1F4C4}</div>
              <p>This file is not in a readily viewable state.</p>
              <p style="color: #666; font-size: 0.9em;">Would you like to attempt to convert it to a viewable format, or download the original file?</p>
            </div>
          `,
          showCancelButton: true,
          confirmButtonText: "Convert & View",
          cancelButtonText: "Download File",
          confirmButtonColor: "#007bff",
          cancelButtonColor: "#6c757d",
          allowEscapeKey: true,
          allowOutsideClick: true,
          customClass: { container: "document-choice-modal" }
        }).then((result) => {
          if (result.value === true) {
            Swal.fire({
              title: "Converting Document",
              html: `
                <div style="text-align: center; padding: 20px;">
                  <div class="spinner-border" role="status" style="width: 3rem; height: 3rem; margin-bottom: 20px;">
                    <span class="sr-only">Loading...</span>
                  </div>
                  <p>Attempting to convert file to a viewable format...</p>
                  <p style="color: #666; font-size: 0.9em;">This may take a few moments.</p>
                </div>
              `,
              showCloseButton: true,
              showConfirmButton: false,
              allowEscapeKey: true,
              allowOutsideClick: true,
              width: "90%",
              heightAuto: false,
              customClass: { container: "document-viewer-modal" }
            });
            setTimeout(() => {
              Swal.close();
              const html2 = `<iframe class="pdfView" style="width: 100%; padding-bottom: 2rem; height: 70rem; resize: vertical;" src="/b/inlinepdf${hrefValue}"></iframe>`;
              Swal.fire({
                html: html2,
                showCloseButton: true,
                showConfirmButton: false,
                width: "90%",
                heightAuto: false,
                customClass: { container: "document-viewer-modal" }
              });
              setTimeout(() => {
                const popup = document.querySelector(".swal2-popup.swal2-modal.swal2-show");
                if (popup) popup.classList.add("docSwal");
              }, 100);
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
      } else if (hrefValue.includes(".pdf")) {
        html = `<iframe class="pdfView" style="width: 100%; padding-bottom: 2rem; height: 70rem; resize: vertical;" src="/b/inlinepdf${hrefValue}"></iframe>`;
        Swal.fire({
          html,
          showCloseButton: true,
          showConfirmButton: false,
          width: "90%",
          heightAuto: false,
          customClass: { container: "document-viewer-modal" }
        });
        document.querySelector(".swal2-popup.swal2-modal.swal2-show").classList.add("docSwal");
      } else if (hrefValue.includes(".jpg") || hrefValue.includes(".jpeg") || hrefValue.includes(".png") || hrefValue.includes(".gif") || hrefValue.includes(".bmp") || hrefValue.includes(".webp")) {
        html = `<img class="swalImg" src="${hrefValue}"><br><a href="${hrefValue}">Download Image</a>`;
        Swal.fire({
          html,
          showCloseButton: true,
          showConfirmButton: false,
          width: "90%",
          heightAuto: false,
          customClass: { container: "document-viewer-modal" }
        });
      } else {
        Swal.fire({
          title: "File Viewer",
          html: `
            <div style="text-align: center; padding: 20px;">
              <div style="font-size: 48px; margin-bottom: 20px;">\u{1F4C1}</div>
              <p>This file type is not in a readily viewable state.</p>
              <p style="color: #666; font-size: 0.9em;">Would you like to attempt to convert it to a viewable format, or download the original file?</p>
            </div>
          `,
          showCancelButton: true,
          confirmButtonText: "Try to Convert",
          cancelButtonText: "Download File",
          confirmButtonColor: "#007bff",
          cancelButtonColor: "#6c757d",
          allowEscapeKey: true,
          allowOutsideClick: true,
          customClass: { container: "document-choice-modal" }
        }).then((result) => {
          if (result.value === true) {
            Swal.fire({
              title: "Converting File",
              html: `
                <div style="text-align: center; padding: 20px;">
                  <div class="spinner-border" role="status" style="width: 3rem; height: 3rem; margin-bottom: 20px;">
                    <span class="sr-only">Loading...</span>
                  </div>
                  <p>Attempting to convert file to a viewable format...</p>
                  <p style="color: #666; font-size: 0.9em;">This may not work for all file types.</p>
                </div>
              `,
              showCloseButton: true,
              showConfirmButton: false,
              allowEscapeKey: true,
              allowOutsideClick: true,
              width: "90%",
              heightAuto: false,
              customClass: { container: "document-viewer-modal" }
            });
            setTimeout(() => {
              Swal.close();
              const html2 = `<iframe class="pdfView" style="width: 100%; padding-bottom: 2rem; height: 70rem; resize: vertical;" src="/b/inlinepdf${hrefValue}"></iframe>`;
              Swal.fire({
                html: html2,
                showCloseButton: true,
                showConfirmButton: false,
                width: "90%",
                heightAuto: false,
                customClass: { container: "document-viewer-modal" }
              });
              document.querySelector(".swal2-popup.swal2-modal.swal2-show").classList.add("docSwal");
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
};
export function initInvoices(opts) {
  Object.assign(__spa, opts);
  initInvoicesPage();
}
