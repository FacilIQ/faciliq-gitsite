// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/project-complete-cancel-button/static/script.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
const __spa = { reload: () => {}, isDirty: () => false, discardGate: () => Promise.resolve({ value: true }), classicUrl: (u) => u };
function holdVersionCheck() {
  const check = window.bsCheck;
  if (!check) return () => void 0;
  const forms = Object.values(check.data || {});
  const wasDone = forms.map((form) => form.done);
  forms.forEach((form) => {
    form.done = true;
  });
  const showMssg = check.showMssg;
  check.showMssg = () => void 0;
  return () => {
    forms.forEach((form, i) => {
      form.done = wasDone[i];
    });
    check.showMssg = showMssg;
    check.doCheck?.();
  };
}
export function initCompleteCancel(opts) {
  Object.assign(__spa, opts);
  const canonicalRecordUrl = () => {
    const f = document.forms.namedItem("Relate");
    const val = (n) => {
      const e = f ? f.elements[n] : null;
      return e && e.value ? String(e.value) : "";
    };
    const recordId = val("_postId");
    const entryId = val("_postId2");
    if (!recordId || !entryId) return null;
    return "/shared/relate/editdatarecord.jsp?_event=view&_id=" + encodeURIComponent(recordId) + "&_id2=" + encodeURIComponent(entryId);
  };
  const reloadRecordPage = () => {
    __spa.reload();
  };
  let formDirty = false;
  (() => {
    const f = document.forms.namedItem("Relate") || document.querySelector('form[name="Relate"]');
    if (!f) return;
    const onEdit = (e) => {
      if (formDirty) return;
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
    if (!__spa.isDirty()) return Promise.resolve(true);
    return Swal.fire({
      html: `<div style="display:flex;align-items:flex-start;gap:20px;text-align:left;padding:6px 4px 0;"><div style="flex:0 0 auto;width:66px;height:66px;border-radius:50%;background:#dce8fb;display:flex;align-items:center;justify-content:center;"><svg width="33" height="33" viewBox="0 0 24 24" fill="none" stroke="#2b6cf0" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg></div><div style="flex:1;min-width:0;"><div style="font-size:25px;font-weight:800;color:#16233c;line-height:1.15;margin:1px 0 13px;">Unsaved changes</div><div style="font-size:16px;color:#47566c;line-height:1.55;">This project has changes that haven't been saved. Continuing will discard them.</div><div style="font-size:16px;color:#47566c;line-height:1.55;margin-top:15px;">Cancel to go back and save first.</div></div></div>`,
      width: 560,
      showCancelButton: true,
      confirmButtonText: "Continue anyway",
      cancelButtonText: "Cancel"
    }).then((result) => !!result.value);
  };
  document.querySelector("#completeProjectButton")?.addEventListener("click", () => {
    const noInvoices = document.querySelector(".noInvoiceEntries");
    const unSubmittedInvoices = document.querySelectorAll(".Submit.invoice span.inactive");
    if (noInvoices) {
      Swal.fire({
        title: "No Invoice Attached",
        text: `To complete the project without submitting an invoice to accounting, click Ok, attach an invoice and mark "Do not submit invoice to accounting" and specify reason.`,
        confirmButtonText: "Ok"
      });
    } else if (unSubmittedInvoices.length > 0) {
      Swal.fire({
        title: "Unsubmitted Invoices",
        text: "This project has invoices that have not been submitted to accounting. Please submit all invoices before marking the project complete.",
        confirmButtonText: "Ok"
      });
    } else {
      Swal.fire({
        title: "Complete Project",
        text: "Are you sure you want to mark this project as complete?",
        showCancelButton: true,
        confirmButtonText: "Complete Project",
        cancelButtonText: "Cancel"
      }).then((result) => {
        if (!result.value) return;
        confirmDiscardIfDirty().then((okToDiscard) => {
          if (!okToDiscard) return;
          const btn = document.querySelector("#completeProjectButton");
          const completeData = {
            projectID: btn?.dataset.projectId,
            projectType: btn?.dataset.projectType
          };
          const releaseVersionCheck = holdVersionCheck();
          popupWait("Completing project");
          fetch("/b/agreements?action=completeProject", {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify(completeData)
          }).then((resp) => {
            return resp.json().then((result2) => {
              closeWait();
              if (!result2 || result2.success === false) {
                releaseVersionCheck();
                Swal.fire("Cannot complete yet", result2?.error || "Failed to complete project", "warning");
                return;
              }
              let text = "Project marked as complete";
              if (result2.verified) text += ". The vendor's job completion was approved.";
              if (result2.stillPendingVerification) text += " It still needs a further verification step before the vendor can invoice.";
              Swal.fire("Completed!", text, "success").then(() => reloadRecordPage());
            });
          }).catch((err) => {
            closeWait();
            releaseVersionCheck();
            console.error("Complete project error:", err);
            Swal.fire("Error", "Failed to complete project", "error");
          });
        });
      });
    }
  });
  const isRecurring = document.querySelector("#cancelProjectButton")?.dataset.recurring === "true";
  const scopeChoice = isRecurring ? '<div style="text-align:left;margin:0 0 12px;font-size:15px;color:#47566c;line-height:1.7;"><div style="font-weight:600;color:#16233c;margin-bottom:4px;">This is a recurring project.</div><label style="display:block;font-weight:400;cursor:pointer;"><input type="radio" name="cancelScope" value="this" checked style="margin-right:8px;">Cancel only this project</label><label style="display:block;font-weight:400;cursor:pointer;"><input type="radio" name="cancelScope" value="future" style="margin-right:8px;">Cancel this and all future projects</label></div>' : "";
  document.querySelector("#cancelProjectButton")?.addEventListener("click", () => {
    Swal.fire({
      title: "Are you sure you want to cancel this project?",
      html: scopeChoice + '<textarea id="cancellationReason" class="form-control" style="width: 100%;min-height: 10vh;" placeholder="Reason for cancellation (optional)"></textarea>',
      showCancelButton: true,
      confirmButtonText: "Cancel Project",
      cancelButtonText: "Go Back"
    }).then((result) => {
      if (!result.value) return;
      const cancellationReason = document.getElementById("cancellationReason")?.value || "";
      const recurringScope = document.querySelector('input[name="cancelScope"]:checked')?.value === "future" ? "future" : "this";
      confirmDiscardIfDirty().then((okToDiscard) => {
        if (!okToDiscard) return;
        const btn = document.querySelector("#cancelProjectButton");
        const cancelData = {
          projectID: btn?.dataset.projectId,
          projectType: btn?.dataset.projectType,
          cancellationReason,
          recurringScope: isRecurring ? recurringScope : "this"
        };
        const releaseVersionCheck = holdVersionCheck();
        popupWait("Cancelling project");
        fetch("/b/agreements?action=cancelProject", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(cancelData)
        }).then((resp) => {
          return resp.json().then((out) => {
            closeWait();
            if (!out || out.success === false) {
              releaseVersionCheck();
              Swal.fire("Error", out?.error || "Failed to cancel project", "error");
              return;
            }
            Swal.fire("Cancelled!", out && out.seriesEnded ? "This project has been cancelled and no further recurring projects will be created." : "Project has been cancelled", "success").then(() => reloadRecordPage());
          });
        }).catch((err) => {
          closeWait();
          releaseVersionCheck();
          console.error("Cancel project error:", err);
          Swal.fire("Error", "Failed to cancel project", "error");
        });
      });
    });
  });
}
