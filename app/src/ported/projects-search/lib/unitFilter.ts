import type { ProjectTableRow, UnitRef, UnitTreeNode } from "../types";

export interface UnitOption {
  id: string;
  label: string;
  depth: number;
}

export function unitTreeFromPaths(paths: UnitRef[][]): UnitTreeNode[] {
  const root: UnitTreeNode[] = [];
  const byId = new Map<string, UnitTreeNode>();

  for (const path of paths) {
    let siblings = root;
    for (const unit of path) {
      let node = byId.get(unit.id);
      if (!node) {
        node = { id: unit.id, name: unit.name, children: [] };
        byId.set(unit.id, node);
        siblings.push(node);
      }
      siblings = node.children;
    }
  }

  return sortTree(root);
}

function sortTree(nodes: UnitTreeNode[]): UnitTreeNode[] {
  return [...nodes]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((node) => ({ ...node, children: sortTree(node.children) }));
}

export function flattenUnitTree(nodes: UnitTreeNode[], depth = 0): UnitOption[] {
  const options: UnitOption[] = [];
  for (const node of nodes) {
    options.push({ id: node.id, label: node.name, depth });
    options.push(...flattenUnitTree(node.children, depth + 1));
  }
  return options;
}

export function collectUnitOptions(rows: ProjectTableRow[]): UnitOption[] {
  return flattenUnitTree(unitTreeFromPaths(rows.map((row) => row.unitPath ?? [])));
}

export function projectMatchesUnits(row: ProjectTableRow, selectedUnitIds: string[]): boolean {
  if (selectedUnitIds.length === 0) return true;
  const selected = new Set(selectedUnitIds);
  return (row.unitPath ?? []).some((unit) => selected.has(unit.id));
}
