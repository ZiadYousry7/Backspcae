'use client';
import { toCSV, type ReportTable } from '@lp/core';
import { downloadBlob, downloadText } from './download';

export type Col<T> = { header: string; value: (r: T) => string | number | null | undefined };
export const table = <T,>(title: string, rows: T[], cols: Col<T>[], footnote?: string): ReportTable =>
  ({ title, columns: cols.map((c) => c.header), rows: rows.map((r) => cols.map((c) => c.value(r) ?? '')), footnote });

export function exportCsv(name: string, t: ReportTable) {
  downloadText(`${name}.csv`, toCSV(t.rows, t.columns.map((h, i) => ({ header: h, value: (r: (string | number)[]) => r[i] }))), 'text/csv');
}

const sheetName = (s: string) => s.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Sheet';

export async function exportXlsx(name: string, tables: ReportTable[]) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const sheets = tables.map((t) => ({
    sheet: sheetName(t.title),
    data: [
      t.columns.map((h) => ({ value: h, fontWeight: 'bold' as const })),
      ...t.rows.map((r) => r.map((v) => (typeof v === 'number' ? { value: v, type: Number } : { value: String(v ?? ''), type: String }))),
      ...(t.footnote ? [[{ value: t.footnote, type: String }]] : []),
    ],
  }));
  const blob = await writeXlsxFile(sheets as never).toBlob();
  downloadBlob(`${name}.xlsx`, blob);
}

export async function exportPdf(name: string, title: string, tables: ReportTable[], summary?: string[]) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: tables.some((t) => t.columns.length > 6) ? 'landscape' : 'portrait', unit: 'pt' });
  doc.setFontSize(16); doc.text(title, 40, 48);
  doc.setFontSize(9); doc.setTextColor(110); doc.text(`Generated ${new Date().toLocaleString()} · Life Planner`, 40, 64); doc.setTextColor(0);
  let y = 84;
  for (const line of summary ?? []) { doc.setFontSize(10); doc.text(line, 40, y); y += 14; }
  for (const t of tables) {
    doc.setFontSize(12); doc.text(t.title, 40, y + 8);
    autoTable(doc, { startY: y + 14, head: [t.columns], body: t.rows.map((r) => r.map((v) => String(v ?? ''))), styles: { fontSize: 8 }, headStyles: { fillColor: [31, 42, 68] }, margin: { left: 40, right: 40 } });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
    if (t.footnote) { doc.setFontSize(8); doc.text(t.footnote, 40, y - 10); }
    if (y > doc.internal.pageSize.getHeight() - 80) { doc.addPage(); y = 48; }
  }
  doc.save(`${name}.pdf`);
}
