import DOMPurify from "dompurify";

/*
 * The one way server or classic HTML enters the page. The markup is parsed inert (DOMPurify parses
 * it in a detached document), cleaned on an allow-list, and only then put into the live DOM.
 *
 * Kept: ordinary markup, tables, inputs and buttons, inline styles, data-* and aria-* attributes,
 * classes and ids (the ported clients look elements up by them), relative / http(s) / mailto / tel
 * links, and data:image pictures on <img>.
 * Dropped: <script>, <iframe>/<frame>, <object>/<embed>, <base>, <meta>, <link>, <form>, every on*
 * attribute, srcdoc, formaction, javascript: and other non-web URLs, and CSS that loads anything
 * (url() other than a relative path or a data:image, @import, expression()).
 *
 * A `javascript:` link keeps its text; its call moves to data-js-href (plain data, never run), so a
 * client that recognises a classic call (e.g. pleaseWait('/shared/...')) can still read where it
 * pointed.
 */

const purify = DOMPurify(window);

const FORBID_TAGS = ["script", "iframe", "frame", "frameset", "object", "embed", "base", "meta", "link", "form", "noscript", "portal", "applet"];
const FORBID_ATTR = ["srcdoc", "formaction", "action", "xlink:href", "ping", "background", "lowsrc", "dynsrc"];

/** CSS that would load something or run script. A url() to a relative path or a data:image stays. */
function riskyCss(raw: string): boolean {
  // CSS escapes (\75 rl, \:) are read as the characters they stand for, so they cannot spell a
  // url( or a scheme past the checks below. Comments go too.
  const css = raw
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_m, hex: string) => String.fromCodePoint(Math.min(parseInt(hex, 16) || 0xfffd, 0x10ffff)))
    .replace(/\\([\s\S])/g, "$1");
  if (/@import|expression\s*\(|(?<![\w-])behavior\s*:|-moz-binding|javascript:/i.test(css)) return true;
  // These load a bare string as well as a url().
  if (/(?:image-set|cross-fade|element|image)\s*\(/i.test(css)) return true;
  const urls = css.match(/url\s*\(\s*(['"]?)([^'")]*)\1\s*\)/gi) || [];
  for (const u of urls) {
    const m = /url\s*\(\s*(['"]?)([^'")]*)\1\s*\)/i.exec(u);
    const target = (m ? m[2] : "").trim();
    if (/^data:image\//i.test(target)) continue;
    // A relative path (no scheme, not protocol-relative) loads from this site.
    if (!/^[a-z][a-z0-9+.-]*:/i.test(target) && !/^[\\/]{2}/.test(target)) continue;
    return true;
  }
  return false;
}

purify.addHook("beforeSanitizeAttributes", (node) => {
  if (!(node instanceof Element)) return;
  const href = node.getAttribute("href");
  if (href != null && /^\s*javascript:/i.test(href.replace(/[\u0000- ]/g, ""))) {
    node.removeAttribute("href");
    node.setAttribute("data-js-href", href.trim());
  }
  const style = node.getAttribute("style");
  if (style != null && riskyCss(style)) node.removeAttribute("style");
});

purify.addHook("uponSanitizeElement", (node, data) => {
  if (data.tagName === "style" && riskyCss(node.textContent || "")) node.parentNode?.removeChild(node);
});

purify.addHook("afterSanitizeAttributes", (node) => {
  if (!(node instanceof Element)) return;
  // <img name="..."> would add a property to document; classic markup has no use for it.
  if (node.tagName === "IMG") node.removeAttribute("name");
  if (node.getAttribute("target") === "_blank") node.setAttribute("rel", "noopener noreferrer");
});

const CONFIG = {
  FORBID_TAGS,
  FORBID_ATTR,
  ADD_ATTR: ["target"],
  ALLOW_DATA_ATTR: true,
  ALLOW_ARIA_ATTR: true,
  // Classic markup names inputs and elements after its fields (title, name, action...): keep them.
  SANITIZE_DOM: false,
  WHOLE_DOCUMENT: false,
  // A leading <style> stays with the markup instead of being parsed into <head> and lost.
  FORCE_BODY: true,
};

/** Clean HTML as a fragment owned by this document, ready to insert. */
export function cleanFragment(html: string): DocumentFragment {
  return purify.sanitize(String(html ?? ""), { ...CONFIG, RETURN_DOM_FRAGMENT: true }) as unknown as DocumentFragment;
}

/** Clean HTML as a string (for dangerouslySetInnerHTML and string templates). */
export function cleanHtml(html: string): string {
  return purify.sanitize(String(html ?? ""), { ...CONFIG }) as unknown as string;
}

/** Replaces `el`'s children with the cleaned `html`. */
export function setSafeHtml(el: Element, html: string): void {
  el.replaceChildren(cleanFragment(html));
}

/** Cleans a detached element in place (for HTML that was already parsed inert and pre-processed). */
export function cleanInPlace(el: Element): void {
  purify.sanitize(el, { ...CONFIG, IN_PLACE: true });
}

/** A `javascript:` link's original call (moved off href by the cleaner), or "". */
export function scriptedHref(a: Element): string {
  return a.getAttribute("data-js-href") || "";
}

/**
 * As setSafeHtml, but JSON data blocks (<script type="application/json" id="...">) stay where they
 * were, rebuilt as plain text with only their id. A JSON block never runs; everything else in the
 * markup is cleaned as usual.
 */
export function setSafeHtmlWithData(el: Element, html: string): void {
  const doc = new DOMParser().parseFromString(String(html ?? ""), "text/html");
  const blocks: Array<{ id: string; text: string }> = [];
  doc.querySelectorAll('script[type="application/json"]').forEach((s) => {
    const slot = doc.createElement("span");
    slot.setAttribute("data-json-slot", String(blocks.length));
    blocks.push({ id: (s.getAttribute("id") || "").replace(/[^A-Za-z0-9_-]/g, ""), text: s.textContent || "" });
    s.replaceWith(slot);
  });
  const frag = cleanFragment(doc.body.innerHTML);
  frag.querySelectorAll("span[data-json-slot]").forEach((slot) => {
    const b = blocks[Number(slot.getAttribute("data-json-slot"))];
    if (!b) return slot.remove();
    const s = document.createElement("script");
    s.type = "application/json";
    if (b.id) s.id = b.id;
    s.textContent = b.text;
    slot.replaceWith(s);
  });
  el.replaceChildren(frag);
}
