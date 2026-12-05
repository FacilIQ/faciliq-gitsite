import { CLASSIC_ORIGIN } from "../../../lib/classic";
import { contractorProjectsPath } from "../../../lib/contractorCompany";

/*
 * The contractor company chooser (faciliq-relate-apps vanilla/contractor-homepage scripts/app.ts,
 * companyChooserHtml), already injected under `root` with its <style> and <script> removed (see
 * prepareChooserHtml). This is that inline script's search + status filter, scoped to `root`,
 * plus the SPA's link mapping:
 *   - detailreportpage.jsp ... FID_allContractorProjects&_id=<company> -> the SPA Projects route
 *   - a link back to the home page with company=<id> (homeUrlFor)     -> the SPA Home, /?company=<id>
 *   - any other classic page (Vendor/Contractor Info)                  -> the classic site, new tab
 */

export interface ChooserOptions {
  /** Router navigation for a path without the /spa basename. */
  navigate: (path: string) => void;
}

/** Server HTML without its <style> and <script> blocks (the SPA ships both itself). */
export function prepareChooserHtml(html: string): string {
  return html.replace(/<style\b[\s\S]*?<\/style>/gi, "").replace(/<script\b[\s\S]*?<\/script>/gi, "");
}

/** Where a server link goes inside the SPA: { spa } for the router, else { classic } (absolute). */
export function mapContractorLink(href: string): { spa: string } | { classic: string } | null {
  const raw = href.trim();
  if (!raw || raw === "#" || /^javascript:/i.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw, CLASSIC_ORIGIN);
  } catch {
    return null;
  }
  const params = url.searchParams;
  if (/detailreportpage\.jsp$/i.test(url.pathname) && /FID_allContractorProjects$/.test(params.get("_id2") || "")) {
    const id = params.get("_id")?.trim();
    if (id) return { spa: contractorProjectsPath(id) };
  }
  const company = params.get("company")?.trim();
  if (company && !url.pathname.startsWith("/shared/")) return { spa: `/?company=${encodeURIComponent(company)}` };
  // A return target would point back at the Maestro (raw JSON after a save): drop it.
  for (const name of ["_dest", "_destId", "_postDestId"]) params.delete(name);
  const classic = new URL(CLASSIC_ORIGIN);
  return { classic: classic.origin + url.pathname + url.search + url.hash };
}

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** Tag every anchor: data-spa for router links, absolute classic href + new tab for the rest. */
function rewriteLinks(root: HTMLElement, basename: string): void {
  root.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((a) => {
    const target = mapContractorLink(a.getAttribute("href") || "");
    if (!target) return;
    if ("spa" in target) {
      a.dataset.spa = target.spa;
      a.href = basename + target.spa;
      a.removeAttribute("target");
    } else {
      a.href = target.classic;
      a.target = "_blank";
      a.rel = "noopener";
    }
  });
}

export function mountChooser(root: HTMLElement, basename: string, opts: ChooserOptions): () => void {
  rewriteLinks(root, basename);

  const search = root.querySelector<HTMLInputElement>(".ccSearch");
  const rows = Array.from(root.querySelectorAll<HTMLAnchorElement>(".ccRow"));
  const filters = Array.from(root.querySelectorAll<HTMLButtonElement>(".ccFilter"));
  const none = root.querySelector<HTMLElement>(".ccNone");
  let tone = "all";

  const open = (a: HTMLAnchorElement) => {
    const spa = a.dataset.spa;
    if (spa) opts.navigate(spa);
    else if (a.href) window.open(a.href, "_blank", "noopener");
  };

  const apply = () => {
    const words = String(search?.value || "").toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    rows.forEach((row) => {
      const name = row.getAttribute("data-name") || "";
      const ok = (tone === "all" || row.getAttribute("data-tone") === tone) && words.every((w) => name.indexOf(w) !== -1);
      row.hidden = !ok;
      if (ok) shown++;
    });
    if (none) none.hidden = shown > 0;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    const first = rows.find((r) => !r.hidden);
    if (first) {
      event.preventDefault();
      open(first);
    }
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const filter = target.closest<HTMLButtonElement>(".ccFilter");
    if (filter && root.contains(filter)) {
      tone = filter.getAttribute("data-tone") || "all";
      filters.forEach((b) => b.classList.toggle("ccOn", b === filter));
      apply();
      return;
    }
    const anchor = target.closest<HTMLAnchorElement>("a[data-spa]");
    if (anchor && root.contains(anchor) && isPlainClick(event)) {
      event.preventDefault();
      open(anchor);
    }
  };

  search?.addEventListener("input", apply);
  search?.addEventListener("keydown", onKeyDown);
  root.addEventListener("click", onClick);
  if (search && rows.length > 6) search.focus();

  return () => {
    search?.removeEventListener("input", apply);
    search?.removeEventListener("keydown", onKeyDown);
    root.removeEventListener("click", onClick);
  };
}
