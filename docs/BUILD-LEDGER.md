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
| Non-TLA staff scope | done | Beynon (SWB Test 4): staff, 1 property (matches projectsSearch), other property 404, list scoped |
| Save gate + feature levels (perms.ts) | done | Beynon: propertyInformation → 403 view-only, projects passes (Full CapEx); approvalSignatureForm → 403; super saves. A View Only CapEx user not yet tried (no fixture with only View Only) |
| Manifest-driven Overview/editor | live | super via proxy: sections + labels, noise gone |
| Property screens (list, record tabs, entry editor) | live | super via local proxy: list 53 rows, record tabs, Assets list, asset editor render |
| CapEx /capex + R&M /rm (ported Projects Search on /b/projectsSearch) | live | super via proxy: both load real data, row → project editor, no console errors |
| Routes under /spa/ | live | proxy: / → /spa/, reload on a record keeps working; live /spa/* deep links 200 |
| Form manifests (34 forms) | committed | generator `tools/gen-manifest.mjs`; see docs/manifest-notes.md |
| SPA shell (sign-in gate, nav frame, UI kit) | live | sign-in page renders on gitconfigfaciliq; signed-in UI not yet seen |

## Next
2. SPA: hide Save/New from per-form `canEdit` (record.forms[].canEdit, form.canEdit); show the entry's name in the editor title; SMART_HIDE fields
3. Maestro: edit rules for non-level forms (notes/docs/photos adds on CapEx/R&M are allowed for View Only today: allowViewOnlyAdds): sections, labels, showWhen, hidden/readOnly, required.
4. Domain pages: CapEx projects, R&M, Approvals, then Contractors, Incidents/Claims, Action Items.

## Decisions
- **Routes live under `/spa/`, not the host root.** The platform serves the index only at `/` and `/spa/*`; root deep links 404 even signed in (CFC too). `/` redirects to `/spa/`. Revisit if BlueStep adds a root fallback.
- Projects Search port: Preact + compat, scoped Tailwind; presets use the calendar year (the endpoint sends no budgetYear). CSV export and note emails still carry the classic Relate link.
- **legacyPermissions ON for the Maestro on Config** (Jerem approved 12-04). Without it a non-TLA user's own profiles read as empty and every regular staff user is refused. Every existing endpoint has it on. Consequence: the platform no longer blocks writes, so the Maestro gates them.
- Save gate until the per-feature levels are ported: only supers and admin-profile users save; no signature fields; no approvalSignatureForm/changeHistory/ticketNumberHistory/claimHistory through the generic save. `session.canEdit` tells the SPA.
- Hybrid back end: reuse existing JSON endpoints where they exist (projectsSearch etc., ~11 bundled Preact pages, ~30 action endpoints) for identical behavior; the Maestro keeps session, scope, generic forms and the rest. Each domain sits behind its own client module so the back end can be swapped.
- GitSite build moves to Preact + compat + scoped Tailwind so the bundled Preact pages port nearly verbatim.
- Save validates every key before writing anything: an endpoint stores changes at script end even after an error response and has no rollback (verified: a BAD_FIELDS save used to write the valid keys).
- New entries never call `form.newEntry()` speculatively (it would be stored). Blank forms come from the manifests.
- Signed-in render checks: scratchpad proxy.mjs (127.0.0.1:5181) serves the build and forwards Maestro calls with the token session. Local only, never committed.
- Contractor audience = `Contractor Contact` record category (same as lib/contractor-access). `forms.contractorInfo` is truthy for every person.
- Persona checks use `impersonateViaLoginForm` with Config users: E2E Shared Links (staff), Test Contract (contractor), Bertram Weeks (archived profiles). The e2e matrix personas exist only on Postbot.
- Shell: provider logos are inline SVG (no third-party requests); StatusBadge colors only the documented vendor statuses.

## Monday (needs Jerem)
- Ask BlueStep (Brandon) for a GitSite root-path fallback if you want URLs without /spa/.
- Look at the signed-in SPA (I can't type passwords). Sign in at https://gitconfigfaciliq.bluestep.net/.
- Still unverified: a property-scoped (non-TLA) staff user sees only their properties. Scope code is the vendored getAllowedPropertyIds.
