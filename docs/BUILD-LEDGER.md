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
| Maestro `report` (page reports run in the Maestro) | done | siteEvaluations, actionItems, contractors, incidentReports: whole payload equal to the classic page for non-TLA + TLA, ids equal for super, contractor 403 |
| Ported pages: Properties (search), Site Evaluations, Contractors, Incidents (4 views), Claims, Action Items | live | super via proxy: each renders real rows; Properties + Site Evaluations rows open the SPA record/editor; incident views switch; no console errors. Each loads lazily |
| Maestro `approval` (13 classic approval pages run in the Maestro) | done | card JSON equal to the classic pages for super, non-TLA (Beynon: 3 CapEx) and TLA on all 13 types (one classic gap below); contractor 403 |
| Approvals UI `/approvals/<type>` (13 tabs, classic card renderer vendored) | live | super via proxy: tabs from /b/homepage approvalNav, Mine / View all, R&M + CapEx + Contractors cards render; no decisions clicked (they sign real rows) |
| Maestro `home` (Homepage 2.0 + Dynamic Home server code) | done | super: 2.0 widgets equal to classic; Beynon + TLA: Dynamic Home (legacy, as on classic). GitSite host: menu links resolve to /spa/ paths; pages with no SPA route (Notifications, list modules) keep classic hrefs |
| Home `/` (ported Homepage 2.0 + Dynamic Home client) | live | super via proxy: all 2.0 widgets load real data, View all + rows open SPA routes, legacy template via read-only preview renders; 403 falls back to quick links. Read-only first pass: Quick create, Customize, Mark read, Approve/Reject decisions left out (Approve/Reject open the classic item) |
| Home as a real non-TLA (Beynon, persona proxy on the GitSite host) | live | Dynamic Home renders, no console errors; tiles open SPA routes; record links built on the GitSite host now open on the classic site |
| Maestro `contractorHome` / `contractorProjects` | done | Test Contract: Projects payload equal to the classic Projects tab (1261 rows; only the `_dest` return target differs); another contractor's id → 404; staff actions → 403; super → 403 on contractor actions. Approvals (13) + reports re-checked after the bundle change: unchanged |
| Contractor screens: Home (→ Projects, company chooser, legal-gate card), Projects `/contractor/:id/projects`, contractor-only nav | live | Test Contract via persona proxy: lands on Projects (1,085 open of 1,261), search + sort work, rows open the classic item in a new tab, nav = Home + Projects, staff URLs bounce to Home; staff nav unchanged. Chooser / legal / not-activated paths checked with sample data only |
| Persona pass: ported pages as non-TLA Beynon (GitSite host) | done | Properties 1 row, CapEx 12, R&M 19, Contractors 19, Incidents / Site Evaluations / Action Items empty for that property, Approvals 11 tabs (as approvalNav); Claims "Not available" = /b/claims 403s this user on the classic site too. No console errors besides that 403 |
| Editor polish: entry name in the title, SMART_HIDE ("Calculated": read-only when set, hidden when empty), connected-users memo hidden via manifest `SYSTEM_FIELDS` | live | super via proxy on existing project, R&M, asset entries and the property Overview; no saves |
| CapEx Dashboard `/dashboards/capex` (Maestro `dashboard&name=capex`, classic server code; SPA parses chart calls, bundles apexcharts, no eval) | live | fragment + chart JSON equal to classic for token (views, units, entities, people, filters) and Beynon (incl. units he can't see); approvals + host diff unchanged. Home tile now opens it. Apply / saved searches not exercised (they write) |
| R&M Dashboard `/dashboards/rm`, Incidents Dashboard `/dashboards/incidents` (shared dashboard route under `ported/dashboards/`) | live | R&M: equal to classic for token (10 cases) + Beynon (6). Incidents: equal for token; Beynon has no Incidents access and is sent to the R&M Dashboard, as classic does. Approvals + host diff unchanged. Home tiles open the dashboards |
| Financial `/financial` (hub) → Deposits `/financial/deposits`, MIMO Graphs `/financial/summaries` (Maestro REPORTS, classic server code) | live | token: equal to classic (11 deposits, 8 graphs); Beynon: 0 rows both sides (range not widened: it would rewrite her saved range). Entry links open classic |
| Reports `/reports` hub: dashboards, list pages, the project report catalog (/b/homepage reportCatalog → /capex or /rm `?report=`), Deposits, MIMO Graphs, Staff User Logins `/reports/staff-user-logins` (same /b/reportsEndpoint read as classic) | live | catalog links open the right reports; Staff User Logins: token all users, Beynon own row + lower ranks |
| Notifications `/notifications` (Maestro `notifications` runs the classic page's code; SPA reads rows out of its HTML) | live | Beynon: equal to classic row for row (default 41, viewRead 41, type capex 0, subject "approv" 37); super gets the classic "non super user" message. Home "View all" opens it. Mark read / unread / all left out (writes) |
| Staff contractor record `/contractors/:id` (Info / Contacts / Projects, read-only; Maestro `contractor`, `staffContractorProjects`) | live | gate = in the caller's Contractors list (classic list is org-wide for staff: 398 rows for token and Beynon alike) or super, else 404; Projects equal to classic for token + Beynon; contractor persona 403. List rows, Home vendor links and Contractors approval cards open it |
| Writes: editor Save / New entry (Required from the tenant, locked/read-only/CUSTOM respected, relationship pickers, asset link + classic create defaults, Submit for approval) and approval decisions (approve, reject + note, reassign; same POST bodies as classic) | live | fixture property only: CapEx A created → 3 approvals → Approved; CapEx B → Rejected (reason from note); R&M created + auto-approved; asset fields edited; refusals store nothing; derived fields/approval rows equal to a classic-created sibling. Beynon: asset/property save 403, project save 200. saveNote / saveDraft / contractor decisions not exercised (no such rows on the fixture) |
| Writes: Home Quick create (CapEx, R&M, incident, site evaluation → classic createAndNav), Customize homepage drawer + arrange, Mark read / unread / all (notifications page, legacy Home), saved reports on Projects Search, Apply / save / load / delete search on CapEx + R&M dashboards | live | Config: 4 Quick-create entries on the fixture; super's own layouts / reports / dashboard searches written then restored to identical snapshots; Beynon mark read → unread restored. Org-wide writes (template save/assign/delete, share/unshare) not exercised |
| View-only gating in the editor | live | Save/New hidden when the Maestro says canEdit false (server already refused) |

## Next (Jerem 12-04 evening: port ALL writes now; the manage site is to be deprecated)
1. Staff contractor record: add Notes, Documents, Vendor packet docs, Selected Properties, + Contact, edits (now "Open in classic").
2. Writes, tested on Config (fixture records first; Jerem allows approve/reject, adding projects etc.):
   a. (done) approvals approve/reject/reassign; still to exercise: saveNote (invoice cards), saveDraft (Budgeted CapEx), contractor decisions.
   b. (done) editor save/new for CapEx, R&M, asset edits; still: new assets via Add Assets flow, incidents, document/photo/note uploads, signature fields other than Submit.
   c. (done) Home writes + mark read. Still: Home 2.0 widget mark read (no live persona), site-evaluation section wizard in the SPA (Quick create opens classic for it).
   d. (done) saved searches. Incidents dashboard saved search never saves (classic too: reportsEndpoint rejects irDash); R&M dashboard search works on Config only because Config's endpoint build accepts rmDash (main rejects it) — both need a reports-endpoint fix (existing classic app).
   e. Contractor writes: legal signing, vendor packet uploads, not-onboarded homepage, invoices, change orders, bids, accept job, claim document upload.
3. Evaluations dashboard, org-portable: rebuild its data step on the standard query API in the Maestro (no named SQL, no Fixed ID), equal to classic on Config.
4. Remaining classic functions inventory: walk the manage nav (visible items only) and list anything with no SPA equivalent.
5. View Only CapEx persona. Nav lists Claims for users the claims endpoint refuses (classic does too).
6. Maestro: edit rules for non-level forms (notes/docs/photos adds; allowViewOnlyAdds), sections, showWhen, required.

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

- **Page reports on the GitSite host:** that host's site has no FacilIQ menu, so `B.net.siteNavigation` lookups come back empty. The Maestro bundle shims it: the SPA names the incident view (`view=<altId>&_id=spa`), other altIds fall through to the real menu. No Config page ids in the SPA.
- Properties nav item = the ported Properties search (classic behaviour); the earlier generic list is gone.
- Ported pages each scope their CSS under `#ap-root[data-app=<name>]`; print rules apply only when that page is open (`@page` landscape stays global).
- Contractors: Invite opens the classic wizard in a new tab (the Records-only dialog needs the classic page's SweetAlert). Claims/Incidents/Contractors CSV links point at the classic host (`lib/classic.ts`, Config).
- Removed a customer-named status alias from the ported status badge (public repo); that one label gets the default pill.

- Approval pages' queries are wired on the Maestro like the pages wire them; multi-entry forms go through their MEFR (a multi-entry form wired by form id is dropped when the group is saved again). `allUsersTopDown/userProfiles` is not wired on the Maestro (it collides with `contractorInfo`); the approval helpers read profiles through `personalInfo.userProfile`.

- Checked from the GitSite host as well as the classic host: approval and report payloads are the same except card links lack the classic `_destId` return target (the SPA does not use it) and property order inside a contractor row.
- Approval tabs come from the Maestro (`approval` with no type, same rule as /b/homepage approvalNav). approvalNav lists its pages from the site menu, so on the GitSite host it returns none and non-admins would get no tabs. Matched approvalNav for super, Beynon and TLA.
- Home = the classic Home page's own server code (Homepage 2.0, which merge-tags Dynamic Home for users on the old template), run in the Maestro `home` action; the SPA mounts its HTML and runs the ported client. Homepage deps are wired on the Maestro (contractorInfo on allUsersTopDown through its report `1000019___210560`).
- Contractor actions gate in the Maestro (legacyPermissions means the platform will not): caller must be a Contractor Contact, a contact of the contractor it reads (lib/contractor-access `isContactOf`), and for record pages "Contractor activated" (the classic Secure Area group). Unknown or someone else's contractor → 404. The contractor homepage's own redirects (legal gate, onboarded → Projects) come back as `redirectTo` for the SPA to map.
- Contractor gate also accepts a company the contact's own Contractor Info links (the homepage chooser lists companies that way), besides a Contractor Contacts row on the company; otherwise a chooser row could 404 where the classic page opens.
- **Home tiles for the dashboards open list pages for now:** the classic CapEx / R&M / Incidents / Evaluations Dashboard tiles map to /spa/capex, /rm, /incidents, /site-evaluations until each dashboard is ported, then the nav shim points them at the dashboard.
- Dashboards: the server HTML carries small inline calls (`mountMetricChart(id, json, json, mode)`, a window var). The SPA parses those calls and runs its own ported chart code; it never runs server-built script text. Classic loads apexcharts from a CDN; the SPA bundles it.
- CapEx Dashboard: bare import `permissionsCheck` resolves through the page's `info/config.json` models (= what the live page loads), not the sibling file. A dashboard view writes the caller's `location` userData, as the classic page does. A bar click opens the SPA CapEx list filtered by that bucket (classic opened the All Projects Status report via userData); no-status projects can't be expressed there.
- Config's live classic CapEx Dashboard runs a teammate's unmerged branch (Property type filter); the SPA follows this branch, so it lacks that filter until it merges.
- Dashboards: a no-access redirect comes back as `{ redirect }` and the SPA follows it (classic does the same). A unit click does not make the classic `setLocation` write. Incident tiles / pie types open the unfiltered /incidents list (classic saved a status that list never reads).
- Maestro wiring: `allPropertiesTopDown/contractorInvoices` (R&M page) is NOT wired: the same report is already wired there as `propertyInvoices` and a group holds one formulaId per form; the R&M code reads invoices from `allActiveProperties`. (Adding it briefly replaced `propertyInvoices` on Config; restored and read back.)
- Maestro shims: `B.net.pageContent` is a no-op (header scripts can't travel in JSON); a field's `mergeTag()` returns only a placeholder from an endpoint, so the build swaps the notifications page's `timestamp.mergeTag()` for the same formatted text.
- **Jerem 12-04 evening:** goal is to deprecate most/all of the manage site, so every classic function, writes included, moves to the GitSite now. Write tests on Config are allowed (approve/reject, adding projects…). Evaluations fix must transfer org to org. Only the newest classic reports matter; reports hidden in the manage side nav are not needed. Not-onboarded contractor card is OK for now, move it when possible.
- **Evaluations is not portable as built:** the classic Audits Dashboard targets Config only and uses BlueStep-registered named SQL (`FACILIQ_*`) plus a Fixed ID. Plan: rebuild its data step on the query API in the Maestro.
- Staff contractor view withholds ACH/bank, Tax ID and signatures (the Maestro can't apply field permissions; legacyPermissions). Open in classic shows them. Revisit with the field-permission rule.
- Fixture test data left on E2E - Test Property 1: "E2E GitSite CapEx A" (Approved), "E2E GitSite CapEx B" (Rejected), "E2E GitSite R&M A" (Approved), their approval rows, and K-Test asset phone/inspection date. A refused commit now returns an error (it used to return 200 and store nothing).
- Branch feat/gitsite-maestro had main merged in (073d41059) before the 12-04 night deploy.
- More fixture data: Quick-create CapEx / incident / R&M / site evaluation "E2E GitSite Quick create …" (+ evaluation sections, super's siteAudit_<id> userData).
- Local proxies are GET-only, except the write-test proxy :5191 (super, logs every non-GET), used only for write tests. (subagents drive them in a browser with real sessions).
- Approval decisions post to the same endpoints as the classic page (/b/homepage decide/saveNote/saveDraft/reassign, /b/changeOrders, /b/contractorNotes, follow-ups like /b/agreements assignPendingRecurring). Invoice, change order, completion, contractor and photo links open the classic page (new tab): their payload does not say which form the entry is on.

## Monday (needs Jerem)
- **reports-endpoint dashboard search types:** main rejects `irDash` (Incidents dashboard saved search never saves, classic included) and `rmDash` (works on Config only via an unmerged branch build). Fix belongs in the existing reports endpoint; OK to change it?
- **Public repo:** built assets carry Config query/report ids (e.g. `1000019___…` from the Action Items port; no record data). Move them behind the Maestro so the SPA is org-neutral? (Needed anyway for other orgs.)
- **Calculated (SMART_HIDE) fields can't be typed in the SPA**, as on the classic form (70 on Config, 53 of them on Assets, e.g. Final cost, Converted to, NTE amount): read-only when set, hidden when empty, so a new asset shows none of them. If people do type any of these on the classic site, name them and they get a different rule.
- **Classic CapEx + Revenue Add approval pages are blank for the E2E Shared Links TLA** on Config. The approval report does not render on those pages for that user at all (only the badge script, Pending Tasks Universal Check, is in the page); it is not an `out` crash. The report ACL is Reader for registered users, and a non-TLA user does get the classic CapEx cards, so the cause is unknown (pagelet or page setup?). The SPA shows that user 13 and 2 cards, the same as a super, like the other admin approval pages. If the classic page is hiding them on purpose, the SPA needs the same gate.
- **Contractors list status differs from the classic page on purpose:** the classic report wires Contractor Contacts by form id, which the platform excludes for a multi-entry form, so its "invited → Pending" rule never sees the contacts (153 Config rows show a blank status). The Maestro wires the form through its report, so those rows read "Pending", as the code intends. Say if you want the classic (blank) behaviour instead.
- **Invite Contractor link is blank on the SPA** (it comes from the classic menu, which the GitSite host does not have). Fix options: a Maestro menu lookup against the main site, or a per-org setting.
- **Classic links point at Config** (`app/src/lib/classic.ts`). Per-org hosts are needed before any other org gets the SPA.
- One-property users: the classic Properties page jumped straight to the property; the SPA shows the one-row list. Port it?
- Ask BlueStep (Brandon) for a GitSite root-path fallback if you want URLs without /spa/.
- Look at the signed-in SPA (I can't type passwords). Sign in at https://gitconfigfaciliq.bluestep.net/.
- Still unverified: a property-scoped (non-TLA) staff user sees only their properties. Scope code is the vendored getAllowedPropertyIds.
