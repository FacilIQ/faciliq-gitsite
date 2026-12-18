import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { SessionProvider } from './session'
import './styles.css'
import { BASENAME } from './lib/base'
import { installClassicSiteLinks } from './lib/classicSiteLinks'

installClassicSiteLinks()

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
