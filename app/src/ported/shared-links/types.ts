export interface FolderLink {
  fileId: string;
  name: string;
  date: string;
  type: string;
  url: string;
}

export interface FolderEntry {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  hasLinks: boolean;
}

export interface FolderNode extends FolderEntry {
  children: FolderNode[];
  depth: number;
  path: string;
}

export interface SlPayload {
  pageId: string;
  pageName: string;
  allowEdit: boolean;
  folders: FolderEntry[];
  filesByFolderId: Record<string, FolderLink[]>;
  error: string | null;
}

export type DropIntent = "before" | "into" | "after";

export interface DropTarget {
  parentId: string | null;
  beforeFolderId: string | null;
  intent: DropIntent;
}
