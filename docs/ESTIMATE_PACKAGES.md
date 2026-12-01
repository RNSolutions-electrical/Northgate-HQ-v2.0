# Estimate package pilot
For an official Workbench estimate, open Estimate packages. Save estimate edits first.
Upload original PDFs, or pick an accessible Job PDF through the existing document
metadata and original Storage permission. Verify drawn sheet numbers and titles.
Text extraction suggests only identifiable title-block text; scanned files can
be labeled by hand. New versions have a separate package history. The saved
state is also recorded to distinguish multiple saves inside the same version.
A package is a frozen export, not an indication of which issue governs the bid.
Bring forward drawings intentionally when using a new estimate version.

Each saved pair contains the same proposal and stamped drawing derivatives.
Only the internal archive includes the audit, original drawings, and file
manifest with hashes. Review derivative drawings for private markups or embedded
material before sharing. The workflow does not send either archive. A draft
proposal remains labeled draft. The stamped derivative appends a 34 pt margin
without scaling original drawing geometry; a stamped copy is not a substitute
for an original signed/sealed PDF. Print at actual size if scale matters.

Limits: eight PDFs, 15 MiB source total, 200 pages, 40 MiB per archive. No OCR.
Official Workbench only; private personal estimate copies and scope coverage
markups are outside the pilot. A protected archive never overwrites another.
Failed/incomplete uploads are not visible in history. Keep staging records
titled as QA samples and do not submit or send them.

## Coverage and device counts on Staging
Open drawing coverage on a saved package. This renders the archived original (not
the derivative), keeps marks as an internal layer, and records normalized
sheet coordinates linked to the selected included work item. Colors and the
work-item filter do not change the estimate or approval state. Save marks before
closing. The server validates scope, pages, selectable colors, coordinates and
optimistic concurrency; older packages and revised estimates have distinct
coverage histories, and coverage is read-only outside drafts.

Select Count devices and then tap or click a symbol. A drag, wheel or two-finger
gesture pans or zooms without counting. With focus on the drawing, WASD and arrow
keys pan without changing your selected item or tool. Text inputs are unaffected.
The viewer shows this-sheet and all-sheets count separately from estimated
quantity. Applying a nonzero count explicitly saves the quantity on only the
selected Default-estimator work item; no completion status changes. Keep
drawings and marked areas private; neither ZIP includes marks. Registered plan
overlays are planned separately, not part of this pilot.

The Default-estimator work list shows Drawing count and Carried quantity
together after marks are saved. This summary uses the most recently saved
coverage layer for the displayed estimate and labels its drawing-basis date and
saved state. It never adds counts across alternative packages. Only carried
quantity drives pricing.

The internal count summary CSV in the viewer records count by sheet, total
markers by work item, current carried quantity, and the drawing basis. Save
markers first. The report is separate from frozen ZIPs and is never included in
the customer download.

## Production release checklist
Use only the drawing-package candidate on top of current main, never merge all
of staging. This candidate retains Production's submission revision counting,
review controls, supplier RFQ layout and pricing reports. The migration may
register the feature in the tool-availability console when present; otherwise
the existing estimate/Storage RLS rules still govern every row and object.
Apply the two additive migrations and the draft-counter compatibility migration in sequence only when authorized. Verify their
private bucket/table policies and then publish the candidate with the usual
Production configuration. Roll back the frontend if necessary. Retain private
archives and metadata; do not drop the new tables or bucket as a rollback.

## Selecting and editing counters

Counters show a sequence number for their work item across the drawing set.
In **Select counter**, click a marker or choose it from the Counter menu, then
apply shape, size, or color to that marker. **Undo** and **Redo** step through
changes in the current viewer session. Save drawing marks to retain the result.

**New work item** saves an unincluded work draft to the same estimate and
selects it for counting. It uses Default Workbench's draft workflow and does
not enter the proposal or totals until completed and included. Applying a
drawing count to a draft changes the draft quantity, not the proposal.
