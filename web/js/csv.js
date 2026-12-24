// Table export. The place is only what the visitor typed: the position hidden in photos (EXIF) is never read.

const cell = (value, sep) => {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s.replace(',', '.')))) s = `'${s}`; // stops spreadsheets from running it as a formula
  return s.includes(sep) || /["\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function toCsv(rows, lang) {
  const sep = lang === 'fr' ? ';' : ',';
  const show = v => (typeof v === 'number' && lang === 'fr' ? String(v).replace('.', ',') : v);
  return '\ufeff' + rows.map(r => r.map(v => cell(show(v), sep)).join(sep)).join('\r\n') + '\r\n';
}

export function save(text, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
