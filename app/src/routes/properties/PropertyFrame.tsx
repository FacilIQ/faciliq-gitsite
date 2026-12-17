import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../../components/Icon'
import { PropertyHeader } from '../../components/RecordHeader'
import type { RecordData } from '../../lib/fields'
import useMaestro from '../../lib/useMaestro'
import { Tabs } from '../../ui'
import { PropertyRecordLinks } from '../../components/RecordLinks'
import { SUMMARY_TAB, propertyTabs, propertyTitle, tabBar, tabForLabel } from './propertyTabs'

/**
 * The classic record page around a page opened from a property (an entry, a claim, a site
 * evaluation): the record name bar, the property header and the record tabs, flush to the page
 * box, with the page below the tabs. A tab click opens that tab on the property page.
 */
export default function PropertyFrame({ recordId, tab, children }: {
  recordId: string
  /** The property tab this page belongs to (the form name); none is marked when no tab matches. */
  tab?: string
  children: ReactNode
}) {
  const navigate = useNavigate()
  const { data } = useMaestro<RecordData>(recordId ? 'record' : null, { recordId })
  const tabs = data ? propertyTabs(data.forms ?? [], data.tabs) : []
  const active = tab && tabs.some(t => t.id === tab && !t.hidden) ? tab : ''

  const pathOf = (id: string) => {
    const base = `/properties/${encodeURIComponent(recordId)}`
    return id === SUMMARY_TAB ? base : `${base}?tab=${encodeURIComponent(id)}`
  }

  return (
    <div className="ph-page">
      <div className="ph-titlebar">
        <h1 className="ph-name">
          <Icon name="clipboard" size={24} />
          {data ? propertyTitle(data.info ?? null, recordId) : 'Property'}
        </h1>
        <PropertyRecordLinks recordId={recordId} tabFor={label => { const t = tabForLabel(tabs, label); return t ? pathOf(t) : '' }} />
      </div>
      <PropertyHeader recordId={recordId} />
      <div className="ph-nav">
        {tabs.length > 0 && <Tabs tabs={tabBar(tabs)} value={active} onChange={t => navigate(pathOf(t))} label="Property sections" />}
        <div className="ph-body">{children}</div>
      </div>
    </div>
  )
}
