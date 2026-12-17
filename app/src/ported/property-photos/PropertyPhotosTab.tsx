/** @jsxImportSource preact */
/*
 * GitSite port of the classic property Photos tab (merge-reports/vanilla/property-photos): every photo
 * on the property with the record it was attached to. Rows come from the Maestro (`propertyPhotos`),
 * which runs the report's own server code; each source link opens the SPA page for that record.
 */
import { useEffect, useRef, useState } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { BASENAME, stripBase } from "../../lib/base";
import { maestroGet } from "../../lib/useMaestro";
import { entryLink } from "../incident-reports/lib/spaLinks";
import { isPlainClick } from "../projects-search/lib/spaLinks";
import { PhotosTab } from "./PhotosTab";
import type { PhotoRow, PhotosTabPayload, SourceKind } from "./types";
import "../property-projects/styles.css";
import "./styles.css";

const FORM_OF: Partial<Record<SourceKind, string>> = { project: "projects", rm: "maintenanceReq", siteEvaluation: "siteAuditForm" };

function sourceUrl(row: PhotoRow, recordId: string): string {
  const form = FORM_OF[row.kind];
  if (!form) return `${BASENAME}/properties/${encodeURIComponent(recordId)}`;
  return entryLink(row.sourceUrl, form)?.href ?? "";
}

export function PropertyPhotosTab({ recordId }: { recordId: string }) {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const [payload, setPayload] = useState<PhotosTabPayload | null>(null);

  useEffect(() => {
    let live = true;
    setPayload(null);
    maestroGet<PhotosTabPayload>("propertyPhotos", { recordId })
      .then((data) => {
        if (live) setPayload({ ...data, rows: data.rows.map((row) => ({ ...row, sourceUrl: sourceUrl(row, recordId) })) });
      })
      .catch((err: unknown) => {
        if (live) setPayload({ rows: [], error: String((err as Error)?.message || err) });
      });
    return () => {
      live = false;
    };
  }, [recordId]);

  // The dialog's "Open …" link goes through the router instead of a full reload.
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

  return (
    <div id="ap-root" data-app="property-photos" ref={rootRef}>
      {payload ? <PhotosTab payload={payload} /> : <div class="ap-route-state">Loading photos…</div>}
    </div>
  );
}
