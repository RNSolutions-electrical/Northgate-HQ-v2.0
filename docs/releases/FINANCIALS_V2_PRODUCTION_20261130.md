# Financials V2 Production candidate — 2026-11-30

This candidate ports the tested financial changes from `8d1fd90..f356f17` onto the published Production baseline `ddb5377`. It includes the rebuilt Financials, optional forecast worksheet, and the SOV draft and billing workspace with Legacy fallbacks. It does not move Staging test records or promote navigation, estimator or Daybook changes. The V2 workspace still requires server-confirmed financial access, and protected records and mutations retain their existing job-level permission checks. Early workspace previews remain Staging-only.

## Rollout

1. Verify the deployment base matches published Production (`6b06dd0af8b5897ee35a7396` at preparation) and the three V2 migrations have not already run. Apply only these additive SQL files, in order: `20261123184020_financials_v2_records.sql`, `20261123184510_financials_v2_tool_availability.sql`, and `20261123193856_financials_v2_sov_workspace.sql`. Registration in the optional tool registry is a no-op when that Staging-only registry is absent. Do not run unrelated pending migrations.
2. Verify the new table, RLS, grants and four RPCs (read, record, finalize and SOV workspace save). Confirm existing billing and job financial permissions remain intact.
3. Publish the targeted application commit. Confirm the expected commit is live before opening a permitted existing job. Smoke-test Financials V2, forecast, SOV & billing, and both Legacy paths without recording or finalizing real data. A job with existing SOV / Pay App history can draft and link, but cannot replace its billing history.
4. If the application rollout fails, restore the previous application deployment. Keep the additive DB objects and any legitimate records; rollback does not require a reverse migration.

The Production candidate does not migrate any jobs or prefill signed contracts. Preview and tests use synthetic environment values.
