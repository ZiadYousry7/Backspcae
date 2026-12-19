// CSV export (RFC 4180) — PDF/XLSX are produced in the apps from the same tables.
export interface Column<T> { header: string; value: (row: T) => string | number | null | undefined }

const esc = (v: unknown) => {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralize spreadsheet formula injection
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCSV<T>(rows: T[], columns: Column<T>[]): string {
  const lines = [columns.map((c) => esc(c.header)).join(',')];
  for (const r of rows) lines.push(columns.map((c) => esc(c.value(r))).join(','));
  return '\uFEFF' + lines.join('\r\n'); // BOM so Excel opens UTF-8 (Arabic) correctly
}

/** Generic table shape for PDF/XLSX/CSV renderers. */
export interface ReportTable { title: string; columns: string[]; rows: (string | number)[][]; footnote?: string }
export function tableFrom<T>(title: string, rows: T[], columns: Column<T>[], footnote?: string): ReportTable {
  return { title, columns: columns.map((c) => c.header), rows: rows.map((r) => columns.map((c) => c.value(r) ?? '')), footnote };
}
