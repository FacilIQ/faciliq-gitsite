/** @jsxImportSource preact */
import { useMemo } from "preact/hooks";
import { App } from "./app";
import { rememberPage } from "./lib/api";
import type { SlPayload } from "./types";
import "./styles.css";

/*
 * GitSite mount of the classic Shared Links page (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/shared-links-preact): the same App on the page the Maestro read
 * (sharedLinksPage for Settings, staffContractorTraining for a contractor's Training tab) instead
 * of #sl-data. allowEdit is the classic rule: global supers and top level admins.
 */
export function SharedLinksApp({ payload, hideTitle = false }: { payload: SlPayload; hideTitle?: boolean }) {
  // Once per page: a parent re-render passes the opening payload again, which must not replace the
  // last write's answer.
  useMemo(() => rememberPage(payload), [payload.pageId]);
  const app = (
    <div id="sl-root">
      <App
        key={payload.pageId}
        pageId={payload.pageId}
        pageName={payload.pageName}
        allowEdit={payload.allowEdit}
        folders={payload.folders}
        filesByFolderId={payload.filesByFolderId}
        error={payload.error}
      />
    </div>
  );
  return hideTitle ? <div className="sl-notitle">{app}</div> : app;
}
