# -*- coding: utf-8 -*-
"""
ملف الإدارة البسيط: شيت واحد، قيم بس (من غير معادلات).
بيتبني من نسخة محسوبة من الملف التفصيلي (شيت "للإدارة").
  python3 build_mgmt.py <recalculated_detailed.xlsx>
أسبوعياً زياد يقدر يعمل نفس الحكاية يدوي: ينسخ A1:F68 من شيت "للإدارة" ويلصقها Paste Values هنا.
"""
import sys, openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.formatting.rule import FormulaRule

src = openpyxl.load_workbook(sys.argv[1], data_only=True)["للإدارة"]
wb = openpyxl.Workbook()
ws = wb.active
ws.title = "ملخص الإدارة"
ws.sheet_view.rightToLeft = True
ws.sheet_view.showGridLines = False
DARK = PatternFill("solid", fgColor="0F2E24"); HEAD = PatternFill("solid", fgColor="1F4E3D"); SOFT = PatternFill("solid", fgColor="EAF3EE")
thin = Side(style="thin", color="BFBFBF"); BR = Border(bottom=thin)
C = Alignment(horizontal="center", vertical="center", wrap_text=True); R = Alignment(horizontal="right", vertical="center", wrap_text=True)
for row in src.iter_rows(min_row=1, max_row=68):
    for c in row:
        ws[c.coordinate] = c.value
for rg in ["A1:F1", "A2:F2", "A4:B4", "A5:B5", "A6:B6", "E4:F4", "E5:F5", "E6:F6"]:
    ws.merge_cells(rg)
ws["A1"].font = Font(name="Arial", bold=True, size=16, color="FFFFFF"); ws["A1"].fill = DARK; ws["A1"].alignment = R
ws["A2"].font = Font(name="Arial", size=11, color="404040"); ws["A2"].alignment = R
ws.row_dimensions[1].height = 30; ws.row_dimensions[5].height = 40
for c in ["A", "C", "D", "E"]:
    ws[c + "4"].font = Font(name="Arial", bold=True, color="FFFFFF"); ws[c + "4"].fill = HEAD; ws[c + "4"].alignment = C
    ws[c + "5"].font = Font(name="Arial", bold=True, size=22, color="1F4E3D"); ws[c + "5"].fill = SOFT; ws[c + "5"].alignment = C
    ws[c + "6"].font = Font(name="Arial", size=9, color="404040"); ws[c + "6"].fill = SOFT; ws[c + "6"].alignment = C
for j, w in enumerate([6, 34, 30, 22, 10, 16]):
    col = "ABCDEF"[j]
    ws.column_dimensions[col].width = w
    h = ws[col + "8"]; h.font = Font(name="Arial", bold=True, color="FFFFFF"); h.fill = HEAD; h.alignment = C
for r in range(9, 69):
    for col in "ABCDEF":
        c = ws["%s%d" % (col, r)]
        c.font = Font(name="Arial", size=11); c.border = BR; c.alignment = R if col == "B" else C
red = dict(fill=PatternFill("solid", fgColor="FFC7CE"), font=Font(color="9C0006", bold=True))
grn = dict(fill=PatternFill("solid", fgColor="C6EFCE"), font=Font(color="006100", bold=True))
ws.conditional_formatting.add("E9:E68", FormulaRule(formula=['E9="نعم"'], **red))
ws.conditional_formatting.add("E9:E68", FormulaRule(formula=['E9="لا"'], **grn))
ws.conditional_formatting.add("C9:D68", FormulaRule(formula=['OR(ISNUMBER(SEARCH("متأخر",C9)),ISNUMBER(SEARCH("فشل",C9)))'], **red))
ws.conditional_formatting.add("C9:C68", FormulaRule(formula=['ISNUMBER(SEARCH("نزل السوق",C9))'], **grn))
for a, b in [("A5", "A6"), ("C5", "C6")]:
    ws.conditional_formatting.add(a, FormulaRule(formula=['ISNUMBER(SEARCH("تعدّى",%s))' % b], **red))
    ws.conditional_formatting.add(b, FormulaRule(formula=['ISNUMBER(SEARCH("تعدّى",%s))' % b], **red))
ws.conditional_formatting.add("D5", FormulaRule(formula=["D5>0"], **red))
ws["H1"] = "طريقة التحديث الأسبوعي: من الملف التفصيلي، شيت (للإدارة)، انسخ A1:F68 ← هنا: كليك يمين على A1 ← Paste Values (لصق القيم)."
ws["H1"].font = Font(name="Arial", italic=True, size=9, color="7F7F7F"); ws.column_dimensions["H"].width = 50
ws["H1"].alignment = Alignment(wrap_text=True, vertical="top")
ws.freeze_panes = "A9"
ws.print_area = "A1:F68"
ws.page_setup.orientation = "portrait"; ws.page_setup.fitToWidth = 1; ws.sheet_properties.pageSetUpPr.fitToPage = True; ws.page_setup.fitToHeight = 0
wb.save("مفازا_المنتجات_الجديدة_للإدارة.xlsx")
print("saved")
