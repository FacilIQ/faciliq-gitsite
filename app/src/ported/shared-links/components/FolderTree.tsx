/** @jsxImportSource preact */
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ApiError } from "../../../api";
import { addFolder, deleteFolder, editFolder, moveFolder } from "../lib/api";
import {
  applyFolderMove,
  buildFolderTree,
  buildOptimisticFolder,
  folderCanDelete,
  isDescendantOf,
  resolveDropTarget,
  type DropPosition,
} from "../lib/tree";
import type { FolderEntry, FolderNode } from "../types";
import { ConfirmDialog } from "./ConfirmDialog";
import {
  ChevronIcon,
  FolderIcon,
  FolderOpenIcon,
  GripIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from "./icons";
import { errorMessage, PanelError } from "./PanelError";

interface FolderTreeProps {
  pageId: string;
  allowEdit: boolean;
  folders: FolderEntry[];
  selectedFolderId: string | null;
  onSelectFolder: (folderId: string, label: string) => void;
  onFoldersChange: (value: FolderEntry[] | ((prev: FolderEntry[]) => FolderEntry[])) => void;
  onFolderDeleted: (folderId: string) => void;
  revealFolderId?: string | null;
  error: string | null;
  onError: (message: string | null) => void;
}

interface DropIndicator {
  targetId: string;
  position: DropPosition;
}

interface TreeContext {
  allowEdit: boolean;
  allFolders: FolderEntry[];
  expandedIds: Set<string>;
  selectedFolderId: string | null;
  dragId: string | null;
  dropIndicator: DropIndicator | null;
  creatingParentId: string | null | undefined;
  createDraft: string;
  editingId: string | null;
  onCreateDraftChange: (value: string) => void;
  onToggle: (id: string) => void;
  onSelect: (id: string, label: string) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onRowDragOver: (node: FolderNode, e: DragEvent) => void;
  onRowDrop: (node: FolderNode) => void;
  onStartEdit: (id: string) => void;
  onFinishEdit: (id: string, name: string) => void;
  onCancelEdit: () => void;
  onDelete: (id: string, name: string) => void;
  onStartCreate: (parentId: string | null) => void;
  onSubmitCreate: (parentId: string | null, name: string) => void;
  onFinishCreate: (parentId: string | null, name: string) => void;
  onCreateBlur: (parentId: string | null, name: string) => void;
  onCancelCreate: () => void;
}

function folderRowPadding(depth: number): string {
  return `${depth * 16 + 6}px`;
}

function FolderToggle({
  hasChildren,
  expanded = false,
  onToggle,
}: {
  hasChildren: boolean;
  expanded?: boolean;
  onToggle?: () => void;
}) {
  return (
    <button
      type="button"
      class={"sl-folder-toggle" + (hasChildren ? "" : " sl-folder-toggle--inert")}
      disabled={!hasChildren}
      tabIndex={hasChildren ? 0 : -1}
      aria-label={hasChildren ? "Toggle subfolders" : undefined}
      aria-hidden={hasChildren ? undefined : true}
      onClick={(e) => {
        e.stopPropagation();
        if (hasChildren) onToggle?.();
      }}
    >
      <ChevronIcon
        class={
          "sl-chevron" +
          (expanded ? " sl-chevron--open" : "") +
          (hasChildren ? "" : " sl-chevron--placeholder")
        }
      />
    </button>
  );
}

function FolderCreateRow({
  depth,
  allowEdit,
  placeholder,
  value,
  autoFocus,
  onValueChange,
  onSubmit,
  onBlur,
  onCancel,
}: {
  depth: number;
  allowEdit: boolean;
  placeholder: string;
  value: string;
  autoFocus?: boolean;
  onValueChange: (value: string) => void;
  onSubmit: (name: string) => void;
  onBlur: (name: string) => void;
  onCancel: () => void;
}) {
  return (
    <div class="sl-folder-row sl-folder-create-row" style={{ paddingLeft: folderRowPadding(depth) }}>
      <FolderToggle hasChildren={false} />
      {allowEdit ? (
        <span class="sl-folder-grip" aria-hidden="true">
          <GripIcon />
        </span>
      ) : null}
      <span class="sl-folder-icon" aria-hidden="true">
        <FolderIcon />
      </span>
      <input
        class="sl-folder-input"
        placeholder={placeholder}
        value={value}
        autoFocus={autoFocus}
        onInput={(e) => onValueChange((e.currentTarget as HTMLInputElement).value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            const name = value.trim();
            if (name) onSubmit(name);
            else onCancel();
          } else if (e.key === "Escape") onCancel();
        }}
        onBlur={() =>
          setTimeout(() => {
            const name = value.trim();
            if (name) onBlur(name);
            else onCancel();
          }, 100)
        }
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}

function FolderRow({ node, ctx }: { node: FolderNode; ctx: TreeContext }) {
  const hasChildren = node.children.length > 0;
  const expanded = ctx.expandedIds.has(node.id);
  const selected = ctx.selectedFolderId === node.id;
  const editing = ctx.editingId === node.id;
  const canDelete = folderCanDelete(node, ctx.allFolders);
  const [draft, setDraft] = useState(node.name);
  const renameInFlightRef = useRef(false);

  const indicator = ctx.dropIndicator?.targetId === node.id ? ctx.dropIndicator.position : null;

  const finishRename = () => {
    if (renameInFlightRef.current) return;
    const name = draft.trim();
    if (name && name !== node.name) {
      renameInFlightRef.current = true;
      void Promise.resolve(ctx.onFinishEdit(node.id, name)).finally(() => {
        renameInFlightRef.current = false;
      });
      return;
    }
    ctx.onCancelEdit();
  };

  return (
    <div class="sl-folder-node">
      <div
        class={
          "sl-folder-row" +
          (selected ? " sl-folder-row--selected" : "") +
          (indicator === "into" ? " sl-folder-row--drop-into" : "") +
          (indicator === "before" ? " sl-folder-row--drop-before" : "") +
          (indicator === "after" ? " sl-folder-row--drop-after" : "")
        }
        style={{ paddingLeft: folderRowPadding(node.depth) }}
        draggable={ctx.allowEdit && !editing}
        onDragStart={(e) => {
          ctx.onDragStart(node.id);
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", node.id);
          }
        }}
        onDragEnd={ctx.onDragEnd}
        onDragOver={(e) => ctx.onRowDragOver(node, e)}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          ctx.onRowDrop(node);
        }}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest(".sl-folder-actions") || target.closest(".sl-folder-toggle")) return;
          ctx.onSelect(node.id, node.path);
          if (hasChildren) ctx.onToggle(node.id);
        }}
      >
        <FolderToggle
          hasChildren={hasChildren}
          expanded={expanded}
          onToggle={() => ctx.onToggle(node.id)}
        />

        {ctx.allowEdit ? (
          <span class="sl-folder-grip" title="Drag to move" aria-hidden="true">
            <GripIcon />
          </span>
        ) : null}

        <span class="sl-folder-icon" aria-hidden="true">
          {hasChildren && expanded ? <FolderOpenIcon /> : <FolderIcon />}
        </span>

        {editing ? (
          <input
            class="sl-folder-input"
            value={draft}
            autoFocus
            onInput={(e) => setDraft((e.currentTarget as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") finishRename();
              else if (e.key === "Escape") ctx.onCancelEdit();
            }}
            onBlur={() => setTimeout(finishRename, 100)}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span class="sl-folder-label">{node.name}</span>
        )}

        {ctx.allowEdit && !editing ? (
          <span class="sl-folder-actions">
            <button
              type="button"
              class="sl-icon-btn"
              title="Rename folder"
              onClick={(e) => {
                e.stopPropagation();
                setDraft(node.name);
                ctx.onStartEdit(node.id);
              }}
            >
              <PencilIcon />
            </button>
            <button
              type="button"
              class="sl-icon-btn"
              title="Add subfolder"
              onClick={(e) => {
                e.stopPropagation();
                ctx.onStartCreate(node.id);
              }}
            >
              <PlusIcon />
            </button>
            <button
              type="button"
              class={"sl-icon-btn" + (canDelete ? "" : " sl-icon-btn--disabled")}
              title={canDelete ? "Delete folder" : "Folder must be empty to delete"}
              disabled={!canDelete}
              onClick={(e) => {
                e.stopPropagation();
                if (canDelete) ctx.onDelete(node.id, node.name);
              }}
            >
              <TrashIcon />
            </button>
          </span>
        ) : null}
      </div>

      {expanded
        ? node.children.map((child) => <FolderRow key={child.id} node={child} ctx={ctx} />)
        : null}

      {ctx.creatingParentId === node.id ? (
        <FolderCreateRow
          depth={node.depth + 1}
          allowEdit={ctx.allowEdit}
          placeholder="New subfolder name"
          value={ctx.createDraft}
          autoFocus
          onValueChange={ctx.onCreateDraftChange}
          onSubmit={(name) => ctx.onSubmitCreate(node.id, name)}
          onBlur={(name) => ctx.onCreateBlur(node.id, name)}
          onCancel={ctx.onCancelCreate}
        />
      ) : null}
    </div>
  );
}

export function FolderTree({
  pageId,
  allowEdit,
  folders,
  selectedFolderId,
  onSelectFolder,
  onFoldersChange,
  onFolderDeleted,
  revealFolderId,
  error,
  onError,
}: FolderTreeProps) {
  const tree = useMemo(() => buildFolderTree(folders), [folders]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!revealFolderId) return;
    const byId = new Map(folders.map((f) => [f.id, f]));
    const ancestors: string[] = [];
    let current = byId.get(revealFolderId)?.parentId ?? null;
    while (current) {
      ancestors.push(current);
      current = byId.get(current)?.parentId ?? null;
    }
    if (ancestors.length > 0) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        for (const id of ancestors) next.add(id);
        return next;
      });
    }
  }, [revealFolderId, folders]);

  const [dragId, setDragId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null);
  const [rootDropActive, setRootDropActive] = useState(false);
  const [creatingParentId, setCreatingParentId] = useState<string | null | undefined>(undefined);
  const [createDraft, setCreateDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const skipCreateBlurRef = useRef(false);

  const toggleExpanded = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const commitMove = useCallback(
    async (
      folderId: string,
      parentId: string | null,
      beforeFolderId: string | null,
      intent: "before" | "after" | "into",
    ) => {
      const previous = folders;
      const next = applyFolderMove(folders, folderId, { parentId, beforeFolderId, intent });
      onFoldersChange(next);
      onError(null);
      try {
        const saved = await moveFolder(pageId, folderId, parentId, beforeFolderId);
        onFoldersChange((current) =>
          current.map((f) => (f.id === saved.id ? { ...f, ...saved } : f)),
        );
      } catch (err) {
        onFoldersChange(previous);
        onError(errorMessage(err, "Failed to move folder."));
      }
    },
    [folders, onFoldersChange, onError, pageId],
  );

  const resetDrag = () => {
    setDragId(null);
    setDropIndicator(null);
    setRootDropActive(false);
  };

  const handleRowDragOver = useCallback(
    (node: FolderNode, e: DragEvent) => {
      if (!dragId) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      if (dragId === node.id || isDescendantOf(folders, dragId, node.id)) {
        setDropIndicator(null);
        return;
      }
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const y = e.clientY - rect.top;
      const h = rect.height;
      let position: DropPosition;
      if (y < h * 0.28) position = "before";
      else if (y > h * 0.72) position = "after";
      else position = "into";
      setRootDropActive(false);
      setDropIndicator({ targetId: node.id, position });
    },
    [dragId, folders],
  );

  const handleRowDrop = useCallback(
    (node: FolderNode) => {
      if (!dragId || !dropIndicator || dropIndicator.targetId !== node.id) {
        resetDrag();
        return;
      }
      const target = resolveDropTarget(folders, node, dropIndicator.position);
      if (dropIndicator.position === "into") {
        setExpandedIds((prev) => new Set(prev).add(node.id));
      }
      commitMove(dragId, target.parentId, target.beforeFolderId, target.intent);
      resetDrag();
    },
    [dragId, dropIndicator, folders, commitMove],
  );

  const startCreate = (parentId: string | null) => {
    if (parentId) setExpandedIds((prev) => new Set(prev).add(parentId));
    setEditingId(null);
    setCreateDraft("");
    setCreatingParentId(parentId);
  };

  const finishCreate = async (parentId: string | null, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const tempId = `pending:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    const optimistic = buildOptimisticFolder(folders, trimmed, parentId, tempId);

    setCreatingParentId(undefined);
    setCreateDraft("");
    onError(null);
    onFoldersChange((prev) => [...prev, optimistic]);
    if (parentId) setExpandedIds((prev) => new Set(prev).add(parentId));

    try {
      const folder = await addFolder(pageId, trimmed, parentId);
      onFoldersChange((current) => current.map((f) => (f.id === tempId ? folder : f)));
    } catch (err) {
      onFoldersChange((current) => current.filter((f) => f.id !== tempId));
      onError(errorMessage(err, "Failed to create folder."));
    }
  };

  const submitCreate = (parentId: string | null, name: string) => {
    skipCreateBlurRef.current = true;
    void finishCreate(parentId, name);
  };

  const handleCreateBlur = (parentId: string | null, name: string) => {
    if (skipCreateBlurRef.current) {
      skipCreateBlurRef.current = false;
      return;
    }
    void finishCreate(parentId, name);
  };

  const confirmDelete = async () => {
    const target = pendingDelete;
    if (!target) return;
    setDeleting(true);
    const previous = folders;
    onFoldersChange((current) => current.filter((f) => f.id !== target.id));
    onFolderDeleted(target.id);
    onError(null);
    try {
      await deleteFolder(pageId, target.id);
      setPendingDelete(null);
    } catch (err) {
      onFoldersChange(previous);
      onError(errorMessage(err, "Failed to delete folder."));
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const ctx: TreeContext = {
    allowEdit,
    allFolders: folders,
    expandedIds,
    selectedFolderId,
    dragId,
    dropIndicator,
    creatingParentId,
    createDraft,
    editingId,
    onCreateDraftChange: setCreateDraft,
    onToggle: toggleExpanded,
    onSelect: onSelectFolder,
    onDragStart: (id) => {
      setEditingId(null);
      setDragId(id);
    },
    onDragEnd: resetDrag,
    onRowDragOver: handleRowDragOver,
    onRowDrop: handleRowDrop,
    onStartEdit: (id) => {
      setCreatingParentId(undefined);
      setEditingId(id);
    },
    onFinishEdit: async (id, name) => {
      setEditingId(null);
      const previous = folders.find((f) => f.id === id);
      onFoldersChange((current) => current.map((f) => (f.id === id ? { ...f, name } : f)));
      onError(null);
      try {
        const folder = await editFolder(pageId, id, name);
        onFoldersChange((current) => current.map((f) => (f.id === id ? folder : f)));
      } catch (err) {
        // Renamed by someone else meanwhile: show that name. The message names what was typed.
        const now = err instanceof ApiError && err.code === "CHANGED" ? (err.data.now as { name?: string }).name : undefined;
        if (previous) {
          onFoldersChange((current) =>
            current.map((f) => (f.id === id ? { ...f, name: now ?? previous.name } : f)),
          );
        }
        onError(errorMessage(err, "Failed to rename folder."));
      }
    },
    onCancelEdit: () => setEditingId(null),
    onDelete: (id, name) => setPendingDelete({ id, name }),
    onStartCreate: startCreate,
    onSubmitCreate: submitCreate,
    onFinishCreate: finishCreate,
    onCreateBlur: handleCreateBlur,
    onCancelCreate: () => {
      setCreatingParentId(undefined);
      setCreateDraft("");
    },
  };

  return (
    <div class="sl-folder-tree">
      <div class="sl-panel-header">
        <h2 class="sl-panel-title">Folders</h2>
        {allowEdit ? (
          <button type="button" class="sl-btn sl-btn--sm" onClick={() => startCreate(null)}>
            <PlusIcon /> Add Folder
          </button>
        ) : null}
      </div>

      <div class="sl-folder-list">
        {tree.length === 0 && creatingParentId === undefined ? (
          <div class="sl-empty">No folders yet.</div>
        ) : null}

        {tree.map((node) => (
          <FolderRow key={node.id} node={node} ctx={ctx} />
        ))}

        {creatingParentId === null ? (
          <FolderCreateRow
            depth={0}
            allowEdit={allowEdit}
            placeholder="New folder name"
            value={createDraft}
            autoFocus
            onValueChange={setCreateDraft}
            onSubmit={(name) => submitCreate(null, name)}
            onBlur={(name) => handleCreateBlur(null, name)}
            onCancel={() => ctx.onCancelCreate()}
          />
        ) : null}

        {allowEdit && dragId ? (
          <div
            class={"sl-root-drop" + (rootDropActive ? " sl-root-drop--active" : "")}
            onDragOver={(e) => {
              e.preventDefault();
              if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
              setDropIndicator(null);
              setRootDropActive(true);
            }}
            onDragLeave={() => setRootDropActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              if (dragId) commitMove(dragId, null, null, "after");
              resetDrag();
            }}
          >
            Move to top level
          </div>
        ) : null}
      </div>
      <PanelError message={error} />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete folder"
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
    </div>
  );
}
