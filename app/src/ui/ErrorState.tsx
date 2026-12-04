import Icon from '../components/Icon'
import Button from './Button'

/** A failed load. Pass `onRetry` to offer "Try again". */
export default function ErrorState({ title = 'Something went wrong', message, onRetry }: {
  title?: string
  message?: string
  onRetry?: () => void
}) {
  return (
    <div className="state state--error" role="alert">
      <span className="state__icon"><Icon name="alert" size={28} /></span>
      <p className="state__title">{title}</p>
      {message && <p className="state__message">{message}</p>}
      {onRetry && (
        <div className="state__action">
          <Button variant="secondary" onClick={onRetry}>Try again</Button>
        </div>
      )}
    </div>
  )
}
