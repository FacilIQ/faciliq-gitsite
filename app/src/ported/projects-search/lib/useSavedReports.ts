import { useCallback, useEffect, useState } from "preact/hooks";
import {
  fetchSavedReports,
  persistSavedReports,
  unshareSavedReport,
  updateSharedSavedReport,
} from "./fetchPayload";
import {
  addSavedReport,
  clearLocalReports,
  deleteSavedReport,
  isPrivateReport,
  loadLocalReports,
  mergePrivateSaveIntoList,
  mergeRemoteAndLocalReports,
  privateReportsOnly,
  renameSavedReport,
  updateSavedReportSnapshot,
  writeLocalReports,
  type SavedReport,
  type SavedReportSnapshot,
} from "./savedReports";

function useLocalPreviewStore(): boolean {
  // GitSite port: always use the live endpoint (no local mock store).
  return false;
}

export type SavedReportsApi = ReturnType<typeof useSavedReports>;

export function useSavedReports() {
  const localOnly = useLocalPreviewStore();
  const [reports, setReports] = useState<SavedReport[]>(() => loadLocalReports());
  const [loaded, setLoaded] = useState(localOnly);

  const persistPrivate = useCallback(
    async (next: SavedReport[]) => {
      setReports(next);
      if (localOnly) {
        writeLocalReports(next);
        return;
      }
      try {
        const savedPrivate = await persistSavedReports(privateReportsOnly(next));
        setReports(mergePrivateSaveIntoList(next, savedPrivate));
        clearLocalReports();
      } catch {
        writeLocalReports(next);
      }
    },
    [localOnly],
  );

  useEffect(() => {
    if (localOnly) return;

    const controller = new AbortController();
    fetchSavedReports(controller.signal)
      .then(async (remote) => {
        if (controller.signal.aborted) return;
        const local = loadLocalReports();
        const merged = mergeRemoteAndLocalReports(remote, local);
        if (merged.shouldUploadLocal) {
          await persistPrivate(merged.reports);
        } else {
          setReports(merged.reports);
          if (merged.reports.length > 0) clearLocalReports();
        }
      })
      .catch(() => {
        // Keep whatever the browser already had for this session.
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoaded(true);
      });

    return () => controller.abort();
  }, [localOnly, persistPrivate]);

  const find = useCallback(
    (id: string) => reports.find((report) => report.id === id) ?? null,
    [reports],
  );

  const save = useCallback(
    (id: string, snapshot: SavedReportSnapshot) => {
      const report = find(id);
      if (!report || !report.canEdit) return;
      if (report.source === "org" && !localOnly) {
        void updateSharedSavedReport({ id, snapshot })
          .then((next) => setReports(next))
          .catch(() => {
            /* keep local state */
          });
        return;
      }
      if (report.source === "default") return;
      void persistPrivate(updateSavedReportSnapshot(reports, id, snapshot));
    },
    [find, localOnly, persistPrivate, reports],
  );

  /** Returns the new report id, or null when the name is blank or the cap is reached. */
  const saveAs = useCallback(
    (name: string, snapshot: SavedReportSnapshot): string | null => {
      const { reports: next, added } = addSavedReport(reports, name, snapshot);
      if (!added) return null;
      void persistPrivate(next);
      return added.id;
    },
    [persistPrivate, reports],
  );

  const rename = useCallback(
    (id: string, name: string) => {
      const report = find(id);
      if (!report || !report.canEdit) return;
      if (report.source === "org" && !localOnly) {
        void updateSharedSavedReport({ id, name })
          .then((next) => setReports(next))
          .catch(() => {
            /* keep local state */
          });
        return;
      }
      if (report.source === "default") return;
      void persistPrivate(renameSavedReport(reports, id, name));
    },
    [find, localOnly, persistPrivate, reports],
  );

  const remove = useCallback(
    (id: string) => {
      const report = find(id);
      if (!report || !report.canEdit || !isPrivateReport(report)) return;
      void persistPrivate(deleteSavedReport(reports, id));
    },
    [find, persistPrivate, reports],
  );

  /** Returns the id the report lives under afterwards, or an error message. */
  const unshare = useCallback(
    async (id: string): Promise<{ id: string | null; error: string | null }> => {
      const report = find(id);
      if (!report || report.source !== "org" || !report.canEdit || localOnly) {
        return { id: null, error: null };
      }
      try {
        const { reports: next, restoredPrivateId } = await unshareSavedReport(id);
        setReports(next);
        return { id: restoredPrivateId, error: null };
      } catch (error) {
        return { id: null, error: error instanceof Error ? error.message : String(error) };
      }
    },
    [find, localOnly],
  );

  const rememberLabels = useCallback(
    (id: string, filters: SavedReportSnapshot["filters"]) => {
      const report = find(id);
      if (!report || !report.canEdit || !isPrivateReport(report)) return;
      void persistPrivate(
        reports.map((item) =>
          item.id === id
            ? {
                ...item,
                snapshot: {
                  ...item.snapshot,
                  filters: {
                    ...item.snapshot.filters,
                    unitLabels: { ...filters.unitLabels },
                    peopleLabels: { ...filters.peopleLabels },
                  },
                },
              }
            : item,
        ),
      );
    },
    [find, persistPrivate, reports],
  );

  return { reports, loaded, find, save, saveAs, rename, remove, unshare, rememberLabels };
}
