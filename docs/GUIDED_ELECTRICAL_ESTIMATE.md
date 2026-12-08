# Guided Electrical Estimate: first implementation slice

Baseline: December 7 HQ workflow PDF, reconciled with Electrical Estimating Process (April 2025). This pilot is enabled only on the isolated Staging database, or in explicitly opted-in local development.

- Modern official Electrical estimates only; use `VITE_GUIDED_ESTIMATE=true` to opt in in Development. In the isolated HQ Staging environment, set the value to false to disable the pilot on the next build. Production cannot expose the pilot even if the flag is set. The regular Estimate tab and legacy estimator are unchanged.
- Nine walkthrough steps and the 30-question Additional Considerations appendix. The versioned draft is saved on the current workbench estimate with the existing expected-revision save path. No local duplicate store. Existing estimates are not opted in automatically. Never reuse existing question IDs for different questions; introduce a new definition version and migration as needed.
- No, blank, or N/A without a reason is surfaced as attention needed. Draft saves remain available. Step progress is informational, not approval.
- The appendix is appended to full internal review/audit exports, omitted from scoped exports and customer proposals. Customer-facing scope and exclusions remain intentional proposal content.

## Review candidate

- Explicit scope dispositions, per-request reviewer notes/clearances, and MC coverage flags candidate are wired into the pilot. Reviewer actions are recorded separately from the submitted document. History survives return and resubmission. Clearance does not silently transfer to another submission.
- The proposed migration adds an append-only audit record and a snapshot-time release guard. Do not deploy until verified against the actual staging schema and normal reviewer/estimator roles. The reviewer queue remains restricted. Estimators with access can clear ordinary flags directly from a submitted estimate; question clearance and approval still require review permissions.
- Verification before release: apply the migration only in isolated Staging; verify unauthenticated, estimator, reviewer and unrelated-division access; test stale-submission, incomplete review, return/resubmit, and non-guided approval; then verify approved internal PDF vs. customer PDF. Check the environment-specific on/off switch and real estimate revision conflicts.
- Synthetic browser fixture and smoke runner: start `node scripts/serve-estimating-test.mjs` and run `python scripts/smoke-guided-estimate.py` with a local Playwright Chromium installation (or `GUIDED_CHROMIUM_PATH`). Cloud browser could not reach the local fixture and this environment lacks a launchable local Chromium, so that check was not run successfully.
- Local checks: isolated Development build with placeholder configuration (not deployed); run `node --test src/modules/estimates/workbench/guided{Estimate,Review}.test.mjs tests/internalEstimateReview.test.mjs tests/internalEstimateAuditPdf.test.mjs`.
