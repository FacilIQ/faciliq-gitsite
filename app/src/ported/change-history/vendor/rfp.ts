// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/change-history-rfps-contracts/static/script.ts
// ("Edit work details" on a contractor's job). Port edits, all marked "SPA port":
// - The window "load" body is initChangeHistory(opts); elements are looked up inside opts.root.
// - Swal is opts.Swal (bundled SweetAlert2, wrapped by ../ChangeHistoryButton).
// - After a successful save the overlay comes down and opts.reload() runs (classic re-read the page).
// - Dropped: recordReturnTarget / canonicalRecordUrl / reloadRecordPage / stampCanonicalUrl (classic
//   edit-page-only hacks).
// - The dialog form HTML goes through cleanHtml.
// - Document listeners are removed by the returned cleanup function.
// The POST to /b/changehistory and its body are unchanged.
import { cleanHtml } from "../../../lib/safeHtml";
import { workDateSaveMillis } from "./workDateDay";

// Helper functions
function formatCurrency(value: number | null): string {
  if (value === null || value === undefined) return '$0.00';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

function parseCurrency(str: string): number {
  // Remove $ signs, commas, and whitespace
  const cleaned = str.replace(/[$,\s]/g, '');
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

function formatDate(timestamp: number | null): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateDisplay(timestamp: number | null): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const year = date.getUTCFullYear();
  return `${month}/${day}/${year}`;
}

function roundToTwo(num: number): number {
  return Math.round(num * 100) / 100;
}

function calculateCost(units: number, perUnit: number): number {
  return roundToTwo(units * perUnit);
}

function calculatePerUnit(cost: number, units: number): number {
  if (units === 0) return 0;
  return roundToTwo(cost / units);
}

// Build dynamic form HTML
function buildFormHTML(changeType: string, dataset: DOMStringMap): string {
  const costFields = JSON.parse(dataset['costFields'] || '{}');

  if (changeType === 'scheduleDate') {
    const currentDate = dataset['workDate'] ? formatDate(parseInt(dataset['workDate'])) : '';
    const currentDateDisplay = dataset['workDate'] ? formatDateDisplay(parseInt(dataset['workDate'])) : '';
    return `
      <div style="text-align: left; margin: 20px 0;">
        <div style="margin-bottom: 15px;">
          <strong>Current Value:</strong> ${currentDateDisplay || 'Not set'}
        </div>
        <div>
          <label for="swal-input-workDate" style="display: block; margin-bottom: 5px;"><strong>New Schedule Date:</strong></label>
          <input id="swal-input-workDate" class="swal2-input" type="date" value="${currentDate}" style="width: 100%; box-sizing: border-box;">
        </div>
      </div>
    `;
  } else if (changeType === 'bidAmount') {

    // Bid amount - only amount field
    const currentAmount = formatCurrency(costFields.amount?.value || 0);
    return `
        <div style="text-align: left; margin: 20px 0;">
          <div style="margin-bottom: 15px;">
            <strong>Current Value:</strong> ${currentAmount}
          </div>
          <div>
            <label for="swal-input-amount" style="display: block; margin-bottom: 5px;"><strong>New Bid Amount:</strong></label>
            <input id="swal-input-amount" class="swal2-input" type="text" value="${costFields.amount?.value || ''}" placeholder="$0.00" style="width: 100%; box-sizing: border-box;">
          </div>
        </div>
      `;
  }

  return '';
}

// Validation function
function validateForm(changeType: string, dataset: DOMStringMap): { valid: boolean; data?: any; error?: string } {
  const costFields = JSON.parse(dataset['costFields'] || '{}');

  if (changeType === 'scheduleDate') {
    const dateInput = document.getElementById('swal-input-workDate') as HTMLInputElement;
    if (!dateInput?.value) {
      return { valid: false, error: 'Please select a schedule date' };
    }
    const oldValue = dataset['workDate'] ? parseInt(dataset['workDate']) : null;
    const [year, month, day] = dateInput.value.split('-').map(Number);
    const newValue = workDateSaveMillis({ year, month, day });
    return {
      valid: true,
      data: {
        scheduleDate: {
          id: 'scheduleDate',
          type: 'DateField',
          displayName: 'Schedule Date',
          oldValue: oldValue,
          newValue: newValue
        }
      }
    };
  } else if (changeType === 'bidAmount') {
    const amountInput = document.getElementById('swal-input-amount') as HTMLInputElement;
    const amount = parseCurrency(amountInput?.value || '0');

    if (amount < 0) {
      return { valid: false, error: 'Amount cannot be negative' };
    }

    return {
      valid: true,
      data: {
        [costFields.amount.id]: {
          id: costFields.amount.id,
          type: costFields.amount.type,
          displayName: costFields.amount.label,
          oldValue: costFields.amount.value,
          newValue: amount
        }
      }
    };
  }
  return { valid: false, error: 'Invalid change type' };
}

type RelateVersionCheck = {
  data?: Record<string, { done?: boolean }>;
  showMssg?: (formName: string) => void;
  doCheck?: () => void;
};

/** Relate polls `/checkuid` for the open form every 15s. A poll that lands after
 *  `/b/changehistory` commits and before the re-read arrives reports this user's
 *  own write as a conflict. Pause it, and mute its popup, for the whole save. (No bsCheck in the SPA: a no-op there.) */
function holdVersionCheck(): () => void {
  const check = (window as unknown as { bsCheck?: RelateVersionCheck }).bsCheck;
  if (!check) return () => undefined;
  const forms = Object.values(check.data || {});
  const wasDone = forms.map((form) => form.done);
  forms.forEach((form) => {
    form.done = true;
  });
  const showMssg = check.showMssg;
  check.showMssg = () => undefined;
  return () => {
    forms.forEach((form, i) => {
      form.done = wasDone[i];
    });
    check.showMssg = showMssg;
    check.doCheck?.();
  };
}

/** Save mounts while the dialog backdrop is still up. Both are 40% black, so they
 *  stack darker until the dialog finishes closing. Clear that layer first. */
function dropDialogScrim(): void {
  const container = document.querySelector('.swal2-container');
  if (!(container instanceof HTMLElement)) return;
  container.style.setProperty('background-color', 'transparent', 'important');
  container.style.setProperty('transition', 'none', 'important');
  const popup = container.querySelector('.swal2-popup');
  if (popup instanceof HTMLElement) {
    popup.style.setProperty('visibility', 'hidden', 'important');
  }
}

/** Not a SweetAlert: Relate's conflict popup is one, and would replace it. Stays up
 *  through the save and the re-read. Returns a function that takes it down. */
// ---- Optional "reason for change" (change orders v2) -------------------------------------------
// Appended to every change-history dialog and sent as `reason` on the /b/changehistory payload; the
// endpoint stores it on the Change history row when the org has the field. It is read inside
// preConfirm because the popup, and the textarea with it, is gone by the time the fetch runs.
const CHANGE_REASON_INPUT_ID = 'swal-input-change-reason';
let capturedReason = '';

function reasonFieldHTML(): string {
  return `
      <div style="text-align: left; margin: 12px 0 0;">
        <label for="${CHANGE_REASON_INPUT_ID}" style="display: block; margin-bottom: 5px;"><strong>Reason for change</strong> <span style="font-weight: normal; color: #666;">(optional)</span></label>
        <textarea id="${CHANGE_REASON_INPUT_ID}" class="swal2-textarea" rows="2" style="width: 100%; box-sizing: border-box; margin: 0;" placeholder="Why is this changing?"></textarea>
      </div>
    `;
}

function readReasonField(): string {
  const el = document.getElementById(CHANGE_REASON_INPUT_ID) as HTMLTextAreaElement | null;
  return el ? el.value.trim() : '';
}

function showChangeHistorySaving(): () => void {
  dropDialogScrim();
  const overlay = document.createElement('div');
  overlay.className = 'ch-saving';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.innerHTML =
    '<div class="ch-saving__card">' +
    '<span class="ch-saving__spinner" aria-hidden="true"></span>' +
    '<div>' +
    '<div class="ch-saving__title">Saving your changes</div>' +
    '<div class="ch-saving__hint">The page will refresh when it\u2019s done.</div>' +
    '</div>' +
    '</div>';
  document.body.appendChild(overlay);
  const releaseVersionCheck = holdVersionCheck();
  const releaseScroll = lockPageScroll();
  return () => {
    overlay.remove();
    releaseScroll();
    releaseVersionCheck();
  };
}

function lockPageScroll(): () => void {
  const html = document.documentElement;
  const body = document.body;
  const previousHtml = html.style.overflow;
  const previousBody = body.style.overflow;
  html.style.overflow = 'hidden';
  body.style.overflow = 'hidden';
  const block = (event: Event) => {
    event.preventDefault();
  };
  const blockKeys = (event: KeyboardEvent) => {
    if ([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
    }
  };
  window.addEventListener('wheel', block, { passive: false });
  window.addEventListener('touchmove', block, { passive: false });
  window.addEventListener('keydown', blockKeys);
  return () => {
    html.style.overflow = previousHtml;
    body.style.overflow = previousBody;
    window.removeEventListener('wheel', block);
    window.removeEventListener('touchmove', block);
    window.removeEventListener('keydown', blockKeys);
  };
}

// SPA port: capture listeners returned for cleanup.
function keepDialogSizeOnClose(): () => void {
  const pin = (popup: HTMLElement) => {
    const rect = popup.getBoundingClientRect();
    popup.style.setProperty('width', `${rect.width}px`, 'important');
    popup.style.setProperty('min-width', `${rect.width}px`, 'important');
    popup.style.setProperty('max-width', `${rect.width}px`, 'important');
    popup.style.setProperty('height', `${rect.height}px`, 'important');
    popup.style.setProperty('transform', 'none', 'important');
  };
  const onPointerDown = (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const popup = document.querySelector('.swal2-popup.swal2-show');
    if (!(popup instanceof HTMLElement)) return;
    const dismiss = target.closest('.swal2-cancel, .swal2-close');
    const backdrop = target.classList.contains('swal2-container');
    if (!dismiss && !backdrop) return;
    pin(popup);
  };
  const onKeyDown = (event) => {
    if (event.key !== 'Escape') return;
    const popup = document.querySelector('.swal2-popup.swal2-show');
    if (popup instanceof HTMLElement) pin(popup);
  };
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  return () => {
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
  };
}

let Swal: any = null;
let activeStopSaving: (() => void) | null = null;

// Main event listener
// SPA port: the classic window "load" body. Returns a cleanup function.
export function initChangeHistory(opts: { root: HTMLElement; Swal: any; reload: () => void }): () => void {
  Swal = opts.Swal;
  const root = opts.root;
  const releaseDialogSize = keepDialogSizeOnClose();

  const onChangeData = (e) => {
    const button = (e.currentTarget || e.target) as HTMLElement;
    const dataset = button.dataset;

    // One dialog for both steps. Closing it to open the form drops the scrim for a frame.
    let changeType = '';
    Swal.fire({
      title: 'What would you like to change?',
      input: 'radio',
      // Bid amount is not offered: bids change only through the edit pencil on the contractor
      // project, which is status-gated, notifies the supervisor and writes this same history.
      inputOptions: {
        scheduleDate: 'Schedule Date'
      },
      showCancelButton: true,
      confirmButtonText: 'Next',
      cancelButtonText: 'Cancel',
      preConfirm: () => {
        if (!changeType) {
          const selected = (Swal.getInput() as { value?: string } | null)?.value || '';
          if (!selected) {
            Swal.showValidationMessage('Please select an option');
            return false;
          }
          changeType = selected;
          const labels: Record<string, string> = {
            scheduleDate: 'Schedule Date',
            bidAmount: 'Bid Amount'
          };
          Swal.resetValidationMessage();
          Swal.update({
            title: `Change ${labels[changeType] || 'Bid Amount'}`,
            // SPA port: cleaned.
            html: cleanHtml(buildFormHTML(changeType, dataset) + reasonFieldHTML()),
            confirmButtonText: 'Save Changes'
          });
          const popup = Swal.getPopup() as HTMLElement | null;
          const radio = popup?.querySelector('.swal2-radio') as HTMLElement | null;
          if (radio) radio.style.display = 'none';
          if (popup) popup.style.width = '600px';
          return false;
        }
        const validation = validateForm(changeType, dataset);
        if (!validation.valid) {
          Swal.showValidationMessage(validation.error || 'Validation failed');
          return false;
        }
        capturedReason = readReasonField();
        return validation.data;
      }
    }).then((result) => {
      if (result.value) {
        const payload = {
          projectId: dataset['projectId'],
          changeType: changeType,
          fields: result.value,
          reason: capturedReason
        };

        const stopSavingOnce = showChangeHistorySaving();
        let stopped = false;
        const stopSaving = () => {
          if (stopped) return;
          stopped = true;
          if (activeStopSaving === stopSaving) activeStopSaving = null;
          stopSavingOnce();
        };
        activeStopSaving = stopSaving;
        fetch('/b/changehistory', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        })
          .then(response => response.json())
          .then(data => {
            if (data.success) {
              // SPA port: nothing unloads, so the overlay comes down before the re-read.
              stopSaving();
              opts.reload();
            } else {
              stopSaving();
              Swal.fire({
                icon: 'error',
                title: 'Error',
                text: data.message || 'Failed to save changes. Please try again.',
                confirmButtonText: 'OK'
              });
            }
          })
          .catch(error => {
            stopSaving();
            Swal.fire({
              icon: 'error',
              title: 'Error',
              text: 'An error occurred while saving. Please try again.',
              confirmButtonText: 'OK'
            });
            console.error('Error:', error);
          });
      }
    });
  };

  const onViewHistory = () => {
    const tableEl = root.querySelector("#changeHistoryTableContent");
    const tableHtml = tableEl?.innerHTML ?? "";
    if (!tableHtml) return;
    Swal.fire({
      title: "Change History",
      html: tableHtml,
      width: "800px",
      showCloseButton: true,
      showConfirmButton: true,
      confirmButtonText: "Close"
    });
  };

  const changeBtn = root.querySelector("#changeDataButton");
  const viewBtn = root.querySelector("#viewChangeHistoryButton");
  changeBtn?.addEventListener("click", onChangeData);
  viewBtn?.addEventListener("click", onViewHistory);

  return () => {
    changeBtn?.removeEventListener("click", onChangeData);
    viewBtn?.removeEventListener("click", onViewHistory);
    releaseDialogSize();
    activeStopSaving?.();
  };
}
