import type { ReactNode } from 'react'

/**
 * Tone maps to a palette status color: 700 text on 100 background.
 *   good = green, pending = yellow, alert = red, warning = orange, info = blue,
 *   accent = purple, brand = Argentina Blue, neutral = house line/muted.
 */
export type PillTone = 'good' | 'pending' | 'alert' | 'warning' | 'info' | 'accent' | 'brand' | 'neutral'

export function Pill({ tone = 'neutral', children, title }: { tone?: PillTone; children: ReactNode; title?: string }) {
  return (
    <span className={`pill pill--${tone}`} title={title}>
      {children}
    </span>
  )
}

/*
 * Only the documented house status colors (vendor status: approved / pending / not
 * approved). Project and other status maps are an open style question, so every other
 * status renders neutral unless the page passes `tone` explicitly.
 */
const STATUS_TONES: Record<string, PillTone> = {
  approved: 'good',
  pending: 'pending',
  'not approved': 'alert',
}

export function StatusBadge({ status, tone }: { status: string; tone?: PillTone }) {
  const resolved = tone || STATUS_TONES[status.trim().toLowerCase()] || 'neutral'
  return <Pill tone={resolved}>{status}</Pill>
}

export default Pill
