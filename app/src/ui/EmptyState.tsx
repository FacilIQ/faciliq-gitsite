import type { ReactNode } from 'react'
import Icon from '../components/Icon'

export default function EmptyState({ title, message, icon = 'inbox', action }: {
  title: string
  message?: ReactNode
  icon?: string
  action?: ReactNode
}) {
  return (
    <div className="state">
      <span className="state__icon"><Icon name={icon} size={28} /></span>
      <p className="state__title">{title}</p>
      {message && <p className="state__message">{message}</p>}
      {action && <div className="state__action">{action}</div>}
    </div>
  )
}
