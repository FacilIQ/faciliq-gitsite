import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { SessionProvider } from './session'
import './styles.css'
import { BASENAME } from './lib/base'
import { installClassicSiteLinks } from './lib/classicSiteLinks'

installClassicSiteLinks()

// A tab opened before a publish still runs the old build, whose page files the publish renamed, so
// opening a page it has not loaded yet fails and nothing appears. Reload once (per 30 s) to get the
// new build instead.
window.addEventListener('vite:preloadError', event => {
  try {
    const key = 'faciliq.staleBuildReload'
    if (Date.now() - Number(sessionStorage.getItem(key) || 0) < 30000) return
    sessionStorage.setItem(key, String(Date.now()))
    event.preventDefault()
    location.reload()
  } catch {
    /* storage blocked: leave the error to the page */
  }
})

// Routes live under /spa/ (see lib/base.ts): the platform serves the app at "/" and "/spa/*" only.
// A visit to "/" or any other root path moves to the same path under /spa/.
if (BASENAME && stripBaseless(window.location.pathname)) {
  window.history.replaceState(null, '', BASENAME + window.location.pathname + window.location.search + window.location.hash)
}
function stripBaseless(p: string): boolean {
  return !(p === BASENAME || p.startsWith(BASENAME + '/'))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={BASENAME || undefined}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
)
