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

## Next
1. Vertical slice: Properties list → property record → one edit form save (wire, provision, action, screen; check as non-super staff).

## Decisions

## Monday (needs Jerem)
