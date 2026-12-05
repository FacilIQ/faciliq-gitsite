/*
 * Reads the classic Notifications page's markup (GET /b/faciliqMaestro?action=notifications runs
 * the page's own server code) into rows. The page writes a filter panel, "Mark all read", and one
 * table whose cells carry the column name as their class: Date/Time, Subject, Content, Link,
 * Mark Read/Unread. Nothing from that markup is mounted as is: Subject and Date/Time are read as
 * text, Content goes through `safeHtml`, and Link keeps only its href and label.
 *
 * Each row keeps its relation id (the Mark read / Mark unread cell data-notifrelid): the route
 * posts /b/notifications markRead / markUnread / markAllRead with it, as the classic page does.
 */

export interface NotificationLink {
  href: string;
  label: string;
}

export interface NotificationRow {
  dateTime: string;
  subject: string;
  /** Sanitised HTML (see safeHtml). */
  contentHtml: string;
  link: NotificationLink | null;
  /** The classic row's Mark read / Mark unread state: true when it offered "Mark unread". */
  read: boolean;
  /** The notification relation row id (what markRead / markUnread take), "" when the page gave none. */
  relId: string;
}

export type NotificationsPage =
  | { kind: "table"; title: string; rows: NotificationRow[] }
  | { kind: "message"; title: string; message: string };

const ALLOWED = new Set(["DIV", "P", "BR", "STRONG", "B", "EM", "I", "U", "SPAN", "UL", "OL", "LI"]);

/** Notification content as HTML with only plain formatting tags and no attributes. */
export function safeHtml(source: Element | null): string {
  if (!source) return "";
  const out = document.createElement("div");
  const copy = (from: Node, to: Node) => {
    from.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        to.appendChild(document.createTextNode(node.textContent || ""));
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element;
        if (el.tagName === "SCRIPT" || el.tagName === "STYLE") return;
        if (ALLOWED.has(el.tagName)) {
          const clean = document.createElement(el.tagName.toLowerCase());
          copy(el, clean);
          to.appendChild(clean);
        } else {
          copy(el, to);
        }
      }
    });
  };
  copy(source, out);
  return out.innerHTML.trim();
}

function cellOf(row: Element, name: string): Element | null {
  for (const cell of Array.from(row.children)) {
    if (cell.tagName === "TD" && (cell.getAttribute("class") || "") === name) return cell;
  }
  return null;
}

function text(el: Element | null | undefined): string {
  return (el?.textContent || "").replace(/\s+/g, " ").trim();
}

export function parseNotificationsHtml(html: string): NotificationsPage {
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, "text/html");
  const root = doc.getElementById("root");
  const pageTitle = /All Notifications/.test(html) ? "All Notifications" : "Unread Notifications";
  // The page's own table sits in the collapsible group; a notification's content could hold a
  // table of its own, so only the table's direct rows are read.
  const table = root?.querySelector(".groupedRow > table.table") || root?.querySelector("table.table");
  if (!table) {
    // A super gets the page's "non super user" message; an empty list says "No Unread Notifications".
    const group = root?.querySelector(".groupedRow");
    const message = text(group) || text(root) || "No notifications.";
    return { kind: "message", title: group ? pageTitle : "Notifications", message };
  }
  const rows: NotificationRow[] = [];
  const trs = Array.from(table.querySelectorAll(":scope > tbody > tr, :scope > tr"));
  for (const tr of trs) {
    const dateCell = cellOf(tr, "Date/Time");
    if (!dateCell) continue; // header row
    const anchor = cellOf(tr, "Link")?.querySelector("a[href]") || null;
    const href = anchor?.getAttribute("href")?.trim() || "";
    rows.push({
      dateTime: text(dateCell),
      subject: text(cellOf(tr, "Subject")),
      contentHtml: safeHtml(cellOf(tr, "Content")),
      link: href && !/^javascript:/i.test(href) ? { href, label: text(anchor) || "Open" } : null,
      read: !!cellOf(tr, "Mark Read/Unread")?.querySelector(".markUnread"),
      relId: cellOf(tr, "Mark Read/Unread")?.querySelector("[data-notifrelid]")?.getAttribute("data-notifrelid")?.trim() || "",
    });
  }
  return { kind: "table", title: pageTitle, rows };
}
