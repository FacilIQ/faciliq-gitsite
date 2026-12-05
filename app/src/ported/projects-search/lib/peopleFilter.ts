import type { ProjectPerson, ProjectTableRow } from "../types";
import { usableDisplayText } from "./displayText";

export interface PersonOption {
  id: string;
  label: string;
}

export function personLabel(person: Pick<ProjectPerson, "name" | "title">): string {
  const name = person.name.trim();
  const title = person.title.trim();
  return title ? `${name} · ${title}` : name;
}

export function collectPeopleOptions(rows: ProjectTableRow[]): PersonOption[] {
  const byId = new Map<string, { name: string; titles: Set<string> }>();

  for (const row of rows) {
    for (const person of row.people ?? []) {
      const id = person.id?.trim();
      const name = person.name?.trim();
      if (!id || !usableDisplayText(name)) continue;
      const current = byId.get(id) ?? { name, titles: new Set<string>() };
      if (person.title?.trim()) current.titles.add(person.title.trim());
      byId.set(id, current);
    }
  }

  return [...byId.entries()]
    .map(([id, value]) => ({
      id,
      label: personLabel({ name: value.name, title: [...value.titles].join(", ") }),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function projectMatchesPeople(row: ProjectTableRow, selectedPeopleIds: string[]): boolean {
  if (selectedPeopleIds.length === 0) return true;
  const selected = new Set(selectedPeopleIds);
  return (row.people ?? []).some((person) => selected.has(person.id));
}
