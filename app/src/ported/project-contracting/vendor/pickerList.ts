// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/pickerList.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
const PICKER_LIST_STYLE_ID = "pickerListStyles";
const PICKER_LIST_CSS = `
.swal2-popup.pickPopup {
  /* A definite min and max, not min-width:auto. auto grows to the longest
     nowrap name in the virtual window, so the dialog jumps sideways on scroll. */
  width: 480px !important;
  min-width: 480px !important;
  max-width: 480px !important;
  overflow: hidden !important;
  box-sizing: border-box !important;
  transform: none !important;
}
.swal2-popup.pickPopup .swal2-content,
.swal2-popup.pickPopup .swal2-html-container {
  min-width: 0 !important;
  max-width: 100% !important;
  overflow-x: hidden !important;
}
.swal2-popup.swal2-modal.pickPopup.swal2-hide {
  animation: pick-popup-fade-out 0.12s ease forwards;
}
@keyframes pick-popup-fade-out {
  from { opacity: 1; transform: none; }
  to { opacity: 0; transform: none; }
}
.pickBar {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 0 0 8px;
}
.pickBar input {
  flex: 1;
  min-width: 0;
  border: 1px solid #ccc;
  border-radius: 4px;
  padding: 6px 8px;
  font-size: 14px;
}
.pickSheet {
  width: 100%;
  max-width: 100%;
  overflow: hidden;
}
.pickList {
  height: min(52vh, 420px);
  width: 100%;
  overflow-x: hidden;
  overflow-y: scroll;
  text-align: left;
  border: 1px solid #e4e4e4;
  border-radius: 6px;
  font-size: 14px;
  list-style: none;
  margin: 0;
  padding: 0;
}
.pickList .pickRow {
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  height: 36px;
  margin: 0;
  padding: 0 12px;
  font-size: 14px;
  font-weight: 400;
  border-bottom: 1px solid #f2f2f2;
}
.pickList .pickStatus {
  margin: 0;
  padding: 12px;
  color: #666;
  font-size: 14px;
}
.pickList .pickRow:hover {
  background: #f3f7fb;
}
.pickList .pickRow.is-selected {
  background: color-mix(in srgb, var(--bs-primaryColor, #1a73e8) 14%, white);
}
.pickList .pickRow input {
  margin: 0;
  flex: 0 0 auto;
  accent-color: var(--bs-primaryColor, #1a73e8);
  cursor: pointer;
}
.pickList .pickRow label {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 400;
  cursor: pointer;
}
.pickList .pickRow.is-disabled label,
.pickList .pickRow.is-disabled input {
  color: #999;
  cursor: not-allowed;
}
.pickList .pickRow .pickNote {
  color: #c0392b;
  font-size: 12px;
  white-space: nowrap;
}
.pickList .pickRow .vendor-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}
.pickList .pickRow .vendor-status-approved { color: #15803D; background: #DCFCE7; }
.pickList .pickRow .vendor-status-pending { color: #A16207; background: #FEF9C3; }
.pickList .pickRow .vendor-status-not-approved { color: #B91C1C; background: #FEE2E2; }
`;
function ensurePickerStyles(doc = document) {
  if (doc.getElementById(PICKER_LIST_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = PICKER_LIST_STYLE_ID;
  style.textContent = PICKER_LIST_CSS;
  doc.head.appendChild(style);
}
export {
  PICKER_LIST_CSS,
  PICKER_LIST_STYLE_ID,
  ensurePickerStyles
};
