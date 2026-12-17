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
  shown = {};
  page.folders.forEach((f) => show(f.id, f.name));
  Object.values(page.filesByFolderId).forEach((list) => list.forEach((x) => show(x.fileId, x.name, x.url)));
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

// Name and URL of each folder and link as this page shows them: an edit is refused when they hold
// something else now. Updated per item, since an answer may carry other people's changes the page does not show.
let shown: Record<string, { name: string; url?: string }> = {};

function show(id: string, name: string, url?: string): void {
  shown[id] = { name, url };
}

/** An edit of one folder or link, compared with what the page shows. */
async function edit(pageId: string, op: string, id: string, body: Record<string, unknown>): Promise<PageData> {
  try {
    return await save(pageId, op, { ...body, ...(shown[id] ? { seen: shown[id] } : {}) });
  } catch (e) {
    const now = e instanceof ApiError ? (e.data.now as { name?: string; url?: string } | undefined) : undefined;
    if (!now) throw e;
    // Saving again goes over the value named here.
    shown[id] = { ...shown[id], ...now };
    const what = [now.name !== undefined ? `renamed to "${now.name}"` : "", now.url !== undefined ? `given the URL ${now.url || "(none)"}` : ""].filter(Boolean).join(" and ");
    throw new ApiError(`Not saved. This was ${what} while you were editing. ${op === "folderRename" ? `To use "${body.name}" instead, rename it again.` : "Save again to replace it with yours."}`, { code: "CHANGED", data: { now } });
  }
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
  const f = folderOf(page, page.createdId || "");
  show(f.id, f.name);
  return f;
}

export async function editFolder(pageId: string, folderId: string, name: string): Promise<FolderEntry> {
  const f = folderOf(await edit(pageId, "folderRename", folderId, { folderId, name }), folderId);
  show(f.id, f.name);
  return f;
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
  const f = fileOf(page, page.createdId || "");
  show(f.fileId, f.name, f.url);
  return f;
}

export async function editWebLink(pageId: string, fileId: string, folderId: string, name: string, url: string): Promise<FolderLink> {
  const f = fileOf(await edit(pageId, "linkEdit", fileId, { fileId, folderId, name, url }), fileId);
  show(f.fileId, f.name, f.url);
  return f;
}

export async function editFileName(pageId: string, fileId: string, folderId: string, name: string): Promise<FolderLink> {
  const f = fileOf(await edit(pageId, "linkEdit", fileId, { fileId, folderId, name }), fileId);
  show(f.fileId, f.name, f.url);
  return f;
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
