/*
 * Property asset and building management: the classic Property Summary's writes.
 *
 * The tree and who may manage it come from the Maestro (`assetTree`, the classic page's own tree
 * builder and Property Actions rule). Every write goes to the classic endpoints the classic page
 * calls, with its parameters, so the platform side (post-saves, default asset population) behaves
 * as on the classic page.
 */
import { maestroGet } from '../../api'

export interface TreeAsset {
  asset: string
  assetName: string
  assetId: string
  defaultAssetId: string
  csiCodes: string
  glCode: string
  rmGlCode: string
}

export interface TreeGroup {
  group: string
  buildingId: string
  locations: Array<{
    location: string | null
    realLocation: string
    sections: Array<{ section: string; assets: TreeAsset[] }>
  }>
}

export interface AssetTree {
  canView: boolean
  canManage: boolean
  tree: { propertyId: string; groups: TreeGroup[] } | null
  buildings: Array<{ id: string; name: string; archived: boolean }>
  category: { value: string; label: string } | null
  unit: { id: string; name: string } | null
}

export interface DefaultAsset {
  id: string
  assetName: string
  section: string
  location: string
}

export interface UnitNode {
  unitId: string
  unitName: string
  subUnits?: UnitNode[]
}

export const getAssetTree = (recordId: string) => maestroGet<AssetTree>('assetTree', { recordId })

async function classic(path: string, params: Record<string, string>): Promise<string> {
  let res: Response
  try {
    res = await fetch(`${path}?${new URLSearchParams(params)}`, { credentials: 'include', cache: 'no-store' })
  } catch {
    throw new Error('Could not reach the server. Check your connection.')
  }
  const body = await res.text()
  if (!res.ok) throw new Error(`The request was not saved (HTTP ${res.status}).`)
  return body
}

const assets = (params: Record<string, string>) => classic('/b/propertyAssets', params)
const buildings = (params: Record<string, string>) => classic('/b/buildings', params)

export async function defaultAssetsList(propertyId: string): Promise<DefaultAsset[]> {
  const text = await assets({ action: 'getDefaultAssetsList', propertyId })
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('The asset list did not load.')
  }
}

/** Classic "Add Asset to <section>": a new asset from a default asset, filed under the section. */
export const addAsset = (p: {
  propertyId: string; defaultAssetId: string; buildingId: string; sectionName: string; locationName: string; newName: string
}) => assets({ action: 'addAsset', ...p, editOnly: 'true' })

export const renameAsset = (propertyId: string, assetId: string, newName: string) =>
  assets({ action: 'editDisplayName', newName, propertyId, assetId })

export const hideAsset = (propertyId: string, assetId: string) => assets({ action: 'hideAsset', propertyId, assetId })

/** Mark as Current / Acquisition / Disposition / Dead Deal: a Property Category History entry. */
export const changeCategory = (propertyId: string, newCategory: string) =>
  assets({ action: 'changeCategory', propertyId, newCategory })

export async function unitHierarchy(): Promise<UnitNode[]> {
  const text = await classic('/b/unitHierarchyEvents', { action: 'getHierarchy' })
  try {
    return JSON.parse(text).data || []
  } catch {
    throw new Error('The unit list did not load.')
  }
}

export async function moveProperty(propertyId: string, newUnit: string): Promise<void> {
  const text = await assets({ action: 'changeUnit', propertyId, newUnit })
  if (text.trim() !== 'Success') throw new Error('The property was not moved.')
}

export const addBuilding = (propertyId: string, buildingName: string) =>
  buildings({ action: 'addBuilding', propertyId, buildingName })

/** Classic asks first: a building with projects on its assets is archived, any other is deleted. */
export async function removeBuildingCheck(propertyId: string, buildingId: string): Promise<{ message: string; archive: boolean }> {
  const message = (await buildings({ action: 'removeBuildingDataCheck', propertyId, buildingId })).trim()
  return { message, archive: message.includes('protected data') }
}

export async function archiveBuilding(propertyId: string, buildingId: string): Promise<void> {
  const text = await buildings({ action: 'archiveBuilding', propertyId, buildingId })
  if (text.trim() !== 'ARCHIVE') throw new Error('The building was not archived.')
}

export async function deleteBuilding(propertyId: string, buildingId: string): Promise<void> {
  const text = await buildings({ action: 'deleteBuilding', propertyId, buildingId })
  if (text.trim() !== 'DELETE') throw new Error('The building was not deleted.')
}
