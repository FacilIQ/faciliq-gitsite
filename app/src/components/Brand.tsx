/**
 * The FacilIQ logo, the same artwork as the classic site's top bar (94 x 34), inlined so no
 * request leaves this host. "Facil" and "IQ" are separate groups so each screen can set
 * their fill: the top bar uses the classic black and white, light and dark screens recolor.
 */
export default function Brand({ compact = false }: { compact?: boolean }) {
  const scale = compact ? 1 : 1.4
  return (
    <div className={`brand${compact ? ' brand--compact' : ''}`}>
      <svg
        className="brand__logo"
        width={Math.round(94 * scale)}
        height={Math.round(34 * scale)}
        viewBox="0 0 94 34"
        role="img"
        aria-label="FacilIQ"
      >
        <g className="brand__name">
          <path d="M5.8,6.9h12.7v3.2h-9v5.1h7.3v3.2H9.5V26H5.8V6.9z" />
          <path d="M27.3,24.4c-1,1.2-2.2,2.1-4,2.1c-2.5,0-4.4-1.8-4.4-4c0-2.6,1.9-4.8,8.4-5v-0.3c0-1.9-0.8-2.7-2.8-2.7c-1.4,0-3.2,0.6-4.7,1.5l-0.7-2.9c1.4-0.9,3.6-1.6,5.9-1.6c4.4,0,6,1.9,5.9,5.8v5.1c0,1.1,0.2,1.2,1.3,1.3l-0.3,2.7c-2.7,0.3-4-0.5-4.5-1.9L27.3,24.4L27.3,24.4z M27.3,19.4c-3.5,0.4-4.8,1.1-4.8,2.6c0,1.1,0.8,1.8,2.1,1.8c1.1,0,2-0.5,2.7-1.2L27.3,19.4L27.3,19.4z" />
          <path d="M40.6,26.5c-4.6,0-7.3-2.9-7.3-7.5s3-7.6,7.4-7.6c1.9,0,3.6,0.4,4.9,1.2l-0.8,2.9c-1.2-0.7-2.5-1.1-3.8-1.1c-2.6,0-4,1.8-4,4.5c0,2.9,1.6,4.6,4,4.6c1.5,0,2.8-0.4,3.9-1.1l0.6,2.9C44.2,26.1,42.5,26.5,40.6,26.5L40.6,26.5L40.6,26.5z" />
          <path d="M49.6,9.4c-1.4,0-2.2-0.9-2.2-2.2S48.2,5,49.6,5s2.2,0.9,2.2,2.2S51,9.4,49.6,9.4z M47.8,26V12l3.6-0.5V26H47.8z" />
          <path d="M54.6,26V5.6l3.6-0.5v21H54.6L54.6,26z" />
        </g>
        <g className="brand__iq">
          <path d="M61.7,26V6.9h4.9V26C66.6,26,61.7,26,61.7,26z" />
          <path d="M90.2,27l-1.9,4l-8.5-4.5c-0.1,0-0.2,0-0.4,0c-5.7,0-10-3.5-10-10c0-6.1,4.3-10.1,10-10.1s10,3.5,10,9.9c0,3.8-1.8,6.7-4.5,8.4L90.2,27C90.2,27,90.2,27,90.2,27z M79.4,10.4c-3.2,0-5.1,2.4-5.1,6s1.9,6.2,5.2,6.2s5.1-2.5,5.1-6.1S82.6,10.4,79.4,10.4z" />
        </g>
      </svg>
    </div>
  )
}
