/** @jsxImportSource preact */
import { useEffect, useRef } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { mountHome } from "./lib/mountHome";
import "./styles.css";

/*
 * GitSite mount for the classic FacilIQ Home (ported from faciliq-relate-apps
 * apps/merge-reports/vanilla/user-homepage-v2 and user-homepage-dynamic). The server renders the
 * page (GET /b/faciliqMaestro?action=home -> { html, legacy }); Home.tsx fetches it and falls back
 * to quick links when it fails. This injects the HTML and runs the ported client against it.
 * Styles are scoped under #ap-root[data-app="home"].
 *
 * Read-only first pass: Quick create, Customize homepage, Approve / Reject and Mark read are
 * left out (see lib/homeV2.ts).
 */

export interface HomeRouteProps {
  html: string;
  legacy: boolean;
}

export function HomeRoute({ html, legacy }: HomeRouteProps) {
  const navigate = useNavigate();
  const mountRef = useRef<HTMLDivElement>(null);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    el.innerHTML = html;
    const dispose = mountHome(el, { legacy, navigate: (path) => navigateRef.current(path) });
    return () => {
      dispose();
      el.innerHTML = "";
    };
  }, [html, legacy]);

  return (
    <div id="ap-root" data-app="home">
      <div ref={mountRef} />
    </div>
  );
}
