import { SearchEntityType, SearchResultItem } from "../../shared/contract";

const STORAGE_KEY = "faciliq.omniSearch.recents";
const MAX_RECENTS = 5;

interface StoredRecent extends SearchResultItem {}

function readRaw(): StoredRecent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_e) {
    return [];
  }
}

function writeRaw(items: StoredRecent[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_RECENTS)));
  } catch (_e) {
    // ignore quota / private mode
  }
}

export function readRecents(): StoredRecent[] {
  return readRaw().slice(0, MAX_RECENTS);
}

export function addRecent(item: SearchResultItem): void {
  const key = item.type + ":" + item.id;
  const next = [item, ...readRaw().filter((r) => r.type + ":" + r.id !== key)];
  writeRaw(next);
}

export type { SearchEntityType };
