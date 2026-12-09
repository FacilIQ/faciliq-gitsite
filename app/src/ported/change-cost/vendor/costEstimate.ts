// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/*cost-estimate*/static/script.ts: the
// "Change Cost" button path only (setupChangeCostButton and the helpers it uses). The rest of those
// scripts (live cost math on the record's own editable fields, the rev/date toggles) is not ported.
//
// The seven classic reports carry two copies of this path, the same code apart from the notice box:
// - cost-estimate, obr-cost-estimate, r-m-cost-estimate: notice inside the left-aligned block, amber
//   border  -> initChangeCost
// - ins-, pca-, sol-cost-estimate-merge, rev-cost-estimate: notice above it, plain yellow box, 13px
//   -> initChangeCostMerge
// (The latter parse data-cost-fields inside the builders; the former once per click. Same result.)
//
// Port edits, all marked "SPA port":
// - The window "load" wiring is init(opts); the button is looked up inside opts.root.
// - Swal is opts.Swal (bundled SweetAlert2 8.18.4, wrapped by ../ChangeCostButton).
// - After a successful save the overlay comes down and opts.reload() runs (classic re-read the page).
// - Dropped: recordReturnTarget / canonicalRecordUrl / reloadRecordPage / stampCanonicalUrl (classic
//   edit-page-only URL handling).
// - The dialog form HTML goes through cleanHtml (record values are interpolated into it).
// - The saving overlay uses the cc-saving classes (./styles.css).
// - The click listener is removed, and an open overlay taken down, by the returned cleanup.
// The POST to /b/changehistory and its body are unchanged.
import { cleanHtml } from "../../../lib/safeHtml";

// SPA port: set by init (every caller passes the same wrapped SweetAlert2).
let Swal: any = null;

// Helper functions (ported from Change history capex/draft/static/script.ts, cost-only path)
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

type Variant = 'cost' | 'merge';

// Build the cost-only form HTML (non-lender branch of the Change History buildFormHTML).
// SPA port: one builder for both classic copies; `variant` picks the notice box and where it sits.
function buildCostFormHTML(costFields: any, variant: Variant): string {
  const currentUnits = costFields.units?.value || 0;
  const currentMeasurement = costFields.measurement?.displayName || 'Not selected';
  const currentPerUnit = formatCurrency(costFields.perUnitCost?.value || 0);
  const currentCost = formatCurrency(costFields.costEstimate?.value || 0);
  const measurementOptions = costFields.measurement?.options || [];

  const disclaimer = variant === 'merge'
    ? `
    <div style="text-align: left; margin: 0 0 15px 0; padding: 10px; background: #fff3cd; border-radius: 4px; font-size: 13px;">
      Note: changing the cost may change this project's approval flow to fall in line with the new cost estimate.
    </div>
  `
    : `
    <div style="margin-bottom: 15px; padding: 10px; border: 1px solid #f0ad4e; background: #fcf8e3; border-radius: 4px; color: #8a6d3b;">
      Note: changing the cost may change this project's approval flow to fall in line with the new cost estimate.
    </div>
  `;

  return `
    ${variant === 'merge' ? disclaimer : ''}
    <div style="text-align: left; margin: 20px 0;">
      ${variant === 'merge' ? '' : disclaimer}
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
            ${measurementOptions.map((opt: { displayName: string }) =>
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

// Attach calculation listeners (units x perUnit <-> cost)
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

// Validate the cost form, returning the fields map for the /b/changehistory payload
function validateCostForm(costFields: any): { valid: boolean; data?: any; error?: string } {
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

// SPA port: canonicalRecordUrl / reloadRecordPage / stampCanonicalUrl dropped (classic page re-read).

type RelateVersionCheck = {
  data?: Record<string, { done?: boolean }>;
  showMssg?: (formName: string) => void;
  doCheck?: () => void;
};

/** Pause Relate's version poll so this user's own write is not reported as a conflict.
 *  (No bsCheck in the SPA: a no-op there.) */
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

/** Same saving screen Edit work details uses. Stays up through the save. */
function showChangeHistorySaving(): () => void {
  dropDialogScrim();
  const overlay = document.createElement('div');
  // SPA port: cc-saving (./styles.css) in place of the classic ch-saving.
  overlay.className = 'cc-saving';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.innerHTML =
    '<div class="cc-saving__card">' +
    '<span class="cc-saving__spinner" aria-hidden="true"></span>' +
    '<div>' +
    '<div class="cc-saving__title">Saving your changes</div>' +
    '<div class="cc-saving__hint">The page will refresh when it’s done.</div>' +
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

// SPA port: classic setupChangeCostButton, run from init. Each button keeps its own reload and
// saving overlay (a page can show more than one cost line). Returns a cleanup function.
function setupChangeCostButton(root: HTMLElement, variant: Variant, reload: () => void): () => void {
  if (typeof Swal === 'undefined' || !Swal) return () => undefined;

  /** SPA port: the page reads the record again instead of reloading. */
  const reloadAfterChangeHistorySave = (): boolean => {
    reload();
    return true;
  };
  let activeStopSaving: (() => void) | null = null;

  const changeCostButton = root.querySelector('#changeCostButton');
  if (!changeCostButton) return () => undefined;

  const onClick = (e) => {
    const button = e.currentTarget as HTMLElement;
    const dataset = button.dataset;
    const costFields = JSON.parse(dataset['costFields'] || '{}');

    Swal.fire({
      title: 'Change Cost',
      // SPA port: cleaned (record values are interpolated unescaped).
      html: cleanHtml(buildCostFormHTML(costFields, variant) + reasonFieldHTML()),
      showCancelButton: true,
      confirmButtonText: 'Save Changes',
      cancelButtonText: 'Cancel',
      width: '600px',
      onOpen: () => {
        attachCostCalculationListeners();
      },
      preConfirm: () => {
        const validation = validateCostForm(costFields);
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
          changeType: 'costEstimate',
          fields: result.value,
          reason: capturedReason
        };

        // SPA port: idempotent stop, so cleanup can take the overlay down too.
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

  changeCostButton.addEventListener('click', onClick);
  return () => {
    changeCostButton.removeEventListener('click', onClick);
    activeStopSaving?.();
  };
}

export interface ChangeCostInitOptions {
  root: HTMLElement;
  Swal: any;
  reload: () => void;
}

function init(opts: ChangeCostInitOptions, variant: Variant): () => void {
  Swal = opts.Swal;
  return setupChangeCostButton(opts.root, variant, opts.reload);
}

/** cost-estimate, obr-cost-estimate, r-m-cost-estimate. */
export function initChangeCost(opts: ChangeCostInitOptions): () => void {
  return init(opts, 'cost');
}

/** ins-cost-estimate-merge, pca-cost-estimate-merge, rev-cost-estimate, sol-cost-estimate-merge. */
export function initChangeCostMerge(opts: ChangeCostInitOptions): () => void {
  return init(opts, 'merge');
}
