/**
 * A stored Shared Links URL as an href: only http(s) links and platform downloads open;
 * anything else shows as plain text ('' here).
 */
export function safeHref(url: string | undefined | null): string {
  const u = (url || '').trim()
  return /^https?:\/\//i.test(u) || u.startsWith('/download/') ? u : ''
}
