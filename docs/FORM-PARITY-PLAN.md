# Form parity with classic (plan, 2026-12-09)

Owner, 12-09: the project form (and other forms) do not match classic. Fields classic hides show in the
SPA, fields classic shows are missing, and the styling differs. Goal: every form the SPA edits looks and
behaves like the classic edit page (`editdatarecord.jsp`), field by field, for every state that changes
what classic shows.

## Why earlier checks missed it

- Comparisons were made against classic through a proxy that did not pass classic's CSS and images, and
  by reading the classic page as text, so layout and styling differences did not show.
- The SPA form engine (`lib/manifest.ts`) has known gaps, documented in its own comments but not tracked
  as work:
  - **Merge-report groups.** Classic renders the merge report's output in place of its child fields
    (Projects "Type of project master merge", "OBR cost", "Work date", "Cost", "Expected life"…). The SPA
    renders the children as raw fields (OBR, Lender requirements, Units, Measurement…).
  - **CUSTOM field controls** (hidden or read-only while another field is signed/unsigned/has a value)
    are ignored.
  - **Ad hoc children with no linked option** (`equals: []`, for example Projects "Reallocation",
    "Phased project") are shown; classic hides them.
  - **Merge-report fields** (Status pill, Asset link, Reschedule project, Edit work details, Convert to
    R&M…) are not rendered at all unless a page has a ported component for them.
  - **Script-hidden fields.** Some fields are hidden by classic client scripts, not field controls
    (Projects Category, Title). Nothing in the manifest says so.
  - **Styling.** Label column, required asterisk, help icons, boolean "button" checkboxes, date format
    (MM/DD/YYYY), select look, grouped-row indent, section headers, the Save / Save and Refresh /
    Cancel bar.

## Plan

1. **Inventory, Relate side** (read-only, every form in the manifests):
   - Field controls, groupings (ADHOC / BOOLEAN / SPLIT / MERGE_REPORT) and their show conditions,
     required, help text.
   - Every merge-report field: which report, what it renders, whether it is interactive.
   - Every classic client script that hides, shows or locks fields on that edit page (merge-report
     `static/script` files that touch `data-fid` / rows), as a per-form rule list.
2. **Comparison tool** (`tools/compare-form`): for a form and an entry, list the rows classic shows
   (label, field, value text, read-only or editable, indent) and the rows the SPA shows, and diff
   them. Run it over real entries in each state that changes visibility (each project type, each
   status group, checkboxes on and off). Plus side-by-side screenshots at 1280px with classic's real
   styling.
3. **Engine fixes** (all forms at once, in `lib/manifest.ts` / the editor):
   - Merge-report groups render the merge report's output (taken from the classic page for that
     entry, cleaned) instead of the raw children; children edit only where classic lets them.
   - CUSTOM controls, empty-option ad hoc groups, live re-evaluation when a select or checkbox changes.
   - Per-form script rules from step 1.
   - Classic row styling.
4. **Per-form pass**: every form until the comparison tool shows no difference in each state, and
   the screenshots match. Projects first, then R&M, Incidents, Claims, Assets, Contractor info, the rest.
5. **Ship**: Config, then StorageStar (`release`).

Progress is tracked in BUILD-LEDGER.md under "Form parity".
