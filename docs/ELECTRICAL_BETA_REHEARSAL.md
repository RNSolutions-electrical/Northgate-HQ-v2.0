# Electrical estimating beta rehearsal

Exploration Mode. The beta appears only on the staging app for authorized Electrical estimators with developer access. It opens a blank workspace tied to the selected estimate and signed-in browser user. It never loads existing work, quantities, marks, or prices from that estimate. Existing editor behavior is unchanged.

## Rehearsal sequence

1. Open a staging estimate for the real job and choose Electrical Beta. Verify the drawing issue before use. Open the private saved drawing or select a local approved PDF. Do not copy existing estimate marks.
2. Count devices and fixtures, or build a home run, conduit branch, or cable run. A shared box has one ID. A move between groups does not change the physical endpoints. Review the starter suggestions and explicitly enter remaining materials, labor, and any unknowns.
3. Use the Standard picker first, then Full for unmapped items. Standard is a selector over existing staging records, not a separate priced catalog. Verify the product, unit, price basis, and labor before using them. Choose a project-only material if needed.
4. Tag material scope when requesting pricing. Export a CSV on demand. Enter a quote as a unit price, line or package total, or reference only. Attach the original vendor file if useful. No external correspondence is sent by the beta. Keep scope tags identical where a carried package replaces the material pricing. Overlap between carried quotes prevents copy.
5. Review the structured export or print view and resolve open scope or note why it is open. Create a separate staging estimate draft to finish through the regular editor. The copied draft has no included work until the estimator includes it; it must not change the original estimate. Verify totals, quote treatment, and proposal output before sharing.
6. Measure active work, including review and corrections. Do not count waiting for vendors. Compare against the same start and end points in the default workflow.

## Boundaries of this implementation

- Beta work and vendor attachments are local to the opened staging browser. Export a checkpoint when changing browsers. A staging-copy action uses existing estimate save controls; it does not sync back, write catalog prices, or transfer vendor attachment bytes. The saved PDF can be opened from the original estimate's private package.
- Match as many Standard candidates as the existing item codes reliably support. A missing model, actual availability or labor basis is not filled in by guesswork. Specialized builders beyond the EMT starter use editable work items rather than automatic electrical design calculations.
- Count calibration is per sheet, and routes are manually traced. Confirm scale and drawing issue. There is no automatic code approval or compliance conclusion. Shared junction-box materials remain an explicit draft review rather than being added for every branch.
- Keep production disabled. A trial on one production job is a separate approval after staging rehearsal. A standalone panel / transformer / power distribution design tool is a later feature, not part of estimate totals.
