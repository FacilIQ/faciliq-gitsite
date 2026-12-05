import { clearNotificationCache, mountHomeV2, mountLegacyAdminBar } from "./homeV2";
import { absoluteClassic, classicPathFromScript, spaPathOf } from "./links";
import { CLASSIC_ORIGIN } from "../../../lib/classic";

/*
 * Mounts the classic Home HTML (from GET /b/faciliqMaestro?action=home) already injected under
 * `root`, and owns its links:
 *   - an anchor or row with data-spa, or an href under /spa/, opens through the router
 *     (a modifier or middle click keeps the browser default: new tab)
 *   - classic hrefs (/shared/..., /b/..., javascript:pleaseWait('/shared/...')) open on the
 *     classic site in a new tab; absolute URLs on another host open in a new tab
 */

export interface MountOptions {
  /** Router navigation for a path without the /spa basename (query string kept). */
  navigate: (path: string) => void;
  /** true = Dynamic Home (old template); false = Homepage 2.0. */
  legacy: boolean;
  /** The SPA URL query when the page mounted (configure=… opens the template drawer). */
  search: string;
  /** Fetch the Home page again (the classic page reloaded after a write). */
  reload: () => void;
}

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** Point classic-relative links and images at the classic site and tag /spa/ links. */
function rewriteStatic(root: HTMLElement): void {
  // Platform icons are public static files on the classic site. Other server paths (e.g. the
  // tenant logo under /download/) stay relative: the GitSite host serves them with its session.
  root.querySelectorAll<HTMLImageElement>('img[src^="/images/"]').forEach((img) => {
    img.src = absoluteClassic(img.getAttribute("src") || "");
  });
  // A javascript: link arrives without its href (safeHtml keeps the call as data-js-href).
  root.querySelectorAll<HTMLAnchorElement>("a[href], a[data-js-href]").forEach((a) => {
    if (a.dataset.spa) return;
    const href = a.getAttribute("href") || a.getAttribute("data-js-href") || "";
    const spa = spaPathOf(href);
    if (spa) {
      a.dataset.spa = spa;
      return;
    }
    const scripted = /^javascript:/i.test(href) ? classicPathFromScript(href) : null;
    if (scripted || (href.startsWith("/") && !href.startsWith("//"))) {
      a.removeAttribute("data-js-href");
      a.href = absoluteClassic(scripted || href);
      a.target = "_blank";
      a.rel = "noopener";
      return;
    }
    if (/^https?:\/\//i.test(href)) {
      try {
        const url = new URL(href);
        // Server code builds some record links on the request's host, which is the GitSite
        // host here; it serves no classic pages, so those open on the classic site.
        const classicHost = new URL(CLASSIC_ORIGIN).host;
        const onGitSiteHost = url.host === window.location.host || url.host === "git" + classicHost;
        if (onGitSiteHost && url.pathname.startsWith("/shared/")) {
          a.href = absoluteClassic(url.pathname + url.search + url.hash);
          a.target = "_blank";
          a.rel = "noopener";
          return;
        }
        if (url.origin !== window.location.origin) {
          a.target = "_blank";
          a.rel = "noopener";
        }
      } catch {
        // leave it
      }
    }
  });
}

/**
 * Dynamic Home (old template), as its classic client (user-homepage-dynamic/static/script.ts):
 * Mark read posts /b/notifications markRead, Mark all read posts markAllRead, then the page is
 * fetched again (classic reloaded). An admin also gets the template drawer on the bar above it.
 */
function mountLegacy(root: HTMLElement, opts: MountOptions): () => void {
  let live = true;
  const post = (url: string, button: HTMLButtonElement, label: string) => {
    button.disabled = true;
    fetch(url, { method: "POST", credentials: "same-origin" })
      .then((res) => {
        if (!res.ok) return res.text().then((text) => Promise.reject(new Error(text || `${label} failed`)));
        clearNotificationCache();
        if (live) opts.reload();
        return undefined;
      })
      .catch((err) => {
        console.error(`${label} error:`, err);
        button.disabled = false;
      });
  };
  const onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    const one = target?.closest<HTMLButtonElement>(".fiqNotifMarkRead");
    if (one && root.contains(one)) {
      event.preventDefault();
      event.stopPropagation();
      const entryId = one.dataset.notifRelId;
      if (entryId) post(`/b/notifications?action=markRead&entryId=${encodeURIComponent(entryId)}`, one, "markRead");
      return;
    }
    const all = target?.closest<HTMLButtonElement>("#fiqNotifMarkAll");
    if (all && root.contains(all)) {
      event.preventDefault();
      post("/b/notifications?action=markAllRead", all, "markAllRead");
    }
  };
  root.addEventListener("click", onClick, true);
  const disposeBar = mountLegacyAdminBar(root, { search: opts.search, navigate: opts.navigate, reload: opts.reload });
  // The classic page drew [data-lucide] icons with lucide from a CDN; the SPA does not load it.
  return () => {
    live = false;
    root.removeEventListener("click", onClick, true);
    disposeBar();
  };
}

export function mountHome(root: HTMLElement, opts: MountOptions): () => void {
  rewriteStatic(root);

  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const anchor = target.closest<HTMLAnchorElement>("a[href]");
    if (anchor && root.contains(anchor)) {
      const spa = anchor.dataset.spa || spaPathOf(anchor.getAttribute("href") || "");
      if (spa && isPlainClick(event)) {
        event.preventDefault();
        opts.navigate(spa);
      }
      // Classic anchors already carry an absolute href and target=_blank.
      return;
    }
    // Whole-row navigation, unless the click landed on a control inside the row.
    if (target.closest("button, input, select, label, textarea, th")) return;
    const row = target.closest<HTMLElement>("[data-href]");
    if (!row || !root.contains(row) || !row.dataset.href) return;
    event.preventDefault();
    const spa = row.dataset.spa;
    if (spa && isPlainClick(event)) opts.navigate(spa);
    else window.open(row.dataset.href, "_blank", "noopener");
  };
  const onAuxClick = (event: MouseEvent) => {
    if (event.button !== 1) return;
    const target = event.target as HTMLElement | null;
    if (!target || target.closest("a, button, input, select, label, textarea")) return;
    const row = target.closest<HTMLElement>("[data-href]");
    if (!row || !root.contains(row) || !row.dataset.href) return;
    event.preventDefault();
    window.open(row.dataset.href, "_blank", "noopener");
  };
  root.addEventListener("click", onClick);
  root.addEventListener("auxclick", onAuxClick);

  // Rows rendered later (widgets fill in after their reads) get the same rewrite.
  const observer = new MutationObserver(() => rewriteStatic(root));
  observer.observe(root, { childList: true, subtree: true });

  const disposeInner = opts.legacy
    ? mountLegacy(root, opts)
    : mountHomeV2(root, { search: opts.search, navigate: opts.navigate, reload: opts.reload });

  return () => {
    observer.disconnect();
    root.removeEventListener("click", onClick);
    root.removeEventListener("auxclick", onAuxClick);
    disposeInner();
  };
}
