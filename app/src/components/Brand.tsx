/**
 * The FacilIQ wordmark: a simple mark plus the product name. Text and inline SVG only, so
 * no request leaves this host. Shared by the sidebar and the sign-in screens.
 */
export default function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand${compact ? ' brand--compact' : ''}`}>
      <svg className="brand__mark" width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="7" fill="currentColor" />
        <path d="M9 20V8h10M9 14h7" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
      <span className="brand__name">
        Facil<span className="brand__iq">IQ</span>
      </span>
    </div>
  )
}
