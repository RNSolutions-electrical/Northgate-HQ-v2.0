# Daybook Wall View and Door Requests production release

This ports only the three December 3 Daybook changes to the production baseline. It does not include the Electrical estimator, other staging work, or any staging data.

- Wall View displays only saved, opted-in to-dos from the signed-in owner's personal document. A separate display title is required. Shared events, completed items and private source fields are excluded.
- The optional recipient is independent of the owner. Door Requests are off until each owner explicitly enables their QR. The guest form can submit and edit its own request, not list requests. Revocation invalidates the QR; the server rechecks the owner's current Daybook access on each guest write.
- Production uses its existing Daybook add-on authorization. The optional tool-gateway integration in the migrations is exercised only where the gateway exists. No existing Daybook documents are created or changed by these migrations.
- Apply the three Daybook migrations in order before publishing the front end. Live acceptance checks: verify the signed-in wall loads; verify the guest form opens under the HQ base path without sign-in; do not enable a real user's board or copy staging data. If a published regression occurs, revert the UI release via source control and keep the additive schema in place until reviewed.
