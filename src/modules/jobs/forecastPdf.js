import { REPORTS, reportRows } from './financialsV2.js';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });
const format = (value, kind) => {
  if (value == null || value === '' || (typeof value === 'number' && !Number.isFinite(value))) return '—';
  if (typeof value !== 'number') return String(value);
  if (kind === 'money') return currency.format(value);
  if (kind === 'percent') return number.format(value) + '%';
  return number.format(value);
};

const column = (label, width, kind) => ({ label, width, kind });
const metricColumns = [column('Metric', 500), column('Value', 232)];
const costColumns = [
  column('Code', 48), column('Description', 101), column('Execution budget', 66, 'money'),
  column('Posted actual', 66, 'money'), column('Incurred unposted', 64, 'money'), column('Future work', 64, 'money'),
  column('Monthly forecast', 65, 'money'), column('Completion forecast', 65, 'money'),
  column('Budget less completion', 65, 'money'), column('Labor hours', 38, 'number'),
  column('Labor rate', 52, 'money'), column('Basis', 38),
];
const estimateColumns = [
  column('Code', 64), column('Description', 260), column('Locked original budget', 102, 'money'),
  column('Current execution budget', 102, 'money'), column('Completion forecast', 102, 'money'),
  column('Original less completion', 102, 'money'),
];
const revenueColumns = [
  column('Month', 132), column('Planned billing', 200, 'money'), column('Planned retainage', 200, 'money'),
  column('Planned net (not a receipt)', 200, 'money'),
];
const metrics = (rows, kinds = []) => ({ columns: metricColumns, rows: rows.map(([label, value], index) => ({
  values: [label, format(value, kinds[index] || 'money')],
})) });
const table = (columns, rows, details = false) => ({ columns, rows: rows.map(row => ({
  values: columns.map(({kind}, i) => format(row[i], kind)),
  detail: details && row[12] ? 'Forecast inputs: ' + Object.entries(JSON.parse(row[12]))
    .filter(([, value]) => value !== '' && value != null).map(([key, value]) => key + ': ' + value).join(' · ') : '',
})) });

function reportTables(data, id) {
  const rows = reportRows(data, id);
  if (id === 'cost') return [table(costColumns, rows.slice(1), true)];
  if (id === 'estimate') return [metrics(rows.slice(0, 2)), table(estimateColumns, rows.slice(3))];
  if (id === 'revenue') return [metrics(rows.slice(0, 6)), table(revenueColumns, rows.slice(7))];
  return [metrics(rows, { 8: 'percent' })];
}

export async function buildForecastPdf(data, types) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const selected = REPORTS.filter(([id]) => types.includes(id));
  if (!selected.length) throw new Error('Select at least one forecast report.');
  pdf.setTitle('Northgate HQ - Forecast reports');
  const ink = rgb(.09, .13, .17), muted = rgb(.33, .39, .44), accent = rgb(.7, .08, .11);
  const shade = rgb(.93, .95, .96), band = rgb(.976, .981, .985);
  const x0 = 30, width = 732, bottom = 35, leading = 10, size = 8;
  const replacements = new Map();
  const safe = (value) => Array.from(String(value ?? '').normalize('NFC'), char => {
    if (char === '\n') return char;
    if (!replacements.has(char)) {
      try { normal.encodeText(char); replacements.set(char, char); } catch { replacements.set(char, '?'); }
    }
    return replacements.get(char);
  }).join('');
  const wrap = (value, available, font = normal, fontSize = size) => {
    const lines = [];
    for (const paragraph of safe(value).split('\n')) {
      let line = '';
      for (const word of paragraph.trim().split(/\s+/)) {
        const fits = (str) => font.widthOfTextAtSize(str, fontSize) <= available;
        if (!fits(line ? line + ' ' + word : word)) {
          if (line) lines.push(line);
          line = '';
          for (const char of word) {
            if (line && !fits(line + char)) { lines.push(line); line = ''; }
            line += char;
          }
        } else line += (line ? ' ' : '') + word;
      }
      lines.push(line);
    }
    return lines;
  };
  let page, y;
  const text = (value, x, baseline, font = normal, fontSize = size, color = ink) =>
    page.drawText(value, { x, y: baseline, font, size: fontSize, color });
  const rect = (height, color) => page.drawRectangle({ x: x0, y: y - height, width, height, color });
  const pageHeader = (title, continued) => {
    page = pdf.addPage([792, 612]);
    y = 581;
    text('NORTHGATE HQ  /  INTERNAL FINANCIALS V2', x0, y, bold, 9, accent); y -= 22;
    text(title + (continued ? ' (continued)' : ''), x0, y, bold, 17); y -= 16;
    for (const line of wrap(data.title || 'Job', width, bold, 10).slice(0, 3)) {
      text(line, x0, y, bold, 10); y -= 12;
    }
    text(safe(`${data.frozen ? 'Finalized monthly snapshot' : 'Live / draft preview'}   |   As of: ${data.asOf}   |   Posted cutoff: ${data.cutoff || 'Not entered'}`), x0, y, normal, 9, muted);
    y -= 16;
  };
  const header = (columns) => {
    const lines = columns.map(c => wrap(c.label, c.width - 8, bold));
    const h = Math.max(...lines.map(l => l.length)) * leading + 8;
    rect(h, shade);
    let x = x0;
    columns.forEach((c, i) => {
      lines[i].forEach((line, j) => text(line, x + 4, y - 12 - j * leading, bold));
      x += c.width;
    });
    y -= h;
  };

  for (const [id, title] of selected) {
    pageHeader(title, false);
    for (const { columns, rows } of reportTables(data, id)) {
      const nextPage = () => { pageHeader(title, true); header(columns); };
      if (y < bottom + 70) nextPage(); else header(columns);
      if (!rows.length) {
        text('No records to show.', x0 + 4, y - 14, normal, size, muted);
        y -= 30;
      }
      rows.forEach(({ values, detail }, index) => {
        const lines = columns.map((c, i) => wrap(values[i], c.width - 8));
        const gridLines = Math.max(...lines.map(l => l.length));
        const detailLines = detail ? wrap(detail, width - 12, normal, 7) : [];
        const count = gridLines + detailLines.length;
        const room = () => Math.floor((y - bottom - 8) / leading);
        if (room() < Math.min(count, 5)) nextPage();
        let offset = 0;
        while (offset < count) {
          const end = Math.min(count, offset + room());
          const h = (end - offset) * leading + 8;
          if (index % 2 === 0) rect(h, band);
          let x = x0;
          columns.forEach((c, i) => {
            for (let j = offset; j < Math.min(end, lines[i].length); j++) {
              const line = lines[i][j];
              const align = c.kind ? c.width - 4 - normal.widthOfTextAtSize(line, size) : 4;
              text(line, x + align, y - 12 - (j - offset) * leading);
            }
            x += c.width;
          });
          for (let j = Math.max(gridLines, offset); j < end; j++) {
            text(detailLines[j - gridLines], x0 + 6, y - 12 - (j - offset) * leading, normal, 7, muted);
          }
          y -= h;
          offset = end;
          if (offset < count) nextPage();
        }
      });
      y -= 14;
    }
  }
  const pages = pdf.getPages();
  pages.forEach((p, index) => p.drawText(`Page ${index + 1} of ${pages.length}`, { x: 700, y: 20, size: 8, font: normal, color: muted }));
  return pdf.save();
}
