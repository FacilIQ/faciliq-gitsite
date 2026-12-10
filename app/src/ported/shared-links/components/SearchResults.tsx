/** @jsxImportSource preact */
import { useMemo } from "preact/hooks";
import { searchFoldersAndFiles } from "../lib/tree";
import type { FolderEntry, FolderLink } from "../types";
import { DocumentIcon, FolderIcon, LinkIcon } from "./icons";

interface SearchResultsProps {
  query: string;
  folders: FolderEntry[];
  filesByFolderId: Record<string, FolderLink[]>;
  onOpenFolder: (folderId: string, label: string) => void;
}

/** Highlight the matched substring within a label. */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const parts: (string | { match: string })[] = [];
  let i = 0;
  while (i < text.length) {
    const idx = lower.indexOf(needle, i);
    if (idx === -1) {
      parts.push(text.slice(i));
      break;
    }
    if (idx > i) parts.push(text.slice(i, idx));
    parts.push({ match: text.slice(idx, idx + needle.length) });
    i = idx + needle.length;
  }
  return (
    <>
      {parts.map((part, idx) =>
        typeof part === "string" ? (
          <span key={idx}>{part}</span>
        ) : (
          <mark key={idx} class="sl-search-mark">
            {part.match}
          </mark>
        ),
      )}
    </>
  );
}

export function SearchResults({
  query,
  folders,
  filesByFolderId,
  onOpenFolder,
}: SearchResultsProps) {
  const results = useMemo(
    () => searchFoldersAndFiles(folders, filesByFolderId, query),
    [folders, filesByFolderId, query],
  );

  return (
    <div class="sl-search-results">
      <div class="sl-panel-header">
        <h2 class="sl-panel-title">
          {results.total === 0
            ? `No results for "${query.trim()}"`
            : `${results.total} result${results.total === 1 ? "" : "s"} for "${query.trim()}"`}
        </h2>
      </div>

      {results.total === 0 ? (
        <div class="sl-empty">Try a different search term.</div>
      ) : (
        <div class="sl-search-body">
          {results.folders.length > 0 ? (
            <section class="sl-search-section">
              <h3 class="sl-search-heading">
                Folders <span class="sl-search-count">{results.folders.length}</span>
              </h3>
              <ul class="sl-search-list">
                {results.folders.map(({ folder }) => (
                  <li key={folder.id}>
                    <button
                      type="button"
                      class="sl-search-item"
                      onClick={() => onOpenFolder(folder.id, folder.path)}
                    >
                      <span class="sl-search-item-icon">
                        <FolderIcon />
                      </span>
                      <span class="sl-search-item-body">
                        <span class="sl-search-item-name">
                          <Highlight text={folder.name} query={query} />
                        </span>
                        {folder.path !== folder.name ? (
                          <span class="sl-search-item-path">{folder.path}</span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {results.files.length > 0 ? (
            <section class="sl-search-section">
              <h3 class="sl-search-heading">
                Files <span class="sl-search-count">{results.files.length}</span>
              </h3>
              <ul class="sl-search-list">
                {results.files.map(({ file, folder }) => (
                  <li key={file.fileId}>
                    <div class="sl-search-item sl-search-item--file">
                      <span class="sl-search-item-icon">
                        {file.type === "document" ? <DocumentIcon /> : <LinkIcon />}
                      </span>
                      <span class="sl-search-item-body">
                        <a
                          class="sl-search-item-name sl-search-item-link"
                          href={file.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Highlight text={file.name} query={query} />
                        </a>
                        <button
                          type="button"
                          class="sl-search-item-path sl-search-item-path--btn"
                          title="Go to folder"
                          onClick={() => onOpenFolder(folder.id, folder.path)}
                        >
                          {folder.path}
                        </button>
                      </span>
                      <span class="sl-search-item-date">{file.date}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
