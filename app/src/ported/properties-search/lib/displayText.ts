const EMPTY_COLLECTION_TEXT = new Set(["[]", "{}", "null", "undefined"]);

/** True when a cell/filter value is a real name, not an empty-list leftover. */
export function usableDisplayText(value: string | null | undefined): value is string {
  const text = value?.trim() ?? "";
  return text !== "" && !EMPTY_COLLECTION_TEXT.has(text);
}
