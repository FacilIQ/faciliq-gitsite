/** @jsxImportSource preact */
/*
 * GitSite port of the classic property Incident Reports tab (incident-report-merge): the CapEx
 * report's table with Print, "+ IR", filters, columns and export. Rows come from the Maestro
 * (`propertyIncidents`); the Date of incident range is kept per browser, as the other ported tabs do.
 */
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { BASENAME, stripBase } from "../../lib/base";
import { maestroGet } from "../../lib/useMaestro";
import { isPlainClick } from "../projects-search/lib/spaLinks";
import { IncidentTab } from "./IncidentTab";
import type { IncidentRow, IncidentTabPayload } from "./types";
import "../property-projects/styles.css";
import "./styles.css";

const RANGE_KEY = "fq.propertyIncidents.range";

function initialRange(): { from: string; to: string } {
  try {
    const saved = JSON.parse(localStorage.getItem(RANGE_KEY) || "null");
    if (saved && saved.from && saved.to) return saved;
  } catch {
    /* fall through */
  }
  const year = new Date().getFullYear();
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

interface Rows {
  rows: Array<Omit<IncidentRow, "viewUrl" | "editUrl">>;
  viewOnly: boolean;
}

export function PropertyIncidentsTab({ recordId }: { recordId: string }) {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState(initialRange);
  const [state, setState] = useState<{ payload: IncidentTabPayload | null; error: string }>({ payload: null, error: "" });
  const base = `/properties/${encodeURIComponent(recordId)}/incidentReport`;

  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, error: "" }));
    maestroGet<Rows>("propertyIncidents", { recordId, from: range.from, to: range.to })
      .then((data) => {
        if (!live) return;
        const rows: IncidentRow[] = data.rows.map((row) => {
          const href = `${BASENAME}${base}/${encodeURIComponent(row.id)}`;
          return { ...row, viewUrl: href, editUrl: data.viewOnly ? "" : href };
        });
        setState({ payload: { rows, from: range.from, to: range.to, viewOnly: data.viewOnly }, error: "" });
      })
      .catch((err: unknown) => {
        if (!live) return;
        setState({ payload: { rows: [], from: range.from, to: range.to, viewOnly: true, error: String((err as Error)?.message || err) }, error: "" });
      });
    return () => {
      live = false;
    };
  }, [recordId, range, base]);

  // Plain clicks on the ticket and Edit links go through the router instead of a full reload.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || !isPlainClick(event)) return;
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement) || target.target === "_blank") return;
      const path = stripBase(target.getAttribute("href") ?? "");
      if (!path.startsWith("/properties/")) return;
      event.preventDefault();
      navigate(path);
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [navigate]);

  const onRange = useCallback((from: string, to: string) => {
    try {
      localStorage.setItem(RANGE_KEY, JSON.stringify({ from, to }));
    } catch {
      /* private mode: the range lasts for this visit */
    }
    setRange({ from, to });
  }, []);

  return (
    <div id="ap-root" data-app="property-incidents" ref={rootRef}>
      {state.payload ? (
        <IncidentTab
          key={`${range.from}|${range.to}`}
          payload={state.payload}
          onRange={onRange}
          onCreate={() => navigate(`${base}/new`)}
          onOpen={(row) => navigate(stripBase(row.viewUrl))}
        />
      ) : (
        <div class="ap-route-state">Loading incident reports…</div>
      )}
    </div>
  );
}
