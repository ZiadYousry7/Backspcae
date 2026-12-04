import ExcelJS from 'exceljs';

export interface TemplateColumn { key: string; header: string; width?: number; example?: unknown; note?: string }

export async function readSheet(buffer: Buffer): Promise<Record<string, string>[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as any);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const headers: string[] = [];
  ws.getRow(1).eachCell((c, i) => { headers[i] = String(c.value ?? '').trim().replace(/\s*\*$/, ''); });
  const rows: Record<string, string>[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const o: Record<string, string> = {};
    let any = false;
    row.eachCell({ includeEmpty: false }, (c, i) => {
      const v = c.value as any;
      const text = v && typeof v === 'object' ? (v.text ?? v.result ?? v.richText?.map((r: any) => r.text).join('') ?? '') : v;
      if (headers[i] && text !== null && text !== undefined && String(text).trim() !== '') { o[headers[i]] = String(text).trim(); any = true; }
    });
    if (any) rows.push({ ...o, __row: String(n) });
  });
  return rows;
}

export async function buildTemplate(sheet: string, cols: TemplateColumn[], instructions: string[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Mafaza Field Operations';
  const ws = wb.addWorksheet(sheet, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 20 }));
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A4A' } };
  ws.addRow(Object.fromEntries(cols.map((c) => [c.key, c.example ?? ''])));
  cols.forEach((c, i) => { if (c.note) ws.getCell(1, i + 1).note = c.note; });
  const info = wb.addWorksheet('Instructions');
  info.getColumn(1).width = 110;
  instructions.forEach((l) => info.addRow([l]));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export interface ImportResult { total: number; created: number; updated: number; errors: { row: number; errors: string[] }[]; dryRun: boolean }
