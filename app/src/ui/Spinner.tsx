/** A small rotating ring. `label` is announced to screen readers; pass '' when decorative. */
export default function Spinner({ size = 20, label = 'Loading' }: { size?: number; label?: string }) {
  return (
    <span
      className="spinner"
      style={{ width: size, height: size }}
      role={label ? 'status' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
    />
  )
}
