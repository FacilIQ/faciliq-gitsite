import { useEffect, useLayoutEffect, useState } from "preact/hooks";

type Listener = (printing: boolean) => void;

let printing = false;
let eventsBound = false;
const listeners = new Set<Listener>();
let pendingPrint: (() => void) | null = null;
let shortcutGuard: (() => boolean) | null = null;
let commitsNeeded = 0;
let commitsSeen = 0;

function bindPrintEvents() {
  if (eventsBound || typeof window === "undefined") return;
  eventsBound = true;
  const mq = window.matchMedia("print");
  printing = mq.matches;
  mq.addEventListener("change", () => publish(mq.matches));
  window.addEventListener("beforeprint", () => publish(true));
  window.addEventListener("afterprint", () => publish(false));
  // Chrome snapshots before a `beforeprint` re-render, so the shortcut takes the button's path.
  window.addEventListener("keydown", (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    if (event.key !== "p" && event.key !== "P") return;
    // GitSite port: the SPA keeps running after the report unmounts; leave Ctrl+P alone then.
    if (listeners.size === 0 && !shortcutGuard) return;
    event.preventDefault();
    if (shortcutGuard?.()) return;
    printPage();
  });
}

function publish(next: boolean) {
  if (printing === next) return;
  printing = next;
  commitsSeen = 0;
  commitsNeeded = listeners.size;
  for (const listener of listeners) listener(printing);
  if (pendingPrint && commitsNeeded === 0) finishPrint();
}

function noteCommit() {
  if (!pendingPrint) return;
  commitsSeen += 1;
  if (commitsSeen >= commitsNeeded) finishPrint();
}

function finishPrint() {
  const run = pendingPrint;
  pendingPrint = null;
  run?.();
}

/**
 * Lets a page take over Ctrl/Cmd+P, for example to load rows the print layout needs first.
 * The guard returns true when it handled the shortcut. Pass null to remove it.
 */
export function setPrintShortcutGuard(guard: (() => boolean) | null): void {
  shortcutGuard = guard;
}

/** True while the page is laid out for print (Ctrl+P or the Print button). */
export function usePrintMode(): boolean {
  const [value, setValue] = useState(false);

  useEffect(() => {
    bindPrintEvents();
    const listener: Listener = (next) => setValue(next);
    listeners.add(listener);
    setValue(printing);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  // Count this subscriber only after it has committed the print layout.
  useLayoutEffect(() => {
    noteCommit();
  }, [value]);

  return value;
}

/**
 * Enter print layout, wait until every `usePrintMode` subscriber has committed
 * it, then open the dialog. Calling `window.print()` directly snapshots the
 * on-screen table: Chrome does not wait for the `beforeprint` re-render.
 */
export function printPage(): void {
  bindPrintEvents();
  if (printing) {
    window.print();
    return;
  }
  pendingPrint = () => window.print();
  publish(true);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (pendingPrint) finishPrint();
    });
  });
}
