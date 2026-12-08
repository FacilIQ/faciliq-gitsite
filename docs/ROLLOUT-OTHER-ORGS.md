# Running the SPA on another org

The SPA bundle is the same for every org. It names no org host and carries no record, form, report or module ids. Everything that differs by org comes from the FacilIQ Maestro endpoint on that org.

## What comes from the Maestro

| What | Where | If the org is not set up |
| --- | --- | --- |
| Classic site origin (links that open classic pages) | `session.classicOrigin`, from the platform's request domain and the org's default domain | Before sign-in the SPA guesses it from the GitSite host name |
| Form manifests (layout, labels, options, field controls) | `manifests` action, version in `session.manifestVersion`, kept in the browser by version | Editors and lists fall back to raw fields |
| Reports > Other modules, Settings classic links, Billing module | per-org table in the Maestro | No modules, no classic links for those items, Billing shows "Not set up" |
| Query wiring | the Maestro's `bluestep.json` (`targets.<org>.queries` where an id differs) | The Maestro cannot read the form |

## What an org needs

1. **GitSite host and webhook.** A GitSite on the org that serves this repo (same repo, same `main`), and the push webhook with that site's secret. Proxy `/b/`, `/shared/`, `/gql` and the other platform paths to the org, as on Config.
2. **Maestro script on the org.** Created on the platform (new artifacts are never created from the repo), then a `targets.<org>` entry in the Maestro's `bluestep.json`.
3. **Maestro query wiring.** Run the Maestro's read-only wiring resolver for the org. It prints the `targets.<org>.queries` override when a multi-entry report id differs, and fails when a form or its report is missing. Commit the override, then run `provision.mjs` for the org.
4. **Form manifests.** Run the Maestro's manifest generator against the org's classic host, commit the new set, rebuild.
5. **Classic ids.** Add the org's module and Settings page ids to the Maestro's per-org table (read from the org's classic menus).
6. **Deploy and verify.** Deploy the Maestro to the org, then check the session answer names the org's classic origin and a manifest version.

## Releases

Config's GitSite builds `main`. Every other org's GitSite builds `release` (Git Ref on the site's edit page). A push to `main` goes live on Config only; to ship it to the other orgs, fast-forward `release`: `git push origin main:release`. Deploy any Maestro change those orgs need first. To roll an org back, set its Git Ref to an older commit and press Pull.

## Checklist

- [ ] GitSite host serves the current `main`; webhook delivers
- [ ] Maestro script exists on the org; `targets.<org>` added
- [ ] Wiring resolver exits 0; override committed if any id differs
- [ ] `provision.mjs` run for the org; field access verified
- [ ] Form manifests generated for the org; Maestro rebuilt
- [ ] Classic module and Settings page ids added for the org
- [ ] Maestro deployed to the org; `verify-app.mjs` output pasted
- [ ] Session answer: `classicOrigin` is the org's classic site; `manifestVersion` is not empty
- [ ] Click-through as a super and a top level admin: Home, a property (Assets, Building systems, Budget summary), a project, Action Items, Reports > Other (a module page and its header sort), Settings; classic links open the org's classic site
- [ ] Approval cards match classic for the org

Config is the only org set up today. No other org gets the SPA until every box above is checked for it.
