/** @jsxImportSource preact */
import { useEffect, useRef } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { mountHome } from "./lib/mountHome";
import { setSafeHtmlWithData } from "../../lib/safeHtml";
import "./styles.css";

/*
 * GitSite mount for the classic FacilIQ Home (ported from faciliq-relate-apps
 * apps/merge-reports/vanilla/user-homepage-v2 and user-homepage-dynamic). The server renders the
 * page (GET /b/faciliqMaestro?action=home -> { html, legacy }); Home.tsx fetches it (passing the
 * template / editTemplate / asTitle URL params through) and falls back to quick links when it
 * fails. This injects the HTML and runs the ported client against it.
 * Styles are scoped under #ap-root[data-app="home"].
 *
 * Writes go to the classic endpoints the classic page posts to (see lib/homeV2.ts,
 * lib/homeWrites.ts). The classic page reloaded after a write; here the client navigates within
 * the SPA and asks Home.tsx to fetch the page again (`reload`). Approve / Reject on pending rows
 * still open the item.
 */

export interface HomeRouteProps {
  html: string;
  legacy: boolean;
  /** Changes on every fetch of the page, so a reload remounts even when the HTML is the same. */
  revision?: unknown;
  /** The SPA URL's query (the client reads configure=… from it). */
  search?: string;
  /** Fetch the page again. */
  reload?: () => void;
}

export function HomeRoute({ html, legacy, revision, search = "", reload }: HomeRouteProps) {
  const navigate = useNavigate();
  const mountRef = useRef<HTMLDivElement>(null);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    setSafeHtmlWithData(el, html);
    const dispose = mountHome(el, {
      legacy,
      search,
      navigate: (path) => navigateRef.current(path),
      reload: () => reloadRef.current?.(),
    });
    return () => {
      dispose();
      el.innerHTML = "";
    };
  }, [html, legacy, revision, search]);

  return (
    <div id="ap-root" data-app="home">
      <div ref={mountRef} />
    </div>
  );
}
