import type { DropTarget, FolderEntry, FolderLink, FolderNode } from "../types";

/** Build a nested folder tree from a flat folder list. */
export function buildFolderTree(folders: FolderEntry[]): FolderNode[] {
  const byParent = new Map<string | null, FolderEntry[]>();
  for (const folder of folders) {
    const key = folder.parentId;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(folder);
  }

  for (const children of byParent.values()) {
    children.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  const walk = (parentId: string | null, depth: number, pathParts: string[]): FolderNode[] => {
    const children = byParent.get(parentId) || [];
    return children.map((folder) => {
      const path = [...pathParts, folder.name].join(" / ");
      return {
        ...folder,
        depth,
        path,
        children: walk(folder.id, depth + 1, [...pathParts, folder.name]),
      };
    });
  };

  return walk(null, 0, []);
}

/** Flatten a tree for folder pickers and path lookups. */
export function flattenFolderTree(nodes: FolderNode[]): FolderNode[] {
  const rows: FolderNode[] = [];
  const walk = (list: FolderNode[]) => {
    for (const node of list) {
      rows.push(node);
      walk(node.children);
    }
  };
  walk(nodes);
  return rows;
}

/** Return true if `candidateId` is the same as or nested under `ancestorId`. */
export function isDescendantOf(
  folders: FolderEntry[],
  ancestorId: string,
  candidateId: string | null,
): boolean {
  if (!candidateId) return false;
  if (candidateId === ancestorId) return true;
  const byId = new Map(folders.map((f) => [f.id, f]));
  let current: string | null = candidateId;
  while (current) {
    if (current === ancestorId) return true;
    current = byId.get(current)?.parentId ?? null;
  }
  return false;
}

/** Apply a drag-drop move locally before the server round-trip. */
export function applyFolderMove(
  folders: FolderEntry[],
  folderId: string,
  target: DropTarget,
): FolderEntry[] {
  const moving = folders.find((f) => f.id === folderId);
  if (!moving) return folders;

  const resolvedParentId = target.parentId;
  if (resolvedParentId && isDescendantOf(folders, folderId, resolvedParentId)) return folders;

  const without = folders.filter((f) => f.id !== folderId);
  const siblings = without
    .filter((f) => f.parentId === resolvedParentId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  let insertIndex = siblings.length;
  if (target.beforeFolderId) {
    const idx = siblings.findIndex((f) => f.id === target.beforeFolderId);
    if (idx >= 0) insertIndex = idx;
  }

  const moved: FolderEntry = { ...moving, parentId: resolvedParentId };
  const reordered = [...siblings.slice(0, insertIndex), moved, ...siblings.slice(insertIndex)];
  const sortById = new Map<string, number>();
  reordered.forEach((f, i) => sortById.set(f.id, i * 10));

  return without
    .map((f) => (sortById.has(f.id) ? { ...f, sortOrder: sortById.get(f.id)! } : f))
    .concat([{ ...moved, sortOrder: sortById.get(moved.id)! }]);
}

/** Build a placeholder folder entry for optimistic create UI. */
export function buildOptimisticFolder(
  folders: FolderEntry[],
  name: string,
  parentId: string | null,
  tempId: string,
): FolderEntry {
  const siblings = folders.filter((f) => f.parentId === parentId);
  const maxSort = siblings.reduce((max, folder) => Math.max(max, folder.sortOrder), -10);
  return {
    id: tempId,
    name,
    parentId,
    sortOrder: maxSort + 10,
    hasLinks: false,
  };
}

export type DropPosition = "before" | "after" | "into";

/** Translate a hover position over a target folder into a concrete DropTarget. */
export function resolveDropTarget(
  folders: FolderEntry[],
  targetNode: FolderEntry,
  position: DropPosition,
): DropTarget {
  if (position === "into") {
    return { parentId: targetNode.id, beforeFolderId: null, intent: "into" };
  }

  const siblings = folders
    .filter((f) => f.parentId === targetNode.parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  const index = siblings.findIndex((f) => f.id === targetNode.id);

  if (position === "before") {
    return { parentId: targetNode.parentId, beforeFolderId: targetNode.id, intent: "before" };
  }
  const next = index >= 0 ? siblings[index + 1] : undefined;
  return {
    parentId: targetNode.parentId,
    beforeFolderId: next ? next.id : null,
    intent: "after",
  };
}

export interface FolderMatch {
  kind: "folder";
  folder: FolderNode;
}

export interface FileMatch {
  kind: "file";
  file: FolderLink;
  folder: FolderNode;
}

export interface SearchResults {
  folders: FolderMatch[];
  files: FileMatch[];
  total: number;
}

/** Case-insensitive search across folder names and file names. */
export function searchFoldersAndFiles(
  folders: FolderEntry[],
  filesByFolderId: Record<string, FolderLink[]>,
  rawQuery: string,
): SearchResults {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return { folders: [], files: [], total: 0 };

  const nodes = flattenFolderTree(buildFolderTree(folders));
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const folderMatches: FolderMatch[] = nodes
    .filter((n) => n.name.toLowerCase().includes(query))
    .map((folder) => ({ kind: "folder" as const, folder }));

  const fileMatches: FileMatch[] = [];
  for (const [folderId, links] of Object.entries(filesByFolderId)) {
    const folder = nodeById.get(folderId);
    if (!folder) continue;
    for (const file of links) {
      if (file.name.toLowerCase().includes(query)) {
        fileMatches.push({ kind: "file", file, folder });
      }
    }
  }

  folderMatches.sort((a, b) => a.folder.name.localeCompare(b.folder.name));
  fileMatches.sort((a, b) => a.file.name.localeCompare(b.file.name));

  return {
    folders: folderMatches,
    files: fileMatches,
    total: folderMatches.length + fileMatches.length,
  };
}

export function folderHasChildren(folderId: string, folders: FolderEntry[]): boolean {
  return folders.some((f) => f.parentId === folderId);
}

export function folderCanDelete(folder: FolderEntry, folders: FolderEntry[]): boolean {
  return !folder.hasLinks && !folderHasChildren(folder.id, folders);
}
