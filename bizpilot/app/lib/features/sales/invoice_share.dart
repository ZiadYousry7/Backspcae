import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter/services.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/format.dart';
import '../../data/ledger.dart';
import '../../data/models.dart';
import '../../l10n/app_localizations.dart';

const _blue = PdfColor.fromInt(0xFF015AFF);
const _navy = PdfColor.fromInt(0xFF000026);
const _mint = PdfColor.fromInt(0xFF00ECBB);
const _muted = PdfColor.fromInt(0xFF5B6B8C);
const _soft = PdfColor.fromInt(0xFFF1F5FD);

/// Branded A4 invoice (logo, Arabic or English, right-to-left when Arabic).
Future<Uint8List> buildInvoicePdf({
  required Ledger ledger,
  required SalesInvoice inv,
  required AppLocalizations l,
  required Fmt f,
}) async {
  final regular = pw.Font.ttf(await rootBundle.load('assets/fonts/IBMPlexSansArabic_400Regular.ttf'));
  final bold = pw.Font.ttf(await rootBundle.load('assets/fonts/IBMPlexSansArabic_700Bold.ttf'));
  final logo = pw.MemoryImage((await rootBundle.load('assets/brand/logo_mark.png')).buffer.asUint8List());
  final totals = inv.totals ?? ledger.previewTotals(inv.lines, inv.invoiceDiscount);
  final customer = inv.customerId == null ? null : ledger.customers[inv.customerId];
  final b = ledger.business;
  final doc = pw.Document(title: inv.number ?? l.draftInvoice, author: b.name, theme: pw.ThemeData.withFont(base: regular, bold: bold));

  pw.Widget row(String label, String value, {bool strong = false, PdfColor? color}) => pw.Padding(
        padding: const pw.EdgeInsets.symmetric(vertical: 2),
        child: pw.Row(children: [
          pw.Expanded(child: pw.Text(label, style: pw.TextStyle(fontWeight: strong ? pw.FontWeight.bold : null, color: color))),
          pw.Text(value, style: pw.TextStyle(fontWeight: strong ? pw.FontWeight.bold : null, color: color)),
        ]),
      );

  // Text-start / text-end, mirrored for Arabic.
  final start = f.arabic ? pw.Alignment.centerRight : pw.Alignment.centerLeft;
  final end = f.arabic ? pw.Alignment.centerLeft : pw.Alignment.centerRight;

  doc.addPage(pw.Page(
    pageFormat: PdfPageFormat.a4,
    margin: const pw.EdgeInsets.all(36),
    textDirection: f.arabic ? pw.TextDirection.rtl : pw.TextDirection.ltr,
    build: (context) => pw.Column(crossAxisAlignment: pw.CrossAxisAlignment.start, children: [
      pw.Row(crossAxisAlignment: pw.CrossAxisAlignment.start, children: [
        pw.Image(logo, height: 54),
        pw.SizedBox(width: 12),
        pw.Expanded(
          child: pw.Column(crossAxisAlignment: pw.CrossAxisAlignment.start, children: [
            pw.Text(b.name, style: pw.TextStyle(fontSize: 18, fontWeight: pw.FontWeight.bold, color: _navy)),
            pw.Text('BizPilot', style: const pw.TextStyle(color: _muted, fontSize: 10)),
          ]),
        ),
        pw.Column(crossAxisAlignment: pw.CrossAxisAlignment.end, children: [
          pw.Text(l.invoice, style: pw.TextStyle(fontSize: 20, fontWeight: pw.FontWeight.bold, color: _blue)),
          pw.Text(inv.number ?? l.draftInvoice, style: pw.TextStyle(fontWeight: pw.FontWeight.bold)),
          pw.Text('${l.date}: ${f.date(inv.date)}', style: const pw.TextStyle(color: _muted)),
          pw.Text(l.dueDate(f.date(inv.dueDate)), style: const pw.TextStyle(color: _muted)),
        ]),
      ]),
      pw.SizedBox(height: 10),
      pw.Container(height: 3, decoration: const pw.BoxDecoration(gradient: pw.LinearGradient(colors: [_mint, _blue]))),
      pw.SizedBox(height: 14),
      pw.Text(l.customer, style: const pw.TextStyle(color: _muted, fontSize: 10)),
      pw.Text(customer?.name ?? l.walkIn, style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 13)),
      if (customer != null && customer.phone.isNotEmpty) pw.Text(customer.phone, style: const pw.TextStyle(color: _muted)),
      pw.SizedBox(height: 14),
      pw.TableHelper.fromTextArray(
        headers: [l.items, l.qty, l.unitPrice, l.discount, l.net],
        data: [
          for (var i = 0; i < inv.lines.length; i++)
            [
              ledger.products[inv.lines[i].productId]?.name ?? '',
              f.qty(inv.lines[i].qty),
              f.money(inv.lines[i].unitPrice),
              inv.lines[i].discount > Decimal.zero ? f.pct(inv.lines[i].discount, decimals: 0) : '—',
              f.money(totals.lines[i].net),
            ],
        ],
        border: null,
        headerStyle: pw.TextStyle(fontWeight: pw.FontWeight.bold, color: PdfColors.white),
        headerDecoration: const pw.BoxDecoration(color: _navy),
        rowDecoration: const pw.BoxDecoration(border: pw.Border(bottom: pw.BorderSide(color: _soft, width: 1))),
        cellPadding: const pw.EdgeInsets.symmetric(horizontal: 6, vertical: 6),
        columnWidths: {0: const pw.FlexColumnWidth(3)},
        headerAlignments: {0: start, 4: end},
        cellAlignments: {
          0: start,
          1: pw.Alignment.center,
          2: pw.Alignment.center,
          3: pw.Alignment.center,
          4: end,
        },
      ),
      pw.SizedBox(height: 14),
      pw.Row(children: [
        pw.Spacer(),
        pw.SizedBox(
          width: 230,
          child: pw.Column(children: [
            row(l.gross, f.money(totals.gross)),
            row(l.discount, '− ${f.money(totals.discount)}'),
            row(l.net, f.money(totals.net)),
            if (totals.tax > Decimal.zero) row(l.tax, f.money(totals.tax)),
            pw.Divider(color: _soft),
            row(l.total, f.money(totals.total), strong: true, color: _blue),
            if (inv.status == InvoiceStatus.confirmed) ...[
              row(l.paid, f.money(inv.paid)),
              if (inv.returnedValue > Decimal.zero) row(l.returned, f.money(inv.returnedValue)),
              row(l.balance, f.money(inv.balance), strong: true),
            ],
          ]),
        ),
      ]),
      pw.Spacer(),
      pw.Text(l.disclaimerTax, style: const pw.TextStyle(color: _muted, fontSize: 8)),
    ]),
  ));
  return doc.save();
}

Future<void> shareInvoicePdf(Uint8List bytes, String name, {Rect? origin}) =>
    Printing.sharePdf(bytes: bytes, filename: '$name.pdf', bounds: origin);

Future<void> printInvoicePdf(Uint8List bytes, String name) => Printing.layoutPdf(onLayout: (_) async => bytes, name: name);

/// Plain-text summary for WhatsApp (opens WhatsApp with the message ready;
/// the user presses send).
String invoiceMessage({required Ledger ledger, required SalesInvoice inv, required AppLocalizations l, required Fmt f}) {
  final totals = inv.totals ?? ledger.previewTotals(inv.lines, inv.invoiceDiscount);
  final b = StringBuffer()
    ..writeln('${ledger.business.name} · ${l.invoice} ${inv.number ?? ''}')
    ..writeln('${l.date}: ${f.date(inv.date)}');
  for (var i = 0; i < inv.lines.length; i++) {
    b.writeln('• ${ledger.products[inv.lines[i].productId]?.name ?? ''} × ${f.qty(inv.lines[i].qty)} = ${f.money(totals.lines[i].total)}');
  }
  b.writeln('${l.total}: ${f.money(totals.total)}');
  if (inv.status == InvoiceStatus.confirmed && inv.balance > Decimal.zero) {
    b.writeln('${l.balance}: ${f.money(inv.balance)} · ${l.dueDate(f.date(inv.dueDate))}');
  }
  return b.toString().trim();
}

Future<bool> openWhatsApp({required String phone, required String text}) {
  final digits = phone.replaceAll(RegExp(r'[^0-9]'), '');
  final uri = Uri.parse('https://wa.me/${digits.isEmpty ? '' : digits}?text=${Uri.encodeComponent(text)}');
  return launchUrl(uri, mode: LaunchMode.externalApplication);
}
