import type { ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import type { NavItem, Session } from '../api'
import { ADMIN_ONLY_IDS, STAFF_NAV, flattenNav, isAdmin, navFor } from '../nav'
import { Card, EmptyState, PageHeader } from '../ui'
import ComingSoon from './ComingSoon'
import Home from './Home'
import NotFound from './NotFound'

/*
 * The route table. Built pages are listed in BUILT by path; every other path from the
 * navigation (the static staff list plus anything the server's nav adds) renders
 * ComingSoon with its label. Unknown paths render NotFound.
 */
const BUILT: Record<string, () => ReactNode> = {
  '/': () => <Home />,
}

function NotAllowed({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card>
        <EmptyState icon="shield" title="Not available" message="Your account cannot open this page." />
      </Card>
    </>
  )
}

/** Paths are matched as-is; strip a trailing slash so '/rm/' and '/rm' are one route. */
function normalize(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

export default function AppRoutes({ session }: { session: Session | null }) {
  const admin = isAdmin(session)
  const visible = navFor(session)

  // Every route we know: the visible nav first (so the server's labels win), then the
  // static list (so deep links work even when the server's nav omits one).
  const byPath = new Map<string, NavItem>()
  for (const item of [...flattenNav(visible), ...flattenNav(STAFF_NAV)]) {
    const p = normalize(item.path)
    if (!byPath.has(p)) byPath.set(p, item)
  }
  const visiblePaths = new Set(flattenNav(visible).map(i => normalize(i.path)))

  return (
    <Routes>
      {[...byPath.entries()].map(([path, item]) => {
        // Admin-only static items stay guarded unless the server's nav grants them.
        const guarded = ADMIN_ONLY_IDS.has(item.id) && !admin && !visiblePaths.has(path)
        const element = guarded
          ? <NotAllowed title={item.label} />
          : BUILT[path] ? BUILT[path]() : <ComingSoon title={item.label} />
        return <Route key={path} path={path} element={element} />
      })}
      {!byPath.has('/') && <Route path="/" element={<Home />} />}
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
