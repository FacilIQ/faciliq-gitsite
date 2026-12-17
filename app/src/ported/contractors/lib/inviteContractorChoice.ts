import { closeWait, contractingSwal, popupWait } from "../../project-contracting/mount";
import { addRecordsOnlyContractor, markFiqPopup } from "../../project-contracting/vendor/recordExisting";
import { contractorPath } from "../../../lib/contractorLinks";

/*
 * Invite Contractor on the contractor list asks first: Records only, or invite into FacilIQ
 * (merge-reports/vanilla/shared/inviteContractorChoice.ts). Records only is the default: it adds the
 * contractor with a name and the duplicate check, then opens their Vendor/Contractor Info form. When
 * the org turned off work agreed outside FacilIQ, the button goes straight to the invite wizard.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Swal = contractingSwal() as any;

export type InviteKind = "recordsOnly" | "invite";

const CHOICES: { value: InviteKind; label: string; help: string }[] = [
  {
    value: "recordsOnly",
    label: "Records only contractor",
    help: "Track their information, documents and contracts. They do not log in or get emails.",
  },
  {
    value: "invite",
    label: "Invite into FacilIQ",
    help: "Send an invite so their team can log in, sign, complete work and invoice.",
  },
];

// The look comes from the shared .fiqChoice / .fiqChoiceHelp rules (markFiqPopup); only the radio
// layout and the selected state are added here.
const STYLE = `
.fiqPop .inviteKindList { display: flex; flex-direction: column; gap: 8px; text-align: left; margin-top: 12px; }
.fiqPop .inviteKind { display: flex; gap: 10px; align-items: flex-start; font-weight: normal; margin: 0; }
.fiqPop .inviteKind:has(input:checked) { background: #EFF6FE !important; border-color: #0664BA; } /* !important: .fiqChoice sets its background with !important */
.fiqPop .inviteKind input { margin: 3px 0 0; flex: none; }
.fiqPop .inviteKind input:focus-visible { outline: 2px solid #0664BA; outline-offset: 2px; }
`;

/** The choice, Records only preselected. Resolves null on Cancel. */
export function chooseInviteKind(): Promise<InviteKind | null> {
  const html = `<fieldset class="inviteKindList" style="border:0;padding:0;margin:12px 0 0;"><legend class="sr-only">Contractor type</legend>${CHOICES.map((choice, i) => `
    <label class="fiqChoice inviteKind">
      <input type="radio" name="inviteKind" value="${choice.value}"${i === 0 ? " checked" : ""}>
      <span><strong>${choice.label}</strong><span class="fiqChoiceHelp">${choice.help}</span></span>
    </label>`).join("")}</fieldset>`;
  return Swal.fire({
    title: "Add a contractor",
    html,
    width: 480,
    showCancelButton: true,
    confirmButtonText: "Continue",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#0664BA",
    cancelButtonColor: "#5B6B7C",
    onOpen: () => {
      markFiqPopup();
      if (!document.getElementById("fiqInviteKindStyle")) {
        const style = document.createElement("style");
        style.id = "fiqInviteKindStyle";
        style.textContent = STYLE;
        document.head.appendChild(style);
      }
    },
    preConfirm: () => {
      const picked = document.querySelector('input[name="inviteKind"]:checked') as HTMLInputElement | null;
      return (picked ? picked.value : "recordsOnly") as InviteKind;
    },
  }).then((result: { value?: InviteKind }) => (result && result.value ? result.value : null));
}

/** Any failure keeps Invite Contractor working: the wizard. `open` is the SPA router. */
export async function inviteContractorClick(goInvite: () => void, open: (path: string) => void): Promise<void> {
  let allowed = false;
  try {
    const body = await fetch("/b/agreements?action=outsideWorkSetting", { credentials: "same-origin" }).then((r) => r.json());
    allowed = !!(body && body.success && body.allowed);
  } catch {
    allowed = false;
  }
  if (!allowed) return goInvite();
  // The vendored dialogs read these page globals, as on the classic page.
  Object.assign(window, { Swal, popupWait, closeWait });
  const kind = await chooseInviteKind();
  if (kind === "invite") goInvite();
  if (kind !== "recordsOnly") return;
  addRecordsOnlyContractor(
    "",
    (picked: { contractorId?: string }[]) => {
      const path = contractorPath(picked[0]?.contractorId);
      if (path) open(path + "/vendorContractorInfo");
    },
    { fromList: true },
  );
}
