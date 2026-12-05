/** @jsxImportSource preact */
import { useState } from "preact/hooks";
import { ChevronRight, CopyPlus, Lock, Pencil, Printer, RotateCcw, Save, Trash2 } from "lucide-preact";
import { printPage } from "../../table-preact";
import { isPrivateReport, type SavedReportSnapshot } from "../lib/savedReports";
import type { SavedReportsApi } from "../lib/useSavedReports";
import type { ReportDoc } from "../ReportPage";
import { ReportDialog, type ReportDialogConfig } from "./ReportDialog";

const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true as const };

interface ReportHeaderProps {
  doc: ReportDoc;
  view: SavedReportSnapshot;
  dirty: boolean;
  printReady: boolean;
  /** Set when printing needs rows the page has not loaded: Print stays usable and calls this first. */
  onRequestPrint?: () => void;
  /** The rows Print needs are loading. */
  printLoading?: boolean;
  savedReports: SavedReportsApi;
  onBack: () => void;
  onReset: () => void;
  onSavedAs: (id: string) => void;
  onRemoved: () => void;
}

/** Breadcrumb, title, and the print, save, rename, and delete actions of an open report. */
export function ReportHeader({
  doc,
  view,
  dirty,
  printReady,
  onRequestPrint,
  printLoading = false,
  savedReports,
  onBack,
  onReset,
  onSavedAs,
  onRemoved,
}: ReportHeaderProps) {
  const [dialog, setDialog] = useState<ReportDialogConfig | null>(null);
  const saved = doc.saved;
  const canEdit = doc.kind === "saved" && saved?.canEdit === true && saved.source !== "default";
  const canDelete = canEdit && saved != null && isPrivateReport(saved);
  const canMakePrivate = canEdit && saved?.source === "org";

  function goBack() {
    if (dirty && !window.confirm("Leave this report? Your unsaved changes will be lost.")) return;
    onBack();
  }

  function openSaveAs() {
    setDialog({
      icon: <CopyPlus {...ICON} />,
      title: doc.kind === "new" ? "Save report" : "Save as new report",
      description: "Keeps your current source, filters, columns, and sort.",
      submitLabel: "Save",
      initialName: doc.kind === "new" ? "" : `${doc.name} (copy)`,
      onSubmit: (name) => {
        const id = savedReports.saveAs(name, view);
        if (!id) return "Could not save. You may have reached the saved report limit.";
        onSavedAs(id);
        return null;
      },
    });
  }

  function openRename() {
    setDialog({
      icon: <Pencil {...ICON} />,
      title: "Rename report",
      submitLabel: "Rename",
      initialName: doc.name,
      onSubmit: (name) => savedReports.rename(doc.id, name),
    });
  }

  function openDelete() {
    setDialog({
      icon: <Trash2 {...ICON} />,
      title: "Delete report?",
      description: `“${doc.name}” will be permanently deleted. This can’t be undone.`,
      submitLabel: "Delete",
      tone: "danger",
      onSubmit: () => {
        savedReports.remove(doc.id);
        onRemoved();
      },
    });
  }

  function openMakePrivate() {
    setDialog({
      icon: <Lock {...ICON} />,
      title: "Make report private?",
      description: `Only you will see “${doc.name}”. It leaves everyone else’s list.`,
      submitLabel: "Make private",
      onSubmit: async () => {
        const result = await savedReports.unshare(doc.id);
        if (result.error) return result.error;
        if (result.id) onSavedAs(result.id);
        else onRemoved();
        return null;
      },
    });
  }

  return (
    <>
    <header class="ap-report-header">
      <nav class="ap-breadcrumb" aria-label="Breadcrumb">
        <button type="button" class="ap-breadcrumb__link" onClick={goBack}>
          Project Reports
        </button>
        <ChevronRight size={14} strokeWidth={2} aria-hidden={true} class="ap-breadcrumb__sep" />
        <span class="ap-breadcrumb__current" aria-current="page">
          {doc.name}
        </span>
      </nav>
      <div class="ap-report-header__row">
        <div class="ap-report-header__titles">
          <div class="ap-report-header__title-line">
            <h1 class="ap-page-title">{doc.name}</h1>
            {canEdit ? (
              <button
                type="button"
                class="ap-icon-btn"
                aria-label="Rename report"
                title="Rename"
                onClick={openRename}
              >
                <Pencil size={16} strokeWidth={2} aria-hidden={true} />
              </button>
            ) : null}
            {saved?.source === "org" ? <span class="ap-report-card__badge">Public</span> : null}
            {dirty && doc.kind !== "new" ? (
              <span class="ap-report-header__dirty">Unsaved changes</span>
            ) : null}
          </div>
          {doc.description ? <p class="ap-report-header__description">{doc.description}</p> : null}
        </div>
        <div class="ap-report-header__actions">
          {dirty && doc.kind !== "new" ? (
            <button
              type="button"
              class="ap-toolbar-btn"
              onClick={onReset}
            >
              <RotateCcw {...ICON} />
              Reset
            </button>
          ) : null}
          {canMakePrivate ? (
            <button type="button" class="ap-toolbar-btn" onClick={openMakePrivate}>
              <Lock {...ICON} />
              Make private
            </button>
          ) : null}
          {canDelete ? (
            <button
              type="button"
              class="ap-toolbar-btn ap-toolbar-btn--danger"
              aria-label="Delete report"
              title="Delete"
              onClick={openDelete}
            >
              <Trash2 {...ICON} />
            </button>
          ) : null}
          <button
            type="button"
            class="ap-toolbar-btn"
            disabled={printLoading || (!printReady && !onRequestPrint)}
            title={
              printReady
                ? "Print this report"
                : printLoading
                  ? "Loading every project to print"
                  : onRequestPrint
                    ? "Loads every project, then prints"
                    : "Loading projects"
            }
            onClick={printReady || !onRequestPrint ? printPage : onRequestPrint}
          >
            <Printer {...ICON} />
            {printLoading ? "Preparing…" : "Print"}
          </button>
          {doc.kind === "new" ? (
            <button type="button" class="ap-primary-btn" onClick={openSaveAs}>
              <Save {...ICON} />
              Save report
            </button>
          ) : (
            <button type="button" class="ap-toolbar-btn" onClick={openSaveAs}>
              <CopyPlus {...ICON} />
              Save as…
            </button>
          )}
          {canEdit ? (
            <button
              type="button"
              class="ap-primary-btn"
              disabled={!dirty}
              onClick={() => savedReports.save(doc.id, view)}
            >
              <Save {...ICON} />
              Save
            </button>
          ) : null}
        </div>
      </div>
    </header>
      {dialog ? <ReportDialog config={dialog} onClose={() => setDialog(null)} /> : null}
    </>
  );
}
