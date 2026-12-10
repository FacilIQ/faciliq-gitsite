/** @jsxImportSource preact */
import { useState } from "preact/hooks";
import { FilePanel } from "./components/FilePanel";
import { FolderTree } from "./components/FolderTree";
import { CloseIcon, SearchIcon } from "./components/icons";
import { SearchResults } from "./components/SearchResults";
import type { FolderEntry, FolderLink, SlPayload } from "./types";

interface AppProps extends SlPayload {}

export function App({
  pageId,
  pageName,
  allowEdit,
  folders: initialFolders,
  filesByFolderId: initialFilesByFolderId,
  error,
}: AppProps) {
  const [folders, setFolders] = useState<FolderEntry[]>(initialFolders);
  const [filesByFolderId, setFilesByFolderId] =
    useState<Record<string, FolderLink[]>>(initialFilesByFolderId);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedFolderLabel, setSelectedFolderLabel] = useState("Select a folder");
  const [folderError, setFolderError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const searching = search.trim().length > 0;

  const openFolderFromSearch = (folderId: string, label: string) => {
    setSelectedFolderId(folderId);
    setSelectedFolderLabel(label);
    setSearch("");
  };

  const syncFolderHasLinks = (files: Record<string, FolderLink[]>, list: FolderEntry[]) =>
    list.map((f) => ({ ...f, hasLinks: (files[f.id] || []).length > 0 }));

  const upsertFile = (folderId: string, file: FolderLink, previousFolderId?: string) => {
    setFilesByFolderId((prev) => {
      const next = { ...prev };
      if (previousFolderId && previousFolderId !== folderId) {
        next[previousFolderId] = (next[previousFolderId] || []).filter(
          (f) => f.fileId !== file.fileId,
        );
      }
      const list = [...(next[folderId] || []).filter((f) => f.fileId !== file.fileId), file];
      list.sort((a, b) => a.name.localeCompare(b.name));
      next[folderId] = list;
      setFolders((current) => syncFolderHasLinks(next, current));
      return next;
    });
  };

  const removeFile = (folderId: string, fileId: string) => {
    setFilesByFolderId((prev) => {
      const next = { ...prev };
      next[folderId] = (next[folderId] || []).filter((f) => f.fileId !== fileId);
      setFolders((current) => syncFolderHasLinks(next, current));
      return next;
    });
  };

  return (
    <div class="sl-wrap w-full min-w-0 max-w-full">
      {error ? (
        <div class="sl-warning mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {error}
        </div>
      ) : null}

      <div class="sl-page-header">
        <div class="sl-page-header-row">
          <h1 class="sl-page-title">{pageName}</h1>
          <div class="sl-search">
            <span class="sl-search-icon" aria-hidden="true">
              <SearchIcon />
            </span>
            <input
              type="search"
              class="sl-search-input"
              placeholder="Search folders and files…"
              value={search}
              onInput={(e) => setSearch((e.currentTarget as HTMLInputElement).value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setSearch("");
              }}
              aria-label="Search folders and files"
            />
            {searching ? (
              <button
                type="button"
                class="sl-search-clear"
                title="Clear search"
                aria-label="Clear search"
                onClick={() => setSearch("")}
              >
                <CloseIcon />
              </button>
            ) : null}
          </div>
        </div>
        <hr class="sl-page-rule" />
      </div>

      {searching ? (
        <SearchResults
          query={search}
          folders={folders}
          filesByFolderId={filesByFolderId}
          onOpenFolder={openFolderFromSearch}
        />
      ) : (
        <div class="sl-layout">
          <FolderTree
            pageId={pageId}
            allowEdit={allowEdit}
            folders={folders}
            selectedFolderId={selectedFolderId}
            revealFolderId={selectedFolderId}
            onSelectFolder={(folderId, label) => {
              setSelectedFolderId(folderId);
              setSelectedFolderLabel(label);
            }}
            onFoldersChange={setFolders}
            onFolderDeleted={(folderId) => {
              if (selectedFolderId === folderId) {
                setSelectedFolderId(null);
                setSelectedFolderLabel("Select a folder");
              }
              setFilesByFolderId((prev) => {
                const next = { ...prev };
                delete next[folderId];
                return next;
              });
            }}
            error={folderError}
            onError={setFolderError}
          />

          <FilePanel
            pageId={pageId}
            allowEdit={allowEdit}
            folders={folders}
            selectedFolderId={selectedFolderId}
            selectedFolderLabel={selectedFolderLabel}
            filesByFolderId={filesByFolderId}
            onFileAdded={(folderId, file) => upsertFile(folderId, file)}
            onFileUpdated={(folderId, file, previousFolderId) =>
              upsertFile(folderId, file, previousFolderId)
            }
            onFileDeleted={removeFile}
            error={fileError}
            onError={setFileError}
          />
        </div>
      )}
    </div>
  );
}
