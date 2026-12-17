import { useEffect, type ReactNode } from 'react'

/** Page title row. Also sets the document title. */
export default function PageHeader({ title, subtitle, actions, documentTitle }: {
  title: string
  /** The browser tab's name, when it says more than the page title. */
  documentTitle?: string
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  useEffect(() => {
    document.title = `${documentTitle || title} · FacilIQ`
  }, [title, documentTitle])

  return (
    <header className="page-header">
      <div className="page-header__text">
        <h1 className="page-header__title">{title}</h1>
        {subtitle && <p className="page-header__subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  )
}
