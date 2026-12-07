# HQ form sources
One template per form/audience, independent of the tool initiating export. Existing issued downloads are not rewritten.
- Supplier Material Pricing v1: `supplierMaterialPricingV1.mjs`. Estimate and Inventory Material Request share the exact PDF and CSV renderers. The Estimate adapter remains in its module; it does not draw the form.
- Internal Material Stockroom v1: `materialStockroomV1.mjs`. Explicitly internal; includes need, on hand, pulled, order, and got-all.
For an incompatible template revision, create a new version; keep previous sources for reproducibility. Compare both entry points with equivalent inputs, and test that stock, labor and internal pricing do not go in vendor exports.
