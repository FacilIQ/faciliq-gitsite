import type { HTMLAttributes, ReactNode } from 'react'

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode
  actions?: ReactNode
  /** Drop the body padding (for a full-bleed table). */
  flush?: boolean
}

/** White card, 1px line border, 12px radius. */
export default function Card({ title, actions, flush, className, children, ...rest }: CardProps) {
  return (
    <section {...rest} className={['card', flush ? 'card--flush' : '', className || ''].filter(Boolean).join(' ')}>
      {(title || actions) && (
        <header className="card__head">
          {title && <h2 className="card__title">{title}</h2>}
          {actions && <div className="card__actions">{actions}</div>}
        </header>
      )}
      <div className="card__body">{children}</div>
    </section>
  )
}
