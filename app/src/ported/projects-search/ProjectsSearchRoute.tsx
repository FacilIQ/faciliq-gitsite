/** @jsxImportSource preact */
import { useEffect, useRef } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { App } from "./app";
import { isPlainClick, setSpaNavigate } from "./lib/spaLinks";
import type { ProjectSource } from "./types";
import "./styles.css";

/*
 * GitSite mount for the Projects Search app (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/projects-search-preact). The app's styles and Tailwind utilities
 * are scoped under #ap-root. Data comes from the same-origin /b/projectsSearch endpoint;
 * the page has no server-rendered payload, so it starts deferred and pages from the endpoint.
 */

const ENDPOINT = "/b/projectsSearch";

const DEFAULT_REPORT: Record<ProjectSource, string> = {
  capex: "preset-capex-all",
  rm: "preset-rm-all",
};

export interface ProjectsSearchRouteProps {
  source: ProjectSource;
}

export function ProjectsSearchRoute({ source }: ProjectsSearchRouteProps) {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSpaNavigate((path) => navigate(path));
    return () => setSpaNavigate(null);
  }, [navigate]);

  // Plain clicks on in-app record links go through the router instead of a full reload.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || !isPlainClick(event)) return;
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement) || target.target === "_blank") return;
      const href = target.getAttribute("href") ?? "";
      if (!href.startsWith("/properties/")) return;
      event.preventDefault();
      navigate(href);
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [navigate]);

  return (
    <div id="ap-root" data-app="projects-search" ref={rootRef} data-endpoint={ENDPOINT} data-source={source}>
      <App
        projects={[]}
        error={null}
        deferred={true}
        initialComplete={false}
        defaultReportId={DEFAULT_REPORT[source]}
      />
    </div>
  );
}
