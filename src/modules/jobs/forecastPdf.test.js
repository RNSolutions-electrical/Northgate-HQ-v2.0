import test from 'node:test';
import assert from 'node:assert/strict';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildForecastPdf } from './forecastPdf.js';

const fixture = {
  title: 'Example job · Café', asOf: '2026-11-30', cutoff: '2026-11-28', frozen: true, billed: 400,
  contract: { original: 10000, approved: 250, current: 10250, allocated: 10250 },
  baselineSource: 'Locked original · Nov 1',
  totals: { budget: 1400, actual: 1200, final: 1500, covered: 1 },
  lines: [
    { code: '26.01', label: 'Commercial electrical rough-in', original: 1300, budget: 1400, actual: 1200,
      unposted: 50, future: 250, monthly: 300, final: 1500, hours: 5, rate: 50, basis: 'hours', input: { hours: '5', rate: '50' } },
    { code: '26.02', label: 'Not forecasted', budget: 0 },
  ],
  baselineOnly: [{ code: '26.03', label: 'Original scope only', original: 100 }],
  revenue: [{ month: '2026-12', expected: 2300, retainage: 230 }],
};

async function pagesOf(data, types) {
  const doc = await getDocument({ data: await buildForecastPdf(data, types), useSystemFonts: true }).promise;
  try {
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      for (const item of items.filter(r => r.str.trim())) {
        assert.ok(item.transform[4] >= 30 && item.transform[4] + item.width <= 763, item.str);
        assert.ok(item.transform[5] >= 20 && item.transform[5] <= 582, item.str);
      }
      pages.push(items.map(r => r.str).join(' ').replace(/\s+/g, ' '));
    }
    return pages;
  } finally { await doc.destroy(); }
}

test('forecast PDF prints the selected reports with shared figures, provenance and missing-value handling', async () => {
  const [completion, cost, estimate, revenue] = await pagesOf(fixture, ['revenue', 'estimate', 'cost', 'completion']);
  assert.match(completion, /Project completion.*Café.*Finalized monthly snapshot.*2026-11-30.*2026-11-28/);
  assert.match(completion, /Completion coverage 1 of 2 lines Estimated gross profit — Estimated gross margin \(%\) —/);
  assert.match(cost, /Execution \/ cost.*Commercial electrical rough-in.*\$1,200\.00.*-\$100\.00.*Forecast inputs: hours: 5 · rate: 50/);
  assert.match(estimate, /Estimate comparison.*Locked original.*Original scope only/);
  assert.match(revenue, /Revenue forecast.*Planned net \(not a receipt\).*\$2,070\.00/);
});

test('selection, continuation headers, non-WinAnsi descriptions, and empty selection', async () => {
  const lines = Array.from({ length: 75 }, (_, i) => ({ ...fixture.lines[0], code: '26.' + i,
    label: i === 74 ? 'Last row 取付' : 'Tracked scope ' + i }));
  const pages = await pagesOf({ ...fixture, lines, frozen: false, cutoff: '' }, ['cost']);
  assert.ok(pages.length > 2);
  assert.match(pages[0], /Live \/ draft preview.*Not entered/);
  assert.ok(pages.every(page => page.includes('Description') && page.includes('Posted actual')));
  assert.match(pages.at(-1), /Last row \?\?/);
  assert.doesNotMatch(pages.join(' '), /Revenue forecast|Estimate comparison/);
  await assert.rejects(buildForecastPdf(fixture, []), /Select at least one/);
});
