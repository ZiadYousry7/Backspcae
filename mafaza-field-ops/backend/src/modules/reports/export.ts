import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import * as path from 'path';
import { formatLocal } from '../../common/time';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const reshaper = require('arabic-reshaper');

export interface ExportColumn { key: string; header: string; width?: number; format?: 'pct' | 'number' | 'datetime' | 'text' }
export interface ExportSpec { title: string; columns: ExportColumn[]; rows: Record<string, unknown>[]; filters: Record<string, unknown>; totals?: Record<string, unknown> }

const TZ_NOTE = 'Africa/Cairo (UTC+02:00/+03:00 DST)';
const fmt = (v: unknown, c: ExportColumn) => {
  if (v === null || v === undefined || v === '') return '';
  if (c.format === 'datetime') return formatLocal(v as string);
  if (c.format === 'pct') return `${Number(v).toFixed(1)}%`;
  return String(v);
};
const filterText = (f: Record<string, unknown>) => Object.entries(f).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${v}`).join('; ') || 'none';

export async function toXlsx(s: ExportSpec): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Mafaza Field Operations';
  wb.created = new Date();
  const ws = wb.addWorksheet(s.title.slice(0, 30), { views: [{ rightToLeft: false }] });
  ws.addRow([`Mafaza Field Operations — ${s.title}`]).font = { bold: true, size: 14, color: { argb: 'FF0B2A4A' } };
  ws.addRow([`Generated: ${formatLocal(new Date())} (${TZ_NOTE})`]);
  ws.addRow([`Filters: ${filterText(s.filters)}`]);
  ws.addRow([]);
  const header = ws.addRow(s.columns.map((c) => c.header));
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A4A' } }; });
  for (const r of s.rows) {
    ws.addRow(s.columns.map((c) => {
      const v = r[c.key];
      if (v === null || v === undefined) return '';
      if (c.format === 'datetime') return formatLocal(v as string);
      if (c.format === 'pct' || c.format === 'number') return Number(v);
      return typeof v === 'object' ? JSON.stringify(v) : v;
    }));
  }
  if (s.totals) {
    const t = ws.addRow(s.columns.map((c, i) => (i === 0 ? 'TOTAL' : s.totals![c.key] ?? '')));
    t.font = { bold: true };
  }
  s.columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width ?? Math.max(12, c.header.length + 2);
    if (c.format === 'pct') ws.getColumn(i + 1).numFmt = '0.0"%"';
  });
  ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: s.columns.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function toCsv(s: ExportSpec): Buffer {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [
    `# Mafaza Field Operations - ${s.title}`,
    `# Generated: ${formatLocal(new Date())} (${TZ_NOTE})`,
    `# Filters: ${filterText(s.filters)}`,
    s.columns.map((c) => esc(c.header)).join(','),
    ...s.rows.map((r) => s.columns.map((c) => esc(fmt(r[c.key], c))).join(',')),
  ];
  return Buffer.from('﻿' + lines.join('\n'), 'utf8'); // BOM so Excel opens Arabic correctly
}

const AR = /[؀-ۿ]/;
/** Arabic shaping + visual RTL ordering for PDFKit (which has no bidi support). */
export function visualArabic(text: string): string {
  if (!AR.test(text)) return text;
  const shaped: string = reshaper.convertArabic(text);
  return shaped.split(' ').map((w) => (AR.test(w) || /[ﭐ-﻿]/.test(w) ? [...w].reverse().join('') : w)).reverse().join(' ');
}

export function toPdf(s: ExportSpec): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 30, bufferPages: true, info: { Title: s.title, Author: 'Mafaza Field Operations' } });
    const fonts = path.join(__dirname, '..', '..', 'assets', 'fonts');
    doc.registerFont('r', path.join(fonts, 'DejaVuSans.ttf'));
    doc.registerFont('b', path.join(fonts, 'DejaVuSans-Bold.ttf'));
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const W = doc.page.width - 60;
    const header = () => {
      doc.rect(30, 30, W, 34).fill('#0B2A4A');
      doc.fill('#FFFFFF').font('b').fontSize(13).text(`Mafaza Field Operations — ${s.title}`, 40, 40, { width: W - 20 });
      doc.fill('#333333').font('r').fontSize(8).text(`Generated: ${formatLocal(new Date())} | Timezone: ${TZ_NOTE} | Filters: ${visualArabic(filterText(s.filters))}`, 30, 70, { width: W });
    };
    header();
    const cols = s.columns;
    const totalW = cols.reduce((a, c) => a + (c.width ?? 12), 0);
    const widths = cols.map((c) => ((c.width ?? 12) / totalW) * W);
    let y = 90;
    const rowH = 16;
    const drawHeader = () => {
      doc.rect(30, y, W, rowH).fill('#E8EEF5');
      let x = 30;
      doc.fill('#0B2A4A').font('b').fontSize(7);
      cols.forEach((c, i) => { doc.text(visualArabic(c.header), x + 2, y + 4, { width: widths[i] - 4, height: rowH, ellipsis: true, lineBreak: false }); x += widths[i]; });
      y += rowH;
    };
    drawHeader();
    const rows = s.totals ? [...s.rows, { ...s.totals, [cols[0].key]: 'TOTAL' }] : s.rows;
    rows.forEach((r, idx) => {
      if (y > doc.page.height - 45) { doc.addPage(); header(); y = 90; drawHeader(); }
      if (idx % 2) doc.rect(30, y, W, rowH).fill('#F7F9FB');
      let x = 30;
      doc.fill('#111111').font(r === rows[rows.length - 1] && s.totals ? 'b' : 'r').fontSize(7);
      cols.forEach((c, i) => {
        const v = fmt(r[c.key], c);
        doc.text(visualArabic(typeof r[c.key] === 'object' && r[c.key] !== null && c.format !== 'datetime' ? JSON.stringify(r[c.key]) : v), x + 2, y + 4, { width: widths[i] - 4, height: rowH, ellipsis: true, lineBreak: false, align: AR.test(v) ? 'right' : 'left' });
        x += widths[i];
      });
      y += rowH;
    });
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.font('r').fontSize(7).fill('#888888').text(`Page ${i + 1} / ${range.count}`, 30, doc.page.height - 25, { width: W, align: 'center', lineBreak: false });
    }
    doc.end();
  });
}
