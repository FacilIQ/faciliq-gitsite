const EMPTY_COLLECTION_TEXT = new Set(["[]", "{}", "null", "undefined"]);

/** True when a cell/filter value is a real name, not an empty-list leftover. */
export function usableDisplayText(value: string | null | undefined): value is string {
  const text = value?.trim() ?? "";
  return text !== "" && !EMPTY_COLLECTION_TEXT.has(text);
}

/** Relate record ids look like `111000__148743` and should never appear in chips. */
export function looksLikeRecordId(value: string): boolean {
  return /\d__\d/.test(value);
}

export function usableFilterLabel(id: string, label: string | null | undefined): string {
  const text = label?.trim() ?? "";
  if (!usableDisplayText(text) || text === id || looksLikeRecordId(text)) return "";
  return text;
}
