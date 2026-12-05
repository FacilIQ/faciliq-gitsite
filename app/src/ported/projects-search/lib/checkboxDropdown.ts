/** Case-insensitive contains match for checkbox-dropdown typeahead. */
export function filterCheckboxOptions<T extends { label: string }>(options: T[], query: string): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return options;
  return options.filter((option) => option.label.toLowerCase().includes(needle));
}

export interface CheckboxChoice {
  selected: string[];
  excluded: string[];
}

/** Checking a value includes it and stops excluding it. */
export function toggleIncluded(choice: CheckboxChoice, value: string): CheckboxChoice {
  return choice.selected.includes(value)
    ? { selected: choice.selected.filter((item) => item !== value), excluded: choice.excluded }
    : { selected: [...choice.selected, value], excluded: choice.excluded.filter((item) => item !== value) };
}

/** Excluding a value unchecks it. */
export function toggleExcluded(choice: CheckboxChoice, value: string): CheckboxChoice {
  return choice.excluded.includes(value)
    ? { selected: choice.selected, excluded: choice.excluded.filter((item) => item !== value) }
    : { selected: choice.selected.filter((item) => item !== value), excluded: [...choice.excluded, value] };
}

export function formatSelectedLabel(
  choice: CheckboxChoice,
  placeholder: string,
  options: Array<{ value: string; label: string }>,
): string {
  const labelOf = (value: string) => options.find((option) => option.value === value)?.label ?? value;
  const { selected, excluded } = choice;
  if (selected.length === 0 && excluded.length === 0) return placeholder;
  if (excluded.length === 0) return selected.length === 1 ? labelOf(selected[0]) : `${selected.length} selected`;
  if (selected.length === 0) return excluded.length === 1 ? `Not ${labelOf(excluded[0])}` : `${excluded.length} excluded`;
  return `${selected.length} selected, ${excluded.length} excluded`;
}
