/*
 * Building systems: the classic property Building Systems page and the asset's Edit Building
 * System dialog. Reads and writes go through the Maestro (`buildingSystems`, `buildingSystemAsset`,
 * `buildingSystemSave`, `buildingSystemAdd`), which applies the property's asset rules and checks
 * every value before it writes.
 */
import { maestroPost } from '../../api'

export interface BuildingSystemRow {
  assetId: string
  /** Column header → the value the classic page prints (missing = empty). */
  cells: Record<string, string>
  qr: { target: string; image: string }
}

export interface BuildingSystemGroup {
  name: string
  columns: string[]
  rows: BuildingSystemRow[]
}

export interface AvailableAsset {
  id: string
  name: string
  location: string
  section: string
}

export interface BuildingSystemsData {
  canManage: boolean
  groups: BuildingSystemGroup[]
  available: AvailableAsset[]
}

export type BsKind = 'text' | 'tel' | 'number' | 'date' | 'select'

export interface BsField {
  key: string
  label: string
  kind: BsKind
  value: string
  options?: Array<{ value: string; label: string }>
}

export interface BuildingSystemAsset {
  assetId: string
  name: string
  hasDefaultAsset: boolean
  hideAsset: boolean
  addToBuildingSystems: boolean
  fields: BsField[]
  canManage: boolean
}

/** + Building System: mark the picked assets as building systems. */
export const addToBuildingSystems = (recordId: string, assetIds: string[]) =>
  maestroPost<{ added: string[] }>('buildingSystemAdd', { recordId, assetIds })

/** Edit Building System: the two checkboxes and the changed field values ("" clears a field). */
export const saveBuildingSystem = (recordId: string, entryId: string, values: Record<string, string | boolean>, seen: Record<string, unknown>) =>
  maestroPost<BuildingSystemAsset>('buildingSystemSave', { recordId, entryId, values, seen })
