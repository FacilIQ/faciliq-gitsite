import { contractingSwal } from "../project-contracting/mount";

/*
 * Contractor header: the Records only switch and Invite contact (contractor-header static/script.ts).
 * Buttons appear only after /b/agreements says the viewer is a top level admin, because vendors see
 * this header too. Records only is saved on its own through that endpoint, so the vendor packet's
 * required fields never block it. Turning it off opens the invite window; closing that window leaves
 * Invite contact here. GitSite changes: the dialogs use the SPA's SweetAlert, and a change loads the
 * page again in place (classic moved an edit page to view mode first).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Swal = contractingSwal() as any;

interface ContactJson {
  id: string;
  name: string;
  email: string;
  invited: boolean;
  linked: boolean;
  sentAt?: string;
}

interface TypeInfo {
  success: boolean;
  recordsOnly: boolean;
  canChange: boolean;
  contacts: ContactJson[];
  error?: string;
}

const CONFIRM = "#0664BA";
const CANCEL = "#5B6B7C";
const STYLE_ID = "crhTypeStyle";

const STYLE = `
.crhTypeControls { display: inline-flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 0 6px; vertical-align: middle; }
.crhTypeControls .crhBtn { border: 1px solid #C9E4FD; background: #EFF6FE; color: #0664BA; border-radius: 3px; padding: 3px 12px; font-size: 12px; font-weight: 600; line-height: 1.4; cursor: pointer; }
.crhTypeControls .crhBtn:hover { background: #C9E4FD; color: #033D72; }
.crhTypeControls .crhBtn:focus-visible { outline: 2px solid #0664BA; outline-offset: 2px; }
.crhTypeControls .crhBtn[disabled] { opacity: .6; cursor: default; }
.crhInvite { text-align: left; font-size: 14px; color: #1B2F4E; }
.crhInvite .crhHelp { color: #5B6B7C; font-size: 12px; margin: 0 0 10px; }
.crhInvite .crhChoice { display: flex; gap: 8px; align-items: flex-start; padding: 8px 10px; border: 1px solid #E2E7EC; border-radius: 6px; margin: 0 0 6px; font-weight: normal; cursor: pointer; }
.crhInvite .crhChoice:has(input:checked) { background: #EFF6FE; border-color: #0664BA; }
.crhInvite .crhChoice input { margin: 3px 0 0; flex: none; }
.crhInvite .crhMeta { display: block; color: #5B6B7C; font-size: 12px; }
.crhInvite .crhTag { display: inline-block; margin-left: 6px; padding: 1px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; background: #EFF6FE; border: 1px solid #C9E4FD; color: #0664BA; }
.crhInvite .crhNew { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
.crhInvite .crhNew[hidden] { display: none; }
.crhInvite .crhNew label { display: flex; flex-direction: column; gap: 2px; font-size: 12px; font-weight: 600; color: #5B6B7C; margin: 0; }
.crhInvite .crhNew label.crhWide { grid-column: 1 / -1; }
.crhInvite .crhNew input { font-size: 14px; padding: 6px 8px; border: 1px solid #E2E7EC; border-radius: 4px; color: #1B2F4E; font-weight: normal; }
.crhInvite .crhNew input:focus-visible { outline: 2px solid #0664BA; outline-offset: 1px; }
`;

function injectStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = STYLE;
  document.head.appendChild(style);
}

function escapeHtml(value: string): string {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function post<T>(action: string, body: unknown): Promise<T> {
  return fetch("/b/agreements?action=" + encodeURIComponent(action), {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => r.json() as Promise<T>);
}

function showError(message: string): void {
  void Swal.fire({ title: "Not saved", text: message, type: "error", confirmButtonColor: CONFIRM });
}

function button(label: string, onClick: (el: HTMLButtonElement) => void): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "crhBtn";
  el.textContent = label;
  el.addEventListener("click", () => onClick(el));
  return el;
}

function contactLine(contact: ContactJson): string {
  const tag = contact.linked ? "Has a login" : contact.invited ? "Invited" : "";
  return `<span>${escapeHtml(contact.name || contact.email)}${tag ? `<span class="crhTag">${tag}</span>` : ""}`
    + `<span class="crhMeta">${escapeHtml(contact.email)}</span></span>`;
}

/** The invite window: an existing contact with an email, or a new contact (first, last, email). */
function openInvite(contractorId: string, contacts: ContactJson[], afterTurnOff: boolean): Promise<boolean> {
  const withEmail = contacts.filter((c) => !!c.email);
  const choices = withEmail
    .map((c, i) => `<label class="crhChoice"><input type="radio" name="crhWho" value="${escapeHtml(c.id)}"${i === 0 ? " checked" : ""}>${contactLine(c)}</label>`)
    .join("");
  const newChoice = withEmail.length
    ? `<label class="crhChoice"><input type="radio" name="crhWho" value="new"><span>Someone new</span></label>`
    : `<input type="hidden" name="crhWho" value="new">`;
  const html = `<div class="crhInvite">
    <p class="crhHelp">${afterTurnOff ? "Records only is off. " : ""}Send the standard FacilIQ invite so their team can log in, sign, complete work and invoice.</p>
    ${choices}${newChoice}
    <div class="crhNew" id="crhNew"${withEmail.length ? " hidden" : ""}>
      <label>First name<input id="crhFirst" type="text" autocomplete="off"></label>
      <label>Last name<input id="crhLast" type="text" autocomplete="off"></label>
      <label class="crhWide">Email<input id="crhEmail" type="email" autocomplete="off"></label>
    </div>
  </div>`;

  const chosen = (): string => {
    const checked = document.querySelector<HTMLInputElement>('.crhInvite input[name="crhWho"]:checked')
      || document.querySelector<HTMLInputElement>('.crhInvite input[name="crhWho"][type="hidden"]');
    return checked ? checked.value : "new";
  };
  const syncNew = (): void => {
    const box = document.getElementById("crhNew");
    if (box) box.hidden = chosen() !== "new";
  };

  return Swal.fire({
    title: "Invite contact",
    html,
    showCancelButton: true,
    confirmButtonText: "Send invite",
    cancelButtonText: afterTurnOff ? "Not now" : "Cancel",
    confirmButtonColor: CONFIRM,
    cancelButtonColor: CANCEL,
    focusConfirm: false,
    allowOutsideClick: false,
    // Sending takes a few seconds (the contact saves, then the post-save sends): show the spinner.
    showLoaderOnConfirm: true,
    onOpen: () => {
      document.querySelectorAll('.crhInvite input[name="crhWho"]').forEach((el) => el.addEventListener("change", syncNew));
    },
    preConfirm: () => {
      const who = chosen();
      const value = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() || "";
      const body = who === "new"
        ? { contractorId, firstName: value("crhFirst"), lastName: value("crhLast"), email: value("crhEmail") }
        : { contractorId, contactId: who };
      if (who === "new" && (!body.firstName || !body.lastName || !body.email)) {
        Swal.showValidationMessage("Enter a first name, last name and email.");
        return false;
      }
      return post<{ success: boolean; error?: string; email?: string; sentAt?: string; reused?: boolean }>("inviteContractor", body)
        .then((res): any => {
          if (!res || !res.success) {
            Swal.showValidationMessage((res && res.error) || "Could not send the invite.");
            return false;
          }
          // The contact post-save sends the invite on the endpoint's commit; read the contact again to
          // say what it did (the endpoint's own request cannot see it).
          const email = String(res.email || "").toLowerCase();
          return post<TypeInfo>("contractorType", { contractorId }).then((info) => {
            const contact = ((info && info.contacts) || []).find((c) => c.email.toLowerCase() === email);
            // Email message sent stays true after the first invite, so only a new Date sent counts as this send.
            const sentNow = !!contact?.invited && String(contact?.sentAt || "") !== String(res.sentAt || "");
            return { email: res.email || "", invited: sentNow, linked: !!contact?.linked, reused: !!res.reused };
          });
        })
        .catch(() => {
          Swal.showValidationMessage("Could not send the invite.");
          return false;
        });
    },
  }).then((result: any) => {
    const res = result && result.value;
    if (!res || res === true) return false;
    const email = escapeHtml(res.email || "");
    const already = res.reused ? `${email} is already a contact on this contractor, so the invite went to that contact. ` : "";
    const text = already + (res.linked
      ? `${email} already has a FacilIQ login and is now connected to this contractor.`
      : res.invited
        ? `The invite was sent to ${email}.`
        : `The contact is saved, but the invite did not go out. Check the contact on the Contacts tab.`);
    return Swal.fire({ title: "Invite contact", html: text, type: res.linked || res.invited ? "success" : "warning", confirmButtonColor: CONFIRM }).then(() => true);
  });
}

// The record's form may be open under the header. A change here saves on its own, so the page is
// loaded again in place (unsaved edits are lost, and the confirms say so); PENDING carries the
// invite window across the load.
const PENDING = "crhPendingInvite";

function editing(): boolean {
  return /\/vendorContractorInfo(\/|$)/.test(location.pathname);
}

function leave(contractorId: string, invite: "turnedOff" | "invite" | ""): void {
  try {
    if (invite) sessionStorage.setItem(PENDING, JSON.stringify({ contractorId, invite }));
  } catch {
    /* no session storage: the button stays on the page */
  }
  location.reload();
}

const UNSAVED = "Unsaved changes on this form will be lost.";

function ask(title: string, text: string, confirmText: string): Promise<boolean> {
  return Swal.fire({
    title,
    text,
    type: "warning",
    showCancelButton: true,
    confirmButtonText: confirmText,
    confirmButtonColor: CONFIRM,
    cancelButtonColor: CANCEL,
  }).then((r: any) => !!(r && (r.value || r.isConfirmed)));
}

function turnOn(contractorId: string, el: HTMLButtonElement): void {
  const text = "This contractor's contacts will lose access to FacilIQ and stop receiving notifications. Bids, contracts and assignments already recorded stay as they are."
    + (editing() ? " " + UNSAVED : "");
  ask("Turn on Records only?", text, "Turn on Records only").then((ok) => {
    if (!ok) return;
    el.disabled = true;
    post<{ success: boolean; error?: string }>("setContractorType", { contractorId, recordsOnly: true })
      .then((res) => {
        if (!res || !res.success) throw new Error((res && res.error) || "Could not turn on Records only.");
        leave(contractorId, "");
      })
      .catch((e) => {
        el.disabled = false;
        showError(e && e.message ? e.message : "Could not turn on Records only.");
      });
  });
}

function turnOff(contractorId: string, el: HTMLButtonElement): void {
  const go = editing()
    ? ask("Turn off Records only?", "The change saves on its own; the vendor packet does not need to be complete. " + UNSAVED, "Turn off Records only")
    : Promise.resolve(true);
  go.then((ok) => {
    if (!ok) return;
    el.disabled = true;
    post<{ success: boolean; error?: string }>("setContractorType", { contractorId, recordsOnly: false })
      .then((res) => {
        if (!res || !res.success) throw new Error((res && res.error) || "Could not turn off Records only.");
        // The record page (view or edit) is an open form. Reload it before the invite window, so the
        // save above does not leave it stale and raise "someone else has been working here".
        leave(contractorId, "turnedOff");
      })
      .catch((e) => {
        el.disabled = false;
        showError(e && e.message ? e.message : "Could not turn off Records only.");
      });
  });
}

function inviteFromHeader(contractorId: string, info: TypeInfo): void {
  if (editing()) {
    void ask("Invite contact", "The page loads again before the invite window opens. " + UNSAVED, "Continue").then((ok) => {
      if (ok) leave(contractorId, "invite");
    });
    return;
  }
  void openInvite(contractorId, info.contacts || [], false).then((sent) => {
    if (sent) location.reload();
  });
}

function render(box: HTMLElement, contractorId: string, info: TypeInfo): void {
  injectStyle();
  box.textContent = "";
  if (info.recordsOnly) {
    box.appendChild(button("Turn off Records only", (el) => turnOff(contractorId, el)));
  } else {
    box.appendChild(button("Invite contact", () => inviteFromHeader(contractorId, info)));
    box.appendChild(button("Turn on Records only", (el) => turnOn(contractorId, el)));
  }
}

/** The invite window a change on the edit page asked for, once this page is in view mode. */
function pendingInvite(contractorId: string, info: TypeInfo): void {
  let pending: { contractorId?: string; invite?: string } | null = null;
  try {
    pending = JSON.parse(sessionStorage.getItem(PENDING) || "null");
    sessionStorage.removeItem(PENDING);
  } catch {
    pending = null;
  }
  if (!pending || pending.contractorId !== contractorId || info.recordsOnly) return;
  openInvite(contractorId, info.contacts || [], pending.invite === "turnedOff").then((sent) => {
    if (sent) location.reload();
  });
}

/** Draws the controls into `box` for this contractor; nothing when the viewer may not change it. */
export function mountTypeControls(box: HTMLElement, contractorId: string): () => void {
  let live = true;
  post<TypeInfo>("contractorType", { contractorId })
    .then((info) => {
      if (!live || !info || !info.success || !info.canChange) return;
      render(box, contractorId, info);
      pendingInvite(contractorId, info);
    })
    .catch(() => {
      /* not an admin, or the endpoint is unavailable: no controls */
    });
  return () => {
    live = false;
    box.textContent = "";
  };
}
