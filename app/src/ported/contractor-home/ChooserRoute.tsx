/** @jsxImportSource preact */
import { useEffect, useRef } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { BASENAME } from "../../lib/base";
import { mountChooser, prepareChooserHtml } from "./lib/mountChooser";
import { setSafeHtml } from "../../lib/safeHtml";
import "./styles.css";

/*
 * GitSite mount for the contractor Home's server HTML (in practice the multi-company chooser).
 * ContractorHome fetches GET /b/faciliqMaestro?action=contractorHome and passes the HTML here;
 * this injects it (without its inline <style>/<script>) and runs the ported search/filter.
 */
export function ChooserRoute({ html }: { html: string }) {
  const navigate = useNavigate();
  const mountRef = useRef<HTMLDivElement>(null);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    setSafeHtml(el, prepareChooserHtml(html));
    const dispose = mountChooser(el, BASENAME, { navigate: (path) => navigateRef.current(path) });
    return () => {
      dispose();
      el.innerHTML = "";
    };
  }, [html]);

  return (
    <div id="ap-root" data-app="contractor-home">
      <div ref={mountRef} />
    </div>
  );
}
