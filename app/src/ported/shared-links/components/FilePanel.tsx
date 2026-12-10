/** @jsxImportSource preact */
import { useMemo, useState } from "preact/hooks";
import {
  addWebLink,
  deleteFile,
  editFileName,
  editWebLink,
  uploadFile,
  uploadFileEdit,
} from "../lib/api";
import { buildFolderTree, flattenFolderTree } from "../lib/tree";
import type { FolderEntry, FolderLink } from "../types";
import { ConfirmDialog } from "./ConfirmDialog";
import { DocumentIcon, LinkIcon, PencilIcon, PlusIcon, TrashIcon } from "./icons";
import { errorMessage, PanelError } from "./PanelError";

const MAX_BYTES = 10 * 1024 * 1024;

interface FilePanelProps {
  pageId: string;
  allowEdit: boolean;
  folders: FolderEntry[];
  selectedFolderId: string | null;
  selectedFolderLabel: string;
  filesByFolderId: Record<string, FolderLink[]>;
  onFileAdded: (folderId: string, file: FolderLink) => void;
  onFileUpdated: (folderId: string, file: FolderLink, previousFolderId?: string) => void;
  onFileDeleted: (folderId: string, fileId: string) => void;
  error: string | null;
  onError: (message: string | null) => void;
}

function isValidUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function FilePanel({
  pageId,
  allowEdit,
  folders,
  selectedFolderId,
  selectedFolderLabel,
  filesByFolderId,
  onFileAdded,
  onFileUpdated,
  onFileDeleted,
  error,
  onError,
}: FilePanelProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingFile, setEditingFile] = useState<FolderLink | null>(null);
  const [name, setName] = useState("");
  const [linkType, setLinkType] = useState<"document" | "webLink">("document");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [editFolderId, setEditFolderId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<FolderLink | null>(null);
  const [deleting, setDeleting] = useState(false);

  const folderOptions = useMemo(() => flattenFolderTree(buildFolderTree(folders)), [folders]);
  const links = selectedFolderId ? filesByFolderId[selectedFolderId] || [] : [];

  const resetModal = () => {
    setShowAddModal(false);
    setEditingFile(null);
    setName("");
    setLinkType("document");
    setUrl("");
    setFile(null);
    setEditFolderId("");
    setSubmitting(false);
    setModalError(null);
  };

  const openAdd = () => {
    if (!selectedFolderId) return;
    setEditingFile(null);
    setName("");
    setLinkType("document");
    setUrl("");
    setFile(null);
    setEditFolderId(selectedFolderId);
    setShowAddModal(true);
  };

  const openEdit = (link: FolderLink) => {
    setEditingFile(link);
    setName(link.name);
    setLinkType(link.type === "webLink" ? "webLink" : "document");
    setUrl(link.type === "webLink" ? link.url : "");
    setFile(null);
    setEditFolderId(selectedFolderId || "");
    setShowAddModal(true);
  };

  const canSubmit =
    !submitting &&
    name.trim().length > 0 &&
    (linkType === "webLink" ? isValidUrl(url) : editingFile?.type === "document" ? true : !!file);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const folderId = editFolderId || selectedFolderId || "";
    setSubmitting(true);
    onError(null);
    setModalError(null);

    try {
      if (editingFile) {
        if (linkType === "webLink") {
          const saved = await editWebLink(
            pageId,
            editingFile.fileId,
            folderId,
            name.trim(),
            url.trim(),
          );
          onFileUpdated(folderId, saved, selectedFolderId || undefined);
        } else if (file) {
          const saved = await uploadFileEdit(
            pageId,
            editingFile.fileId,
            folderId,
            name.trim(),
            file,
          );
          onFileUpdated(folderId, saved, selectedFolderId || undefined);
        } else {
          const saved = await editFileName(pageId, editingFile.fileId, folderId, name.trim());
          onFileUpdated(folderId, saved, selectedFolderId || undefined);
        }
      } else if (linkType === "webLink") {
        const saved = await addWebLink(pageId, folderId, name.trim(), url.trim());
        onFileAdded(folderId, saved);
      } else if (file) {
        const saved = await uploadFile(pageId, folderId, name.trim(), file);
        onFileAdded(folderId, saved);
      }
      resetModal();
    } catch (err) {
      setSubmitting(false);
      const message = errorMessage(err, "Failed to save file.");
      setModalError(message);
      onError(message);
    }
  };

  const confirmDelete = async () => {
    const link = pendingDelete;
    if (!selectedFolderId || !link) return;
    setDeleting(true);
    onFileDeleted(selectedFolderId, link.fileId);
    onError(null);
    try {
      await deleteFile(pageId, link.fileId);
      setPendingDelete(null);
    } catch (err) {
      onFileAdded(selectedFolderId, link);
      onError(errorMessage(err, "Failed to delete file."));
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const onFileChosen = (chosen: File | null) => {
    if (!chosen) {
      setFile(null);
      return;
    }
    if (chosen.size > MAX_BYTES) {
      setModalError(`File too large (${(chosen.size / 1024 / 1024).toFixed(2)} MB). Max 10 MB.`);
      setFile(null);
      return;
    }
    setFile(chosen);
  };

  return (
    <div class="sl-file-panel">
      <div class="sl-panel-header">
        <h2 class="sl-panel-title">{selectedFolderId ? selectedFolderLabel : "Select a folder"}</h2>
        {allowEdit && selectedFolderId ? (
          <button type="button" class="sl-btn sl-btn--sm" onClick={openAdd}>
            <PlusIcon /> Add File
          </button>
        ) : null}
      </div>

      <div class="sl-file-table-wrap">
        <table class="sl-file-table">
          <thead>
            <tr>
              <th>Link</th>
              <th>Date</th>
              {allowEdit ? <th class="sl-col-actions">Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {!selectedFolderId ? (
              <tr>
                <td colSpan={allowEdit ? 3 : 2}>No folder selected.</td>
              </tr>
            ) : links.length === 0 ? (
              <tr>
                <td colSpan={allowEdit ? 3 : 2}>No files in this folder.</td>
              </tr>
            ) : (
              links.map((link) => (
                <tr key={link.fileId}>
                  <td>
                    <span class="sl-link-icon" aria-hidden="true">
                      {link.type === "document" ? <DocumentIcon /> : <LinkIcon />}
                    </span>
                    <a href={link.url} target="_blank" rel="noopener noreferrer">
                      {link.name}
                    </a>
                  </td>
                  <td>{link.date}</td>
                  {allowEdit ? (
                    <td class="sl-col-actions">
                      <button
                        type="button"
                        class="sl-icon-btn"
                        title="Edit file"
                        onClick={() => openEdit(link)}
                      >
                        <PencilIcon />
                      </button>
                      <button
                        type="button"
                        class="sl-icon-btn"
                        title="Delete file"
                        onClick={() => setPendingDelete(link)}
                      >
                        <TrashIcon />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <PanelError message={error} />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete file"
        message={
          pendingDelete
            ? `Delete "${pendingDelete.name}"? This can't be undone.`
            : ""
        }
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />

      {showAddModal ? (
        <div class="sl-modal-backdrop" onClick={resetModal}>
          <div class="sl-modal" onClick={(e) => e.stopPropagation()}>
            <h3 class="sl-modal-title">{editingFile ? "Edit link/file" : "Add file/link"}</h3>

            <label class="sl-field-label" for="sl-file-name">
              Name
            </label>
            <input
              id="sl-file-name"
              class="sl-field-input"
              value={name}
              onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
            />

            <label class="sl-field-label" for="sl-file-folder">
              Folder
            </label>
            <select
              id="sl-file-folder"
              class="sl-field-input"
              value={editFolderId}
              onChange={(e) => setEditFolderId((e.currentTarget as HTMLSelectElement).value)}
            >
              {folderOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {"\u00a0".repeat(option.depth * 2)}
                  {option.path}
                </option>
              ))}
            </select>

            <label class="sl-field-label" for="sl-file-type">
              Link To
            </label>
            <select
              id="sl-file-type"
              class="sl-field-input"
              value={linkType}
              onChange={(e) =>
                setLinkType((e.currentTarget as HTMLSelectElement).value as "document" | "webLink")
              }
            >
              <option value="document">Document</option>
              <option value="webLink">Web Link URL</option>
            </select>

            {linkType === "webLink" ? (
              <>
                <label class="sl-field-label" for="sl-file-url">
                  URL
                </label>
                <input
                  id="sl-file-url"
                  class="sl-field-input"
                  placeholder="https://example.com"
                  value={url}
                  onInput={(e) => setUrl((e.currentTarget as HTMLInputElement).value)}
                />
              </>
            ) : (
              <>
                <label class="sl-field-label" for="sl-file-upload">
                  File (max 10 MB)
                </label>
                <div
                  class="sl-dropzone"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    onFileChosen(e.dataTransfer?.files?.[0] ?? null);
                  }}
                  onClick={() => document.getElementById("sl-file-upload")?.click()}
                >
                  <input
                    id="sl-file-upload"
                    type="file"
                    class="sl-hidden"
                    onChange={(e) =>
                      onFileChosen((e.currentTarget as HTMLInputElement).files?.[0] ?? null)
                    }
                  />
                  {file
                    ? `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`
                    : editingFile?.type === "document"
                      ? "Keep existing document or choose a new file"
                      : "Drag & drop a file here or click to browse"}
                </div>
              </>
            )}

            {modalError ? <div class="sl-modal-error">{modalError}</div> : null}

            <div class="sl-modal-actions">
              <button type="button" class="sl-btn sl-btn--ghost" onClick={resetModal}>
                Cancel
              </button>
              <button
                type="button"
                class="sl-btn"
                disabled={!canSubmit}
                onClick={() => void handleSubmit()}
              >
                {submitting ? "Saving…" : editingFile ? "Save" : "Add"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
