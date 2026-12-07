const str = v => String(v ?? '').trim();
const qty = (v, label) => {
 if (!/^\d+(?:\.\d{1,3})?$/.test(str(v)) || Number(v) > 1000000) throw Error(label + ' must be a nonnegative quantity (up to 3 decimals).');
 return Math.round(Number(v) * 1000);
};
export const balance = (row) => Math.max(0, qty(row.needed,'Needed') - qty(str(row.pulled) || '0','Pulled')) / 1000;
export function requestRfqRows(lines, mode = 'shortage'){
 const rows = lines.flatMap(row => {
  const quantity = mode === 'all' ? qty(row.needed,'Needed') / 1000 : balance(row);
  if (!str(row.description) || !str(row.unit)) throw Error('Enter a material description and unit on every line.');
  if (qty(row.needed,'Needed') <= 0) throw Error('Every request line needs a positive quantity.');
  return quantity > 0 ? [{description:str(row.description),part:str(row.part),unit:str(row.unit),quantity:String(quantity)}] : [];
 });
 if (!rows.length) throw Error('No quantities to request. Add materials or choose all needed quantities.');
 return rows;
}
