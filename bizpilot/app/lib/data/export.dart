import 'package:bizpilot_calc/bizpilot_calc.dart';

import '../l10n/app_localizations.dart';
import 'ledger.dart';
import 'models.dart';
import 'reports.dart';

/// CSV exports for Excel / Google Sheets. Numbers are plain (no currency
/// symbol, dot decimals) and dates are yyyy-mm-dd so spreadsheets parse them.
enum ExportKind { invoices, stock, customers, expenses, profitLoss }

String _cell(Object? v) {
  final s = v?.toString() ?? '';
  return RegExp(r'[",\n\r]').hasMatch(s) ? '"${s.replaceAll('"', '""')}"' : s;
}

String _csv(List<String> header, Iterable<List<Object?>> rows) =>
    [header, ...rows].map((r) => r.map(_cell).join(',')).join('\r\n');

String _d(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

String _m(Decimal v) => roundHalfAway(v, 2).toStringAsFixed(2);

String exportLabel(AppLocalizations l, ExportKind k) => switch (k) {
      ExportKind.invoices => l.invoices,
      ExportKind.stock => l.products,
      ExportKind.customers => l.customers,
      ExportKind.expenses => l.expensesLabel,
      ExportKind.profitLoss => l.profitAndLoss,
    };

String exportFilename(ExportKind k, DateTime now) => 'bizpilot-${k.name}-${_d(now)}.csv';

String buildCsv(Ledger lg, ExportKind kind, AppLocalizations l, DateTime now, {DateRange? range}) {
  switch (kind) {
    case ExportKind.invoices:
      final list = lg.invoices.values.where((i) => i.status != InvoiceStatus.draft).toList()..sort((a, b) => a.date.compareTo(b.date));
      String status(SalesInvoice i) => i.status == InvoiceStatus.voided
          ? l.statusVoided
          : !i.isOpen
              ? l.statusPaid
              : i.isOverdue(now)
                  ? l.statusOverdue
                  : i.paid > Decimal.zero
                      ? l.statusPartial
                      : l.statusUnpaid;
      return _csv([l.invoice, l.date, l.customer, l.total, l.paid, l.returned, l.balance, l.status], [
        for (final i in list)
          [
            i.number,
            _d(i.date),
            i.customerId == null ? l.walkIn : lg.customers[i.customerId]?.name,
            _m(i.total),
            _m(i.paid),
            _m(i.returnedValue),
            _m(i.status == InvoiceStatus.voided ? Decimal.zero : i.balance),
            status(i),
          ],
      ]);
    case ExportKind.stock:
      return _csv([l.sku, l.productName, l.category, l.onHand, l.avgCost, l.price, l.stockValue], [
        for (final p in lg.products.values)
          [p.sku, p.name, p.category, lg.onHand(p.id).toString(), _m(p.avgCost), _m(p.price), _m(lg.onHand(p.id) * p.avgCost)],
      ]);
    case ExportKind.customers:
      return _csv([l.customer, l.phone, l.termsDays, l.customerBalance], [
        for (final c in lg.customers.values) [c.name, c.phone, c.termsDays, _m(lg.customerBalance(c.id))],
      ]);
    case ExportKind.expenses:
      final list = [...lg.expenses]..sort((a, b) => a.date.compareTo(b.date));
      return _csv([l.date, l.category, l.amount, l.account, l.note], [
        for (final e in list) [_d(e.date), e.category, _m(e.amount), lg.accounts[e.accountId]?.name, e.note],
      ]);
    case ExportKind.profitLoss:
      final r = range ?? rangeFor(RangePreset.thisMonth, now);
      final k = computeKpis(lg, r, now);
      return _csv([l.profitAndLoss, '${_d(r.start)} → ${_d(r.endExclusive.subtract(const Duration(days: 1)))}'], [
        [l.grossSales, _m(k.grossSales)],
        [l.discounts, _m(k.discounts)],
        [l.returnsLabel, _m(k.returns)],
        [l.netSales, _m(k.netSales)],
        [l.cogs, _m(k.cogs)],
        [l.grossProfit, _m(k.grossProfit)],
        [l.inventoryLosses, _m(k.inventoryLosses)],
        [l.operatingExpenses, _m(k.expenses)],
        [l.operatingProfit, _m(k.operatingProfit)],
      ]);
  }
}
