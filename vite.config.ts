import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const repoRoot = dirname(fileURLToPath(import.meta.url))

// GitSite contract (same setup as Cobalt):
//   - Routes live at the host ROOT. The GitSite's "/" mount serves index.html for
//     "/" and for any deeper extensionless browser GET, so users never see /spa/.
//   - Assets still load from "/spa/" — the only mount that streams real files.
//     So `base` is an ASSET base: "/spa/" for the build, absolute (never "./",
//     the shell is served at arbitrary depth). Dev uses "/" so local URLs match.
//   - No dot in a route's last segment (it is treated as a file and 404s).
//   - The deploy artifact is the *committed build output at the repo root*
//     (default INDEX_PATH = "index.html"). Source lives in ./app; the build
//     emits index.html + assets/ to the repo root.
export default defineConfig(({ command }) => ({
  root: 'app',
  base: command === 'build' ? '/spa/' : '/',
  // Preact with compat: the preset aliases react, react-dom and react/jsx-runtime to
  // preact/compat, so the React-written screens and react-router run on Preact, and the
  // ported Preact apps (app/src/ported) run natively. Tailwind v4 is used only by those
  // ported apps, scoped under #ap-root with no preflight (see their styles.css).
  plugins: [preact(), tailwindcss()],
  // Third-party license banners are not shipped in the bundle (the packages carry their licenses).
  esbuild: { legalComments: 'none' },
  build: {
    // Emit the built SPA to the repository root so the zipball root IS the
    // artifact root. `emptyOutDir: false` because outDir is above `root`;
    // scripts/clean-artifact.mjs removes stale output before each build.
    outDir: resolve(repoRoot),
    emptyOutDir: false,
  },
}))
