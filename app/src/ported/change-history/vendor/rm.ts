// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/change-history-rm/static/script.ts
// ("Edit work details" on a record). Port edits, all marked "SPA port":
// - The window "load" body is initChangeHistory(opts); elements are looked up inside opts.root.
// - Swal is opts.Swal (bundled SweetAlert2, wrapped by ../ChangeHistoryButton).
// - After a successful save the overlay comes down and opts.reload() runs (classic re-read the page).
// - Dropped: recordReturnTarget / canonicalRecordUrl / reloadRecordPage / stampCanonicalUrl and the
//   "Reason for cancellation/rejection" row positioning (classic edit-page-only hacks).
// - The status select's inline onchange is a listener (the SPA CSP blocks inline handlers).
// - The dialog form HTML goes through cleanHtml (record text is interpolated into it).
// - Document/window listeners are removed by the returned cleanup function.
// The POST to /b/changehistory and its body are unchanged.
import { cleanHtml } from "../../../lib/safeHtml";
import { workDateSaveMillis } from "./workDateDay";

// SPA port: state set by initChangeHistory.
const __spa = { root: null as HTMLElement | null, Swal: null as any, reload: () => {}, hostQuirk: false };
let Swal: any = null;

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

  if (changeType === 'date') {
    const currentDate = dataset['workDate'] ? formatDate(parseInt(dataset['workDate'])) : '';
    const currentDateDisplay = dataset['workDate'] ? formatDateDisplay(parseInt(dataset['workDate'])) : '';
    return `
      <div style="text-align: left; margin: 20px 0;">
        <div style="margin-bottom: 15px;">
          <strong>Current Value:</strong> ${currentDateDisplay || 'Not set'}
        </div>
        <div>
          <label for="swal-input-workDate" style="display: block; margin-bottom: 5px;"><strong>New Work Date:</strong></label>
          <input id="swal-input-workDate" class="swal2-input" type="date" value="${currentDate}" style="width: 100%; box-sizing: border-box;">
        </div>
      </div>
    `;
  } else if (changeType === 'description') {
    const currentDesc = dataset['description'] || '';
    return `
      <div style="text-align: left; margin: 20px 0;">
        <div style="margin-bottom: 15px;">
          <strong>Current Value:</strong>
          <div style="white-space: pre-wrap; padding: 10px; background: #f5f5f5; border-radius: 4px; margin-top: 5px;">
            ${currentDesc || 'Not set'}
          </div>
        </div>
        <div>
          <label for="swal-input-description" style="display: block; margin-bottom: 5px;"><strong>New Description:</strong></label>
          <textarea id="swal-input-description" class="swal2-textarea" rows="5" style="width: 100%; box-sizing: border-box;">${currentDesc}</textarea>
        </div>
      </div>
    `;
  } else if (changeType === 'ticketNumber') {
    const currentTicket = dataset['ticketNumber'] || '';
    return `
      <div style="text-align: left; margin: 20px 0;">
        <div style="margin-bottom: 15px;">
          <strong>Current Value:</strong> ${currentTicket || 'Not set'}
        </div>
        <div>
          <label for="swal-input-ticketNumber" style="display: block; margin-bottom: 5px;"><strong>New Ticket Number:</strong></label>
          <input id="swal-input-ticketNumber" class="swal2-input" type="text" value="${currentTicket}" style="width: 100%; box-sizing: border-box;">
        </div>
      </div>
    `;
  } else if (changeType === 'budget') {
    const currentBudgetRaw = dataset['budget'];
    const currentBudget = currentBudgetRaw ? formatCurrency(parseFloat(currentBudgetRaw)) : 'Not set';
    return `
      <div style="text-align: left; margin: 20px 0;">
        <div style="margin-bottom: 15px;">
          <strong>Current Value:</strong> ${currentBudget}
        </div>
        <div>
          <label for="swal-input-budget" style="display: block; margin-bottom: 5px;"><strong>New Budget:</strong></label>
          <input id="swal-input-budget" class="swal2-input" type="text" value="${currentBudgetRaw || ''}" placeholder="$0.00" style="width: 100%; box-sizing: border-box;">
        </div>
      </div>
    `;
  } else if (changeType === 'status') {
    const statusData = JSON.parse(dataset['status'] || '{}');
    const currentStatus = statusData.displayName || 'Not set';
    const options = statusData.options || [];
    const initialRequiresReason = ['Cancelled', 'Rejected'].includes(String(statusData.value));
    return `
      <div style="text-align: left; margin: 20px 0;">
        <div style="margin-bottom: 15px;">
          <strong>Current Value:</strong> ${currentStatus}
        </div>
        <div>
          <label for="swal-input-status" style="display: block; margin-bottom: 5px;"><strong>New Status:</strong></label>
          <select id="swal-input-status" class="swal2-input" style="width: 100%; box-sizing: border-box; margin: 0; padding: 10px;">
            <option value="">Select...</option>
            ${options.map((opt: { displayName: string }) =>
              `<option value="${String(opt.displayName)}" ${String(opt.displayName) === String(statusData.value) ? 'selected' : ''}>${opt.displayName}</option>`
            ).join('')}
          </select>
        </div>
        <div id="swal-reason-section" style="margin-top: 15px; display: ${initialRequiresReason ? 'block' : 'none'};">
          <label for="swal-input-reason" style="display: block; margin-bottom: 5px;"><strong>Reason:</strong></label>
          <textarea id="swal-input-reason" class="swal2-textarea" rows="4" style="width: 100%; box-sizing: border-box;" placeholder="Enter reason..."></textarea>
        </div>
      </div>
    `;
  } else if (changeType === 'costEstimate') {
    const isLenderReq = costFields.amount !== undefined;

    if (isLenderReq) {
      // Lender requirement - only amount field
      const currentAmount = formatCurrency(costFields.amount?.value || 0);
      return `
        <div style="text-align: left; margin: 20px 0;">
          <div style="margin-bottom: 15px;">
            <strong>Current Value:</strong> ${currentAmount}
          </div>
          <div>
            <label for="swal-input-amount" style="display: block; margin-bottom: 5px;"><strong>New Overall Cost:</strong></label>
            <input id="swal-input-amount" class="swal2-input" type="text" value="${costFields.amount?.value || ''}" placeholder="$0.00" style="width: 100%; box-sizing: border-box;">
          </div>
        </div>
      `;
    } else {
      // Standard cost estimate with units, measurement, per unit cost
      const currentUnits = costFields.units?.value || 0;
      const currentMeasurement = costFields.measurement?.displayName || 'Not selected';
      const currentPerUnit = formatCurrency(costFields.perUnitCost?.value || 0);
      const currentCost = formatCurrency(costFields.costEstimate?.value || 0);
      const measurementOptions = costFields.measurement?.options || [];

      return `
        <div style="text-align: left; margin: 20px 0;">
          <div style="margin-bottom: 20px; padding: 15px; background: #f5f5f5; border-radius: 4px;">
            <strong>Current Values:</strong>
            <div style="margin-top: 10px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
              <div><strong>Units:</strong> ${currentUnits}</div>
              <div><strong>Measurement:</strong> ${currentMeasurement}</div>
              <div><strong>Per Unit Cost:</strong> ${currentPerUnit}</div>
              <div><strong>Overall Cost:</strong> ${currentCost}</div>
            </div>
          </div>

          <div style="display: grid; gap: 15px;">
            <div>
              <label for="swal-input-units" style="display: block; margin-bottom: 5px;"><strong>Units:</strong></label>
              <input id="swal-input-units" class="swal2-input cost-input" type="number" step="0.01" value="${currentUnits}" style="width: 100%; box-sizing: border-box; margin: 0;">
            </div>

            <div>
              <label for="swal-input-measurement" style="display: block; margin-bottom: 5px;"><strong>Measurement:</strong></label>
              <select id="swal-input-measurement" class="swal2-input" style="width: 100%; box-sizing: border-box; margin: 0; padding: 10px;">
                <option value="">Select...</option>
                ${measurementOptions.map(opt =>
                  `<option value="${String(opt.displayName)}" ${String(opt.displayName) === String(costFields.measurement?.value) ? 'selected' : ''}>${opt.displayName}</option>`
                ).join('')}
              </select>
            </div>

            <div>
              <label for="swal-input-perUnitCost" style="display: block; margin-bottom: 5px;"><strong>Per Unit Cost:</strong></label>
              <input id="swal-input-perUnitCost" class="swal2-input cost-input" type="text" value="${costFields.perUnitCost?.value || ''}" placeholder="$0.00" style="width: 100%; box-sizing: border-box; margin: 0;">
            </div>

            <div>
              <label for="swal-input-costEstimate" style="display: block; margin-bottom: 5px;"><strong>Overall Cost:</strong></label>
              <input id="swal-input-costEstimate" class="swal2-input cost-input" type="text" value="${costFields.costEstimate?.value || ''}" placeholder="$0.00" style="width: 100%; box-sizing: border-box; margin: 0;">
            </div>
          </div>
        </div>
      `;
    }
  }

  return '';
}

// Attach calculation listeners
function attachCostCalculationListeners() {
  const unitsInput = document.getElementById('swal-input-units') as HTMLInputElement;
  const perUnitInput = document.getElementById('swal-input-perUnitCost') as HTMLInputElement;
  const costInput = document.getElementById('swal-input-costEstimate') as HTMLInputElement;

  if (!unitsInput || !perUnitInput || !costInput) return;

  let lastEditedField = '';

  const updateCost = () => {
    if (lastEditedField === 'cost') return;

    const units = parseFloat(unitsInput.value) || 0;
    const perUnit = parseCurrency(perUnitInput.value.toString());
    const calculatedCost = calculateCost(units, perUnit);
    costInput.value = calculatedCost.toString();
  };

  const updatePerUnit = () => {
    if (lastEditedField === 'perUnit') return;

    const units = parseFloat(unitsInput.value) || 0;
    const cost = parseCurrency(costInput.value.toString());
    const calculatedPerUnit = calculatePerUnit(cost, units);
    perUnitInput.value = calculatedPerUnit.toString();
  };

  unitsInput.addEventListener('input', () => {
    lastEditedField = 'units';
    updateCost();
  });

  perUnitInput.addEventListener('input', () => {
    lastEditedField = 'perUnit';
    updateCost();
  });

  costInput.addEventListener('input', () => {
    lastEditedField = 'cost';
    updatePerUnit();
  });
}

// Validation function
function validateForm(changeType: string, dataset: DOMStringMap): { valid: boolean; data?: any; error?: string } {
  const costFields = JSON.parse(dataset['costFields'] || '{}');

  if (changeType === 'date') {
    const dateInput = document.getElementById('swal-input-workDate') as HTMLInputElement;
    if (!dateInput?.value) {
      return { valid: false, error: 'Please select a work date' };
    }
    const oldValue = dataset['workDate'] ? parseInt(dataset['workDate']) : null;
    const [year, month, day] = dateInput.value.split('-').map(Number);
    const newValue = workDateSaveMillis({ year, month, day });
    return {
      valid: true,
      data: {
        workDate: {
          id: 'date',
          type: 'DateField',
          displayName: 'Date',
          oldValue: oldValue,
          newValue: newValue
        }
      }
    };
  } else if (changeType === 'description') {
    const descInput = document.getElementById('swal-input-description') as HTMLTextAreaElement;
    if (!descInput?.value?.trim()) {
      return { valid: false, error: 'Please enter a description' };
    }
    const oldValue = dataset['description'] || '';
    const newValue = descInput.value.trim();
    return {
      valid: true,
      data: {
        descriptionOfWork: {
          id: 'detailedDescription',
          type: 'MemoField',
          displayName: 'Description',
          oldValue: oldValue,
          newValue: newValue
        }
      }
    };
  } else if (changeType === 'ticketNumber') {
    const ticketInput = document.getElementById('swal-input-ticketNumber') as HTMLInputElement;
    if (!ticketInput?.value?.trim()) {
      return { valid: false, error: 'Please enter a ticket number' };
    }
    const oldValue = dataset['ticketNumber'] || '';
    const newValue = ticketInput.value.trim();
    return {
      valid: true,
      data: {
        ticketNumber: {
          id: 'ticketNumber',
          type: 'TextField',
          displayName: 'Ticket Number',
          oldValue: oldValue,
          newValue: newValue
        }
      }
    };
  } else if (changeType === 'budget') {
    const budgetInput = document.getElementById('swal-input-budget') as HTMLInputElement;
    const newValue = parseCurrency(budgetInput?.value || '0');
    if (newValue < 0) {
      return { valid: false, error: 'Budget cannot be negative' };
    }
    const oldValue = dataset['budget'] ? parseFloat(dataset['budget']) : 0;
    return {
      valid: true,
      data: {
        budget: {
          id: 'budget',
          type: 'NumberField',
          displayName: 'Budget',
          oldValue: oldValue,
          newValue: newValue
        }
      }
    };
  } else if (changeType === 'status') {
    const statusData = JSON.parse(dataset['status'] || '{}');
    const statusInput = document.getElementById('swal-input-status') as HTMLSelectElement;
    if (!statusInput?.value) {
      return { valid: false, error: 'Please select a status' };
    }
    const selectedStatus = statusInput.value;
    const requiresReason = ['Cancelled', 'Rejected'].includes(selectedStatus);
    if (requiresReason) {
      const reasonInput = document.getElementById('swal-input-reason') as HTMLTextAreaElement;
      if (!reasonInput?.value?.trim()) {
        return { valid: false, error: 'Please enter a reason for this status change' };
      }
      return {
        valid: true,
        data: {
          [statusData.id]: {
            id: statusData.id,
            type: 'SingleSelectField',
            displayName: 'Status',
            oldValue: statusData.value,
            newValue: selectedStatus
          },
          reason: {
            id: 'reason',
            type: 'ReasonField',
            displayName: 'Reason',
            oldValue: '',
            newValue: reasonInput.value.trim()
          }
        }
      };
    }
    return {
      valid: true,
      data: {
        [statusData.id]: {
          id: statusData.id,
          type: 'SingleSelectField',
          displayName: 'Status',
          oldValue: statusData.value,
          newValue: selectedStatus
        }
      }
    };
  } else if (changeType === 'costEstimate') {
    const isLenderReq = costFields.amount !== undefined;

    if (isLenderReq) {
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
    } else {
      const unitsInput = document.getElementById('swal-input-units') as HTMLInputElement;
      const measurementInput = document.getElementById('swal-input-measurement') as HTMLSelectElement;
      const perUnitInput = document.getElementById('swal-input-perUnitCost') as HTMLInputElement;
      const costInput = document.getElementById('swal-input-costEstimate') as HTMLInputElement;

      const units = parseFloat(unitsInput?.value || '0');
      const measurement = measurementInput?.value || '';
      const perUnit = parseCurrency(perUnitInput?.value || '0');
      const cost = parseCurrency(costInput?.value || '0');

      if (units < 0 || perUnit < 0 || cost < 0) {
        return { valid: false, error: 'Values cannot be negative' };
      }

      return {
        valid: true,
        data: {
          [costFields.units.id]: {
            id: costFields.units.id,
            type: costFields.units.type,
            displayName: costFields.units.label,
            oldValue: costFields.units.value,
            newValue: units
          },
          [costFields.measurement.id]: {
            id: costFields.measurement.id,
            type: costFields.measurement.type,
            displayName: costFields.measurement.label,
            oldValue: costFields.measurement.value,
            newValue: measurement
          },
          [costFields.perUnitCost.id]: {
            id: costFields.perUnitCost.id,
            type: costFields.perUnitCost.type,
            displayName: costFields.perUnitCost.label,
            oldValue: costFields.perUnitCost.value,
            newValue: perUnit
          },
          [costFields.costEstimate.id]: {
            id: costFields.costEstimate.id,
            type: costFields.costEstimate.type,
            displayName: costFields.costEstimate.label,
            oldValue: costFields.costEstimate.value,
            newValue: cost
          }
        }
      };
    }
  }

  return { valid: false, error: 'Invalid change type' };
}

// SPA port: canonicalRecordUrl / reloadRecordPage dropped (classic page re-read).

type RelateVersionCheck = {
  data?: Record<string, { done?: boolean }>;
  showMssg?: (formName: string) => void;
  doCheck?: () => void;
};

/** Relate polls `/checkuid` for the open form every 15s. A poll that lands after
 *  `/b/changehistory` commits reports this user's own write as a conflict. Pause it, and mute its
 *  popup, for the whole save. (No bsCheck in the SPA: a no-op there.) */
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

/** SPA port: the page reads the record again instead of reloading. */
function reloadAfterChangeHistorySave(): boolean {
  __spa.reload();
  return true;
}

/** Cancel removes the open-dialog width before the fade, so the box snaps narrow.
 *  Pin the rendered size on the way down. */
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
  // SPA port: capture listeners returned for cleanup.
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  return () => {
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
  };
}

// Main event listener
// SPA port: the classic window "load" body. Returns a cleanup function.
let activeStopSaving: (() => void) | null = null;
export function initChangeHistory(opts: { root: HTMLElement; Swal: any; reload: () => void; hostQuirk?: boolean }): () => void {
  __spa.root = opts.root;
  __spa.Swal = opts.Swal;
  __spa.reload = opts.reload;
  __spa.hostQuirk = !!opts.hostQuirk;
  Swal = opts.Swal;
  const root = opts.root;
  const releaseDialogSize = keepDialogSizeOnClose();

  const onChangeData = (e) => {
    // SPA port: currentTarget (the button), as e.target in classic was always the button itself.
    const button = (e.currentTarget || e.target) as HTMLElement;
    const dataset = button.dataset;

    // One dialog for both steps. Closing it to open the form drops the scrim for a frame.
    let changeType = '';
    Swal.fire({
      title: 'What would you like to change?',
      input: 'radio',
      inputOptions: {
        date: 'Date',
        description: 'Description',
        ticketNumber: 'Ticket Number',
        status: 'Status',
        costEstimate: 'Cost Estimate',
        budget: 'Budget'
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
            date: 'Date',
            description: 'Description',
            ticketNumber: 'Ticket Number',
            status: 'Status',
            budget: 'Budget',
            costEstimate: 'Cost Estimate'
          };
          Swal.resetValidationMessage();
          Swal.update({
            title: `Change ${labels[changeType] || 'Cost Estimate'}`,
            // SPA port: cleaned (record text is interpolated unescaped).
            html: cleanHtml(buildFormHTML(changeType, dataset) + reasonFieldHTML()),
            confirmButtonText: 'Save Changes'
          });
          const popup = Swal.getPopup() as HTMLElement | null;
          const radio = popup?.querySelector('.swal2-radio') as HTMLElement | null;
          if (radio) radio.style.display = 'none';
          if (popup) popup.style.width = '600px';
          // SPA port: was an inline onchange on the select (blocked by the SPA CSP).
          const statusSel = document.getElementById('swal-input-status') as HTMLSelectElement | null;
          statusSel?.addEventListener('change', () => {
            const r = document.getElementById('swal-reason-section');
            if (r) r.style.display = (statusSel.value === 'Cancelled' || statusSel.value === 'Rejected') ? 'block' : 'none';
          });
          if (changeType === 'costEstimate' && !JSON.parse(dataset['costFields'] || '{}').amount) {
            attachCostCalculationListeners();
          }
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
            // Step 3: Send to endpoint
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
                reloadAfterChangeHistorySave();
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
