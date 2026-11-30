# HQ navigation and Financials links

This is a routing and folder-map change, not a rebuild or a data migration.

| URL | Where to find it |
| --- | --- |
| `/estimates`, `/estimates/workbench`, `/estimates/assemblies` | `src/App.jsx` → `src/modules/estimates/workbench/WorkbenchRoute.jsx` |
| `/estimates/:estimateId` | Same workbench, with an ID from the accessible directory. Division and personal directory are URL query parameters. |
| `/jobs/:jobNumber` and `/jobs/:jobNumber/financials` | `src/modules/jobs/jobsNavigation.js` and `JobsWorkspace.jsx`; Financials V2 is in `FinancialsV2.jsx`. |
| `/jobs/:jobNumber/financials/:section` | Financials V2: `overview`, `detailed-budget`, `sales-budget`, `execution-budget`, `sov-billing`, `change-orders`, `forecasts`, `history`. The bare Financials link still opens Overview. Legacy Financials remains a separate view opened from Financials V2. |
| App-wide history and auth | `src/main.jsx`, `src/App.jsx`; Netlify serves the app shell on a deep link. |

Estimate and job IDs are different. A linked estimate can open its associated
job; financials live with the job. For example, Production job number `112` uses `/jobs/112` and Staging job number `112 N East` uses `/jobs/112-n-east`. The databases have separate job numbers. The existing UUID URLs still resolve and replace themselves with the readable path when unambiguous. A blank Job Number defaults to Address Line 1 in the Jobs form, and existing blank-number jobs use it in the URL without rewriting saved rows. Manual job numbers win. If neither produces an unambiguous readable slug in the accessible directory, the link falls back to the UUID. A typed ambiguous slug is unavailable. A read-only Production check on November 30, 2026 found no normalized collisions among unarchived project jobs. Review-queue records, service-call
sub-workspaces, and modal editors are not newly addressable in this release.
API permissions and database writes are unchanged. Unknown or unauthorized
records stay unavailable. The file layout does not require a new router or
a move of shared components every time a page is added.

Acceptance: use an existing estimate and job without saving or finalizing any edits. From Jobs, open
the job then Financials; Back returns to its overview, and Forward reopens
Financials. Switch Financials V2 sections, verify Back and Forward restore the correct section, and refresh a copied section link. Verify a canceled section switch leaves unsaved edits untouched. For each record, copy/refresh its URL, then open it signed out,
sign in with an authorized account and verify return. Try unauthorized and
unknown IDs without exposing a record. Verify an unsaved estimate survives a
canceled Back. Check the existing workbench and assemblies links.

Next candidates, not included: the review queue still relies on local
selection and hidden history state; service calls have their own directory
and nested state; JobsWorkspace is a large file that could move one screen
at a time into feature folders. The CPU incident and connector are separate.

## Production rollout

Port only the reviewed navigation commits and Forecast PDF to the current main branch. Keep the earlier Production estimate review-revision behavior and Financials authorization. Do not merge all of Staging or run database migrations for this rollout. If necessary, restore the preceding Production Netlify deploy without changing any records.
