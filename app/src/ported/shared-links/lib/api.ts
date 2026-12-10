// Shared Links page writes, ported from faciliq-relate-apps
// apps/merge-reports/bundled/shared-links-preact (src/lib/api.ts). Same functions and return values
// as the classic client; port change: the calls go to the Maestro's Shared Links actions
// (sharedLinksSave, one op each, and sharedLinksUpload, multipart), which answer the whole page and
// the id of what they created (createdId), so the created or changed folder / file is read out of
// that page.

import { ApiError, maestroPost } from "../../../api";
import type { FolderEntry, FolderLink } from "../types";

interface PageData {
  pageId: string;
  pageName: string;
  folders: FolderEntry[];
  filesByFolderId: Record<string, FolderLink[]>;
  /** The folder or link the write created ("" when it created none). */
  createdId?: string;
}

/** The last page the Maestro answered (or the page the app opened with): which folder held a file. */
let last: PageData | null = null;

export function rememberPage(page: PageData): void {
  last = page;
}

function folderOf(page: PageData, id: string): FolderEntry {
  const f = page.folders.find((x) => x.id === id);
  if (!f) throw new Error("Server did not return folder");
  return f;
}

function fileOf(page: PageData, id: string): FolderLink {
  for (const list of Object.values(page.filesByFolderId)) {
    const f = list.find((x) => x.fileId === id);
    if (f) return f;
  }
  throw new Error("Server did not return file");
}

function folderHolding(page: PageData | null, fileId: string): string {
  for (const [folderId, list] of Object.entries(page?.filesByFolderId || {})) {
    if (list.some((f) => f.fileId === fileId)) return folderId;
  }
  return "";
}

async function save(pageId: string, op: string, body: Record<string, unknown>): Promise<PageData> {
  const page = await maestroPost<PageData>("sharedLinksSave", { pageId, op, ...body });
  last = page;
  return page;
}

async function upload(pageId: string, q: Record<string, string>, file: File): Promise<PageData> {
  const body = new FormData();
  body.append("file", file, file.name);
  let res: Response;
  try {
    res = await fetch("/b/faciliqMaestro?" + new URLSearchParams({ action: "sharedLinksUpload", pageId, ...q }), {
      method: "POST",
      credentials: "same-origin",
      body,
    });
  } catch {
    throw new ApiError("Could not reach the server. Check your connection.", { code: "NETWORK" });
  }
  let j: { ok?: boolean; data?: PageData; error?: string; detail?: string } | null = null;
  try {
    j = await res.json();
  } catch {
    j = null;
  }
  if (!j || j.ok !== true || !j.data) {
    throw new ApiError(j?.detail || `Upload failed (HTTP ${res.status}).`, { code: j?.error || "REQUEST_FAILED", status: res.status });
  }
  last = j.data;
  return j.data;
}


export async function addFolder(pageId: string, name: string, parentFolderId: string | null): Promise<FolderEntry> {
  const page = await save(pageId, "folderAdd", { name, parentFolderId: parentFolderId || "" });
  return folderOf(page, page.createdId || "");
}

export async function editFolder(pageId: string, folderId: string, name: string): Promise<FolderEntry> {
  return folderOf(await save(pageId, "folderRename", { folderId, name }), folderId);
}

export async function deleteFolder(pageId: string, folderId: string): Promise<void> {
  await save(pageId, "folderDelete", { folderId });
}

export async function moveFolder(
  pageId: string,
  folderId: string,
  parentFolderId: string | null,
  beforeFolderId: string | null,
): Promise<FolderEntry> {
  const page = await save(pageId, "folderMove", { folderId, parentFolderId: parentFolderId ?? "", beforeFolderId: beforeFolderId ?? "" });
  return folderOf(page, folderId);
}

export async function addWebLink(pageId: string, folderId: string, name: string, url: string): Promise<FolderLink> {
  const page = await save(pageId, "linkAdd", { folderId, name, url });
  return fileOf(page, page.createdId || "");
}

export async function editWebLink(pageId: string, fileId: string, folderId: string, name: string, url: string): Promise<FolderLink> {
  return fileOf(await save(pageId, "linkEdit", { fileId, folderId, name, url }), fileId);
}

export async function editFileName(pageId: string, fileId: string, folderId: string, name: string): Promise<FolderLink> {
  return fileOf(await save(pageId, "linkEdit", { fileId, folderId, name }), fileId);
}

export async function deleteFile(pageId: string, fileId: string): Promise<string> {
  const folderId = folderHolding(last, fileId);
  await save(pageId, "linkDelete", { fileId });
  return folderId;
}

export async function uploadFile(pageId: string, folderId: string, name: string, file: File): Promise<FolderLink> {
  const page = await upload(pageId, { folderId, name }, file);
  return fileOf(page, page.createdId || "");
}

export async function uploadFileEdit(pageId: string, fileId: string, folderId: string, name: string, file: File): Promise<FolderLink> {
  return fileOf(await upload(pageId, { fileId, folderId, name }, file), fileId);
}
