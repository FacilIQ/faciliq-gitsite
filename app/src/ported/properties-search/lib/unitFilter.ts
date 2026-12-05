import type { Property, UnitTreeNode } from "../types";

export const ALL_UNITS = "";
export const UNASSIGNED_UNITS = "__unassigned__";

export function findUnitNode(tree: UnitTreeNode[], unitId: string): UnitTreeNode | null {
  for (const node of tree) {
    if (node.id === unitId) return node;
    const nested = findUnitNode(node.children, unitId);
    if (nested) return nested;
  }
  return null;
}

export function collectDescendantIds(node: UnitTreeNode): Set<string> {
  const ids = new Set<string>([node.id]);
  for (const child of node.children) {
    for (const id of collectDescendantIds(child)) {
      ids.add(id);
    }
  }
  return ids;
}

export function propertyMatchesUnit(
  property: Property,
  selectedUnitId: string,
  unitTree: UnitTreeNode[],
): boolean {
  if (selectedUnitId === ALL_UNITS) return true;
  if (selectedUnitId === UNASSIGNED_UNITS) return property.unitPath.length === 0;

  const node = findUnitNode(unitTree, selectedUnitId);
  const allowedIds = node ? collectDescendantIds(node) : new Set([selectedUnitId]);
  return property.unitPath.some((unit) => allowedIds.has(unit.id));
}

export interface UnitOption {
  id: string;
  label: string;
  depth: number;
}

export function flattenUnitTree(nodes: UnitTreeNode[], depth = 0): UnitOption[] {
  const options: UnitOption[] = [];
  for (const node of nodes) {
    options.push({
      id: node.id,
      label: node.name,
      depth,
    });
    options.push(...flattenUnitTree(node.children, depth + 1));
  }
  return options;
}

export function spreadLevelsForTable(property: Property): Record<string, unknown> {
  return {
    ...property,
    ...property.levels,
  };
}
