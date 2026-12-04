# FacilIQ GitSite build ledger

Started 2026-12-04 (Fri evening), unattended weekend build. This file is the source of truth for what is done; each loop iteration reads it, does the next item, updates it.

## Ground rules (from Jerem's interview)
- Config only. Staff first, contractors next. Modern FacilIQ house style. Forms rebuilt in the SPA.
- One Maestro endpoint (`/b/faciliqMaestro`, source `apps/endpoints/faciliq-maestro` on branch `feat/gitsite-maestro`, worktree `C:\faciliq-relate-apps-gitsite`).
- Do NOT edit/redeploy existing apps, change ACLs on existing objects, switch Maestro to super, or touch other orgs. Log such needs under "Monday".
- Public repo: no secrets, no Config data in mocks, no screenshots committed.
- Never end a turn on a question: take the default, log it under "Decisions", continue.
- Test writes only on e2e fixture records.

## Status
| Area | State | Verified as |
| --- | --- | --- |
| Repo + GitSite + webhook + root mount | done | curl |
| Maestro `session` | done | super token session |
| Maestro `properties` / `record` / `form` / `probe` | done (read) | non-super staff TLA (53 props, 26 forms); contractor → 403; archived-only profiles → audience none |
| Maestro `save` | done | super token: set + clear on E2E - Test Property 1, persisted across requests; BAD_FIELDS on unknown key |
| Maestro `list` (cross-property) | done | super: projects 742 rows 4.4s, maintenanceReq 497 2.9s, approvals 655 0.2s |
| Property screens (list, record tabs, entry editor) | live | super via local proxy: list 53 rows, record tabs, Assets list, asset editor render |
| Form manifests (34 forms) | committed | generator `tools/gen-manifest.mjs`; see docs/manifest-notes.md |
| SPA shell (sign-in gate, nav frame, UI kit) | live | sign-in page renders on gitconfigfaciliq; signed-in UI not yet seen |

## Next
1. Manifest-driven Overview/editor (agent running): sections, labels, showWhen, hidden/readOnly, required.
3. Domain pages on `list`: CapEx projects, R&M, Approvals, then Contractors, Incidents/Claims, Action Items.

## Decisions
- Save validates every key before writing anything: an endpoint stores changes at script end even after an error response and has no rollback (verified: a BAD_FIELDS save used to write the valid keys).
- New entries never call `form.newEntry()` speculatively (it would be stored). Blank forms come from the manifests.
- Signed-in render checks: scratchpad proxy.mjs (127.0.0.1:5181) serves the build and forwards Maestro calls with the token session. Local only, never committed.
- Contractor audience = `Contractor Contact` record category (same as lib/contractor-access). `forms.contractorInfo` is truthy for every person.
- Persona checks use `impersonateViaLoginForm` with Config users: E2E Shared Links (staff), Test Contract (contractor), Bertram Weeks (archived profiles). The e2e matrix personas exist only on Postbot.
- Shell: provider logos are inline SVG (no third-party requests); StatusBadge colors only the documented vendor statuses.

## Monday (needs Jerem)
- Look at the signed-in SPA (I can't type passwords). Sign in at https://gitconfigfaciliq.bluestep.net/.
- Still unverified: a property-scoped (non-TLA) staff user sees only their properties. Scope code is the vendored getAllowedPropertyIds.
