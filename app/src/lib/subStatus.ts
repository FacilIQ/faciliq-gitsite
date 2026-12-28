/*
 * A project's sub status: the organization's own label next to the project status. The classic endpoint
 * /b/projectSubStatus reads and writes it and checks every rule (who may view, who may change, the
 * list's admins). Rules: docs/sub-statuses.md in faciliq-relate-apps.
 */
export interface SubStatusOption { id: string; name: string; archived?: boolean }
export interface ProjectSubStatus { current: SubStatusOption | null; canEdit: boolean; options: SubStatusOption[] }
export interface SubStatusItem { id: string; name: string; sortOrder: number | null; archived: boolean; inUse?: boolean }

export class SubStatusError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

const URL_BASE = '/b/projectSubStatus'

async function call<T>(params: Record<string, string>, body?: object): Promise<T> {
  const res = await fetch(`${URL_BASE}?${new URLSearchParams(params)}`, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : { cache: 'no-store' })
  const json = await res.json().catch(() => null)
  if (!json?.ok) throw new SubStatusError(json?.error || `The sub status request failed (HTTP ${res.status}).`, res.status)
  return json
}

export const readSubStatus = (projectId: string) => call<ProjectSubStatus>({ action: 'project', projectId })
export const setSubStatus = (projectId: string, subStatusId: string) => call({ action: 'set' }, { projectId, subStatusId })
/** The project a conversion made takes the original's sub status. */
export const carrySubStatus = (projectId: string, sourceId: string) => call({ action: 'carry' }, { projectId, sourceId })

export const readSubStatusList = () => call<{ items: SubStatusItem[] }>({ action: 'list' }).then(d => d.items)
export const saveSubStatusList = (items: SubStatusItem[]) => call<{ items: SubStatusItem[] }>({ action: 'saveList' }, { items }).then(d => d.items)
export const deleteSubStatus = (id: string) => call<{ items: SubStatusItem[] }>({ action: 'delete' }, { id }).then(d => d.items)
