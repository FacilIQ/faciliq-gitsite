// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/completionPanel.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
import { cleanHtml } from "../../../lib/safeHtml";
function panelFor(strip) {
  const id = strip.getAttribute("data-rfp-id") || "";
  return strip.parentElement?.querySelector(`tr.cvPanelRow[data-rfp-id="${CSS.escape(id)}"]`) || null;
}
function setOpen(strip, open) {
  const panel = panelFor(strip);
  if (!panel) return;
  panel.hidden = !open;
  strip.querySelector(".cvStripToggle")?.setAttribute("aria-expanded", open ? "true" : "false");
}
function clearPendingBadgeCache() {
  try {
    const cache = JSON.parse(sessionStorage.getItem("bs_notif_cache") || "{}");
    if (cache.pendingApprovals) delete cache.pendingApprovals.completionVerification;
    sessionStorage.setItem("bs_notif_cache", JSON.stringify(cache));
  } catch (e) {
  }
}
function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function initCompletionPanels(opts) {
  const strips = Array.from(document.querySelectorAll("tr.cvStrip"));
  if (!strips.length) return;
  strips.forEach((strip) => {
    const toggle = strip.querySelector(".cvStripToggle");
    toggle?.addEventListener("click", () => setOpen(strip, toggle.getAttribute("aria-expanded") !== "true"));
  });
  document.querySelectorAll("tr.cvPanelRow").forEach((panel) => {
    panel.addEventListener("click", (e) => {
      const decisionBtn = e.target.closest(".cvApprove, .cvReject");
      if (!decisionBtn) return;
      const tr = decisionBtn.closest("tr.cvRow-active");
      if (!tr) return;
      openDecisionDialog(panel, tr, decisionBtn.getAttribute("data-decision") === "true", opts);
    });
  });
}
function openDecisionDialog(panel, tr, approved, opts) {
  const sigId = tr.getAttribute("data-sig-id") || "";
  const rfpId = panel.getAttribute("data-rfp-id") || "";
  const contract = panel.getAttribute("data-contract-label") || "this contract";
  const verb = approved ? "approve" : "reject";
  Swal.fire({
    title: approved ? "Approve completion" : "Reject completion",
    html: `<div class="cvDialog"><p class="cvDialogSub">${approved ? `Approving ${esc(contract)} passes it to the next verifier, or completes it at the last step.` : `Rejecting sends your note to the contractor so they can address it and resubmit.`}</p><label class="cvDialogLabel" for="cvDialogNote">Note <span>${approved ? "(optional)" : "(required; sent to the contractor)"}</span></label><textarea id="cvDialogNote" class="cvDialogNote" rows="3"></textarea><label class="cvDialogSign"><input type="checkbox" id="cvDialogSign"> Sign</label></div>`,
    showCancelButton: true,
    confirmButtonText: `Sign and ${verb}`,
    cancelButtonText: "Cancel",
    confirmButtonColor: approved ? "#16A34A" : "#DC2626",
    cancelButtonColor: "#5B6B7C",
    customClass: { popup: `cvSwal ${approved ? "cvSwal-approve" : "cvSwal-reject"}` },
    focusConfirm: false,
    onOpen: () => {
      const confirm = Swal.getConfirmButton?.();
      const note = document.getElementById("cvDialogNote");
      const sign = document.getElementById("cvDialogSign");
      const sync = () => {
        if (confirm) confirm.disabled = !sign?.checked || !approved && !(note?.value || "").trim();
      };
      note?.addEventListener("input", sync);
      note?.addEventListener("keydown", (ev) => ev.stopPropagation());
      sign?.addEventListener("change", sync);
      sync();
      note?.focus();
    },
    preConfirm: () => {
      const note = document.getElementById("cvDialogNote")?.value.trim() || "";
      const signed = !!document.getElementById("cvDialogSign")?.checked;
      if (!signed) {
        Swal.showValidationMessage?.("Sign to record your decision.");
        return false;
      }
      if (!approved && !note) {
        Swal.showValidationMessage?.("Add a note so the contractor knows what to address.");
        return false;
      }
      return note;
    }
  }).then((result) => {
    if (result.value === void 0 || result.value === false || result.dismiss) return;
    submitDecision(sigId, rfpId, approved, String(result.value), opts);
  });
}
function submitDecision(sigId, rfpId, approved, notes, opts) {
  Swal.fire({ html: `<div style="text-align:center;padding:20px;"><p>${approved ? "Approving" : "Rejecting"}...</p></div>`, showConfirmButton: false, allowOutsideClick: false });
  fetch("/b/agreements?action=completionDecision", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sigId, rfpId, approved, notes })
  }).then((r) => r.json()).then((data) => {
    Swal.close();
    if (data && data.success) {
      clearPendingBadgeCache();
      Swal.fire({
        title: approved ? "Approved" : "Rejected",
        text: approved ? "Your sign-off has been recorded." : "The contractor has been notified.",
        type: "success",
        customClass: { popup: "cvSwal" }
      });
      opts.afterDecision();
    } else {
      Swal.fire("Error", data && data.error || "Could not record your decision. Please try again.", "error");
    }
  }).catch(() => {
    Swal.close();
    Swal.fire("Error", "Could not record your decision. Please try again.", "error");
  });
}
function initViewContractPopups() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".viewContractBtn[data-agreement-id]");
    if (!btn) return;
    e.preventDefault();
    const agreementId = btn.getAttribute("data-agreement-id") || "";
    const name = btn.getAttribute("data-agreement-name") || "Contract";
    fetch(`/b/agreements?action=getAgreement&agreementId=${encodeURIComponent(agreementId)}`).then((r) => r.json()).then((data) => {
      if (!data || !data.mergedContent) throw new Error("no content");
      Swal.fire({
        // GitSite: the name is text and the contract body is cleaned before the dialog sets it as HTML.
        title: esc(name),
        html: cleanHtml(`<div class="cvContractView">${data.mergedContent}</div>`),
        width: "800px",
        showCloseButton: true,
        showConfirmButton: false,
        onOpen: () => {
          document.querySelectorAll(".cvContractView input, .cvContractView textarea, .cvContractView select, .cvContractView button").forEach((el) => {
            el.disabled = true;
          });
        }
      });
    }).catch(() => {
      Swal.fire("Error", "Failed to load the contract", "error");
    });
  });
}
export {
  initCompletionPanels,
  initViewContractPopups
};
